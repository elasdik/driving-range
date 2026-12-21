"""Voices the booth: tools/commentary_lines.py -> js/data/voice-<pack>.js

    python tools/build_voices.py <cache folder>            voice what changed, check every take, write the packs
    python tools/build_voices.py <cache folder> text       only print what the voices will read
    python tools/build_voices.py <cache folder> bare       packs without audio (for the node tests while writing)
    python tools/build_voices.py . guests                  refresh only the multiplayer index after changing @ marks

For recording, install voxcpm==2.0.3, soundfile, scipy, faster-whisper==1.2.1 and CUDA torch 2.11, with ffmpeg on PATH.
The default records batches on CUDA and checks them with Whisper. --batch-size adjusts GPU use.
Use --serial to run the stock generator with CPU checks on smaller cards. Playing the game needs none of these.
Each announcer has a synthetic reference under tools/voices. Most lines continue its performance.
If the metadata includes up_text, use the separate -up.wav as the continuation prompt instead.
Greenside whispers and the history at Gillespie use the plain reference and their own directions.

The raw folder keeps lossless takes. A transcription and pitch check flags likely mistakes for another take.
Mastering and MP3 encoding are cached separately. Review flagged clips in report.json before shipping.
To redo a take, remove its raw FLAC and matching JSON, then rebuild with the same cache folder.
"""
import argparse, base64, difflib, hashlib, json, os, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

# Avoid launching a full set of BLAS workers for every short clip.
for var in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ.setdefault(var, "1")
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from commentary_lines import LINES, SAY

ROOT = Path(__file__).resolve().parent.parent; VOICES = ROOT / "tools" / "voices"
MODEL, CAST = "openbmb/VoxCPM2", {"A": ("rupert", 1.0), "B": ("walt", 1.0)}   # reference clip, and tempo (1.08 = 8 % brisker at the same pitch)
STYLE = "an excited whisper, quiet but lively"   # lines marked ~, spoken from the plain reference (the model takes a style only that way)
# the big moments are called out: in these pools the first sentence of a line ends in an exclamation mark for the voice (the caption keeps its full stop)
BIG = re.compile(r"^(res\.(great|close|kick|answer|splash|fairway|green)\b|res\.\w+\.great|in\.|out\.(ace|albatross|eagle|birdie)|fireworks|streak\.|went\.|(\w+\.)?welcome)")
SR, KBPS, TRIES = 32000, 48, 4                    # what the game plays: mono MP3, which every browser decodes
LUFS, HUSH = -18.0, -20.5                         # loudness of a normal line and of a hushed one
# rumble out, a little chest, presence so words cut through course noise, air, then firm broadcast compression. No room echo: a close microphone.
CHAIN = ("afftdn=nf=-36:nr=15:gs=5,agate=threshold=0.012:range=0.15:ratio=1.7:attack=3:release=95,"
         "highpass=f=75,equalizer=f=170:t=q:w=0.9:g=1.5,equalizer=f=350:t=q:w=1.2:g=-1.5,equalizer=f=3400:t=q:w=1:g=2,highshelf=f=9000:g=1.5,"
         "acompressor=threshold=-22dB:ratio=3:attack=5:release=120:makeup=2,acompressor=threshold=-12dB:ratio=6:attack=1:release=60")
# Walt's clean studio reference needs much less processing. Keep quiet consonants
# and breath intact and allow a little more bandwidth for his punchlines.
WALT_CHAIN = ("highpass=f=75,equalizer=f=240:t=q:w=0.9:g=1,equalizer=f=600:t=q:w=1:g=-1.5,"
              "highshelf=f=4900:g=2.5,acompressor=threshold=-19dB:ratio=2.5:attack=9:release=90:makeup=1.75")


def voice_files(voice):
    base = VOICES / (voice + ".wav")
    meta = json.loads(base.with_suffix(".json").read_text(encoding="utf8"))
    if "up_text" in meta:
        return base, VOICES / (voice + "-up.wav"), meta["up_text"]
    return base, base, meta["text"]


