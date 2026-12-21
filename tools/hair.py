# Swept, side-parted white hair built from strand cards grown over the scalp (shares build_character.py's namespace).
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
hr = np.random.default_rng(11)
ear = (np.abs(target('ears/l-ear-scale-incr')) + np.abs(target('ears/r-ear-scale-incr'))).sum(1); behind = ear < .55 * ear.max(); ear = ear > .22 * ear.max()
headF = np.where(isb & (W[:, [BI[b] for b in ('head', 'neck03', 'neck02')]].sum(1)[bf].min(1) > .5) & ~ear[bf].any(1))[0]
tri = base[bf[headF]]; area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
cen = tri.mean(1); hv = np.unique(bf[headF]); fnrm = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); fnrm /= np.maximum(np.linalg.norm(fnrm, axis=1, keepdims=True), 1e-9)
vn = np.zeros_like(base); [np.add.at(vn, bf[headF][:, c], fnrm) for c in range(3)]; vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9)
eyeY, top = joints['eye.L'][0][1], base[hv, 1].max(); H01 = lambda y: (y - eyeY) / (top - eyeY)
earZ = joints['head'][0][2]
h01 = H01(cen[:, 1]); z = cen[:, 2] - earZ
# hair region: above a line that runs from the high forehead, past the temples and ears, to the nape
line = np.interp(z, [-1.1, -.28, -.12, .05, .42, .62, .80, 1.2], [-1.0, -.92, -.40, -.12, -.18, .24, .69, .80])
line += np.where(z > .72, .039*np.sin(6*cen[:,0]) + .014*np.cos(12*cen[:,0]), 0)
ok = h01 > line; print('scalp z', z.min().round(2), z.max().round(2), 'tris', ok.sum())
shell = cKDTree(base[hv]); PART = -.56

def surf(p):
    d, i = shell.query(p, k=6); w_ = 1 / (d + 1e-3); w_ /= w_.sum(1, keepdims=True); n_ = (vn[hv][i] * w_[..., None]).sum(1); n_ /= np.linalg.norm(n_, axis=1, keepdims=True); q_ = (base[hv][i] * w_[..., None]).sum(1)
    return p - ((p - q_) * n_).sum(1, keepdims=True) * n_, n_

def flow(p, n_):
    t = np.clip((n_[:, 1] - .15) / .55, 0, 1)[:, None]; t = t * t * (3 - 2 * t); zz = (p[:, 2] - earZ)[:, None]; fr = np.clip((zz - .3) / .7, 0, 1); side = np.sign(p[:, :1] - PART + part_)
    over = np.where(side > 0, np.hstack([np.full_like(zz, 1.0), .25 * fr, -.50 - .25 * fr]), np.hstack([np.full_like(zz, -1.0), -.3 * np.ones_like(zz), np.full_like(zz, -.55)]))
    back = np.clip((-zz - .2) / .6, 0, 1); down = np.hstack([0 * zz, np.full_like(zz, -1.0), -.55 * (1 - back)]); d = over * t + down * (1 - t); d -= (d * n_).sum(1, keepdims=True) * n_
    return d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6)

