# Swept, side-parted white hair built from strand cards grown over the scalp (shares build_character.py's namespace).
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
hr = np.random.default_rng(11)
eyeY = joints['eye.L'][0][1]; ear = np.linalg.norm(target('ears/l-ear-wing-incr') + target('ears/r-ear-wing-incr'), axis=1); ear = ear > .15 * ear.max()   # just the part that stands off the head
headF = np.where(isb & (W[:, [BI[b] for b in ('head', 'neck03', 'neck02')]].sum(1)[bf].min(1) > .5) & ~ear[bf].any(1))[0]
tri = base[bf[headF]]; area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
cen = tri.mean(1); hv = np.unique(bf[headF]); fnrm = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); fnrm /= np.maximum(np.linalg.norm(fnrm, axis=1, keepdims=True), 1e-9)
vn = np.zeros_like(base); [np.add.at(vn, bf[headF][:, c], fnrm) for c in range(3)]; vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9)
eyeY, top = joints['eye.L'][0][1], base[hv, 1].max(); H01 = lambda y: (y - eyeY) / (top - eyeY)
earZ = joints['head'][0][2]
h01 = H01(cen[:, 1]); z = cen[:, 2] - earZ
def hairline(p):
    '''height (0 = eyes, 1 = crown) above which hair grows: high over the forehead, down past the temples in front of the ears, round them to the nape; the sweep starts lower over his left temple'''
    z_ = p[:, 2] - earZ; l_ = np.interp(z_, [-1.1, -.28, -.12, .05, .52, .68, .80, .92, 1.04, 1.3], [-1.0, -.92, -.40, -.14, -.16, -.10, .22, .54, .70, .74]); sl = np.clip((p[:, 0] + .05) / .45, 0, 1); f_ = np.clip((z_ - .78) / .2, 0, 1)
    return l_ + f_ * (.03 * (1 - sl) - .10 * sl) + np.where(z_ > .9, .016 * np.sin(7 * p[:, 0]) + .008 * np.cos(17 * p[:, 0]), 0)
line = hairline(cen); ok = h01 > line - .12; print('scalp z', z.min().round(2), z.max().round(2), 'tris', ok.sum())
shell = cKDTree(base[hv]); PART = -.56

def surf(p):
    d, i = shell.query(p, k=6); w_ = 1 / (d + 1e-3); w_ /= w_.sum(1, keepdims=True); n_ = (vn[hv][i] * w_[..., None]).sum(1); n_ /= np.linalg.norm(n_, axis=1, keepdims=True); q_ = (base[hv][i] * w_[..., None]).sum(1)
    return p - ((p - q_) * n_).sum(1, keepdims=True) * n_, n_

def flow(p, n_):
    '''which way the hair is combed: from the parting on his right, up over the top to his left and back; the sides straight back past the ears, the nape down'''
    t = np.clip((n_[:, 1] - .22) / .42, 0, 1)[:, None]; t = t * t * (3 - 2 * t); zz = (p[:, 2] - earZ)[:, None]; fr = np.clip((zz - .15) / .75, 0, 1); side = np.sign(p[:, :1] - PART + part_)
    over = np.where(side > 0, np.hstack([np.full_like(zz, 1.0), .10 * fr, -.95 + .62 * fr]), np.hstack([np.full_like(zz, -.62), -.35 * np.ones_like(zz), np.full_like(zz, -.85)]))
    back = np.clip((-zz - .05) / .5, 0, 1); down = np.hstack([0 * zz, -.95 - .25 * back, -.80 + .50 * back]); d = over * t + down * (1 - t); d -= (d * n_).sum(1, keepdims=True) * n_
    return d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6)

