"""CUDA recording for build_voices.py. Tested with VoxCPM 2.0.3 and faster-whisper 1.2.1.

The stock VoxCPM2 decoder checks the first row for a stop and synchronizes the
CPU after each frame. Here a CUDA graph advances a whole group of lines, with
separate stop positions. A little leading silence on the reference aligns
different sentence lengths without adding text tokens or changing timing.
"""
from collections import defaultdict

import numpy as np
import torch
from faster_whisper import WhisperModel
from faster_whisper.tokenizer import Tokenizer
from scipy.signal import resample_poly
from voxcpm import VoxCPM


class Transcriber:
    def __init__(self, device):
        self.ear = WhisperModel("small.en", device=device, compute_type="float16" if device == "cuda" else "int8")
        self.tokenizer = Tokenizer(self.ear.hf_tokenizer, multilingual=False)
        self.prompt = self.ear.get_prompt(self.tokenizer, [], without_timestamps=True)

    def listen(self, waves, sr):
        extract = self.ear.feature_extractor
        features = []
        for wave in waves:
            # Compute only the spoken frames, then pad with each clip's silence floor.
            mel = extract(resample_poly(wave, 16000, sr), padding=0)
            features.append(np.pad(mel, ((0, 0), (0, extract.nb_max_frames - mel.shape[1])), constant_values=mel.min()))
        enc = self.ear.encode(np.stack(features))
        results = self.ear.model.generate(enc, [self.prompt] * len(waves), beam_size=1, max_length=64)
        return [self.tokenizer.decode(result.sequences_ids[0]).strip() for result in results]


