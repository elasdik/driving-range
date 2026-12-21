/* Broadleaf trees for the seasons: a real branching skeleton that can stand bare, carry autumn leaves or blossom. tools/bake_season.py turns them into
   sprites; near the camera the game can draw them as models (fetched only then). Vertex colours are not colours but data: [shade, which of the tree's two
   leaf colours 0..1, 1 on leaves and 0 on bark], so one shape serves every colour (Season.SHADE in js/season.js). uv.x of a leaf is its place in the order of
   falling, evenly spread over 0..1: drawing only those below 0.4 leaves exactly 40 % of the leaves on, the low inner ones and whole clumps last. */
(() => {
const { rng, Geo, tube } = Flora, V = (x, y, z) => new THREE.Vector3(x, y, z), S = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** o: h height, wide half width / h, bare height of the lowest limb / h, leader: trunk runs to the top (else it forks into heavy limbs), limbs, rise: how steeply they climb, flat: branches level out in tiers,
 *  stems, leaf {n per twig, size, w, up, keep share of twigs in leaf, low: only the low inner twigs keep theirs}, lod: fewer and larger leaves and twigs */
function tree(seed, o, lod = 1) {
  const r = rng(seed), trunk = new Geo(), leaf = new Geo(), { h, wide, bare, leader = 1, limbs = 16, rise = .55, flat = 0, stems = 1, sub = 7, top = .5 } = o, L = o.leaf, cy = h * (bare + (1 - bare) * top), twigs = [], order = [], R1 = rng(seed + 999);
  // the crown as an egg: how far out a point is, 0 the middle and 1 the skin
  const out = p => { const y = p.y - cy, ry = y > 0 ? h - cy : cy - h * bare * .75; return Math.sqrt((p.x * p.x + p.z * p.z) / (h * wide) ** 2 + (y / ry) ** 2); };
  const reach = (p, d) => { let l = 0; const q = p.clone(); while (out(q) < 1 && l < h || l < h * .15) { q.addScaledVector(d, .2); l += .2; } return l; };
  const bark = (p, rad) => .62 + .38 * S(0, .8, p.y / h) - .22 * S(.9, .2, out(p)) * (p.y > h * bare ? 1 : 0) + (rad < .02 ? -.16 : 0);
  const stick = (pts, r0, r1) => { const n = r0 > .12 ? 10 : r0 > .04 ? 6 : 3; tube(trunk, pts, t => r0 + (r1 - r0) * t, t => [bark(pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))], r0) * (.9 + r() * .2), .5, 0], n); };
  const branch = (p0, d0, len, rad, lev, mid) => { // lev 1 limb, 2 branch, 3 spray, 4 twig
    const n = lev < 3 ? 7 : lev === 3 ? 4 : 2, pts = [p0.clone()], dirs = [], d = d0.clone(), p = p0.clone(), kink = [.30, .30, .42, .5][lev - 1];
    for (let i = 0; i < n; i++) { d.x += (r() - .5) * kink; d.z += (r() - .5) * kink; d.y += (r() - .5) * kink + (lev < 4 ? (flat ? -d.y * flat * .5 : .07) : .03); d.normalize(); p.addScaledVector(d, len / n); pts.push(p.clone()); dirs.push(d.clone()); if (out(p) > 1.02 && lev < 4) break; }
    if (lev === 4 && out(p0) < .45 + .4 * r()) { twigs.push({ pts, mid, lev }); return; } // the middle of a crown is open: twigs crowd towards the light
    if (lod > 1 && lev === 4) { const e = pts.at(-1), w = V(d.z, .3, -d.x).normalize().multiplyScalar(rad * 2.2), c = [bark(e, 0), .5, 0], q = V(0, 1, 0); trunk.tri(trunk.v(p0.clone().sub(w), q, c), trunk.v(p0.clone().add(w), q, c), trunk.v(e, q, c)); } else stick(pts, rad, rad * (lev < 3 ? .32 : .45));
    if (lev >= 3) twigs.push({ pts, mid, lev }); if (lev === 4) return; const m = lev === 1 ? mid : null, kids = lev === 1 ? sub + 2 : lev === 2 ? sub : Math.max(2, Math.round((o.twig ?? 5) / Math.sqrt(lod))), N = dirs.length;
    for (let k = 0; k < kids; k++) { const t = lev === 1 ? .28 + .72 * (k + r() * .5) / kids : .18 + .82 * (k + r() * .6) / kids, i = Math.min(N - 1, t * N | 0), b = pts[i].clone().lerp(pts[i + 1], t * N - i > 1 ? 1 : t * N - i), a = k * 2.4 + r() * 1.2, ax = dirs[i], u = ax.clone().cross(V(.13, 1, .21)).normalize(), v = u.clone().cross(ax), sp = (lev === 3 ? .75 : .62) + r() * .35;
      const e = ax.clone().multiplyScalar(Math.cos(sp)).addScaledVector(u, Math.sin(sp) * Math.cos(a)).addScaledVector(v, Math.sin(sp) * Math.sin(a) * (1 - flat * .75)); e.y += .10; const l = len * [.52, .50, .46][lev - 1] * (1.15 - .55 * t) * (.75 + r() * .5); branch(b, e.normalize(), l, rad * (1 - .62 * t) * [.52, .5, .55][lev - 1] + .002, lev + 1, m || b.clone().addScaledVector(e, l * .55)); }
  };
  for (let s = 0; s < stems; s++) {
    const a0 = s * 2.4 + r(), sp = stems > 1 ? .28 : 0, pts = [V(Math.cos(a0) * sp * .4, 0, Math.sin(a0) * sp * .4)], n = 12, H = h * (leader ? .93 : bare + .10), R = .021 * h / Math.sqrt(stems) * (leader ? 1 : 1.12), lean = V(Math.cos(a0) * sp + (r() - .5) * .12, 1, Math.sin(a0) * sp + (r() - .5) * .12), k = V((r() - .5) * .05, 0, (r() - .5) * .05).multiplyScalar(h);
    for (let i = 1; i <= n; i++) { const t = i / n; pts.push(pts[0].clone().addScaledVector(lean, H * t).addScaledVector(k, Math.sin(t * 5 + s)).add(V((r() - .5) * .012 * h, 0, (r() - .5) * .012 * h))); }
    tube(trunk, pts, t => R * (1 + .55 * Math.exp(-t * (leader ? 34 : 13))) * (leader ? 1 - .93 * t : 1 - .25 * t), t => [(.60 + .3 * t) * (.92 + r() * .16), .5, 0], 12); const at = t => { const q = t * n, i = Math.min(n - 1, q | 0); return pts[i].clone().lerp(pts[i + 1], q - i); }, m = limbs / stems;
    for (let i = 0; i < m; i++) { const t = (i + r() * .6) / m, y = leader ? (bare + (.95 - bare) * Math.pow(t, 1.25)) / .93 : .72 + .28 * t, b = at(Math.min(.995, y)), a = i * 2.4 + r() * .7 + a0, el = rise + (leader ? .50 * t : 1.05 * ((i * .4142 + r() * .12) % 1) - .20), d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), pr = leader ? h * wide * (1.12 * Math.pow(Math.sin(Math.PI * (.20 + .75 * t)), .7)) : reach(b, d) * .66; branch(b, d, pr * (.8 + r() * .35), leader ? R * (.42 - .25 * t) + .012 : R * (.48 - .16 * r()), 1, null); }
  }
  if (L) { const r = R1, kk = Math.pow(lod, .55); for (const w of twigs) { if (r() > (L.keep ?? 1)) continue; // its own dice, so the branches are the same with and without leaves
    const puff = r(), hold = r(), mid = w.mid || w.pts[0], n = L.n * (w.lev === 3 ? 1.6 : 1) * (.6 + r() * .8) / lod; for (let i = 0; i < n || i === 0 && r() < n; i++) {
      const t = L.hug ? r() : .25 + r() * .85, k = Math.min(w.pts.length - 2, t * (w.pts.length - 1) | 0), c = w.pts[k].clone().lerp(w.pts[k + 1], t * (w.pts.length - 1) - k).add(V(r() - .5, r() - .45, r() - .5).multiplyScalar(L.spread ?? .55)), e = out(c), a = c.clone().sub(V(0, cy, 0)); a.x /= wide * h; a.z /= wide * h; a.y /= h * .5 * (1 - bare); a.normalize(); const q = c.clone().sub(mid).normalize(), nn = a.clone().multiplyScalar(.75).addScaledVector(q, .7).add(V(0, .25, 0)).normalize();
      const dir = V(r() - .5, r() - .5 - (L.droop ?? .15) + (L.up ?? 0), r() - .5).addScaledVector(a, .35).normalize(), len = L.size * (.65 + r() * .7) * kk, side = dir.clone().cross(V(r() - .5, r() - .5, r() - .5)).normalize().multiplyScalar(len * (L.w ?? .32) * (.75 + r() * .5));
      const lump = S(-.75, .8, q.y + a.y * .3), deep = S(.35, .95, e), high = S(h * bare * .8, h, c.y), sh = (.40 + .60 * lump) * (.52 + .48 * deep) * (.66 + .40 * high) * (.80 + r() * .4), va = Math.max(0, Math.min(1, puff * .42 + r() * .30 + .34 * S(.4, 1, e) * (.4 + .6 * high) - .04)), C = [sh, va, 1], C2 = [sh * 1.15, va, 1];
      const o0 = c.clone().addScaledVector(dir, -len * .5), m = o0.clone().addScaledVector(dir, len * .45), A = leaf.v(o0, nn, C), B = leaf.v(m.clone().add(side), nn, C2), D = leaf.v(m.clone().sub(side), nn, C2), E = leaf.v(o0.clone().addScaledVector(dir, len), nn, C2); leaf.tri(A, B, D); leaf.tri(B, E, D); order.push([hold * .55 + r() * .30 + .35 * S(.5, 1.05, e) * (.35 + .65 * high), A]);
    } }
    order.sort((a, b) => a[0] - b[0]).forEach(([, v], i) => { for (let k = 0; k < 4; k++) leaf.u[(v + k) * 2] = (i + .5) / order.length; }); }
  return { trunk: trunk.build(), leaf: leaf.p.length ? leaf.build() : null };
}
const OAK = { h: 15, wide: .52, bare: .16, leader: 0, limbs: 11, rise: .55, sub: 8, top: .42 }, MAPLE = { h: 17, wide: .36, bare: .15, limbs: 20, rise: .62, sub: 7, top: .42 }, POPLAR = { h: 21, wide: .25, bare: .22, limbs: 24, rise: .72, sub: 6, top: .45 };
const at = (seed, o, leaf) => lod => tree(seed, { ...o, leaf }, lod);
window.SeasonTrees = { // broad: oak, maple, tulip poplar and an open-crowned maple, for fall and winter. spring: dogwood, redbud, cherry and an oak in new leaf
  broad: [at(7, { ...OAK, twig: 8 }, { n: 7.5, size: .23 }), at(21, { ...MAPLE, twig: 8 }, { n: 6.5, size: .22 }), at(33, { ...POPLAR, twig: 8 }, { n: 8, size: .24 }), at(45, { ...MAPLE, h: 15, wide: .44, bare: .17, twig: 8 }, { n: 4.4, size: .22, keep: .85 })],
  spring: [at(61, { h: 6, wide: .60, bare: .20, limbs: 17, rise: .30, flat: .7, sub: 7, top: .45 }, { n: 8, size: .115, w: .48, up: .5, spread: .22 }), at(73, { h: 6.5, wide: .56, bare: .12, leader: 0, stems: 3, limbs: 13, rise: .8, sub: 7, top: .5 }, { n: 8, size: .085, w: .45, hug: 1, spread: .09 }), at(85, { h: 7.5, wide: .52, bare: .18, leader: 0, limbs: 11, rise: .55, sub: 8, top: .45 }, { n: 15, size: .115, w: .48, spread: .36 }), at(97, { ...OAK, h: 16, wide: .46 }, { n: 5, size: .19, spread: .5 })] };
})();
