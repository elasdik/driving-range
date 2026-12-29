"""Additional skinned faces and hairstyles, using the same CC0 MakeHuman inputs as Matt.
python tools/build_avatars.py <makehuman_repo> <makehuman_system_assets> js/data/avatars
"""
import os
from pathlib import Path
from PIL import ImageDraw

# Share the existing rest rig and mesh encoder, as in build_wardrobe.py.
tools = Path(__file__).resolve().parent
builder = (tools / 'build_character.py').read_text(encoding='utf8')
assembly = (tools / 'character_parts.py').read_text(encoding='utf8')
exec(builder[:builder.index("exec(open(os.path.join(HERE, 'character_parts.py')")])
exec(assembly[:assembly.index('F = lambda im:')])
dest = Path(OUT)
dest.mkdir(parents=True, exist_ok=True)
exec(assembly[assembly.index('HEIGHT = 1.86'):assembly.index('for name, m in parts.items():')])
encoder = compile(assembly[assembly.index('for name, m in parts.items():'):assembly.index('off = lambda v:')], 'character_parts.py', 'exec')
rest = base.copy()

def save(key, meshes, texture, **more):
    global geo, parts, SM
    geo, parts = {}, meshes
    SM = float(np.abs(smile).max()) * SC
    exec(encoder, globals())
    src = json.dumps(dict(geo=geo, texture=texture, **more), separators=(',', ':'))
    (dest / (key + '.js')).write_text(f'Golf.avatars.register("{key}",{src});\n', encoding='utf8')

def diffuse(kind, key):
    folder = Path(SYS, kind, key)
    lines = (folder / (key + '.mhmat')).read_text(encoding='utf8').splitlines()
    return Image.open(folder / next(s.split()[1] for s in lines if s.startswith('diffuseTexture ')))

# The head bone, skull behind the hairline, neck seam and collar always match the
# existing rig. Align the new eyes to its gaze pivot, then blend at those borders.
def met(v):
    return (v - [0, bot, 0]) * SC

def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t*t*(3-2*t)

def eyes(v):
    return np.array([v[rig['joints']['eye.'+s+'____head']].mean(0) for s in 'LR'])

def features(shape):
    offset = np.zeros_like(base)
    for region, values in shape.items():
        for name, amount in values.items():
            offset += amount * target(f'{region}/{region}-{name}')
    return offset


def hayes_shape():
    # Fit the jaw and mouth to the front view on the course. The second,
    # uncovered reference provides the brow line and depth of the eyes.
    shape = {
        'chin': {'height-incr': .16, 'prominent-incr': .13, 'triangle': .31, 'width-incr': .24},
        'nose': {'nostrils-angle-up': .44, 'nostrils-width-incr': .12, 'point-up': .16, 'point-width-incr': .18,
                 'scale-horiz-incr': .13, 'scale-vert-incr': .08, 'trans-down': .07,
                 'trans-backward': .13, 'scale-depth-decr': .22, 'width3-incr': .14},
        'head': {'fat-decr': .16, 'rectangular': .18, 'diamond': .12,
                 'scale-horiz-decr': .12, 'scale-vert-decr': .25},
        'mouth': {'lowerlip-volume-incr': .12, 'lowerlip-width-incr': .49,
                  'lowerlip-height-decr': .25, 'upperlip-height-decr': .18,
                  'scale-horiz-incr': .56, 'upperlip-width-incr': .48, 'trans-up': .56},
        'eyebrows': {'angle-up': .24, 'trans-down': .04},
        'forehead': {'temple-incr': .1},
    }
    offset = features(shape)
    for side in 'lr':
        offset += .58 * target(f'cheek/{side}-cheek-volume-incr')
        offset += .12 * target(f'cheek/{side}-cheek-trans-up')
        offset += .09 * target(f'eyes/{side}-eye-height1-incr')
        offset += .08 * target(f'eyes/{side}-eye-scale-incr')
        offset += .12 * target(f'eyes/{side}-eye-corner2-down')
    # Protect the neck seam, scalp and hat fit. Let the jaw relax at address.
    x, y, z = met(rest).T
    mask = ramp(1.616, 1.66, y) * ramp(1.831, 1.789, y) * ramp(.01, .065, z)
    base[:] += offset * mask[:, None] + smile * .07
    base[:, 1] += .0006 / SC * np.exp(-((x-.025)/.012)**2 - ((y-1.687)/.013)**2) * mask
    smile[:] *= .74
    smile[:] += .25 * target(EX + 'mouth-open') + .21 * target(EX + 'mouth-upward-retraction')
    smile[:] += .11 * target(EX + 'mouth-elevation')
    corner = np.exp(-((np.abs(x)-.028)/.011)**2 - ((y-1.687)/.014)**2)
    smile[:, 1] -= .0018 / SC * corner * mask


