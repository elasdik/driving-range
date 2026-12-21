# Second half of build_character.py (shares its namespace): assemble parts, textures, export.
joints = {b: (jp(b + '____head'), jp(b + '____tail')) for b in KEEP}
armW = W[:, [BI[b] for b in order if b.startswith(('upperarm', 'lowerarm', 'wrist', 'finger'))]].sum(1)
armBones = [BI[b] for b in order if b.startswith(('upperarm', 'lowerarm', 'wrist', 'finger'))]
legBones = {s: [BI[b] for b in order if b.startswith(('upperleg', 'lowerleg')) and b.endswith(s)] for s in 'LR'}

def arm_t(p):
    out = np.zeros(len(p))
    for s, side in (('L', 1), ('R', -1)):
        a, b = joints[f'upperarm01.{s}'][0], joints[f'lowerarm01.{s}'][0]; u = b - a
        m = p[:, 0] * side > 0; out[m] = ((p[m] - a) @ u) / (u @ u)
    return out

SLEEVE, HEM = 0.85, joints['lowerleg01.L'][0][1] + 0.38
suit = clo('clothes', 'male_casualsuit01')
uvc = suit['uv'][suit['ft']].mean(1)
# UV islands: trousers sit in the middle column, the built-in shoes top left / top right.
isl = components({'v': suit['uv'], 'f': suit['ft']})[suit['ft'][:, 0]]
kind = np.empty(len(isl), object)
for i in np.unique(isl):
    c = suit['uv'][suit['ft'][isl == i]].reshape(-1, 2).mean(0); top = 1 - c[1]; n = (isl == i).sum()
    kind[isl == i] = 'pants' if .36 < c[0] < .72 else 'shoe' if top < .30 and not (c[0] > .7 and top > .19) else 'shirt'
shirt = sub(suit, kind == 'shirt'); pants = sub(suit, kind == 'pants')
isArm = (suit['w'][:, armBones].sum(1) > .5)
shirt = clip(shirt, lambda p: np.where(isArm, (SLEEVE - arm_t(p)) * 3, 5.0))
pants = clip(pants, lambda p: p[:, 1] - HEM)

def flare(m, a, b, amount, sel, start):
    u = b - a; t = np.clip(((m['v'] - a) @ u) / (u @ u), 0, 1); k = np.clip((t - start) / (1 - start), 0, 1) ** 1.3 * amount * sel
    ax = a + t[:, None] * u; m['v'] += (m['v'] - ax) * k[:, None]
for s, side in (('L', 1), ('R', -1)):
    sel = (m_ := shirt['w'][:, armBones].sum(1)) * (shirt['v'][:, 0] * side > 0)
    flare(shirt, joints[f'upperarm01.{s}'][0], joints[f'lowerarm01.{s}'][0], .12, sel, .28)
    flare(pants, joints[f'upperleg01.{s}'][0], joints[f'lowerleg01.{s}'][0], .22, pants['w'][:, legBones[s]].sum(1), .1)
def relax(m, it, key, mask=None, amt=.6):
    """Laplacian smoothing of weights or positions, so folds follow the body instead of poking through it"""
    e = np.unique(np.sort(np.vstack([m['f'][:, [0, 1]], m['f'][:, [1, 2]], m['f'][:, [2, 0]]]), 1), axis=0); x = np.asarray(m[key], float).copy(); deg = np.bincount(e.ravel(), minlength=len(x))[:, None]; used = deg[:, 0] > 0
    for _ in range(it):
        s_ = np.zeros_like(x); np.add.at(s_, e[:, 0], x[e[:, 1]]); np.add.at(s_, e[:, 1], x[e[:, 0]]); t = s_ / np.maximum(deg, 1); k_ = amt * used[:, None] * (1 if mask is None else mask[:, None]); x = x * (1 - k_) + t * k_
    m[key] = x
