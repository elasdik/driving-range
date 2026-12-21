"""Details of Matt that his head file does not cover: the tone of his arms and legs, and where his teeth sit when he smiles."""
import numpy as np

TONE = (174, 118, 99)   # sRGB, as his face
UPPER, LOWER, CORNERS = 474, 494, (683, 7193)   # base mesh vertices: middle of each lip's inner edge, corners of the mouth

def teeth(parts, base, smile):
    """The upper teeth as his smile shows them: tops under the lip, edges just above the lower lip, the row as wide as in the photos. MakeHuman leaves them small and high behind the lip."""
    m = parts['teeth']; v = m['v']; u = np.unique(m['f']); up = u[(v[u, 1] + m['smile'][u, 1] > v[u, 1] - .01)]   # the ones that do not follow the jaw
    fr = v[up][np.abs(v[up, 0]) < .11]; edge = fr[:, 1].min(); a, b = (base + smile)[UPPER], (base + smile)[LOWER]; want = a[1] + (b[1] - a[1]) * .84; ky = 1.22; g = np.zeros((len(up), 3));
    g[:, 1] = want + (v[up, 1] - edge) * ky - v[up, 1] + .42 * v[up, 0] ** 2; g[:, 0] = .02 * v[up, 0]; g[:, 2] = min(a[2], b[2]) - .035 - fr[:, 2].max()
    m['smile'] = m['smile'].copy(); m['smile'][up] = g; low = np.setdiff1d(u, up); m['smile'][low, 1:] -= [.10, .10]   # only the upper teeth show