def david_shape():
    # Fit David's cheeks, jaw, brow and nose independently of the expression.
    # Blend back to the common scalp, collar and neck for all wardrobe options.
    offset = features({
        'chin': {'height-incr': .26, 'prognathism-incr': .15, 'prominent-incr': .37,
                 'triangle': .68, 'width-incr': .39},
        'nose': {'base-down': .10, 'compression-compress': .12, 'nostrils-angle-up': .20,
                 'point-down': .13, 'scale-depth-incr': .23, 'scale-horiz-incr': .14,
                 'trans-down': .18, 'trans-forward': .28, 'width3-incr': .28},
        'head': {'fat-incr': .33, 'oval': .22, 'scale-horiz-decr': .30, 'scale-vert-decr': .34},
        'mouth': {'lowerlip-height-decr': .18, 'lowerlip-volume-incr': .19, 'lowerlip-width-incr': .72,
                  'scale-depth-decr': .38, 'scale-horiz-incr': .72, 'scale-vert-incr': .24,
                  'trans-up': .15, 'upperlip-volume-decr': .15, 'upperlip-width-incr': .72},
        'eyebrows': {'angle-up': .20, 'trans-up': .08},
        'forehead': {'temple-incr': .11},
    })
    for side in 'lr':
        offset += .72 * target(f'cheek/{side}-cheek-volume-incr')
        offset += .33 * target(f'eyes/{side}-eye-corner1-down')
        offset += .38 * target(f'eyes/{side}-eye-height1-incr')
        offset += .24 * target(f'eyes/{side}-eye-scale-incr')
        offset += .21 * target(f'eyes/{side}-eye-trans-down')
    x, y, z = met(rest).T
    mask = ramp(1.616, 1.66, y) * ramp(1.831, 1.789, y) * ramp(.01, .065, z)
    base[:] += offset * mask[:, None] + smile * .10 - blink * .22
    blink[:] *= 1.22
    smile[:] *= .79
    smile[:] += .29 * target(EX + 'mouth-open') + .17 * target(EX + 'mouth-upward-retraction')
    smile[:] += .31 * target(EX + 'mouth-elevation')