relax(shirt, 14, 'w'); relax(pants, 6, 'w')
pit = np.zeros(len(shirt['v']))
for s in 'LR':
    c_ = joints[f'upperarm01.{s}'][0] + np.array([0, -1.0, .1]); pit = np.maximum(pit, np.clip(1.25 - np.linalg.norm(shirt['v'] - c_, axis=1) / 1.1, 0, 1))
relax(shirt, 10, 'v', pit)
# relaxed fit: ease shirt and waistband off the body a touch
for m, d in ((shirt, .045), (pants, .03)):
    n = np.zeros_like(m['v']); fn = np.cross(m['v'][m['f'][:, 1]] - m['v'][m['f'][:, 0]], m['v'][m['f'][:, 2]] - m['v'][m['f'][:, 0]])
    for c in range(3): np.add.at(n, m['f'][:, c], fn)
    m['v'] += n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9) * d

def hem(m, width=.16, inset=.05, roll=.02):
    """Turn every open hem made by clip() under, so the cloth has a rounded, visible thickness: the outer surface rolls
    over the edge (rim -> curl, sharing the rim vertices so the shading stays smooth) and comes back up inside as a lip."""
    cnt = defaultdict(int); info = {}
    for f, t in zip(m['f'], m['ft']):
        for i in range(3):
            a, b = f[i], f[(i + 1) % 3]; cnt[(min(a, b), max(a, b))] += 1; info[(min(a, b), max(a, b))] = (a, b, t[i], t[(i + 1) % 3])
    n0 = m['n0']; rim = [info[k] for k, c in cnt.items() if c == 1 and k[0] >= n0 and k[1] >= n0]
    if not rim: return
    v, w, s, bl = (list(m[k]) for k in ('v', 'w', 'smile', 'blink')); F, T = m['f'].tolist(), m['ft'].tolist(); mid, lip = {}, {}
    pts = sorted({q for r in rim for q in r[:2]}); sides = {q: (m['v'][q][0] > 0) for q in pts}
    cen = {sd: np.mean([m['v'][q] for q in pts if sides[q] == sd], 0) for sd in set(sides.values())}
    up = {sd: m['up'](cen[sd]) for sd in cen}
    for q in pts:
        u_ = up[sides[q]]; r = cen[sides[q]] - m['v'][q]; r -= (r @ u_) * u_; r /= np.linalg.norm(r)
        for d_, p_ in ((mid, m['v'][q] + r * inset * .5 - u_ * roll), (lip, m['v'][q] + r * inset + u_ * width)):
            d_[q] = len(v); v.append(p_); w.append(w[q]); s.append(s[q]); bl.append(bl[q])
    for a, b, ta, tb in rim: F += [[b, a, mid[a]], [b, mid[a], mid[b]], [mid[b], mid[a], lip[a]], [mid[b], lip[a], lip[b]]]; T += [[tb, ta, ta], [tb, ta, tb], [tb, ta, ta], [tb, ta, tb]]
    m.update(v=np.array(v), w=np.array(w), smile=np.array(s), blink=np.array(bl), f=np.array(F), ft=np.array(T))
def armup(c):
    s = 'L' if c[0] > 0 else 'R'; u = joints[f'upperarm01.{s}'][0] - joints[f'lowerarm01.{s}'][0]; return u / np.linalg.norm(u)
shirt.update(n0=len(suit['v']), up=armup); hem(shirt)
pants.update(n0=len(suit['v']), up=lambda c: np.array([0, 1., 0])); hem(pants)

shoes = clo('clothes', 'shoes05'); ankle = joints['foot.L'][0][1]
shoes = clip(shoes, lambda p: ankle + .95 - p[:, 1])

