"""Bakes Poly Haven CC0 "puresky" HDRIs into js/data/sky-<key>.js (a light one to start with) and sky-<key>-hd.js (loaded later).

usage: python bake_skies.py <dir with *_8k.hdr> <out dir> [key ...]
Upper hemisphere only. Value = x / (1 + x) with x = radiance * k, gamma 2.2 JPEG; decoded by the sky shader in js/world.js.
Get the files from https://api.polyhaven.com/files/<name> (hdri, 8k, hdr).
"""
import sys, io, json, base64
import numpy as np, cv2
from PIL import Image
PH, OUT, only = sys.argv[1], sys.argv[2], sys.argv[3:]; rng = np.random.default_rng(7)
SKIES = {  # key: file, colourfulness, contrast, widths and JPEG qualities of the light and the sharp version. Skies without hard cloud edges need fewer pixels
    'afternoon': ('kloofendal_48d_partly_cloudy_puresky', .86, 1, (4096, 80), (8192, 82)),
    'golden': ('wasteland_clouds_puresky', .86, 1, (4096, 84), (8192, 87)),
    'sunset': ('kloppenheim_06_puresky', .86, 1, (4096, 82), (8192, 85)),
    'clear': ('kloofendal_43d_clear_puresky', 1, 1, (4096, 84), (8192, 84)),
    'clearlow': ('syferfontein_6d_clear_puresky', .9, 1, (3072, 88), (6144, 88)),
    'overcast': ('kloofendal_overcast_puresky', .7, 1.4, (4096, 84), (8192, 86)),
    'storm': ('overcast_soil_puresky', .7, 1.1, (4096, 80), (8192, 84))}
for key, (f, sat, con, *sizes) in SKIES.items():
    if only and key not in only: continue
    a = cv2.imread(f'{PH}/{f}_8k.hdr', -1)[:, :, ::-1].astype(np.float32); H, W = a.shape[:2]; s = cv2.GaussianBlur(a.mean(2), (0, 0), 12)[:int(H * .52)]; y, x = np.unravel_index(s.argmax(), s.shape)
    up = a[:int(H * .5) + 64]; up = up * (up.mean(2, keepdims=True) / np.median(up.mean(2))) ** (con - 1); k = .55 / np.median(up[int(H * .25):int(H * .5)].mean(2)); t = np.clip(up * k, 0, 60); t = (t / (1 + t)) ** (1 / 2.2) * 255; g = t.mean(2, keepdims=True); t = g + (t - g) * sat
    hz = up[int(H * .485):int(H * .5)].reshape(-1, 3) * k; hz = hz.mean(0) if key in ("afternoon", "golden", "sunset") else np.median(hz, 0); meta = dict(rows=up.shape[0] / H, sunU=float(x / W), sunEl=float(90 - y / H * 180), horizon=[float(v) for v in hz])  # typical horizon colour, for haze and fog (the median keeps a low sun out of it)
    for tag, (w, q) in zip(('', '-hd'), sizes):
        im = cv2.resize(t, (w, round(up.shape[0] * w / W)), interpolation=cv2.INTER_AREA) if w < W else t; im = np.clip(im + rng.uniform(-.5, .5, im.shape), 0, 255).astype('uint8'); b = io.BytesIO(); Image.fromarray(im).save(b, 'JPEG', quality=q, subsampling=0)  # the half step of noise hides banding
        u = 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode(); open(f'{OUT}/sky-{key}{tag}.js', 'w').write(f'SKIES["{key}{tag}"]=' + json.dumps(dict(img=u, **meta), separators=(',', ':')) + ';\n'); print(key + tag, im.shape, len(u) // 1024, 'KB', [round(v, 2) for v in meta['horizon']], round(meta['sunEl'], 1))