N_, SEG = 4800, 6; part_ = hr.normal(0, .045, (N_, 1))   # the two sides mingle along the parting instead of leaving a bare strip
back = np.clip(-z / .5, 0, 1) * np.clip((.45 - h01) / .5, 0, 1)                 # nape and behind the ears showed scalp: plant them denser
dens = area * (1 + 1.15 * back + .55 * (z > .4))
pick = hr.choice(np.where(ok)[0], N_, p=dens[ok] / dens[ok].sum()); r1, r2 = hr.random((2, N_, 1)); s1 = np.sqrt(r1); T3 = tri[pick]; root = T3[:, 0] * (1 - s1) + T3[:, 1] * s1 * (1 - r2) + T3[:, 2] * s1 * r2
_, n0 = surf(root); upn = np.clip((n0[:, 1] - .1) / .6, 0, 1); frt = np.clip((root[:, 2] - earZ - .4) / .5, 0, 1)
length = (.50 + .56 * upn + .25 * frt) * hr.uniform(.75, 1.15, N_); nape = H01(root[:, 1]) < -.1; length[nape] *= .62
lay = hr.random(N_)
crest = np.exp(-((root[:,0]+.12)/.55)**2)
lift = (.02 + .10 * (1 - upn) * np.clip((H01(root[:, 1]) + .15) / .5, 0, 1) + (.09 + .16*crest)*upn**1.45 + .10*frt*upn) * (.20 + .80*lay) + .012   # full at the sides, high over the forehead
length *= .88 + .16*crest
wid = hr.uniform(.038, .078, N_) * (.73 + .27 * upn)
# Fine flyaways above the part and soft down along the hairline.
loose = hr.random(N_) < .052
wid[loose] *= .35
lift[loose] += hr.uniform(.018,.097,loose.sum())
jit = hr.normal(0, .14, N_); curl_ = hr.normal(0, .11, N_)
V_, N2, U_, I_ = [], [], [], []; p = root.copy(); col = hr.integers(0, 8, N_)
for k_ in range(SEG + 1):
    u = k_ / SEG; s0, n_ = surf(p); d = flow(s0, n_); a_ = (jit + curl_ * u * 2)[:, None]; d = d * np.cos(a_) + np.cross(n_, d) * np.sin(a_); side = np.cross(d, n_)
    hgt = lift * np.sin(np.pi * np.clip(.72 * u, 0, 1)) ** .8
    hgt += .015 + .015 * u * np.sin(9*u + root[:,0]*6) - .020*(1-u)**5
    c_ = s0 + n_ * hgt[:, None]; w_ = (wid * (1 - .80 * u ** 2))[:, None]
    for sgn in (-1, 1):
        V_.append(c_ + side * w_ * sgn - n_ * .010); nn_ = n_ + side * sgn * .28 + hr.normal(0, .04, n_.shape); N2.append(nn_ / np.linalg.norm(nn_, axis=1, keepdims=True)); U_.append(np.c_[(col + .5 + .48 * sgn) / 8, np.full(N_, 1 - u * .98)])
    p = s0 + d * (length / SEG)[:, None]
V_, N2, U_ = (np.stack(x, 1).reshape(N_ * (SEG + 1) * 2, -1) for x in (V_, N2, U_))
b_ = np.arange(N_)[:, None] * (SEG + 1) * 2
for k_ in range(SEG): i0 = b_ + 2 * k_; I_ += [np.hstack([i0, i0 + 1, i0 + 2]), np.hstack([i0 + 1, i0 + 3, i0 + 2])]
I_ = np.vstack(I_); hw = np.repeat(W[hv][shell.query(root)[1]], (SEG + 1) * 2, 0); zero = np.zeros_like(V_)
hairMesh = dict(v=V_, uv=U_, f=I_, ft=I_, w=hw, smile=zero, blink=zero, n=N2, dele=None, strands=dict(n=N_, seg=SEG, col=col))   # uv, index, weights rebuilt per strand in character.js

# strand texture: 8 tufts, roots at the top
HW, HH = 512, 512; al = np.zeros((HH, HW)); br = np.zeros((HH, HW)); yv = np.arange(HH) / HH
for tuft in range(8):
    for s_ in range(34):
        x0 = (tuft + .5 + hr.normal(0, .19)) * HW / 8; x1 = (tuft + .5 + hr.normal(0, .20)) * HW / 8; end = hr.uniform(.72, 1.0); xs = x0 + (x1 - x0) * yv + np.sin(yv * hr.uniform(2, 6) + hr.random() * 6) * 2.0; b0 = hr.uniform(.62, 1.0); wpx = hr.uniform(1.2, 2.3)
        for off_ in range(-3, 4):
            xi = np.clip((xs + off_).astype(int), int(tuft * HW / 8) + 1, int((tuft + 1) * HW / 8) - 2); a_ = np.clip(wpx * (1 - .55 * yv) - np.abs(off_ - (xs % 1)), 0, 1) * (yv < end); r_ = np.arange(HH); m_ = a_ > al[r_, xi]; al[r_[m_], xi[m_]] = a_[m_]; br[r_[m_], xi[m_]] = b0
