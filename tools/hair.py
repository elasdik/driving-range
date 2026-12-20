# Swept, side-parted white hair built from strand cards grown over the scalp (shares build_character.py's namespace).
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
hr = np.random.default_rng(11)
ear = (np.abs(target('ears/l-ear-scale-incr')) + np.abs(target('ears/r-ear-scale-incr'))).sum(1) > .004
headF = np.where(isb & (W[:, [BI[b] for b in ('head', 'neck03', 'neck02')]].sum(1)[bf].min(1) > .5) & ~ear[bf].any(1))[0]
tri = base[bf[headF]]; area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
cen = tri.mean(1); hv = np.unique(bf[headF]); fnrm = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); fnrm /= np.maximum(np.linalg.norm(fnrm, axis=1, keepdims=True), 1e-9)
vn = np.zeros_like(base); [np.add.at(vn, bf[headF][:, c], fnrm) for c in range(3)]; vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9)
eyeY, top = joints['eye.L'][0][1], base[hv, 1].max(); H01 = lambda y: (y - eyeY) / (top - eyeY)
earZ = joints['head'][0][2]
h01 = H01(cen[:, 1]); z = cen[:, 2] - earZ
# hair region: above a line that runs from the high forehead, past the temples and ears, to the nape
line = np.interp(z, [-1.1, -.28, -.12, .05, .42, .62, .80], [-1.0, -.92, -.40, -.12, .02, .42, .70])
line = line + np.where(z > .5, .10 * np.clip(1 - np.abs(cen[:, 0] - .10) / .55, 0, 1) * -1 + .06, 0)      # slight peak, receding at the temples
ok = h01 > line; print('scalp z', z.min().round(2), z.max().round(2), 'tris', ok.sum())
shell = cKDTree(base[hv]); PART = -.30

def surf(p):
    d, i = shell.query(p, k=6); w_ = 1 / (d + 1e-3); w_ /= w_.sum(1, keepdims=True); n_ = (vn[hv][i] * w_[..., None]).sum(1); n_ /= np.linalg.norm(n_, axis=1, keepdims=True); q_ = (base[hv][i] * w_[..., None]).sum(1)
    return p - ((p - q_) * n_).sum(1, keepdims=True) * n_, n_

def flow(p, n_):
    t = np.clip((n_[:, 1] - .15) / .55, 0, 1)[:, None]; t = t * t * (3 - 2 * t); zz = (p[:, 2] - earZ)[:, None]; fr = np.clip((zz - .3) / .7, 0, 1); side = np.sign(p[:, :1] - PART)
    over = np.where(side > 0, np.hstack([np.full_like(zz, 1.0), .25 * fr, -.50 - .25 * fr]), np.hstack([np.full_like(zz, -1.0), -.3 * np.ones_like(zz), np.full_like(zz, -.55)]))
    back = np.clip((-zz - .2) / .6, 0, 1); down = np.hstack([0 * zz, np.full_like(zz, -1.0), -.55 * (1 - back)]); d = over * t + down * (1 - t); d -= (d * n_).sum(1, keepdims=True) * n_
    return d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6)

N_, SEG = 4200, 6
pick = hr.choice(np.where(ok)[0], N_, p=area[ok] / area[ok].sum()); r1, r2 = hr.random((2, N_, 1)); s1 = np.sqrt(r1); T3 = tri[pick]; root = T3[:, 0] * (1 - s1) + T3[:, 1] * s1 * (1 - r2) + T3[:, 2] * s1 * r2
_, n0 = surf(root); upn = np.clip((n0[:, 1] - .1) / .6, 0, 1); frt = np.clip((root[:, 2] - earZ - .4) / .5, 0, 1)
length = (.40 + .62 * upn + .25 * frt) * hr.uniform(.75, 1.15, N_); nape = H01(root[:, 1]) < -.1; length[nape] *= .5
lay = hr.random(N_); lift = (.020 + .21 * upn ** 1.5 + .16 * frt * upn) * (.25 + .75 * lay) + .015; wid = hr.uniform(.06, .11, N_) * (.62 + .38 * upn); jit = hr.normal(0, .16, N_); curl_ = hr.normal(0, .10, N_)
V_, N2, U_, I_ = [], [], [], []; p = root.copy(); col = hr.integers(0, 8, N_)
for k_ in range(SEG + 1):
    u = k_ / SEG; s0, n_ = surf(p); d = flow(s0, n_); a_ = (jit + curl_ * u * 2)[:, None]; d = d * np.cos(a_) + np.cross(n_, d) * np.sin(a_); side = np.cross(d, n_)
    hgt = lift * np.sin(np.pi * np.clip(.10 + u * .72, 0, 1)) ** .8; c_ = s0 + n_ * hgt[:, None]; w_ = (wid * (1 - .65 * u ** 2))[:, None]
    for sgn in (-1, 1):
        V_.append(c_ + side * w_ * sgn - n_ * .010); nn_ = n_ + side * sgn * .28 + hr.normal(0, .04, n_.shape); N2.append(nn_ / np.linalg.norm(nn_, axis=1, keepdims=True)); U_.append(np.c_[(col + .5 + .48 * sgn) / 8, np.full(N_, 1 - u * .98)])
    p = s0 + d * (length / SEG)[:, None]
V_, N2, U_ = (np.stack(x, 1).reshape(N_ * (SEG + 1) * 2, -1) for x in (V_, N2, U_))
b_ = np.arange(N_)[:, None] * (SEG + 1) * 2
for k_ in range(SEG): i0 = b_ + 2 * k_; I_ += [np.hstack([i0, i0 + 1, i0 + 2]), np.hstack([i0 + 1, i0 + 3, i0 + 2])]
I_ = np.vstack(I_); hw = np.repeat(W[hv][shell.query(root)[1]], (SEG + 1) * 2, 0); zero = np.zeros_like(V_)
hairMesh = dict(v=V_, uv=U_, f=I_, ft=I_, w=hw, smile=zero, blink=zero, n=N2, dele=None)

# strand texture: 8 tufts, roots at the top
HW, HH = 512, 512; al = np.zeros((HH, HW)); br = np.zeros((HH, HW)); yv = np.arange(HH) / HH
for tuft in range(8):
    for s_ in range(34):
        x0 = (tuft + .5 + hr.normal(0, .19)) * HW / 8; x1 = (tuft + .5 + hr.normal(0, .20)) * HW / 8; end = hr.uniform(.72, 1.0); xs = x0 + (x1 - x0) * yv + np.sin(yv * hr.uniform(2, 6) + hr.random() * 6) * 2.0; b0 = hr.uniform(.62, 1.0); wpx = hr.uniform(1.2, 2.3)
        for off_ in range(-3, 4):
            xi = np.clip((xs + off_).astype(int), int(tuft * HW / 8) + 1, int((tuft + 1) * HW / 8) - 2); a_ = np.clip(wpx * (1 - .55 * yv) - np.abs(off_ - (xs % 1)), 0, 1) * (yv < end); r_ = np.arange(HH); m_ = a_ > al[r_, xi]; al[r_[m_], xi[m_]] = a_[m_]; br[r_[m_], xi[m_]] = b0
br = np.where(al > 0, br, gaussian_filter(br, 3) / np.maximum(gaussian_filter((al > 0).astype(float), 3), .05)); br = np.clip(br, .6, 1) * (.80 + .20 * np.clip(yv * 4, 0, 1))[:, None]
tex['hair'] = uri(Image.fromarray((np.clip(np.dstack([br * .985, br * .965, br * .915, al]), 0, 1) * 255).astype('uint8'), 'RGBA'), 90, 'WEBP')