def john_shape():
    # John's round cheeks, low brow and small, relaxed smile. Leave the eye
    # sockets attached to the gaze rig and the lower neck on the polo seam.
    offset = features({
        'chin': {'height-incr': .26, 'prognathism-incr': .12, 'prominent-incr': .22,
                 'triangle': .31, 'width-incr': .28},
        'nose': {'nostrils-angle-up': .14, 'nostrils-width-incr': .23, 'point-down': .21,
                 'scale-depth-incr': .28, 'scale-horiz-incr': .22, 'scale-vert-incr': .22,
                 'point-width-incr': .34, 'trans-down': .38, 'trans-forward': .43, 'width3-incr': .37},
        'head': {'fat-incr': .36, 'round': .48, 'scale-vert-decr': .15},
        'mouth': {'lowerlip-volume-incr': .12, 'lowerlip-width-incr': .18, 'scale-depth-incr': .23,
                  'scale-horiz-incr': .56, 'scale-vert-incr': .10, 'upperlip-width-incr': .12},
        'eyebrows': {'trans-up': .16},
        'forehead': {'temple-incr': .27},
    })
    for side in 'lr':
        offset += .26 * target(f'cheek/{side}-cheek-bones-incr')
        offset += .61 * target(f'cheek/{side}-cheek-volume-incr')
        offset += .31 * target(f'eyes/{side}-eye-corner1-down')
        offset += .12 * target(f'eyes/{side}-eye-height3-incr')
        offset += .17 * target(f'eyes/{side}-eye-scale-incr')
        offset += .32 * target(f'eyes/{side}-eye-trans-down')
    x, y, z = met(rest).T
    mask = ramp(1.611, 1.66, y) * ramp(1.831, 1.792, y) * ramp(.01, .061, z)
    base[:] += offset * mask[:, None] + smile * .08 - blink * .065
    blink[:] *= 1.065
    fullness = np.exp(-((y-1.723)/.072)**2) * ramp(.015,.049,abs(x)) * mask
    neck = ramp(1.602,1.64,y) * ramp(1.679,1.635,y)
    base[:, 0] *= 1 + .084 * fullness + .22 * neck
    base[:, 2] += neck * .012 / SC
    smile[:] *= .55
    smile[:] += .13 * target(EX + 'mouth-open') + .16 * target(EX + 'mouth-elevation')
    corner = np.exp(-((abs(x)-.027)/.013)**2 - ((y-1.687)/.015)**2)
    smile[:, 1] += .0017 * corner * mask / SC


def head(detail, sex, age, player=None):
    neutral = load_obj(os.path.join(DATA, '3dobjs', 'base.obj'))[0]
    old = .68 if player == 'john' else .53 if age == 'middleage' else .08
    for a, w in [('old', old), ('young', 1-old)]:
        neutral += w * target(f'macrodetails/{detail}-{sex}-{a}')
        neutral += w * target(f'macrodetails/universal-{sex}-{a}-averagemuscle-averageweight')
    e = eyes(neutral).mean(0)
    ratio = (rest[:13380, 1].max() - eyes(rest).mean(0)[1]) / (neutral[:13380, 1].max() - e[1])
    fit = (neutral - e) * np.clip(ratio, .95, 1.05) + eyes(rest).mean(0)
    x, y, z = met(rest).T
    blend = ramp(1.607, 1.66, y) * ramp(1.831, 1.796, y) * ramp(-.016, .045, z)
    base[:] = rest + (fit - rest) * blend[:, None]
    smile[:] = target(EX + 'mouth-corner-puller') * .85
    blink[:] = target(EX + 'eye-left-closure') + target(EX + 'eye-right-closure')
    # Eyes at rest are slightly hooded. Retain the full closure for blinks.
    base[:] += .095 * blink
    blink[:] *= .905
    if player == 'eddie':
        hayes_shape()
    elif player == 'david':
        david_shape()
    elif player == 'john':
        john_shape()
    if sex == 'female':
        # Ease the fitted neck out to the common shoulder line below the collar.
        neck = ramp(1.606, 1.654, y) * ramp(1.725, 1.66, y)
        base[:, 0] *= 1 - .07 * neck
    # Include the mouth lining with the face, on the common body UV layout.
    face_mask = bodyF & (faceF | (met(rest)[bf, 1].max(1) > 1.62))
    meshes = dict(face=sub(body, face_mask), eyes=clo('eyes', 'high-poly'),
                  lashes=clo('eyelashes', 'eyelashes01'), brows=clo('eyebrows', 'eyebrow001'))
    if player:
        # Fit the upper incisors to this face's lip positions at full smile.
        teeth = clo('teeth', 'teeth_base')
        z = teeth['v'][teeth['f']][:, :, 2].mean(1)
        meshes['teeth'] = sub(teeth, z > z.max() - .26)
        likeness.teeth(meshes, base, smile)
    return meshes

