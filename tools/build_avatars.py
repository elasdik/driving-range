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
    offset = np.zeros_like(base)
    for region, values in shape.items():
        for name, amount in values.items():
            offset += amount * target(f'{region}/{region}-{name}')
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


def head(detail, sex, age, hayes=False):
    neutral = load_obj(os.path.join(DATA, '3dobjs', 'base.obj'))[0]
    old = .53 if age == 'middleage' else .08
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
    if hayes:
        hayes_shape()
    if sex == 'female':
        # Ease the fitted neck out to the common shoulder line below the collar.
        neck = ramp(1.606, 1.654, y) * ramp(1.725, 1.66, y)
        base[:, 0] *= 1 - .07 * neck
    # Include the mouth lining with the face, on the common body UV layout.
    face_mask = bodyF & (faceF | (met(rest)[bf, 1].max(1) > 1.62))
    meshes = dict(face=sub(body, face_mask), eyes=clo('eyes', 'high-poly'),
                  lashes=clo('eyelashes', 'eyelashes01'), brows=clo('eyebrows', 'eyebrow001'))
    if hayes:
        # Fit the upper incisors to this face's lip positions at full smile.
        teeth = clo('teeth', 'teeth_base')
        z = teeth['v'][teeth['f']][:, :, 2].mean(1)
        meshes['teeth'] = sub(teeth, z > z.max() - .26)
        likeness.teeth(meshes, base, smile)
    return meshes

# Include only the atlas regions used by exposed skin on the fully dressed model.
def atlas(key):
    im = diffuse('skins', key).convert('RGB')
    mask = Image.new('L', im.size)
    draw = ImageDraw.Draw(mask)
    for tri in buv[bft[bodyF]]:
        draw.polygon([(round(u*im.width), round((1-v)*im.height)) for u,v in tri], fill=255)
    mask = mask.filter(ImageFilter.MaxFilter(9))
    return uri(Image.composite(im, Image.new('RGB', im.size), mask), 87, size=1536)

save('male-eddie', head('caucasian', 'male', 'young', hayes=True), atlas('young_caucasian_male'),
     brow=uri(diffuse('eyebrows', 'eyebrow001'), size=256))
if '--eddie-only' in sys.argv:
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