# body: drop what the clothes hide
isb = bg == 'body'; hide = np.zeros(len(base), bool); hide[suit['dele']] = True
leg = W[:, legBones['L'] + legBones['R']].sum(1) + W[:, [BI[f'{b}.{s}'] for b in ('foot', 'toe1-1') for s in 'LR']].sum(1)
hide &= ~((armW > .5) & (arm_t(base) > SLEEVE - .20)); hide &= ~((leg > .5) & (base[:, 1] < HEM + .9))
hide[shoes['dele']] |= base[shoes['dele'], 1] < ankle + .55
body = dict(v=base, uv=buv, w=W, smile=smile, blink=blink, f=bf, ft=bft)
handL = [BI['wrist.L']] + [BI[f'finger{i}-{j}.L'] for i in range(1, 6) for j in range(1, 4)]
wr = joints['wrist.L'][0]; fa = wr - joints['lowerarm01.L'][0]; fa /= np.linalg.norm(fa); left = W[:, armBones].sum(1) * (base[:, 0] > 0) > .5
past = np.where(left, (base - wr) @ fa + .12, -1.0)              # distance beyond the glove cuff
bodyF = isb & ~hide[bf].all(1); faceF = np.zeros(len(bf), bool); faceF[HEAD['tri']] = True; skin = sub(body, bodyF & ~faceF & ~(past[bf] > .25).all(1))
k_ = bodyF[HEAD['tri']]; face = {**body, 'uv': HEAD['uv'].astype(float), 'f': bf[HEAD['tri'][k_]], 'ft': HEAD['ft'][k_]}   # head and neck, with the photo skin in its own layout
bare = sub(body, bodyF & (past[bf] > .25).all(1))
gn = np.zeros_like(base); fn = np.cross(base[bf[:, 1]] - base[bf[:, 0]], base[bf[:, 2]] - base[bf[:, 0]])
for c in range(3): np.add.at(gn, bf[:, c], fn * isb[:, None])
for m_ in (skin, face, bare): m_['n'] = gn / np.maximum(np.linalg.norm(gn, axis=1, keepdims=True), 1e-9)   # shaded as one surface across the seams
glove = sub({**body, 'v': base + gn / np.maximum(np.linalg.norm(gn, axis=1, keepdims=True), 1e-9) * .03, 'dele': None}, bodyF & (past[bf] > -.9).all(1))
glove = clip(glove, lambda p: past); glove.update(n0=len(base), up=lambda c: fa); hem(glove, .12, .03)

parts = {'face': face, 'skin': skin, 'glove': glove, 'shirt': shirt, 'shorts': pants, 'shoes': shoes, 'eyes': clo('eyes', 'high-poly'), 'lashes': clo('eyelashes', 'eyelashes01'), 'teeth': clo('teeth', 'teeth_base')}
th = parts['teeth']; tz = th['v'][th['f']][:, :, 2].mean(1); parts['teeth'] = sub(th, tz > tz.max() - .26)   # molars sit deep in the closed mouth: keep the front teeth the smile shows
likeness.teeth(parts, base, smile)
parts['bare'] = bare

# ---------------------------------------------------------------- textures
def T(*p): return Image.open(os.path.join(SYS, *p))
from scipy.ndimage import gaussian_filter
def uri(im, q=82, fmt='WEBP', size=None):
    """WebP (about a third of the JPEG bytes at the same quality); sharp_yuv keeps colour edges and normal maps crisp."""
    if size and im.size[0] != size: im = im.resize((size, size), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, fmt, **({'quality': q, 'method': 6, 'use_sharp_yuv': True} if fmt == 'WEBP' else {'quality': q})); return f'data:image/{fmt.lower()};base64,' + base64.b64encode(b.getvalue()).decode()
