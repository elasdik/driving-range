"""Runs inside Blender (Cycles on the CPU): builds the leaf clusters and whole trees out of 3D twigs and renders them.
   blender -b --factory-startup -P bake_trees.py -- <src> <bake dir> twigs|trees [names]
   Every picture is saved as .npz with float channels: shade (light under an even sky / leaf brightness), alpha, nx, ny (towards the picture's right and up), ord, hue, mask."""
import bpy, sys, os, json, time, math, numpy as np
from mathutils.geometry import delaunay_2d_cdt
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import treegen as T, twigs as W, species as SP
src, out, what, *names = sys.argv[sys.argv.index('--') + 1:]; REFL = .25
B = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)  # y up -> z up
sc = bpy.context.scene
def setup():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    r = sc.render; r.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.use_adaptive_sampling = False; c.use_denoising = False; c.pixel_filter_type = 'BOX'; c.max_bounces = 8; c.diffuse_bounces = 5; c.transmission_bounces = 5; c.transparent_max_bounces = 4; c.caustics_reflective = c.caustics_refractive = False; r.film_transparent = True; r.use_persistent_data = True; r.threads_mode = 'FIXED'; r.threads = 20
    w = sc.world = bpy.data.worlds.new('w'); w.use_nodes = True; n, l = w.node_tree.nodes, w.node_tree.links; bg = next(q for q in n if q.type == 'BACKGROUND'); g = n.new('ShaderNodeNewGeometry'); s = n.new('ShaderNodeSeparateXYZ'); m = n.new('ShaderNodeMapRange'); m.inputs['From Min'].default_value = -.20; m.inputs['From Max'].default_value = .35; m.inputs['To Min'].default_value = .30; m.inputs['To Max'].default_value = 1.05; m.interpolation_type = 'SMOOTHSTEP'; l.new(g.outputs['Incoming'], s.inputs[0]); neg = n.new('ShaderNodeMath'); neg.operation = 'MULTIPLY'; neg.inputs[1].default_value = -1; l.new(s.outputs['Z'], neg.inputs[0]); l.new(neg.outputs[0], m.inputs['Value']); l.new(m.outputs['Result'], bg.inputs['Strength']); bg.inputs['Color'].default_value = (1, 1, 1, 1)
    vl = bpy.context.view_layer; vl.pass_alpha_threshold = .5
    for a in ('nrm', 'dat'): q = vl.aovs.add(); q.name = a; q.type = 'COLOR'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; cam.data.clip_end = 500; sc.collection.objects.link(cam); sc.camera = cam; return cam
