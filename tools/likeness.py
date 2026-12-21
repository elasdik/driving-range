"""Details of Matt's face that the MakeHuman sliders do not cover: where his teeth sit when he smiles, and his laugh lines."""
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter

UPPER, LOWER, CORNERS = 474, 494, (683, 7193)   # base mesh vertices: middle of each lip's inner edge, corners of the mouth

def grin(base, smile, skin, eye):
    """Turns the corners of the smile up, with the cheeks, and lets the middle of the upper lip down over the gums. The brows lift a little."""
    m = (base[UPPER] + base[LOWER]) / 2; d = base - m; ax = np.abs(d[:, 0]); front = np.clip((d[:, 2] + 1.0) / .5, 0, 1)
    up = np.minimum(1, (ax / .30) ** 2) * np.exp(-np.clip(ax - .30, 0, None) ** 2 / .05) * np.exp(-np.where(d[:, 1] > 0, d[:, 1] / .50, d[:, 1] / .22) ** 2)
    mid = np.exp(-(ax / .17) ** 2) * np.exp(-((d[:, 1] - .07) / .10) ** 2)
    brow = np.exp(-((ax - .20) / .17) ** 2) * np.exp(-((base[:, 1] - eye - .24) / .14) ** 2)
    smile[skin, 1] += (front * (.074 * up - .024 * mid + .055 * brow))[skin]

def teeth(parts, base, smile):
    """The jaw drops when he grins but MakeHuman's upper teeth stay up behind the lip: slide them down to fill the smile."""
    m = parts['teeth']; v = m['v']; u = np.unique(m['f']); up = u[(v[u, 1] + m['smile'][u, 1] > v[u, 1] - .01)]   # the ones that do not follow the jaw
    edge = v[up][np.abs(v[up, 0]) < .11, 1].min(); a, b = (base + smile)[UPPER], (base + smile)[LOWER]
    m['smile'] = m['smile'].copy(); m['smile'][up, 1] += a[1] + (b[1] - a[1]) * .84 - edge; m['smile'][up, 2] += .02; m['smile'][up, 1] += .55 * v[up, 0] ** 2; m['smile'][up, 0] -= .08 * v[up, 0]; m['smile'][np.setdiff1d(u, up), 1:] -= [.10, .10]   # only the upper teeth show

def creases(albedo, normals, strokes):
    """Presses each traced line into the skin: a soft groove with raised edges, slightly redder and darker at the bottom."""
    N = albedo.shape[0]; H = np.zeros((N, N)); K = np.zeros((N, N))
    for s in strokes:
        p = np.array(s['uv']) * [N, -N] + [0, N]; n = len(p); im = Image.new('F', (N, N), 0); d = ImageDraw.Draw(im); sg = max(1.3, s['w'] * N * .55)
        for i in range(n - 1): d.line([tuple(p[i]), tuple(p[i + 1])], fill=float(np.sin(np.pi * (i + .5) / (n - 1)) ** .6), width=2)
        x0, y0 = np.maximum(p.min(0) - sg * 12, 0).astype(int); x1, y1 = np.minimum(p.max(0) + sg * 12, N).astype(int); q = np.s_[y0:y1, x0:x1]
        a = np.asarray(im)[q]; g = gaussian_filter(a, sg) * sg * 1.25; w = gaussian_filter(a, sg * 2.4) * sg * 2.4 * 1.25; H[q] -= s['d'] * sg * (g - .38 * w); K[q] += s['d'] * g
    gy, gx = np.gradient(H); nf = normals.copy(); nf[..., 0] -= gx * .95; nf[..., 1] += gy * .95; nf /= np.linalg.norm(nf, axis=2, keepdims=True)
    return albedo * (1 - np.clip(K, 0, 1.4)[..., None] * np.array([.09, .15, .16])), nf