def parse():
    """-> {pack: [(pool, weight, [(who, hush, caption, spoken)], guest_clip_count)]}"""
    packs, pack, pool = {}, None, None
    for raw in LINES.splitlines():
        s = raw.strip()
        if not s or s[0] == "#": continue
        if s.startswith("== "): pack = packs.setdefault(s[3:], []); continue
        if s[0] == "[": pool = s[1:-1]; continue
        w = re.match(r"x([\d.]+) ", s); s = s[w.end():] if w else s; parts = []
        guest_count = None
        for p in s.split("|"):
            p = p.strip()
            if p.startswith("@"):
                # Only an independently recorded greeting can stand without its reply.
                assert guest_count is None and (not parts or pool.endswith(".welcome")), raw
                guest_count = len(parts)
                p = p[1:]
            m = re.match(r"(~?)([AB]) (.+)$", p); assert m, raw
            text = m[3]; say = re.search(r"\s*\{(.+)\}", text); shown = text.replace(say[0], "") if say else text
            assert "!" not in shown, raw
            parts.append((m[2], bool(m[1]), shown, lift(pool, bool(m[1]), spoken(say[1] if say else shown))))
        pack.append((pool, float(w[1]) if w else 1, parts, len(parts) if guest_count is None else guest_count))
    return packs


def guest_index(packs):
    """First clip ID -> playable clip count. Never include range-only recordings."""
    counts = {}
    for n, (pack, units) in enumerate(packs.items()):
        offset = 0
        for _, _, parts, allowed in units:
            if allowed and pack != "range":
                counts[clip_id(n, offset)] = allowed
            offset += len(parts)
    return ("// Generated by tools/build_voices.py. Guest-safe clip counts by first clip ID.\n"
            "globalThis.GUEST_LINES = " + json.dumps(counts, separators=(",", ":")) + ";\n")


def clip_id(pack_number, offset):
    return f"{chr(97 + pack_number)}{offset}"


def spoken(text):
    for name, sound in SAY.items(): text = re.sub(rf"\b{name}\b", sound, text)
    return text


def lift(pool, hush, say):
    if pool == "gillespie.six": return "(respectful, thoughtful and sincere)" + say
    return re.sub(r"\.(?= |$)", "!", say, count=1) if BIG.match(pool) and not hush else say


def ff(x, sr, af, *out, raw=True, to=None):
    r = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-af", af, "-ar", str(to or sr), *out, "-"], input=np.asarray(x, "<f4").tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(r, "<f4").astype(float) if raw else r


def trim(x, sr):
    """cut the silence at both ends, keep a short tail, fade the edges"""
    w = max(1, sr // 100); e = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, "same")); on = np.flatnonzero(e > max(e.max() * .02, 1e-4))
    if not len(on): return x
    a, b = max(0, on[0] - sr // 50), min(len(x), on[-1] + sr // 8); x = x[a:b].copy(); i, o = sr // 100, sr // 16
    x[:i] *= np.linspace(0, 1, i); x[-o:] *= np.linspace(1, 0, o) ** 1.5; return x


def lufs(x, sr):
    """BS.1770 integrated loudness of a mono clip (short clips are padded to one block)"""
    from scipy.signal import lfilter, resample_poly
    y = resample_poly(x, 48000, sr) if sr != 48000 else np.asarray(x, float)
    y = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], y); y = lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], y)
    if len(y) < 19200: y = np.pad(y, (0, 19200 - len(y)))
    p = np.array([np.mean(y[i:i + 19200] ** 2) for i in range(0, len(y) - 19199, 4800)]); L = -.691 + 10 * np.log10(p + 1e-12); p = p[L > -70]
    if not len(p): return -70.0
    g = -.691 + 10 * np.log10(p.mean()) - 10; q = p[-.691 + 10 * np.log10(p) > g]; return float(-.691 + 10 * np.log10((q if len(q) else p).mean()))