def material(name, img, bark=False, tile=(1, 1), bentmix=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; n, l = t.nodes, t.links; n.clear(); out_ = n.new('ShaderNodeOutputMaterial'); N = lambda k, **a: (q := n.new(k), [setattr(q, i, v) for i, v in a.items()])[0]
    at = lambda name, kind='GEOMETRY': N('ShaderNodeAttribute', attribute_name=name, attribute_type=kind); mask, ord_, hue, cmb = at('mask'), at('ord'), at('hue'), N('ShaderNodeCombineColor'); inst = at('ord', 'OBJECT'); ih = at('hue', 'OBJECT'); bent = at('bent', 'OBJECT'); geo = N('ShaderNodeNewGeometry')
    def mix(a, b, k):  # a*(1-k)+b*k
        q = N('ShaderNodeMix'); q.inputs[0].default_value = k; l.new(a, q.inputs[2]); l.new(b, q.inputs[3]); return q.outputs[0]
    lum = N('ShaderNodeValue'); lum.outputs[0].default_value = 1.
    if img:
        tx = N('ShaderNodeTexImage', image=bpy.data.images.load(img, check_existing=True)); uv = N('ShaderNodeUVMap', uv_map='uv'); mp = N('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (*tile, 1); l.new(uv.outputs[0], mp.inputs[0]); l.new(mp.outputs[0], tx.inputs[0]); bw = N('ShaderNodeRGBToBW'); l.new(tx.outputs[0], bw.inputs[0]); a = (np.array(tx.image.pixels[:], np.float32).reshape(-1, 4)[:, :3] ** 2.2) @ [.2126, .7152, .0722]; mean = float(a[a > .004].mean()); k = N('ShaderNodeMath', operation='DIVIDE'); k.inputs[1].default_value = mean; l.new(bw.outputs[0], k.inputs[0]); lum = k
    wood = N('ShaderNodeValue'); wood.outputs[0].default_value = 1.; bright = N('ShaderNodeMix'); l.new(mask.outputs['Fac'], bright.inputs[0]); l.new((lum if bark else wood).outputs[0], bright.inputs[2]); l.new(lum.outputs[0], bright.inputs[3]); sc_ = N('ShaderNodeMath', operation='MULTIPLY'); sc_.inputs[1].default_value = REFL; l.new(bright.outputs[0], sc_.inputs[0]); col = N('ShaderNodeCombineColor'); [l.new(sc_.outputs[0], col.inputs[i]) for i in range(3)]
    d, tr, ms = N('ShaderNodeBsdfDiffuse'), N('ShaderNodeBsdfTranslucent'), N('ShaderNodeMixShader'); l.new(col.outputs[0], d.inputs[0]); l.new(col.outputs[0], tr.inputs[0]); tm = N('ShaderNodeMath', operation='MULTIPLY'); tm.inputs[1].default_value = 0 if bark else .42; l.new(mask.outputs['Fac'], tm.inputs[0]); l.new(tm.outputs[0], ms.inputs[0]); l.new(d.outputs[0], ms.inputs[1]); l.new(tr.outputs[0], ms.inputs[2]); l.new(ms.outputs[0], out_.inputs[0])
    # normal: the side of the leaf we see, leaning towards the open side of the crown
    vm = lambda op, *a: (q := N('ShaderNodeVectorMath', operation=op), [l.new(v, q.inputs[i]) if hasattr(v, 'links') else setattr(q.inputs[i], 'default_value', v) for i, v in enumerate(a)])[0]
    a1, a2 = vm('MULTIPLY', geo.outputs['Normal'], (1 - bentmix,) * 3), vm('MULTIPLY', bent.outputs['Vector'], (bentmix,) * 3); s = vm('NORMALIZE', vm('ADD', a1.outputs[0], a2.outputs[0]).outputs[0]); no = N('ShaderNodeOutputAOV', aov_name='nrm'); l.new(vm('MULTIPLY_ADD', s.outputs[0], (.5,) * 3, (.5,) * 3).outputs[0], no.inputs['Color'])
    l.new(mix(ord_.outputs['Fac'], inst.outputs['Fac'], .6 if bentmix else 0.), cmb.inputs[0]); l.new(mix(hue.outputs['Fac'], ih.outputs['Fac'], .6 if bentmix else 0.), cmb.inputs[1]); l.new(mask.outputs['Fac'], cmb.inputs[2]); do = N('ShaderNodeOutputAOV', aov_name='dat'); l.new(cmb.outputs[0], do.inputs['Color']); return m
def mesh(name, t, mats, mat_of=None):
    m = bpy.data.meshes.new(name); m.from_pydata(B(t['v']).tolist(), [], t['f'].tolist()); lay = m.uv_layers.new(name='uv'); idx = np.empty(len(m.loops), int); m.loops.foreach_get('vertex_index', idx); lay.data.foreach_set('uv', t['uv'][idx].astype(np.float32).ravel())
    for k in ('ord', 'hue', 'mask'): m.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', t[k].astype(np.float32))
    for q in mats: m.materials.append(q)
    m.polygons.foreach_set('use_smooth', np.ones(len(m.polygons), bool)); m.update(); return m
def leaf_meshes():
    L = json.load(open(f'{out}/leaves.json')); R = {}
    for k, s in L.items():
        o = []
        for q in s['leaves']:
            p = np.array(q['p']); n = len(p); mid = np.array([[0, y] for y in (.15, .35, .55, .75)]); V, _, F, orig, _, _ = delaunay_2d_cdt([Vector(v) for v in np.concatenate([p, mid])], [], [list(range(n))], 1, 1e-5); V = np.array([v[:] for v in V]); b, t = np.array(q['b']), np.array(q['t']); d = t - b; asp = 1.  # photo coordinates: along the leaf, and across at a right angle
            img = bpy.data.images.load(s['img'], check_existing=True); ax = img.size[1] / img.size[0]; dd = d * [1, ax]; pr = np.array([-dd[1], dd[0]]) / [1, ax]; uv = b + V[:, 1:2] * d + V[:, 0:1] * pr; F = [[f[0], f[i], f[i + 1]] for f in F for i in range(1, len(f) - 1)]; o.append({'v': V, 'f': np.array(F), 'uv': uv})
        R[k] = (s['img'], o)
    return R
def shoot(cam, path, res, frame, az=0., spp=48, dist=60):
    """frame: x0, x1, y0, y1 in metres, y up; az: which way round the tree the camera stands"""
    x0, x1, y0, y1 = frame; sc.render.resolution_x, sc.render.resolution_y = res; sc.render.resolution_percentage = 100; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.ortho_scale = x1 - x0; sc.cycles.samples = spp
    rt, to = np.array([math.cos(az), 0, -math.sin(az)]), np.array([math.sin(az), 0, math.cos(az)]); c = rt * (x0 + x1) / 2 + np.array([0, (y0 + y1) / 2, 0]) + to * dist; cam.location = B(c[None])[0]; cam.rotation_euler = (math.pi / 2, 0, az)
    im = sc.render.image_settings
    if hasattr(im, 'media_type'): im.media_type = 'MULTI_LAYER_IMAGE'
    im.file_format = 'OPEN_EXR_MULTILAYER'; im.color_depth = '32'; sc.render.filepath = path + '.exr'; bpy.ops.render.render(write_still=True); import OpenImageIO as oi; f = oi.ImageInput.open(path + '.exr'); px, ch = [], {}; i = 0
    while f.seek_subimage(i, 0):  # one part per render pass
        sp = f.spec(); a = f.read_image(i, 0, 0, sp.nchannels, 'float'); [(ch.setdefault(n.replace('ViewLayer.', ''), len(px)), px.append(a[..., j])) for j, n in enumerate(sp.channelnames)]; i += 1
    f.close(); os.remove(path + '.exr')
    g = lambda n: px[ch[n]]; al = np.clip(g('Combined.A'), 0, 1); s = 1 / np.maximum(al, 1e-3); nr = np.stack([g('nrm.R'), g('nrm.G'), g('nrm.B')], 2) * s[..., None] * 2 - 1; nr = np.stack([nr[..., 0], nr[..., 2], -nr[..., 1]], 2); nr /= np.maximum(np.linalg.norm(nr, axis=2, keepdims=True), 1e-6)
    d = dict(shade=g('Combined.G') * s / REFL, alpha=al, nx=nr @ rt, ny=nr[..., 1], ord=g('dat.R') * s, hue=g('dat.G') * s, mask=g('dat.B') * s); np.savez_compressed(path + '.npz', **{k: v.astype(np.float16) for k, v in d.items()}); return d
def twig_mesh(k, LM):
    q = dict(SP.TWIGS[k]); kind = q.pop('kind'); leaf = q.pop('leaf', None); return (W.broad(leaves=LM[leaf][1], **q), LM[leaf][0]) if kind == 'broad' else ({'needles': W.needles, 'spray': W.spray, 'frond': W.frond, 'fan': W.fan, 'moss': W.moss}[kind](**q), None)
cam = setup(); LM = leaf_meshes(); t0 = time.time()
if what == 'twigs':
    for k in names or SP.TWIGS:
        t, img = twig_mesh(k, LM); ob = bpy.data.objects.new(k, mesh(k, t, [material('m_' + k, img)])); sc.collection.objects.link(ob); shoot(cam, f'{out}/twig_{k}', (512, 512), (-.55, .55, -.05, 1.05), 0, 96, 4)
        if (t['mask'] < .5).any() and SP.TWIGS[k]['kind'] == 'broad': b = {**t, 'f': t['f'][(t['mask'][t['f'][:, 0]] < .5)]}; ob.data = mesh(k + 'b', b, [material('mb_' + k, None)]); shoot(cam, f'{out}/twig_{k}_bare', (512, 512), (-.55, .55, -.05, 1.05), 0, 64, 4)
        bpy.data.objects.remove(ob); print('TWIG', k, len(t['v']), len(t['f']), round(time.time() - t0), flush=True)
else:
    for k in names or SP.TREES:
        q = SP.TREES[k]; tr = q['grow'](); an = tr['anchors']; h = tr['h']; M = W.Mesh(); [W.tube(M, p, r, 9 if r[0] > .12 else 5 if r[0] > .04 else 3, vs=.4) for p, r in tr['branches']]; wt = M.out(); bark = material('bark_' + k, f"{src}/bark/{q['bark']}_diff.jpg", True, bentmix=.001); objs = [bpy.data.objects.new('wood', mesh('wood', wt, [bark]))]; objs[0]['bent'] = (0., 0., 1.); objs[0]['ord'] = 0.; objs[0]['hue'] = .5; sc.collection.objects.link(objs[0]); Me, Mb = [], []
        for i, tn in enumerate(q['twigs']): t, img = twig_mesh(tn, LM); Me.append(mesh(tn, t, [material('m_' + tn, img, bentmix=.5)])); Mb.append(mesh(tn + 'b', {**t, 'f': t['f'][(t['mask'][t['f'][:, 0]] < .5)]}, [material('mb_' + tn, None, bentmix=.3)]))
        x = np.cross(an['dir'], an['nrm']); R = np.stack([B(x), B(an['dir']), B(an['nrm'])], 2)  # columns: where the twig's x, y, z go
        from mathutils import Matrix
        fix = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))  # twig meshes were already turned z up
        rng = np.random.default_rng(5)
        for i in range(len(x)): o = bpy.data.objects.new('t', Me[an['var'][i]]); s = float(an['size'][i]); m4 = (Matrix(R[i].tolist()) @ fix).to_4x4() @ Matrix.Scale(s, 4); m4.translation = B(an['pos'][i:i + 1])[0]; o.matrix_world = m4; bn = B(an['bent'][i:i + 1])[0]; o['bent'] = tuple(float(v) for v in bn); o['ord'] = float(an['order'][i]); o['hue'] = float(rng.random()); sc.collection.objects.link(o); objs.append(o)
        frame = q['frame'](tr); res = q['res']; np.savez_compressed(f'{out}/tree_{k}_geo.npz', frame=frame, h=h, n=len(tr['branches']), **{f'a_{a}': v for a, v in an.items()}, **{f'b{i}': np.concatenate([p, r[:, None]], 1).astype(np.float32) for i, (p, r) in enumerate(tr['branches'])})
        for v in range(4):
            shoot(cam, f'{out}/tree_{k}_{v}', res, frame, v * math.pi / 4, q.get('spp', 40))
        if q.get('bare'):
            for i, o in enumerate(objs[1:]): o.data = Mb[an['var'][i]]
            for v in range(4): shoot(cam, f'{out}/tree_{k}_{v}_bare', res, frame, v * math.pi / 4, 40)
        for o in objs: bpy.data.objects.remove(o)
        print('TREE', k, len(tr['branches']), len(x), 'frame', np.round(frame, 1), round(time.time() - t0), flush=True)