br = np.where(al > 0, br, gaussian_filter(br, 3) / np.maximum(gaussian_filter((al > 0).astype(float), 3), .05)); br = np.clip(br, .6, 1) * (.80 + .20 * np.clip(yv * 4, 0, 1))[:, None]
al *= np.clip(yv / .19, 0, 1)[:, None] ** .7
br *= .68 + .32*np.clip(yv/.32, 0, 1)[:,None]
tex['hair'] = uri(Image.fromarray((np.clip(np.dstack([br * .97, br * .955, br * .91, al]), 0, 1) * 255).astype('uint8'), 'RGBA'), 90, 'WEBP')

# scalp under the hair: tinted like hair in shadow, so gaps between cards read as depth, not as pale skin or dark stubble
from PIL import ImageDraw as _D
SZ = skinA.shape[0]; sm = Image.new('L', (SZ, SZ), 0); dr = _D.Draw(sm)
fw = ok * np.where(z > .2, np.clip((h01 - line - .12) / .2, 0, 1), 1.0)              # stay off the forehead and temples, where the cards are thin
for t_, w_ in zip(buv[bft[headF]], fw): w_ > 0 and dr.polygon([(float(u_ * SZ), float((1 - v_) * SZ)) for u_, v_ in t_], fill=int(255 * w_))
for t_ in buv[bft[isb & ear[bf].any(1) & behind[bf].all(1) & (base[bf].mean(1)[:, 2] - earZ < -.16) & (np.abs(H01(base[bf].mean(1)[:, 1]) + .05) < .42)]]: dr.polygon([(float(u_ * SZ), float((1 - v_) * SZ)) for u_, v_ in t_], fill=235)   # close-cropped behind the ears
sm = np.asarray(sm.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(14)), float)[..., None] / 255
gr_ = hr.normal(0, 1, (SZ, SZ)); gr_ = gaussian_filter(gr_, (.8, 6)) * 2.2 + gaussian_filter(gr_, (6, .8)) * 2.2    # fine strand-like grain
hc = np.array([.66, .645, .615])[None, None] * (1 + .10 * np.clip(gr_, -2, 2))[..., None] * (.92 + .16 * lum(skinA)[..., None])
om = Image.new('L', (SZ, SZ), 0); do = _D.Draw(om)                               # whole hair region, forehead side included:
for t_ in buv[bft[headF[ok]]]: do.polygon([(float(u_ * SZ), float((1 - v_) * SZ)) for u_, v_ in t_], fill=255)   # smooth out the dark stubble dots
om = np.asarray(om.filter(ImageFilter.MaxFilter(41)).filter(ImageFilter.GaussianBlur(10)), float)[..., None] / 255
om *= np.clip((.70 - low) * 7, 0, 1)[..., None]                                    # only where the source skin has stubble (temples, part)
soft = np.dstack([gaussian_filter(skinA[..., c], 5) for c in range(3)]) * 1.03
albedo = (skinA * (1 - om) + soft * om) * (1 - sm) + hc * sm
im_ = Image.new('L', (SZ, SZ), 0); di = _D.Draw(im_); cm = base[bf].mean(1); lip = base[likeness.UPPER]   # the inside of the mouth is dark
for t_ in buv[bft[isb & (np.abs(cm[:, 0]) < .32) & (np.abs(cm[:, 1] - lip[1]) < .3) & (cm[:, 2] > lip[2] - 1.3) & (cm[:, 2] < lip[2] - .16)]]: di.polygon([(float(u_ * SZ), float((1 - v_) * SZ)) for u_, v_ in t_], fill=255)
mo = gaussian_filter(np.asarray(im_, float), 2)[..., None] / 255; albedo = albedo * (1 - mo) + np.array([.16, .05, .045]) * mo
nf = skinNA * (1 - om) + np.array([0, 0, 1.]) * om
nf /= np.linalg.norm(nf, axis=2, keepdims=True)
albedo, nf = likeness.creases(albedo, nf, FACE['creases'])
tex['skin'] = uri(I(albedo), 91)
tex['skinN'] = uri(I(nf * .5 + .5), 86, size=1024)