# Include only the atlas regions used by exposed skin on the fully dressed model.
def atlas(key, warm=False):
    im = diffuse('skins', key).convert('RGB')
    if warm:
        im = im.point([round(c*gain) for gain in (.94, .81, .76) for c in range(256)])
    mask = Image.new('L', im.size)
    draw = ImageDraw.Draw(mask)
    for tri in buv[bft[bodyF]]:
        draw.polygon([(round(u*im.width), round((1-v)*im.height)) for u,v in tri], fill=255)
    mask = mask.filter(ImageFilter.MaxFilter(9))
    return uri(Image.composite(im, Image.new('RGB', im.size), mask), 87, size=1536)

def short_cut(style):
    """One continuous skinned surface with a soft, closely trimmed hairline."""
    from scipy.interpolate import LinearNDInterpolator
    from scipy.ndimage import gaussian_filter

    def hairline(p):
        x, y, z = p.T
        # From the nape, loop over the ears, dip at the sideburns and recede
        # at the temples. Use the same contour for the taper and the texture.
        edge = np.interp(z, [-60, -18, 0, 12, 23, 32, 47, 57, 66, 74, 84, 91, 97, 109, 119, 132, 148],
                         [1686, 1687, 1693, 1710, 1737, 1753, 1760, 1760, 1753, 1741, 1738, 1745, 1771, 1792, 1804, 1813, 1812])
        edge -= 6 * np.exp(-((x+3)/16)**2) * ramp(118, 135, z)
        if style == 'temples':
            # Fine hair follows the sides and back, leaving the crown exposed.
            sides = np.interp(abs(x), [0,20,36,46,54,64,75], [-10,-5,12,36,73,101,105])
            return np.minimum(y-edge, sides-z)
        return y - edge

    rng = np.random.default_rng(228)
    p = met(base)*1000
    ear = np.linalg.norm(target('ears/l-ear-wing-incr') + target('ears/r-ear-wing-incr'), axis=1)
    faces = bf[bodyF & ~np.any(ear[bf] > .15*ear.max(), axis=1)]
    faces = faces[hairline(p)[faces].max(1) > -10]
    vertices, idx = np.unique(faces, return_inverse=True)
    p, f, w = p[vertices], idx.reshape(-1, 3), W[vertices]
    # Subdivide the scalp, keeping the same joint weights at the neck.
    for _ in range(2):
        edges = np.stack([f, np.roll(f, -1, axis=1)], axis=2).reshape(-1, 2)
        pairs, idx = np.unique(np.sort(edges, axis=1), axis=0, return_inverse=True)
        a,b,c = f.T
        d,e,h = (idx.reshape(-1,3) + len(p)).T
        f = np.vstack([np.c_[a,d,h], np.c_[d,b,e], np.c_[h,e,c], np.c_[d,e,h]])
        p = np.vstack([p, p[pairs].mean(1)])
        w = np.vstack([w, w[pairs].mean(1)])
    x, y, z = p.T
    length = 2.6 + 4.6*ramp(1755,1855,y) + 1.4*ramp(1780,1840,y)*ramp(75,128,z)
    if style == 'temples':
        length = 2.4 + 1.7*ramp(1735,1812,y)
    lift = .72 + (length + rng.normal(0,.24,len(p))) * ramp(-2, 23, hairline(p))
    n = normals(p, f, np.arange(len(p)))
    # Project from the crown for a seamless grain across the top and back.
    radial = np.c_[x, z-46]
    r = np.linalg.norm(radial, axis=1)
    uv = .5 + radial * (np.arctan2(r,y-1764) / np.maximum(r,.01) / 5.9)[:,None]
    size = 768
    v,u = (np.mgrid[0:size,0:size]+.5)/size
    dist = LinearNDInterpolator(uv, hairline(p), fill_value=-20)(u,1-v)
    grain = rng.normal(size=u.shape)
    fuzz = gaussian_filter(grain,(1.5,.38))
    edge = dist + 1.65*grain + 6*gaussian_filter(grain,2)
    # Keep the front full, with a longer taper down the back of the neck.
    taper = ramp(.50, .80, v)
    alpha = ramp(-4,5,edge) * (1 - (.12+.11*taper)*ramp(10+8*taper,0,edge))
    tone = np.clip(182 + 75*fuzz + 19*grain + 48*ramp(26,2,dist), 0, 255)
    if style == 'temples':
        alpha = ramp(-5,12,edge) * (.64 + .34*ramp(0,26,edge))
        tone = np.clip(174 + 48*fuzz + 11*grain, 0, 255)
    tex = Image.fromarray(np.dstack([tone,tone,tone,255*alpha]).astype('uint8'))
    f = f[hairline(p)[f].max(1) > -6]
    pos = (p + n*lift[:,None]) / (1000*SC) + [0,bot,0]
    hair = dict(v=pos, n=n, f=f, ft=f, uv=uv, w=w, smile=np.zeros_like(p), blink=np.zeros_like(p))
    save(style, {'hair':hair}, uri(tex, 84))