def pitch(x, sr):
    """median pitch of the voice in Hz, 0 for a whisper (YIN on 50 ms frames)"""
    k = max(1, sr // 16000); x = np.asarray(x, float)[::k]; sr //= k; n = int(sr * .05); lo, hi = int(sr / 400), int(sr / 55); out = []
    for i in range(0, len(x) - 2 * n, n):
        w = x[i:i + 2 * n]
        if np.sqrt((w ** 2).mean()) < .015: continue
        # All squared differences in one correlation, avoiding ~290 Python loops per frame.
        power = np.r_[0., np.cumsum(w * w)]
        d = power[n] + power[n+1:n+hi+1] - power[1:hi+1] - 2 * np.correlate(w[:n+hi], w[:n], "valid")[1:]
        c = d * np.arange(1, hi + 1) / (np.cumsum(d) + 1e-9)
        t = next((t for t in range(lo, hi - 1) if c[t] < .15 and c[t] <= c[t + 1]), None)
        if t: out.append(sr / (t + 1))
    return round(float(np.median(out))) if len(out) > 3 else 0


def master(x, sr, hush, tempo=1.0, chain=CHAIN):
    """the model's take -> the finished clip at SR"""
    x = trim(np.asarray(x, float), sr); x = x / (np.abs(x).max() + 1e-9) * .7
    x = ff(x, sr, (f"atempo={tempo}," if tempo != 1 else "") + chain, "-f", "f32le", to=SR); want = HUSH if hush else LUFS
    for _ in range(3): x = ff(x * 10 ** ((want - lufs(x, SR)) / 20), SR, "alimiter=limit=0.8:attack=2:release=60:level=0", "-f", "f32le")
    return x


NUMBER = set("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand".split())
def plain(t):
    """a line as the listening model would write it: no case, no punctuation, any number (in words or digits) as #"""
    t = t.lower().replace("-", " ").replace("%", " percent").replace("renée", "renee")
    t = t.replace("bogie", "bogey").replace("reidsville", "reedsville").replace("granddad", "grandad")
    t = re.sub(r"\b(?:loico|loiko|loyco)\b", "loyko", t)
    ordinals = "first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth".split()
    t = re.sub(r"\b(\d+)(?:st|nd|rd|th)\b", lambda m: ordinals[int(m[1])-1] if 1 <= int(m[1]) <= len(ordinals) else m[0], t)
    t = " ".join("#" if w in NUMBER or w[0].isdigit() else w for w in re.sub(r"[^a-z0-9 ]", "", t).split())
    return re.sub(r"#(?:(?: and)? #)+", "#", t)


def name(who, hush, say): return hashlib.sha1(json.dumps([MODEL, REFS[who], STYLE if hush else "up", say]).encode()).hexdigest()[:16]


def quality(wave, sr, heard, job, typical):
    who, hush, say = job
    words = re.sub(r"^\([^)]+\)", "", say)
    n, secs = len(words.split()), len(wave) / sr
    hz = pitch(wave, sr)
    quiet = hush or say.startswith("(")
    ref = typical[who, quiet]
    own = not hz or not ref or .6 < hz / ref < (2 if quiet else 1.45)
    pace = .35 < secs < 7 and ((n < 3 and secs < 3.2) or .9 < n / secs < 5.5)
    # Whisper may correctly guess the last word even when its ending was cut off.
    tail = np.sqrt(np.mean(wave[-sr // 50:] ** 2))
    cut = heard.endswith(("...", "\u2026", "-")) or tail > .08 * np.max(np.abs(wave))
    score = difflib.SequenceMatcher(None, plain(heard), plain(words)).ratio()
    return score * (1 if pace and not cut else .5) * (1 if own else .6), heard, hz


def record(raw, jobs, size, serial, finished):
    """Yield only changed takes to the mastering pool as soon as they pass review."""
    import soundfile as sf
    import torch
    from voice_batch import Renderer, Transcriber
    refs = {w: voice_files(voice) for w, (voice, _) in CAST.items()}
    typical = {(w, quiet): pitch(*sf.read(base if quiet else up))
               for w, (base, up, _) in refs.items() for quiet in (True, False)}
    if serial:
        from voxcpm import VoxCPM
        model = VoxCPM.from_pretrained(MODEL, load_denoiser=False, optimize=False)
        ear = Transcriber("cpu")
        sr = model.tts_model.sample_rate

        def batches(todo):
            for job in todo:
                who, hush, say = job
                base, up, text = refs[who]
                prompt = {}
                if not hush and not say.startswith("("):
                    prompt = dict(prompt_wav_path=str(up), prompt_text=text)
                wave = model.generate(text=(f"({STYLE})" if hush else "") + say, reference_wav_path=str(base),
                                      cfg_value=2., inference_timesteps=10, **prompt)
                yield [job], [np.asarray(wave, dtype=np.float32)]
    else:
        renderer = Renderer(MODEL, refs, STYLE, min(size, len(jobs)))
        sr = renderer.sr
        ear = Transcriber("cuda")

        def batches(todo):
            for key, group, tokens in renderer.groups(todo):
                yield group, renderer.render(key, tokens)

    best = {}
    todo = list(jobs)
    for attempt in range(TRIES):
        if not todo:
            break
        retry, checked = [], 0
        for group, waves in batches(todo):
            for job, wave, heard in zip(group, waves, ear.listen(waves, sr), strict=True):
                rating = quality(wave, sr, heard, job, typical)
                if job not in best or rating[0] > best[job][0][0]:
                    best[job] = rating, wave
                if rating[0] < .85 and attempt + 1 < TRIES:
                    retry.append(job)
                    continue
                (score, transcript, hz), take = best.pop(job)
                path = raw / (jobs[job] + ".flac")
                sf.write(path, take, sr)
                path.with_suffix(".json").write_text(json.dumps([round(score, 4), transcript, hz]))
                if score < .85:
                    print(f"CHECK {job[2]} -> {transcript} ({hz} Hz)")
                finished(job)
            checked += len(group)
            print(f"Pass {attempt+1}: {checked}/{len(todo)} checked, {len(retry)} queued for another take", flush=True)
        todo = retry


def recipe(who, hush):
    chain, rate = (WALT_CHAIN, 64) if who == "B" else (CHAIN, KBPS)
    return [chain, LUFS, HUSH, rate, SR, CAST[who][1], hush]


def encode(cache, x, sr, who, hush):
    """Cache by actual take, so a replacement recording always reaches the game."""
    tempo = CAST[who][1]
    params = recipe(who, hush)
    settings = json.dumps([*params[:5], sr, *params[5:]]).encode()
    key = hashlib.sha1(settings + np.asarray(x, "<f4").tobytes()).hexdigest()[:16]
    mp3, note = cache / (key + ".mp3"), cache / (key + ".json")
    if not (mp3.exists() and note.exists()):
        y = master(x, sr, hush, tempo, params[0])
        mp3.write_bytes(ff(y, SR, "anull", "-c:a", "libmp3lame", "-b:a", f"{params[3]}k", "-f", "mp3", raw=False))
        note.write_text(json.dumps([len(y) / SR, lufs(y, SR)]))
    d, loudness = json.loads(note.read_text())
    return mp3, d, loudness


def prepare(cache, packs, opts):
    """Use filesystem stamps to skip decoding unchanged FLACs. Replacements still
    go through the content hash in encode, so a new take invalidates its MP3."""
    raw = cache / "raw"
    raw.mkdir(parents=True, exist_ok=True)
    jobs = {(w, h, say): name(w, h, say) for units in packs.values() for _, _, parts, _ in units for w, h, _, say in parts}
    index = cache / "index.json"
    previous = json.loads(index.read_text()) if index.exists() else {}
    def stamps(path):
        return {e.name: [e.stat().st_mtime_ns, e.stat().st_size] for e in os.scandir(path) if e.is_file()}
    src, dst = stamps(raw), stamps(cache)
    complete, pending, missing = {}, {}, {}

    def finish(job):
        import soundfile as sf
        who, hush, _ = job
        uid = jobs[job]
        path = raw / (uid + ".flac")
        info = path.with_suffix(".json")
        x, sr = sf.read(path)
        mp3, secs, loudness = encode(cache, x, sr, who, hush)
        def stamp(f):
            s = f.stat()
            return [s.st_mtime_ns, s.st_size]
        return dict(recipe=recipe(who, hush), source=stamp(path), note=stamp(info), mp3=mp3.name,
                    audio=stamp(mp3), quality=json.loads(info.read_text()), secs=secs, lufs=loudness)

    with ThreadPoolExecutor(max_workers=4) as pool:
        def enqueue(job):
            pending[jobs[job]] = pool.submit(finish, job)
        for job, uid in jobs.items():
            note, source = src.get(uid + ".json"), src.get(uid + ".flac")
            old = previous.get(uid)
            if not note or not source:
                missing[job] = uid
            elif (old and source == old["source"] and note == old["note"] and recipe(*job[:2]) == old["recipe"]
                  and dst.get(old["mp3"]) == old["audio"]):
                complete[uid] = old
            else:
                enqueue(job)
        print(f"{len(complete)} ready, {len(pending)} to check for mastering, {len(missing)} to record", flush=True)
        if missing:
            import torch
            if opts.serial or not torch.cuda.is_available():
                record(raw, missing, opts.batch_size, True, enqueue)
            else:
                with torch.inference_mode(), torch.cuda.stream(torch.cuda.Stream()):
                    record(raw, missing, opts.batch_size, False, enqueue)
        for uid, task in pending.items():
            complete[uid] = task.result()
    if pending:
        tmp = index.with_suffix(".tmp")
        tmp.write_text(json.dumps({**previous, **complete}))
        tmp.replace(index)
    return {job: complete[uid] for job, uid in jobs.items()}


def main():
    global REFS
    start = time.perf_counter()
    sys.stdout.reconfigure(encoding="utf8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("cache", type=Path)
    parser.add_argument("mode", nargs="?", default="build", choices=("build", "text", "bare", "guests"))
    parser.add_argument("--batch-size", type=int, default=12)
    parser.add_argument("--serial", action="store_true")
    opts = parser.parse_args()
    if opts.batch_size < 1:
        parser.error("batch size must be positive")
    cache, job, packs, manifest = opts.cache, opts.mode, parse(), []
    if job == "guests":
        (ROOT / "js/data/guest-lines.js").write_text(guest_index(packs), encoding="utf8")
        return
    if job == "build":
        REFS = {}
        for who, (voice, _) in CAST.items():
            base, up, _ = voice_files(voice)
            REFS[who] = hashlib.sha1(base.read_bytes() + up.read_bytes()).hexdigest()[:12]
        ready = prepare(cache, packs, opts)
    for n, (pack, units) in enumerate(packs.items()):
        clips, rows, secs = {}, [], 0
        for pool, w, parts, _ in units:
            ids = []
            for who, hush, shown, say in parts:
                i = clip_id(n, len(clips)); ids.append(i)
                if job == "text": print(who, "~" if hush else " ", say); clips[i] = 0; continue
                if job == "bare": clips[i] = [who, shown, round(.3 + len(say.split()) / 2.8, 2), ""]; continue
                data = ready[who, hush, say]
                ok, heard, hz = data["quality"]
                mp3, d, l = cache / data["mp3"], data["secs"], data["lufs"]
                secs += d; clips[i] = [who, shown, round(d, 2), base64.b64encode(mp3.read_bytes()).decode()]
                manifest.append(dict(id=i, pack=pack, pool=pool, who=who, hush=hush, text=shown, say=say, secs=round(d, 2), lufs=round(l, 2), heard_ok=ok, heard=heard, pitch=hz, mp3=mp3.name))
            rows.append([pool, w, *ids])
        if job == "text": continue
        js = "/* Written by tools/build_voices.py. Voices: VoxCPM2 (Apache 2.0), designed from written descriptions. */\n(window.VOICES = window.VOICES || {})." + pack + " = " + json.dumps({"clips": clips, "units": rows}, ensure_ascii=False, separators=(",", ":")) + ";\n"
        f = ROOT / "js" / "data" / f"voice-{pack}.js"; f.parent.mkdir(parents=True, exist_ok=True)
        if not f.exists() or f.read_text(encoding="utf8") != js:
            tmp = f.with_suffix(".tmp")
            tmp.write_text(js, encoding="utf8")
            tmp.replace(f)
        print(f"{pack}: {len(units)} units, {len(clips)} clips, {secs:.0f} s, {len(js.encode()) / 1e6:.2f} MB")
    if job != "text":
        (ROOT / "js/data/guest-lines.js").write_text(guest_index(packs), encoding="utf8")
    if manifest:
        (cache / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=0), encoding="utf8")
        bad = [m for m in manifest if m["heard_ok"] < .85 or m["secs"] > 6.8]; (cache / "report.json").write_text(json.dumps(bad, ensure_ascii=False, indent=1), encoding="utf8"); print(f"{len(manifest)} clips, {len(bad)} to check by ear (report.json), {time.perf_counter()-start:.1f}s")


if __name__ == "__main__": main()