class Renderer:
    capacity = 384

    def __init__(self, model, refs, style, size):
        self.size, self.style = size, style
        self.model = VoxCPM.from_pretrained(model, load_denoiser=False, optimize=False)
        m = self.m = self.model.tts_model
        self.sr = m.sample_rate
        for lm in (m.base_lm, m.residual_lm):
            lm.kv_cache = None
            lm.setup_cache(size, self.capacity, m.device, m._dtype())
        torch.cuda.empty_cache()
        self.padding = 6
        silence = torch.zeros(1, self.padding * m.patch_size * m.chunk_size, device=m.device)
        feat = m.audio_vae.encode(silence, m._encode_sample_rate)
        feat = feat.view(m.audio_vae.latent_dim, -1, m.patch_size).permute(1, 2, 0)
        self.silence = m.enc_to_lm_proj(m.feat_encoder(feat[None].to(m._dtype())))[0]
        self.prompts = {}
        for who, (base, up, text) in refs.items():
            prompt = m.build_prompt_cache(prompt_text=text, prompt_wav_path=str(up), reference_wav_path=str(base))
            ref, tail = prompt["ref_audio_feat"], prompt["audio_feat"]
            for plain in (False, True):
                feats = (ref if plain else torch.cat([ref, tail])).to(m.device, m._dtype())
                acoustic = m.enc_to_lm_proj(m.feat_encoder(feats[None]))[0]
                self.prompts[who, plain] = ("" if plain else prompt["prompt_text"], feats, acoustic, len(ref))
        self.graph = None

    def groups(self, jobs):
        m = self.m
        groups = defaultdict(list)
        for job in jobs:
            who, hush, say = job
            key = who, hush or say.startswith("(")
            text = self.prompts[key][0] + (f"({self.style})" if hush else "") + say
            ids = [m.ref_audio_start_token, m.ref_audio_end_token, *m.text_tokenizer(text), m.audio_start_token]
            groups[key].append((job, ids))
        for key, lines in groups.items():
            lines.sort(key=lambda pair: (len(pair[1]), len(pair[0][2].split())))
            i = 0
            while i < len(lines):
                end = min(i + self.size, len(lines))
                while len(lines[end-1][1]) - len(lines[i][1]) > self.padding:
                    end -= 1
                batch, tokens = zip(*lines[i:end])
                yield key, batch, tokens
                i = end

    def step(self):
        m = self.m
        mu = torch.cat((m.lm_to_dit_proj(self.left), m.res_to_dit_proj(self.right)), dim=-1)
        feat = m.feat_decoder(mu=mu, patch_size=m.patch_size, cond=self.cond.transpose(1, 2).contiguous(),
                              n_timesteps=10, cfg_value=2.).transpose(1, 2)
        end = m.stop_head(m.stop_actn(m.stop_proj(self.left))).argmax(-1)
        embed = m.enc_to_lm_proj(m.feat_encoder(feat[:, None]))[:, 0]
        left = m.fsq_layer(m.base_lm.forward_step(embed, self.pos))
        right = m.residual_lm.forward_step(m.fusion_concat_proj(torch.cat((left, embed), -1)), self.pos)
        self.left.copy_(left)
        self.right.copy_(right)
        self.cond.copy_(feat)
        self.pos.add_(1)
        return end

    def prepare(self, left, right, cond, pos):
        # A graph reads the same addresses on every replay. Reset their contents
        # after warmup and before each group, keeping the newly filled KV prefix.
        if self.graph is None:
            self.left, self.right = left.contiguous().clone(), right.contiguous().clone()
            self.cond = cond.contiguous().clone()
            self.pos = torch.tensor([pos], device="cuda")
            for _ in range(3):
                self.step()
            self.graph = torch.cuda.CUDAGraph()
            with torch.cuda.graph(self.graph, stream=torch.cuda.current_stream()):
                self.end = self.step()
        self.left.copy_(left)
        self.right.copy_(right)
        self.cond.copy_(cond)
        self.pos.fill_(pos)

    def render(self, key, tokens):
        m, size = self.m, self.size
        count = len(tokens)
        _, feats, acoustic, n = self.prompts[key]
        tail = len(feats) - n
        width = max(map(len, tokens))
        pad = [width - len(t) for t in tokens]
        ids = torch.tensor([t + [0] * p for t, p in zip(tokens, pad)], device=m.device)
        words = m.base_lm.embed_tokens(ids)
        if m.config.lm_config.use_mup:
            words = words * m.config.lm_config.scale_emb
        seq = torch.stack([torch.cat((w[:1], self.silence[:p], acoustic[:n], w[1:width-p], acoustic[n:]))
                           for w, p in zip(words, pad)])
        if size > count:
            seq = torch.cat((seq, seq[:1].expand(size - count, -1, -1)))
            pad.extend([pad[0]] * (size - count))
        length = seq.shape[1]
        limit = 64  # the game's longest clip is seven seconds
        if length + limit > self.capacity:
            raise ValueError("Voice prompt too long for the batch cache. Split the line or use --serial.")
        positions = torch.arange(length, device=m.device)[None, :, None]
        mask = (positions > 0) & (positions <= n + torch.tensor(pad, device=m.device)[:, None, None])
        if tail:
            mask[:, -tail:] = True
        x, kv = m.base_lm(inputs_embeds=seq, is_causal=True)
        m.base_lm.kv_cache.fill_caches(kv)
        x = torch.where(mask, m.fsq_layer(x), x)
        r, kv = m.residual_lm(inputs_embeds=m.fusion_concat_proj(torch.cat((x, seq * mask), -1)), is_causal=True)
        m.residual_lm.kv_cache.fill_caches(kv)
        del kv
        prev = feats[-1] if tail else torch.zeros_like(feats[-1])
        self.prepare(x[:, -1], r[:, -1], prev[None].expand(size, -1, -1), length)

        ctx = min(3, tail)
        frames = [f[None].expand(count, -1, -1) for f in feats[len(feats) - ctx:]]
        stops = torch.zeros(count, device=m.device, dtype=torch.long)
        for step in range(1, limit + 1):
            self.graph.replay()
            frames.append(self.cond[:count].clone())
            if step >= 4:
                stops.masked_fill_((stops == 0) & (self.end[:count] == 1), step)
                if step % 4 == 0 and stops.all().item():
                    break
        # The causal audio decoder only needs the prefix up to each line's stop.
        last = [s or limit for s in stops.tolist()]
        lat = torch.stack(frames, 1).flatten(1, 2).transpose(1, 2).contiguous().float()
        samples = m.patch_size * m._decode_chunk_size
        audio = []
        for i in range(0, count, 3):
            ends = last[i:i + 3]
            y = m.audio_vae.decode(lat[i:i + 3, :, :(ctx + max(ends)) * m.patch_size]).squeeze(1).cpu().numpy()
            audio.extend(row[ctx * samples:(ctx + end) * samples].copy() for row, end in zip(y, ends))
        return audio