def player_head(player):
    age = 'middleage' if player == 'john' else 'young'
    save('male-' + player, head('caucasian', 'male', age, player), atlas(age + '_caucasian_male', warm=player=='john'),
         brow=uri(diffuse('eyebrows', 'eyebrow001'), size=256))

players = {'eddie': None, 'david': 'crew', 'john': 'temples'}
selected = [name for name in players if f'--{name}-only' in sys.argv]
for player in selected or players:
    player_head(player)
    if players[player]:
        short_cut(players[player])
if selected:
    sys.exit()

for sex in ('male', 'female'):
    for name, detail, age in [('classic', 'caucasian', 'young'), ('oval', 'asian', 'young'),
                               ('strong', 'african', 'young'), ('mature', 'caucasian', 'middleage')]:
        save(sex+'-'+name, head(detail, sex, age), atlas(f'{age}_{detail}_{sex}'),
             brow=uri(diffuse('eyebrows', 'eyebrow001'), size=256))

base[:] = rest
smile[:] = blink[:] = 0
for key in ('short01','short02','short03','short04','bob01','bob02','ponytail01','afro01','braid01'):
    piece = clo('hair', key)
    # Hair follows the head, with longer ends progressively following the spine.
    v = met(piece['v'])
    # Sweep long fringes away from the eyes. Retain the hanging hair at the
    # temples and the ends beside the ears, even when looking down to putt.
    x, y, z = v.T
    if key in ('bob01','bob02','short03','short02','braid01'):
        fringe = ramp(.071, .125, z) * ramp(.079, .043, abs(x)) * ramp(1.855, 1.778, y)
        v[:, 1] += fringe * np.maximum(0, 1.788 + .20*x - y) * .92
        v[:, 2] -= fringe * .009
        v[:, 0] -= fringe * .021
    if key == 'afro01':
        v = (v-[0,1.75,.05])*[1.15,1.18,1.12]+[0,1.755,.05]
    piece['v'] = v/SC + [0,bot,0]
    follow = ramp(1.46, 1.64, v[:,1])
    piece['w'][:] = 0
    piece['w'][:, BI['head']] = follow
    piece['w'][:, BI['spine01']] = 1 - follow
    im = diffuse('hair', key).convert('RGBA')
    rgba = np.asarray(im.resize((256,256)))
    colors = rgba[:, :, :3][rgba[:, :, 3] > 130]
    mid = float(np.percentile(colors.mean(1), 60))
    save(key, {'hair':piece}, uri(im, 86, size=768), mid=round(mid,2))