N_, SEG = 5600, 6; part_ = hr.normal(0, .045, (N_, 1))   # the two sides mingle along the parting instead of leaving a bare strip
back = np.clip(-z / .5, 0, 1) * np.clip((.45 - h01) / .5, 0, 1)                 # nape and behind the ears showed scalp: plant them denser
dens = area * (1 + 1.15 * back + .55 * (z > .4))
M_ = N_ * 3; pick = hr.choice(np.where(ok)[0], M_, p=dens[ok] / dens[ok].sum()); r1, r2 = hr.random((2, M_, 1)); s1 = np.sqrt(r1); T3 = tri[pick]; root = T3[:, 0] * (1 - s1) + T3[:, 1] * s1 * (1 - r2) + T3[:, 2] * s1 * r2
edge_ = H01(root[:, 1]) - hairline(root) - hr.exponential(.012, M_); k_ = np.where(edge_ > 0)[0][:N_]; assert len(k_) == N_, len(k_); root, pick, edge_ = root[k_], pick[k_], edge_[k_]   # a soft edge, thinning out over a few millimetres
_, n0 = surf(root); upn = np.clip((n0[:, 1] - .1) / .6, 0, 1); frt = np.clip((root[:, 2] - earZ - .4) / .5, 0, 1)
x_, leftT = root[:, 0], np.clip((root[:, 0] - .25) / .35, 0, 1)
length = (.44 + .50 * upn + .30 * frt * upn) * hr.uniform(.78, 1.12, N_); nape = H01(root[:, 1]) < -.1; length[nape] *= .62; temple = (upn < .4) & (root[:, 2] - earZ > .15); length[temple] *= .85
lay = hr.random(N_); rim = np.clip(1 - edge_ / .10, 0, 1) * (root[:, 2] > earZ - .1); length *= 1 - .35 * rim * hr.random(N_)
crest = np.exp(-((x_ - .02) / .50) ** 2)                                     # fullest just past the parting, sinking towards his left ear
lift = (.018 + .165 * (1 - upn) ** .7 * np.clip((H01(root[:, 1]) + .22) / .42, 0, 1) * np.clip((root[:, 2] - earZ + .75) / .5, .35, 1) + (.075 + .150 * crest * (.55 + .45 * frt)) * upn ** 1.3) * (.18 + .82 * lay) + .010
lift *= 1 - .45 * rim
wid = hr.uniform(.036, .070, N_) * (.73 + .27 * upn)
# Fine flyaways above the part and soft down along the hairline.
loose = hr.random(N_) < .035
wid[loose] *= .35
lift[loose] += hr.uniform(.01, .05, loose.sum())
jit = hr.normal(0, .085, N_); curl_ = hr.normal(0, .07, N_)
earV = np.unique(bf[isb & ear[bf].any(1)]); eT = cKDTree(base[earV][:, 1:]); eX = np.abs(base[earV, 0]); eTop = base[earV, 1].max(); stop = np.zeros(N_, bool); last = root.copy()
def over_ears(q):
    '''hair combed back lies on the top of the ears; where it would run on through the rest of the ear it ends'''
    b = np.array([eX[i].max() if len(i) else 0 for i in eT.query_ball_point(q[:, 1:], .055)]); on = (b > 0) & (np.abs(q[:, 0]) > .55); q = q.copy(); q[on, 0] = np.sign(q[on, 0]) * np.maximum(np.abs(q[on, 0]), b[on] + .012 + .02 * lay[on]); return q, on & (q[:, 1] < eTop - .17 - .10 * lay)
V_, N2, U_, I_ = [], [], [], []; p = root.copy(); col = hr.integers(0, 8, N_)
for k_ in range(SEG + 1):
    u = k_ / SEG; s0, n_ = surf(p); d = flow(s0, n_); a_ = (jit + curl_ * u * 2)[:, None]; d = d * np.cos(a_) + np.cross(n_, d) * np.sin(a_); side = np.cross(d, n_)
    hgt = lift * np.sin(np.pi * np.clip(.72 * u, 0, 1)) ** .8
    hgt += .015 + .015 * u * np.sin(9*u + root[:,0]*6) - .020*(1-u)**5
    c_, low_ = over_ears(s0 + n_ * hgt[:, None]); stop |= low_; c_ = np.where(stop[:, None], last, c_); last = c_; w_ = (wid * (1 - .80 * u ** 2) * np.where(stop, .15, 1))[:, None]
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
br = np.where(al > 0, br, gaussian_filter(br, 3) / np.maximum(gaussian_filter((al > 0).astype(float), 3), .05)); br = (.80 + .20 * np.clip((br - .6) / .4, 0, 1)) * (.90 + .10 * np.clip(yv * 4, 0, 1))[:, None]
al *= np.clip(yv / .19, 0, 1)[:, None] ** .7
br *= .84 + .16*np.clip(yv/.32, 0, 1)[:,None]
tex['hair'] = uri(Image.fromarray((np.clip(np.dstack([br * 1.0, br * .985, br * .945, al]), 0, 1) * 255).astype('uint8'), 'RGBA'), 90, 'WEBP')
