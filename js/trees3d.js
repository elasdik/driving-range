/* Trees that only exist as baked sprites (see tools/bake_coast.py): Monterey cypress and pine, oaks, loblolly pine, coastal scrub.
   Every crown is a skeleton of limbs carrying puffs of small leaves; shade inside the crown is painted into the colours. */
(() => {
const { rng, Geo, tube } = Flora, V = (x, y, z) => new THREE.Vector3(x, y, z), S = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function maker(seed, pal, leafL, leafW, droop = 0) {
  const K = window.TREE_LOD || 1, kk = Math.pow(K, .3); leafL *= kk; leafW *= kk; const r = rng(seed), trunk = new Geo(), leaf = new Geo(), puffs = [];
  const limb = (a, b, r0, r1, sag = 0, n = 7) => { const pts = [], k = V((r() - .5), (r() - .5) * .4, (r() - .5)).multiplyScalar(a.distanceTo(b) * .16); for (let i = 0; i <= n; i++) { const t = i / n, q = a.clone().lerp(b, t), w = Math.sin(t * Math.PI); q.addScaledVector(k, w); q.y -= sag * w; pts.push(q); } tube(trunk, pts, t => (r0 + (r1 - r0) * t) * (1 + .10 * Math.sin(t * 17 + r0 * 90)), t => { const j = .85 + .3 * Math.sin(t * 43 + r0 * 50) * .5; return pal.bark.map(c => c * j * .62); }, 9); return pts; };
  const puff = (c, rx, ry, n, lift = 0) => { for (let i = 0; i < 7; i++) { const a = r() * 6.2832, d = Math.sqrt(r()) * .78, s = i ? .34 + r() * .30 : .62; puffs.push({ c: c.clone().add(V(Math.cos(a) * d * rx, (r() - .45) * ry * 1.1, Math.sin(a) * d * rx)), rx: rx * s, ry: ry * s * (1 + r() * .5), n: n * s * .62 | 0, lift }); } }; // a ragged cluster, not a smooth ball
  const grow = () => { // leaves last, so each knows how deep in the crown it sits
    let lo = 1e9, hi = -1e9, w = 0; for (const p of puffs) { lo = Math.min(lo, p.c.y - p.ry); hi = Math.max(hi, p.c.y + p.ry); w = Math.max(w, Math.hypot(p.c.x, p.c.z) + p.rx); }
    for (const p of puffs) { const tone = .82 + r() * .36, warm = r(); for (let i = 0, n = Math.max(4, p.n / K | 0); i < n; i++) {
      const y = r() * 2 - 1, a = r() * 6.2832, q = Math.sqrt(1 - y * y), d = V(Math.cos(a) * q, y, Math.sin(a) * q), k = .45 + .6 * Math.pow(r(), .45), o = V(p.c.x + d.x * p.rx * k, p.c.y + d.y * p.ry * k * (y < 0 ? .7 : 1), p.c.z + d.z * p.rx * k), n = V(d.x / p.rx, d.y / p.ry + .25 / p.ry, d.z / p.rx).normalize();
      const dir = n.clone().multiplyScalar(.8).add(V(r() - .5, r() - .5 + p.lift - droop, r() - .5).multiplyScalar(1.7)).normalize(), side = dir.clone().cross(V(r() - .5, r() - .5, r() - .5)).normalize().multiplyScalar(leafW * (.7 + r() * .6)), L = leafL * (.6 + r() * .8);
      const under = S(-.9, .55, y), deep = S(.45, .95, k), high = S(lo, hi, o.y), sh = (.30 + .70 * under) * (.55 + .45 * deep) * (.62 + .46 * high) * tone * (.75 + r() * .5), t = Math.min(1, warm * .5 + r() * .5), c = pal.leaf.map((v, j) => (v + (pal.tip[j] - v) * t) * sh), c2 = c.map(v => v * 1.2);
      const A = leaf.v(o.clone().sub(side), n, c), B = leaf.v(o.clone().add(side), n, c), m = o.clone().addScaledVector(dir, L * .6), C = leaf.v(m.clone().sub(side), n, c2), D = leaf.v(m.clone().add(side), n, c2), E = leaf.v(o.clone().addScaledVector(dir, L), n, c2); leaf.tri(A, B, C); leaf.tri(B, D, C); leaf.tri(C, D, E);
    } }
    return { trunk: trunk.build(), leaf: leaf.build() };
  };
  return { r, limb, puff, grow };
}
/** Monterey cypress: heavy leaning trunk, flat plates of foliage streaming away from the sea wind (+x) */
function cypress(seed, { h = 10, wind = 1, spread = 1, plates = 15 } = {}) {
  const m = maker(seed, { bark: [.22, .18, .145], leaf: [.030, .052, .022], tip: [.070, .098, .034] }, .34, .040), { r, limb, puff } = m, fork = V(.10 * h * wind, h * (.26 + r() * .06), 0); limb(V(0, 0, 0), fork, .044 * h, .030 * h, 0, 9); if (r() < .7) limb(V(-.35, 0, .2), fork.clone().add(V(-.5, .7, .2)), .03 * h, .02 * h);
  for (let i = 0; i < plates; i++) {
    const t = i / (plates - 1), a = i * 2.4 + r(), lay = .50 + .46 * Math.pow(t, .8), R = h * .62 * spread * Math.sqrt(1 - Math.pow(t, 2.2) * .75) * (.55 + r() * .45), e = V(Math.cos(a) * R + wind * h * (.10 + .20 * t), h * lay - .05 * h * r(), Math.sin(a) * R * .7), k = fork.clone().lerp(e, .45).add(V(0, h * .04, 0)); limb(fork, k, .013 * h, .009 * h); limb(k, e, .009 * h, .003 * h, -.1);
    const w = h * (.17 + r() * .09) * (1 - .25 * t); puff(e.clone().add(V(0, .04 * h, 0)), w, w * (.34 + r() * .14), 2400, .15); for (let q = 0; q < 3; q++) puff(e.clone().lerp(k, .25 + r() * .35).add(V((r() - .5) * w * 1.3, w * (.15 + r() * .25), (r() - .5) * w)), w * (.5 + r() * .25), w * (.22 + r() * .1), 900, .15);
  }
  return m.grow();
}
/** needled pine with a rounded crown: Monterey (dense, low crown) or loblolly (tall bare trunk, open top) */
function roundPine(seed, { h = 18, bare = .34, wide = .30, n = 30, size = .13, pal } = {}) {
  const m = maker(seed, pal, .30, .022, .05), { r, limb, puff } = m, top = V((r() - .5) * .05 * h, h * .93, 0), tr = limb(V(0, 0, 0), top, .021 * h, .004 * h, 0, 14), at = t => { const k = t * 14, i = Math.min(13, k | 0); return tr[i].clone().lerp(tr[i + 1], k - i); };
  for (let i = 0; i < n; i++) { const t = Math.min(1, (i + r() * 2.4) / n), y = bare + (.97 - bare) * t, o = at(Math.min(.999, y / .95)), a = i * 2.4 + r() * .8, prof = Math.pow(Math.sin(Math.PI * Math.min(1, .16 + .80 * t)), .7), R = h * wide * prof * (.55 + r() * .55), e = o.clone().add(V(Math.cos(a) * R, R * (.10 + .35 * t) - .02 * h, Math.sin(a) * R)); limb(o, e, .0052 * h * (1.2 - t), .0015 * h, R * .05, 5); const w = h * size * (.6 + r() * .5) * (1 - .35 * t); puff(e, w, w * .62, 1500, .25); puff(o.clone().lerp(e, .6).add(V(0, w * .2, 0)), w * .75, w * .5, 900, .25); }
  puff(top.clone().add(V(0, .01 * h, 0)), h * size * .6, h * size * .7, 1300, .4); return m.grow();
}
/** broad crown of an oak or maple */
function broadleaf(seed, { h = 16, bare = .20, wide = .46, n = 34, pal, oval = 1 } = {}) {
  const m = maker(seed, pal, .30, .085, .10), { r, limb, puff } = m, fork = V((r() - .5) * .6, h * (bare + .08), 0); limb(V(0, 0, 0), fork, .030 * h, .022 * h, 0, 8); const c = V(0, h * (.5 + bare * .5), 0), ry = h * (.5 - bare * .5);
  for (let i = 0; i < n; i++) { const y = 1 - 1.75 * (i + .5) / n, a = i * 2.4 + r() * .6, q = Math.sqrt(Math.max(.05, 1 - y * y)) * (y < 0 ? 1 : oval), k = .72 + r() * .2, e = V(Math.cos(a) * q * h * wide * k, c.y + y * ry * k, Math.sin(a) * q * h * wide * k); limb(fork, e, .011 * h, .002 * h, -.2, 6); const w = h * (.12 + r() * .06); puff(e, w, w * .80, 1500); if (i % 3 === 0) puff(e.clone().multiplyScalar(.6).add(V(0, c.y * .4, 0)), w * 1.1, w, 900); }
  return m.grow();
}
/** wind-cut coastal scrub: a low mound of grey-green clumps */
function scrub(seed) { const m = maker(seed, { bark: [.14, .11, .08], leaf: [.060, .075, .032], tip: [.125, .135, .060] }, .12, .020), { r, limb, puff } = m; for (let i = 0; i < 22; i++) { const x = (r() - .5) * 2.8, z = (r() - .5) * 1.5, y = (1.05 - x * x * .28) * (.35 + r() * .55); limb(V(x * .5, 0, z * .5), V(x, y, z), .018, .006); puff(V(x, y, z), .34 + r() * .2, .24 + r() * .12, 1500, .3); } return m.grow(); }
const MONTEREY = { bark: [.15, .105, .08], leaf: [.034, .058, .022], tip: [.075, .105, .036] }, LOB = { bark: [.24, .165, .115], leaf: [.045, .080, .026], tip: [.10, .145, .045] }, OAK = { bark: [.17, .145, .12], leaf: [.048, .085, .022], tip: [.105, .155, .040] }, MAPLE = { bark: [.20, .18, .16], leaf: [.060, .105, .026], tip: [.13, .19, .050] };
window.Trees = { cypA: () => cypress(3, { h: 9, wind: 1.1, spread: 1.15, plates: 15 }), cypB: () => cypress(11, { h: 12, wind: .35, spread: .72, plates: 20 }), mpine: () => roundPine(5, { h: 17, pal: MONTEREY }), scrub: () => scrub(4), oak: () => broadleaf(7, { h: 15, pal: OAK }), maple: () => broadleaf(21, { h: 18, wide: .33, bare: .18, n: 38, pal: MAPLE, oval: .9 }), lobA: () => roundPine(9, { h: 24, bare: .56, wide: .20, n: 22, size: .095, pal: LOB }), lobB: () => roundPine(31, { h: 26, bare: .48, wide: .17, n: 26, size: .085, pal: LOB }) };
})();
