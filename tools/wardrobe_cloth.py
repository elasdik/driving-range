"""Blender side of build_wardrobe.py: simulates one garment as cloth. blender -b --factory-startup -P wardrobe_cloth.py -- job.pkl result.npy
job: v (points, metres, y up), q (quads), pin (0..1 per point), frames, set (cloth settings), gravity, body (v, f) and gap for collisions."""
import bpy, sys, pickle, time, numpy as np
src, dst = sys.argv[sys.argv.index('--') + 1:]; J = pickle.load(open(src, 'rb')); sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
up = lambda v: np.c_[v[:, 0], -v[:, 2], v[:, 1]]
if J.get('mode') == 'ao':                            # how much open sky each point sees: rays into its hemisphere, 12 cm at most
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    v, n = np.asarray(J['v'], float), np.asarray(J['n'], float); bv, bf = J['body']; t = BVHTree.FromPolygons(np.vstack([v, bv]).tolist(), J['q'].tolist() + (np.asarray(bf) + len(v)).tolist()); r = np.random.default_rng(3); d = r.normal(0, 1, (22, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); out = np.empty(len(v)); hit = t.ray_cast
    for i in range(len(v)):
        a = n[i] * 1.02 + d; a /= np.linalg.norm(a, axis=1, keepdims=True); o = Vector(v[i] + n[i] * .0015); s_ = 0.
        for x in a: h = hit(o, Vector(x), .12)[3]; s_ += 1 if h is None else (h / .12) ** .7
        out[i] = s_ / len(a)
    np.save(dst, out); print('cloth done', src); sys.exit(0)
def mesh(name, v, f):
    me = bpy.data.meshes.new(name); me.from_pydata(up(np.asarray(v, float)).tolist(), [], np.asarray(f).tolist()); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
o = mesh('cloth', J['v'], J['q'])
if J.get('body'):
    b = mesh('body', *J['body']); b.modifiers.new('c', 'COLLISION'); c = b.collision; c.thickness_outer = J.get('gap', .003); c.cloth_friction = J.get('friction', 8); c.damping = .6
g = o.vertex_groups.new(name='pin'); pin = np.asarray(J['pin'], float)
for w in np.unique(np.round(pin[pin > 0], 2)): g.add(np.where(np.round(pin, 2) == w)[0].tolist(), float(w), 'REPLACE')
m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.vertex_group_mass = 'pin'; s.effector_weights.gravity = J.get('gravity', 1)
for k, x in J['set'].items(): setattr(s, k, x)
if J.get('slack') is not None:                       # extra length per point, 0..1 of shrink_max..shrink_min
    h = o.vertex_groups.new(name='slack')
    for w in np.unique(np.round(J['slack'], 2)): h.add(np.where(np.round(J['slack'], 2) == w)[0].tolist(), float(w), 'REPLACE')
    s.vertex_group_shrink = 'slack'
k = m.collision_settings; k.use_collision = bool(J.get('body')); k.distance_min = J.get('gap', .003); k.collision_quality = 3; k.use_self_collision = bool(J.get('self')); k.self_distance_min = .002
m.point_cache.frame_start, m.point_cache.frame_end = 1, J['frames']; sc.frame_start, sc.frame_end = 1, J['frames']
t0 = time.time()
for f in range(1, J['frames'] + 1): sc.frame_set(f)
print('seconds', round(time.time() - t0, 1), 'points', len(J['v']))
e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); p = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', p); p = p.reshape(-1, 3); np.save(dst, np.c_[p[:, 0], p[:, 2], -p[:, 1]]); print('cloth done', src)
