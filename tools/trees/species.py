"""What grows where. Twigs are leaf clusters (js/trees.js draws each as one card), trees are the shapes; h in metres, w the crown width as a share of the height."""
import numpy as np, treegen as T
def frame(cells):  # picture area of a tree: cells = width / height of its cell
    def f(t): p = np.concatenate([t['anchors']['pos'] + t['anchors']['dir'] * t['anchors']['size'][:, None] * .8] + [b[0] for b in t['branches']]); r = np.hypot(p[:, 0], p[:, 2]).max() + .25; H = p[:, 1].max() + .35; W = max(2 * r, H * cells); H = max(H, W / cells); return (-W / 2, W / 2, -.02 * H, H * .98)
    return f
TWIGS = {
    'oakA': dict(kind='broad', leaf='oak', seed=1, ll=.155), 'oakB': dict(kind='broad', leaf='oak', seed=2, ll=.165, shoots=7), 'oakC': dict(kind='broad', leaf='oak', seed=3, ll=.150, shoots=9, long=.30),
    'mapA': dict(kind='broad', leaf='maple', seed=4, ll=.170, gap=.075, petiole=.28), 'mapB': dict(kind='broad', leaf='maple', seed=5, ll=.180, gap=.080, petiole=.30, shoots=7), 'mapC': dict(kind='broad', leaf='maple', seed=6, ll=.160, gap=.070, petiole=.25, shoots=9),
    'rouA': dict(kind='broad', leaf='round', seed=7, ll=.150, gap=.058), 'rouB': dict(kind='broad', leaf='beech', seed=8, ll=.155, gap=.056, shoots=9), 'rouC': dict(kind='broad', leaf='dogwood', seed=9, ll=.150, gap=.062, shoots=7),
    'lobA': dict(kind='needles', seed=11), 'lobB': dict(kind='needles', seed=12, shoots=6, count=2100), 'lobC': dict(kind='needles', seed=13, shoots=9, count=2500, L=.155),
    'monA': dict(kind='needles', seed=14, L=.125, shoots=10, count=3000, tuft=.75, width=.0040), 'monB': dict(kind='needles', seed=15, L=.120, shoots=9, count=2900, tuft=.8, width=.0040), 'monC': dict(kind='needles', seed=16, L=.130, shoots=11, count=3200, tuft=.7, width=.0040),
    'cypA': dict(kind='spray', seed=21), 'cypB': dict(kind='spray', seed=22, levels=(11, 9, 7)), 'cypC': dict(kind='spray', seed=23, levels=(13, 8, 7)),
    'livA': dict(kind='broad', leaf='round', seed=31, ll=.098, gap=.040, shoots=9, spread=1.05), 'livB': dict(kind='broad', leaf='beech', seed=32, ll=.105, gap=.040, shoots=10), 'moss': dict(kind='moss', seed=33),
    'frA': dict(kind='frond', seed=34, part=0, pairs=24), 'frB': dict(kind='frond', seed=35, part=1, pairs=24), 'frC': dict(kind='frond', seed=36, part=2, pairs=24), 'fanA': dict(kind='fan', seed=37), 'frD': dict(kind='frond', seed=38, part=2, pairs=22, dead=True),
    'scrA': dict(kind='broad', leaf='round', seed=41, ll=.080, gap=.030, shoots=11, tilt=.7), 'scrB': dict(kind='broad', leaf='dogwood', seed=42, ll=.085, gap=.032, shoots=12, tilt=.7), 'scrC': dict(kind='broad', leaf='round', seed=43, ll=.075, gap=.030, shoots=12, tilt=.7),
}
TALL, WIDE = dict(res=(352, 640)), dict(res=(640, 512)); f = lambda P: frame(P['res'][0] / P['res'][1]); OAK, MAP, ROU, LOB, MON, CYP = (['%s%s' % (k, c) for c in 'ABC'] for k in ('oak', 'map', 'rou', 'lob', 'mon', 'cyp'))
broad = lambda bark, twigs, grow, P=TALL: dict(P, bare=True, twigs=twigs, bark=bark, frame=f(P), grow=grow)
ever = lambda bark, twigs, grow, P=TALL: dict(P, twigs=twigs, bark=bark, frame=f(P), grow=grow)
TREES = {  # Carolina Piedmont
    'oak1': broad('bark_brown_02', OAK, lambda: T.broadleaf(3, 22, .52, base=.19, low=.45, size=1.25)), 'oak2': broad('bark_brown_02', OAK, lambda: T.broadleaf(8, 20, .62, base=.16, wide=.42, low=.55, lobes=.43, size=1.3, lean=.05)), 'oak3': broad('bark_brown_02', OAK, lambda: T.broadleaf(14, 25, .43, base=.25, low=.40, lobes=.42, size=1.25)),
    'map1': broad('trident_maple_bark', MAP, lambda: T.broadleaf(21, 20, .54, base=.17, wide=.36, low=.45, lobes=.38, size=1.2, up=.2)), 'map2': broad('trident_maple_bark', MAP, lambda: T.broadleaf(25, 24, .43, base=.22, wide=.38, low=.40, lobes=.40, size=1.2, up=.25)),
    'pop1': broad('jolcham_oak_bark_01', ROU, lambda: T.broadleaf(31, 27, .40, base=.27, wide=.38, low=.35, lobes=.42, size=1.3, up=.3)), 'pop2': broad('jolcham_oak_bark_01', ROU, lambda: T.broadleaf(36, 23, .52, base=.19, wide=.42, low=.45, lobes=.42, size=1.25)),
    'small': broad('trident_maple_bark', ROU, lambda: T.broadleaf(41, 8, .72, base=.18, wide=.45, low=.75, lobes=.42, size=.72, n=900, natt=1500, trunk=.013, lean=.06)),
    'lob1': ever('pine_bark', LOB, lambda: T.pine(51, 25, .42, base=.50)), 'lob2': ever('pine_bark', LOB, lambda: T.pine(57, 27, .38, base=.56, n1=36, sway=.02)), 'lob3': ever('pine_bark', LOB, lambda: T.pine(63, 21, .58, base=.36, n1=48, n=1400, peak=.32)),
}
TREES |= {  # Monterey
    'cyp1': ever('chinese_cedar_bark', CYP, lambda: T.plates(71, 10.5, 1.15, n=11, lean=(.08, .02), low=.36, fork=.15, thick=.062, plate=.25, n_cards=2000), WIDE), 'cyp2': ever('chinese_cedar_bark', CYP, lambda: T.plates(75, 12, .78, n=12, lean=(.05, .02), low=.30, thick=.075, fork=.18, plate=.27, n_cards=1900), WIDE), 'cyp3': ever('chinese_cedar_bark', CYP, lambda: T.plates(83, 9, 1.6, n=10, lean=(.18, 0), low=.42, fork=.14, thick=.055, n_cards=2000), WIDE),
    'mon1': ever('pine_bark', MON, lambda: T.pine(81, 17, .62, base=.30, n1=50, n=1600, peak=.35, flat=.35, size=1.05, elev=(.05, .8)), WIDE), 'mon2': ever('pine_bark', MON, lambda: T.pine(85, 19, .50, base=.36, n1=46, n=1500, peak=.45, flat=.5, size=1.05, elev=(.1, .8)), TALL), 'mon3': ever('pine_bark', MON, lambda: T.pine(88, 14, .95, base=.32, n1=46, n=1700, peak=.5, flat=.75, size=1.05, elev=(.15, .7)), WIDE),
}
SQ = dict(res=(512, 576))
TREES |= {
    'scr1': ever('trident_maple_bark', ['scrA', 'scrB', 'scrC'], lambda: T.shrub(91, 2.8, 1.7, 460), WIDE), 'scr2': ever('trident_maple_bark', ['scrA', 'scrB', 'scrC'], lambda: T.shrub(94, 2.6, 2.6, 620, .60), WIDE),
    'shr1': ever('trident_maple_bark', ROU, lambda: T.shrub(97, 2.8, .95, 300, .70), TALL),
    'liv1': ever('bark_brown_02', ['livA', 'livB', 'moss'], lambda: T.with_moss(T.broadleaf(101, 12, 1.30, base=.20, wide=.35, low=.86, lobes=.42, size=1.15, n=1900, natt=3000, trunk=.036, lean=.08, up=.05, nvar=2), 2, 3), SQ), 'liv2': ever('bark_brown_02', ['livA', 'livB', 'moss'], lambda: T.with_moss(T.broadleaf(106, 11, 1.05, base=.22, wide=.40, low=.82, lobes=.42, size=1.1, n=1600, natt=2600, trunk=.034, lean=.10, up=.08, nvar=2), 2, 4, 90), SQ),
    'sla1': ever('pine_bark', ['lobA', 'lobB'], lambda: T.pine(111, 20, .40, base=.56, n1=34, n=950, nvar=2), SQ), 'sla2': ever('pine_bark', ['lobA', 'lobB'], lambda: T.pine(117, 18, .48, base=.50, n1=34, n=950, sway=.02, nvar=2), SQ),
    'hw1': broad('bark_brown_02', ['oakA', 'oakB'], lambda: T.broadleaf(121, 14, .85, base=.20, wide=.45, low=.8, lobes=.42, size=1.1, n=1400, nvar=2, lean=.05), SQ), 'hw2': broad('trident_maple_bark', ['mapA'], lambda: T.broadleaf(127, 14, .66, base=.22, wide=.42, low=.75, lobes=.40, size=1.1, n=1300, nvar=1, up=.2), SQ),
    'shr2': ever('trident_maple_bark', ['livA', 'livB'], lambda: T.shrub(131, 3.0, 1.05, 330, .66, nvar=2), SQ), 'pmt1': ever('trident_maple_bark', ['fanA'], lambda: T.shrub(135, 1.9, 1.35, 110, .95, natt=260, face_up=.9, nvar=1), SQ), 'palm': ever('palm_tree_bark', ['frA', 'frB', 'frC', 'frD'], lambda: T.palm(141, 9.5, fronds=34, L=3.1), SQ),
}