F = lambda im: np.asarray(im.convert('RGB'), float) / 255
I = lambda a, m='RGB': Image.fromarray((np.clip(a, 0, 1) * 255).round().astype('uint8'), m)
lum = lambda a: a @ [.3, .59, .11]
tex = {}
a = F(T('skins', 'old_caucasian_male', 'old_lightskinned_male_diffuse.png')) * .85 + F(T('skins', 'middleage_caucasian_male', 'middleage_lightskinned_male_diffuse.png')) * .15
H = a.shape[0]; yy, xx = np.mgrid[0:H, 0:H] / H
# scalp stubble -> pale scalp, so white hair sits on skin rather than dark roots
L = lum(a); low = np.asarray(I(L, 'L').filter(ImageFilter.GaussianBlur(26)), float) / 255
scalp = np.clip((xx - .72) * 8, 0, 1) * np.clip((.66 - low) * 7, 0, 1) * ((yy > .18) & (yy < .84) & (xx < .93))
scalp = np.asarray(I(scalp, 'L').filter(ImageFilter.GaussianBlur(8)), float)[..., None] / 255
a = a * (1 - scalp) + (np.array([.93, .87, .82]) * (1 + .10 * (L - low))[..., None]) * scalp
lf = gaussian_filter(L, 40); a = a * np.clip(np.median(lf[low > .3]) / np.maximum(lf, .2), .8, 1.35)[..., None] ** .5   # even out the painted shadows round the mouth and eyes
arm_ = np.zeros((H, H), bool); q_ = buv[bft[isb & (armW[bf].min(1) > .5)]].mean(1); arm_[np.clip(((1 - q_[:, 1]) * H).astype(int), 0, H - 1), np.clip((q_[:, 0] * H).astype(int), 0, H - 1)] = True
a = np.clip(a, 0, 1) ** 1.12; a *= np.array(likeness.TONE) / 255 / np.median(a[arm_], 0)          # arms and legs in the colour of his face
skinA = a; from PIL import ImageDraw as _D
im_ = Image.new('L', (H, H), 0); cm = base[bf].mean(1); lip = base[likeness.UPPER]                # the inside of the mouth is dark
for t_ in buv[bft[isb & (np.abs(cm[:, 0]) < .6) & (np.abs(cm[:, 1] - lip[1]) < .9) & (cm[:, 2] > 0) & ~faceF]]: _D.Draw(im_).polygon([(float(u_ * H), float((1 - v_) * H)) for u_, v_ in t_], fill=255)
ch_ = Image.new('L', (H, H), 0); tor = isb & ~faceF & (np.abs(cm[:, 0]) < 1.3) & (cm[:, 1] > 5) & (cm[:, 1] < 8.6) & (armW[bf].max(1) < .5)      # the chest in the open collar carries on from the neck
for t_ in buv[bft[tor]]: _D.Draw(ch_).polygon([(float(u_ * H), float((1 - v_) * H)) for u_, v_ in t_], fill=255)
ch_ = gaussian_filter(np.asarray(ch_.filter(ImageFilter.MaxFilter(9)), float), 2)[..., None] / 255; sk_ = F(Image.open(os.path.join(HERE, 'matt_skin.webp'))); n_ = sk_.shape[0]; low_ = np.dstack([gaussian_filter(a[..., c], 40) for c in range(3)])
a = a * (1 - ch_) + np.clip(a / np.maximum(low_, .05), .8, 1.2) * np.median(sk_[int(n_ * .84):int(n_ * .88), int(n_ * .4):int(n_ * .6)].reshape(-1, 3), 0) * ch_
mo = gaussian_filter(np.asarray(im_, float), 2)[..., None] / 255; a = a * (1 - mo) + np.array([.30, .10, .09]) * mo; tex['skin'] = uri(I(a), 86, size=1024)
for n_, p_ in (('face', 'matt_skin'), ('faceS', 'matt_skin_smile'), ('faceN', 'matt_relief'), ('faceSN', 'matt_relief_smile')): tex[n_] = 'data:image/webp;base64,' + base64.b64encode(open(os.path.join(HERE, p_ + '.webp'), 'rb').read()).decode()   # his own skin and its creases, relaxed and smiling
d = np.clip((L - np.asarray(I(L, 'L').filter(ImageFilter.GaussianBlur(5)), float) / 255) * 3.2 + .5, 0, 1)
gy, gx = np.gradient(np.asarray(I(d, 'L').filter(ImageFilter.GaussianBlur(1.0)), float) / 255); n = np.dstack([-gx * 5, gy * 5, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
skinNA = n; tex['skinN'] = uri(I(n * .5 + .5), 86, size=1024)
S = ('clothes', 'male_casualsuit01', 'male_casualsuit01_')
clothN = T(S[0], S[1], S[2] + 'normal.png').convert('RGB'); tex['clothN'] = uri(clothN, 84, size=1024)
ao = np.asarray(T(S[0], S[1], S[2] + 'ao.png').convert('L'), float) / 255; df = F(T(S[0], S[1], S[2] + 'diffuse.png')); dl = lum(df)
blur = np.asarray(I(dl, 'L').filter(ImageFilter.GaussianBlur(40)), float) / 255
rng = np.random.default_rng(4); weave = rng.normal(0, .012, ao.shape)
sh = (.93 + (dl - blur) * .5 + weave) * (.55 + .45 * ao); img = I(np.dstack([sh * .995, sh, sh * 1.0]))

# small stitched monogram on the left chest: find the uv frame around that spot on the shirt
from PIL import ImageDraw, ImageFont
tgt = np.array([.89, joints['spine01'][0][1] + .76]); P3 = shirt['v'][shirt['f']]; c3 = P3.mean(1); front = c3[:, 2] > .4
k = np.where(front)[0][np.argmin(np.linalg.norm(c3[front][:, :2] - tgt, axis=1))]
p, q = P3[k], shirt['uv'][shirt['ft'][k]]; M = np.linalg.solve(np.c_[p[:, :2], np.ones(3)], q)   # (x,y)->(u,v)
mono = Image.new('L', (400, 400), 0)
stitching = ImageDraw.Draw(mono)
for label, y, pts in [('S',120,117), ('I',191,142), ('1930',306,62)]:
    stitching.text((200,y),label,fill=255,anchor='mm',font=ImageFont.truetype('C:/Windows/Fonts/georgiab.ttf',pts))
stitching.line([170,203,230,203],fill=255,width=9)
N = img.size[0]; J = M[:2].T * N; J[1] *= -1; cu = np.array([tgt[0], tgt[1], 1]) @ M; cx, cy = cu[0] * N, (1 - cu[1]) * N
size = .46; gyv, gxv = np.mgrid[0:N, 0:N]; loc = np.linalg.inv(J) @ np.stack([(gxv - cx).ravel(), (gyv - cy).ravel()])
mx, my = (loc[0] / size + .5) * 400, (.5 - loc[1] / size) * 400; ok = (mx >= 0) & (mx < 399) & (my >= 0) & (my < 399)
mk = np.zeros(N * N); mk[ok] = np.asarray(mono)[my[ok].astype(int), mx[ok].astype(int)] / 255; mk = np.asarray(I(mk.reshape(N, N), 'L').filter(ImageFilter.GaussianBlur(.6)), float)[..., None] / 255
near = Image.new('L', (N, N), 0); dn = ImageDraw.Draw(near)                       # keep the stitching off other uv islands
for t_ in shirt['uv'][shirt['ft'][(np.linalg.norm(c3[:, :2] - tgt, axis=1) < .40) & front]]: dn.polygon([(float(u_ * N), float((1 - v_) * N)) for u_, v_ in t_], fill=255)
mk = mk * (np.asarray(near)[..., None] > 0); img = I(F(img) * (1 - mk * .9) + np.array([.13, .25, .33]) * mk * .9)
tex['shirt'] = uri(img, 84)
sh = (1 + (dl - blur) * .35 + weave * 3) * (.5 + .5 * ao); tex['shorts'] = uri(I(np.dstack([sh * .062, sh * .098, sh * .165])).resize((1024, 1024), Image.LANCZOS), 82)
s = F(T('clothes', 'shoes05', 'shoes05_diffuse.png').resize((1024, 1024), Image.LANCZOS)); l = lum(s)[..., None]; tex['shoes'] = uri(I(np.clip(l * 1.25 + .06, 0, .95) * np.array([1, .995, .98])), 82)
exec(open(os.path.join(HERE, 'hair.py'), encoding='utf8').read()); parts['hair'] = hairMesh
e = T('eyes', 'materials', 'brown_eye.png').convert('RGBA').resize((512, 512), Image.LANCZOS); q = np.asarray(e, float); iris = np.clip((q[..., 0] - q[..., 2]) / 60, 0, 1)[..., None]; v_ = q[..., :3].max(2, keepdims=True); q[..., :3] = q[..., :3] * (1 - iris) + iris * v_ * np.array([.92, .60, .39]); e = Image.fromarray(q.astype('uint8'), 'RGBA'); tex['eyes'] = uri(e, 92, 'WEBP')   # alpha hides the cornea shell
def tint(path, col, sz=512):
    b = np.asarray(T(*path).convert('RGBA').resize((sz, sz), Image.LANCZOS), float) / 255; return uri(Image.fromarray((np.dstack([np.full((sz, sz), c) for c in col] + [b[..., 3]]) * 255).astype('uint8'), 'RGBA'), 88, 'WEBP')
tex['lashes'] = tint(('eyelashes', 'eyelashes01', 'eyelashes01.png'), (.31, .23, .2), 256)
tex['teeth'] = uri(I(F(T('teeth', 'teeth_base', 'teeth.png').resize((256, 256))) * np.array([.98, .925, .82])), 82)
# golf glove: off-white leather in the hand's own uv island (body uvs), stitched along the island edges (the sides of the
# fingers, as on a real glove); mapped through a texture transform so only the hand area is stored
from scipy.ndimage import gaussian_filter
GT = glove["uv"][glove["ft"]]; hand = GT[:, :, 1].max(1) < .3; GB = np.r_[GT[hand].reshape(-1, 2).min(0) - .004, GT[hand].reshape(-1, 2).max(0) + .004]
GW = 512; GH = int(GW * (GB[3] - GB[1]) / (GB[2] - GB[0])); gx = lambda q: [(float((u_ - GB[0]) / (GB[2] - GB[0]) * GW), float((GB[3] - v_) / (GB[3] - GB[1]) * GH)) for u_, v_ in q]
ge = defaultdict(int)
for t_ in glove['ft'][hand]:
    for k_ in range(3): ge[tuple(sorted((t_[k_], t_[(k_ + 1) % 3])))] += 1
gim2 = Image.new('L', (GW, GH), 0); sd = ImageDraw.Draw(gim2)
for (a_, b_), c_ in ge.items():
    if c_ == 1: sd.line(gx(glove['uv'][[a_, b_]]), fill=255, width=2)
seam = np.asarray(gim2.filter(ImageFilter.GaussianBlur(1.2)), float) / 255
yy_, xx_ = np.mgrid[0:GH, 0:GW]; stitch = np.sin((xx_ + yy_) * 1.3) > -.2                 # dashed stitching
gr2 = gaussian_filter(np.random.default_rng(5).normal(0, 1, (GH, GW)), .9)
lv = (.90 + .025 * gr2) * (1 - .22 * seam * stitch) * (1 - .10 * seam)
tex['glove'] = uri(I(np.dstack([lv * .985, lv * .975, lv * .94])), 84)

# ---------------------------------------------------------------- export (metres, feet on y=0)
HEIGHT = 1.86; top = base[:13380, 1].max(); bot = shoes['v'][:, 1].min(); SC = HEIGHT / (top - bot)
b64 = lambda a, t: base64.b64encode(np.ascontiguousarray(a, t).tobytes()).decode()
geo = {}
def q16(a, m_=0): m_ = m_ or float(np.abs(a).max()) or 1.0; return [m_, b64(np.round(a / m_ * 32767), '<i2')]            # 16-bit, scaled
def q255(w):
    """Skin weights to bytes that sum to exactly 255 (largest remainder). Plain rounding leaves sums of 253-257, and the
    shader does not renormalise, so those vertices were scaled towards the feet by up to 1 cm: the saw-toothed hems."""
    x = w * 255; q = np.floor(x); r = (255 - q.sum(1)).astype(int); o = np.argsort(-(x - q), 1)
    for k in range(4): q[np.arange(len(q)), o[:, k]] += (r > k)
    return q
def hwm(f):
    """Index buffer as 'high-water mark' codes: 0 = the next new vertex, k = k below it. flat() numbers vertices in
    order of first use, so most codes are tiny and gzip shrinks them 6x better than raw indices."""
    out = np.empty(len(f), np.uint16); m_ = 0
    for k, x in enumerate(f.tolist()):
        out[k] = m_ - x; m_ += x == m_
    assert (out <= 65535).all(); return out
SEAM = {'face', 'skin', 'bare'}; PM, SM = 2.0, float(np.abs(smile).max()) * SC   # parts that meet are rounded the same way, so no cracks show between them
for name, m in parts.items():
    st = m.get('strands')
    g = flat(m) if not st else dict(p=m['v'], uv=m['uv'], w=m['w'], smile=m['smile'], blink=m['blink'], f=m['f'], src=np.arange(len(m['v'])))
    p = g['p'] * SC; p[:, 1] -= bot * SC; f = g['f']
    nn = m['n'][g['src']] if 'n' in m else normals(p, f, g['src']); top4 = np.argsort(-g['w'], 1)[:, :4]; w4 = np.take_along_axis(g['w'], top4, 1); w4 /= w4.sum(1, keepdims=True)
    uv_ = np.clip(g['uv'], 0, 1); o = dict(p=q16(p, PM if name in SEAM else 0), n=b64(np.round(nn * 127), 'i1')); assert st or len(p) < 65536      # int8 normals go to the GPU as they are
    if st:                                           # hair: per strand only (uv, index and weights are regular)
        K = (st['seg'] + 1) * 2; assert np.allclose(g['w'].reshape(st['n'], K, -1), g['w'][::K][:, None]); o.update(strands=[st['n'], st['seg']], col=b64(st['col'], 'u1'), j=b64(top4[::K], 'u1'), w=b64(q255(w4[::K]), 'u1'))
    else: o.update(uv=b64(np.round(uv_ * 65535), '<u2'), j=b64(top4, 'u1'), w=b64(q255(w4), 'u1'), i=b64(hwm(f.ravel()), '<u2'))
    for mk_ in ('smile', 'blink'):
        dp = g[mk_] * SC
        if np.abs(dp).max() > 1e-4: o[mk_] = q16(dp, SM if name in SEAM and mk_ == 'smile' else 0); o[mk_ + 'N'] = q16(normals(p + dp, f, g['src']) - normals(p, f, g['src']))
    if name == 'glove': o['box'] = [round(float(x), 5) for x in GB]
    geo[name] = o; print(name, len(p), 'verts', len(f), 'tris')
off = lambda v: [round(float(x), 5) for x in (v * SC - np.array([0, bot * SC, 0]))]
bones = [dict(name=b, parent=BI[parent(b)] if parent(b) else -1, head=off(joints[b][0]), tail=off(joints[b][1])) for b in order]
os.makedirs(os.path.dirname(OUT), exist_ok=True)
open(OUT, 'w').write('window.MATT_DATA=' + json.dumps(dict(v=2, bones=bones, geo=geo, tex=tex), separators=(',', ':')) + ';\n')
print(OUT, os.path.getsize(OUT) // 1024, 'KB', {k: len(v) // 1024 for k, v in tex.items()})
