"""Voices the booth: tools/commentary_lines.py -> js/data/voice-<pack>.js

    python tools/build_voices.py <cache folder>            voice what changed, write the packs
    python tools/build_voices.py <cache folder> phonemes   only print what the voices will say
    python tools/build_voices.py <cache folder> bare       packs without audio (for the node tests while writing)

Needs a Python with Kokoro (pip install kokoro soundfile scipy; stock voices, Apache 2.0) and ffmpeg on PATH. Finished clips stay in the cache folder.
"""
import base64, hashlib, json, os, re, subprocess, sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from commentary_lines import LINES, LOJKO

os.environ.setdefault("HF_HUB_OFFLINE", "1")
ROOT, SR, KBPS = Path(__file__).resolve().parent.parent, 24000, 40
# voice, speed, hushed speed, depth (voiced faster, then played slower by this factor: a little deeper, no artefacts)
CAST = {"A": ("bm_george", 1.10, 1.02, 1.0), "B": ("am_michael", 1.03, .97, 1.045)}
LUFS, HUSH = -18.0, -20.5
# light broadcast chain: rumble out, a touch of presence, gentle compression, the walls of a small booth
CHAIN = "highpass=f={hp},equalizer=f=220:t=q:w=1:g=-1.5,equalizer=f=3200:t=q:w=1:g=1.5,acompressor=threshold=-24dB:ratio=2.5:attack=6:release=140:makeup=1,aecho=1:1:7|13|21:0.055|0.04|0.028"


def parse():
    """-> {pack: [(pool, weight, [(who, hush, caption, spoken)])]}"""
    packs, pack, pool = {}, None, None
    for raw in LINES.splitlines():
        s = raw.strip()
        if not s or s[0] == "#": continue
        if s.startswith("== "): pack = packs.setdefault(s[3:], []); continue
        if s[0] == "[": pool = s[1:-1]; continue
        w = re.match(r"x([\d.]+) ", s); s = s[w.end():] if w else s; parts = []
        for p in s.split("|"):
            m = re.match(r"(~?)([AB]) (.+)$", p.strip()); assert m, raw
            text = m[3]; say = re.search(r"\s*\{(.+)\}", text); shown = text.replace(say[0], "") if say else text
            assert "!" not in shown, raw
            parts.append((m[2], bool(m[1]), shown, say[1] if say else shown))
        pack.append((pool, float(w[1]) if w else 1, parts))
    return packs


def spoken(who, text): return re.sub(r"\bLojko\b", f"[Lojko](/{LOJKO[who == 'B']}/)", text)


_pipes = {}
def pipe(who):
    from kokoro import KPipeline
    import torch
    k = CAST[who][0][0] # the first letter of a voice is its accent: b British, a American
    if k not in _pipes: _pipes[k] = KPipeline(lang_code=k, repo_id="hexgrad/Kokoro-82M", device="cuda" if torch.cuda.is_available() else "cpu")
    return _pipes[k]


def trim(x):
    e = np.sqrt(np.convolve(x ** 2, np.ones(240) / 240, "same")); on = np.flatnonzero(e > max(e.max() * .012, 1e-4)); a, b = max(0, on[0] - 480), min(len(x), on[-1] + 1900)
    x = x[a:b].copy(); x[:240] *= np.linspace(0, 1, 240); x[-1400:] *= np.linspace(1, 0, 1400) ** 1.5; return x


def breathe(x, amount=.22):
    """A hushed voice: noise shaped by the speech's own smoothed spectrum, mixed in under a slightly darker original."""
    from scipy.signal import stft, istft
    from scipy.ndimage import uniform_filter1d
    n = np.random.default_rng(7).standard_normal(len(x)); _, _, X = stft(x, SR, nperseg=512); _, _, N = stft(n, SR, nperseg=512)
    env = uniform_filter1d(np.abs(X), 9, axis=0); f = np.linspace(0, SR / 2, X.shape[0])[:, None]
    air = N / (np.abs(N).mean() + 1e-9) * env * np.clip((f - 700) / 1800, 0, 1); _, y = istft(X / (1 + (f / 6500) ** 2) ** .5 + amount * 2.2 * air, SR, nperseg=512); return y[:len(x)]


