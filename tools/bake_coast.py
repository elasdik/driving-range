"""Writes the cliff rock (Poly Haven CC0) to js/data/textures-course.js.

usage: python bake_coast.py <dir with polyhaven jpgs> js/data/textures-course.js
"""
import sys, io, json, base64
import numpy as np
from PIL import Image
PH, F = sys.argv[1:3]; s = open(F, encoding='utf8').read() if __import__('os').path.exists(F) else 'window.TEX_COURSE={}'; pre = s[:s.index('{')]; out = json.loads(s[s.index('{'):s.rindex('}') + 1])
def uri(im, fmt, q): b = io.BytesIO(); im.save(b, fmt, quality=q, **({'subsampling': 2} if fmt == 'JPEG' else {'method': 6})); return f'data:image/{fmt.lower()};base64,' + base64.b64encode(b.getvalue()).decode()
img = lambda a, m='RGB': Image.fromarray(np.clip(a, 0, 255).astype('uint8'), m)
# --- cliff rock, half the colour taken out
ph = lambda n, m: Image.open(f'{PH}/{n}_{m}.jpg').convert('RGB').resize((512, 512), Image.LANCZOS)
a = np.asarray(ph('rock_face_03', 'Diffuse'), float); g = a.mean(2, keepdims=True); a = g + (a - g) * .55; print('rock linear', ((a / 255) ** 2.2).mean().round(4)); out['rock'] = uri(img(a), 'JPEG', 74); out['rockN'] = uri(ph('rock_face_03', 'nor_gl'), 'JPEG', 72)
open(F, 'w', encoding='utf8').write(pre + json.dumps(out, separators=(',', ':')) + ';\n'); print({k: len(v) // 1024 for k, v in out.items()})
