"""Real leaves for the tree builder: cuts every leaf out of the CC0 photo sets (ambientCG LeafSet) as an outline with photo coordinates.
   venv python leaf_outlines.py <src> <out.json>.  Each leaf is turned so its stalk is at the origin and its tip at (0, 1)."""
import sys, json, numpy as np, cv2
SETS = {'oak': ('016', 'down'), 'maple': ('010', 'down'), 'dogwood': ('018', 'down'), 'heart': ('023', 'left'), 'beech': ('014', 'down'), 'round': ('024', 'down')}
src, out = sys.argv[1:3]; res = {}
for name, (n, stalk) in SETS.items():
    p = f'{src}/leaf/LeafSet{n}/LeafSet{n}_2K-JPG_'; a = cv2.imread(p + 'Opacity.jpg', 0); H, W = a.shape; m = (a > 128).astype(np.uint8); cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); L = []
    for c in cs:
        if cv2.contourArea(c) < W * H * .004: continue
        q = c[:, 0].astype(float); base = q[q[:, 1].argmax()] if stalk == 'down' else q[q[:, 0].argmin()]; far = q[np.hypot(*(q - base).T).argmax()]; d = far - base; l = np.hypot(*d); d /= l
        s = cv2.approxPolyDP(c, l * .010, True)[:, 0].astype(float); v = (s - base) / l; loc = np.stack([-(v[:, 0] * -d[1] + v[:, 1] * d[0]), v @ d], 1)  # x across, y along
        L.append({'p': loc.round(4).tolist(), 'uv': np.stack([s[:, 0] / W, 1 - s[:, 1] / H], 1).round(5).tolist(), 'b': [base[0] / W, 1 - base[1] / H], 't': [far[0] / W, 1 - far[1] / H], 'w': float(np.ptp(loc[:, 0]))})
    res[name] = {'img': p + 'Color.jpg', 'leaves': L}; print(name, len(L), [len(q['p']) for q in L], [round(q['w'], 2) for q in L])
json.dump(res, open(out, 'w'))