def lufs(x):
    """BS.1770 integrated loudness of a 24 kHz mono clip (short clips are padded to one block)"""
    from scipy.signal import lfilter, resample_poly
    y = resample_poly(x, 2, 1); y = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], y); y = lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], y)
    if len(y) < 19200: y = np.pad(y, (0, 19200 - len(y)))
    p = np.array([np.mean(y[i:i + 19200] ** 2) for i in range(0, len(y) - 19199, 4800)]); L = -.691 + 10 * np.log10(p + 1e-12); p = p[L > -70]
    g = -.691 + 10 * np.log10(p.mean()) - 10; return -.691 + 10 * np.log10(p[-.691 + 10 * np.log10(p) > g].mean())


def ff(x, af, *out, raw=True):
    r = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-af", af, *out, "-"], input=x.astype("<f4").tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(r, "<f4").astype(float) if raw else r


def voice(who, hush, say):
    name, speed, slow, deep = CAST[who]
    x = np.concatenate([a.cpu().numpy() for _, _, a in pipe(who)(spoken(who, say), voice=name, speed=(slow if hush else speed) * deep)]).astype(float)
    if deep != 1: from scipy.signal import resample; x = resample(x, int(len(x) * deep))
    x = trim(x); x = breathe(x) if hush else x; x = x / np.abs(x).max() * .7
    x = ff(x, CHAIN.format(hp=95 if who == "A" else 75), "-f", "f32le"); want = HUSH if hush else LUFS
    for _ in range(3): x = ff(x * 10 ** ((want - lufs(x)) / 20), "alimiter=limit=0.8:attack=2:release=60:level=0", "-f", "f32le")
    return x


def main():
    sys.stdout.reconfigure(encoding="utf8"); cache = Path(sys.argv[1]); cache.mkdir(parents=True, exist_ok=True); job = sys.argv[2] if len(sys.argv) > 2 else ""; packs = parse(); manifest = []
    recipe = [CHAIN, LUFS, HUSH, KBPS, 3]
    for n, (pack, units) in enumerate(packs.items()):
        clips, rows, secs = {}, [], 0
        for pool, w, parts in units:
            ids = []
            for who, hush, shown, say in parts:
                i = f"{chr(97 + n)}{len(clips)}"; ids.append(i)
                if job == "phonemes": print(who, shown, "->", " ".join(p for _, p, _ in pipe(who)(spoken(who, say), voice=CAST[who][0]))); clips[i] = 0; continue
                if job == "bare": clips[i] = [who, shown, round(.25 + len(say.split()) / 2.6, 2), ""]; continue
                key = hashlib.sha1(json.dumps([recipe, CAST[who], hush, spoken(who, say)]).encode()).hexdigest()[:16]; mp3, wav = cache / (key + ".mp3"), cache / (key + ".json")
                if not mp3.exists():
                    x = voice(who, hush, say); mp3.write_bytes(ff(x, "anull", "-c:a", "libmp3lame", "-b:a", f"{KBPS}k", "-f", "mp3", raw=False)); wav.write_text(json.dumps([len(x) / SR, lufs(x)]))
                d, l = json.loads(wav.read_text()); secs += d; clips[i] = [who, shown, round(d, 2), base64.b64encode(mp3.read_bytes()).decode()]; manifest.append(dict(id=i, pack=pack, pool=pool, who=who, hush=hush, text=shown, say=say, secs=round(d, 2), lufs=round(l, 2), mp3=mp3.name))
            rows.append([pool, w, *ids])
        if job == "phonemes": continue
        js = "/* Written by tools/build_voices.py. Voices: Kokoro TTS (Apache 2.0). */\n(window.VOICES = window.VOICES || {})." + pack + " = " + json.dumps({"clips": clips, "units": rows}, ensure_ascii=False, separators=(",", ":")) + ";\n"
        f = ROOT / "js" / "data" / f"voice-{pack}.js"; f.parent.mkdir(parents=True, exist_ok=True); f.write_text(js, encoding="utf8"); print(f"{pack}: {len(units)} units, {len(clips)} clips, {secs:.0f} s, {len(js.encode()) / 1e6:.2f} MB")
    if manifest: (cache / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=0), encoding="utf8")


main()
