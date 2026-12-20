/* Procedural Florida trees: palms used as real geometry near the tee, pines and palmettos baked into the distant tree atlas. */
(() => {
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const V = (x, y, z) => new THREE.Vector3(x, y, z);
class Geo { // tiny triangle accumulator with vertex colours
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; }
  v(p, n, c, u = 0, w = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c[0], c[1], c[2]); this.u.push(u, w); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); return g; }
}
function tube(g, pts, rad, col, seg = 14, vScale = 1) { // swept tube along points
  let prev = null, len = 0;
  pts.forEach((p, k) => {
    const t = (pts[Math.min(k + 1, pts.length - 1)].clone().sub(pts[Math.max(k - 1, 0)])).normalize(), a = V(1, 0, 0).addScaledVector(t, -t.x).normalize(), b = t.clone().cross(a), ring = []; if (k) len += p.distanceTo(pts[k - 1]);
    for (let s = 0; s <= seg; s++) { const th = s / seg * Math.PI * 2, n = a.clone().multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th)); ring.push(g.v(p.clone().addScaledVector(n, rad(k / (pts.length - 1))), n, col(k / (pts.length - 1)), s / seg * 2, len * vScale)); }
    if (prev) for (let s = 0; s < seg; s++) { g.tri(prev[s], ring[s], prev[s + 1]); g.tri(prev[s + 1], ring[s], ring[s + 1]); } prev = ring;
  });
}
/** Feather palm like the ones by the clubhouse: ringed grey trunk, green crownshaft, drooping plumes, a few dead fronds. */
function palm(seed, { h = 8, fronds = 22, leaflets = 46 } = {}) {
  const r = rng(seed), trunk = new Geo(), leaf = new Geo(), lean = (r() - .5) * .7, az = r() * 6.28, pts = [];
  for (let k = 0; k <= 18; k++) { const t = k / 18; pts.push(V(Math.cos(az) * lean * t * t, h * t, Math.sin(az) * lean * t * t)); }
  tube(trunk, pts, t => .165 * (1 + .55 * Math.exp(-t * 16) + .10 * Math.sin(t * 3) - .28 * t) * (1 + .018 * Math.sin(t * h * 26)), t => { const s = .36 + .05 * Math.sin(t * h * 26) - .10 * (1 - Math.min(1, t * 6)); return [s, s * .97, s * .93]; }, 16, .55);
  const top = pts.at(-1), shaft = []; for (let k = 0; k <= 6; k++) shaft.push(top.clone().add(V(0, k / 6 * 1.0, 0))); tube(leaf, shaft, t => .125 * (1 + .22 * Math.sin(t * Math.PI)) * (1 - .45 * t), () => [.11, .19, .045], 12);
  const crown = top.clone().add(V(0, .95, 0));
  for (let f = 0; f < fronds; f++) {
    const dead = f >= fronds - 2, a = f * 2.399 + r() * .5, up = dead ? -1.0 - r() * .3 : 1.18 - 1.45 * (f / (fronds - 2)) + (r() - .5) * .16, L = (dead ? 1.9 : 2.75) * (.88 + r() * .24), n = 16, spine = []; let d = V(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up)), p = (dead ? top.clone().add(V(0, .12, 0)) : crown.clone()).addScaledVector(d, .06);
    for (let k = 0; k <= n; k++) { spine.push(p.clone()); p = p.clone().addScaledVector(d, L / n); d.y -= (dead ? .06 : .105 + .05 * (k / n)); d.normalize(); }
    const base = dead ? [.17, .105, .045] : [.062 + r() * .03, .125 + r() * .04, .026], side = V(-Math.sin(a), 0, Math.cos(a)); tube(leaf, spine, t => .021 * (1 - .85 * t), () => dead ? [.17, .11, .06] : [.15, .19, .05], 5);
    for (let l = 2; l < leaflets; l++) for (const s of [-1, 1]) {
      const t = l / leaflets, k = t * n, i = Math.min(n - 1, k | 0), o = spine[i].clone().lerp(spine[i + 1], k - i), ax = spine[i + 1].clone().sub(spine[i]).normalize(), ll = (.62 * Math.pow(Math.sin(Math.PI * (.10 + .86 * t)), .65) + .04) * (.85 + r() * .3), upv = side.clone().cross(ax).normalize(); if (upv.y < 0) upv.negate();
      const out = side.clone().multiplyScalar(s * (.80 + r() * .2)).addScaledVector(ax, .55).addScaledVector(upv, .42 * (r() - .12)).normalize(), m = o.clone().addScaledVector(out, ll * .55).add(V(0, -ll * .05, 0)), e = o.clone().addScaledVector(out, ll * .93).add(V(0, -ll * (dead ? .55 : .34), 0)), w = ax.clone().multiplyScalar(.027), nn = out.clone().cross(ax).normalize(); if (nn.y < 0) nn.negate(); nn.lerp(V(0, 1, 0), .35).normalize();
      const j = .82 + r() * .36, c = base.map(x => x * j), tip = c.map((x, q) => x * (q < 2 ? 1.25 : 1)), a0 = leaf.v(o.clone().sub(w), nn, c), a1 = leaf.v(o.clone().add(w), nn, c), b0 = leaf.v(m.clone().sub(w), nn, c), b1 = leaf.v(m.clone().add(w), nn, c), q = leaf.v(e, nn, tip); leaf.tri(a0, b0, a1); leaf.tri(a1, b0, b1); leaf.tri(b0, q, b1);
    }
  }
  for (let k = 0; k < 70; k++) { let p = top.clone().add(V(0, .05, 0)), a = r() * 6.28, d = V(Math.cos(a), .25 - r() * .9, Math.sin(a)).normalize(); const q = [p.clone()]; for (let i = 0; i < 5; i++) { p = p.clone().addScaledVector(d, .13 + r() * .05); d.add(V((r() - .5) * .5, -.16, (r() - .5) * .5)).normalize(); q.push(p); } if (k % 2) tube(leaf, q, t => .006 * (1 - .5 * t), () => [.19, .13, .06], 3); }
  return { trunk: trunk.build(), leaf: leaf.build() };
}
/** Slash pine: long bare trunk, tufted crown. Heavy; only used when baking the atlas. */
function pine(seed, h = 17) {
  const r = rng(seed), trunk = new Geo(), leaf = new Geo(), pts = []; let x = 0, z = 0; for (let k = 0; k <= 14; k++) { pts.push(V(x, h * k / 14, z)); x += (r() - .5) * .22; z += (r() - .5) * .2; }
  const bark = t => [.15 + .07 * t, .10 + .03 * t, .07], at = t => { const k = t * 14, i = Math.min(13, k | 0); return pts[i].clone().lerp(pts[i + 1], k - i); }; tube(trunk, pts, t => .23 * (1 - .82 * t) + .02, bark, 10);
  const tuft = (p, dir, s) => { const g0 = .75 + r() * .5; for (let k = 0; k < 120; k++) { const d = dir.clone().multiplyScalar(.75).add(V(r() - .5, r() - .42, r() - .5).multiplyScalar(1.9)).normalize(), b = p.clone().addScaledVector(dir, (r() - .6) * s), L = s * (.7 + r() * .5), w = d.clone().cross(V(r() - .5, 1, r() - .5)).normalize().multiplyScalar(.017), n = d.clone().lerp(V(0, 1, 0), .45).normalize(), j = g0 * (.75 + r() * .5), c = [.046 * j, .082 * j, .024 * j]; leaf.tri(leaf.v(b.clone().sub(w), n, c), leaf.v(b.clone().add(w), n, c), leaf.v(b.clone().addScaledVector(d, L), n, c)); } };
  const N = 46 + (r() * 10 | 0);
  for (let b = 0; b < N; b++) { const t = .50 + .49 * (b / N), a = b * 2.4 + r(), L = (1 - Math.abs(t - .72) * 1.9) * (2.7 + r() * 2.1) + .5, q = [at(t)]; let d = V(Math.cos(a), .22 + r() * .35, Math.sin(a)).normalize(), p = q[0]; for (let i = 1; i <= 7; i++) { p = p.clone().addScaledVector(d, L / 7); d.add(V((r() - .5) * .45, .10, (r() - .5) * .45)).normalize(); q.push(p); if (i > 2) { const s = V((r() - .5) * 1.8, .5 + r() * .5, (r() - .5) * 1.8).normalize(); tuft(p.clone().addScaledVector(s, .30), s, .52); } } tube(trunk, q, u => .045 * (1 - .75 * u), () => [.15, .10, .07], 5); tuft(p, d, .5); }
  tuft(pts.at(-1), V(0, 1, 0), .6); return { trunk: trunk.build(), leaf: leaf.build() };
}
/** Saw palmetto clump for the under-storey */
function palmetto(seed) {
  const r = rng(seed), leaf = new Geo();
  for (let f = 0; f < 46; f++) { const a = r() * 6.28, e = .35 + r() * 1.0, d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), o = V((r() - .5) * 1.9, 0, (r() - .5) * .8), s = .6 + r() * .9, hub = o.clone().addScaledVector(d, s), u = d.clone().cross(V(0, 1, 0)).normalize(), w = u.clone().cross(d), j = .7 + r() * .6, c = [.060 * j, .110 * j, .030 * j]; tube(leaf, [o, hub], () => .012, () => [.09, .12, .04], 4);
    for (let k = -11; k <= 11; k++) { const t = k / 11 * 1.7, q = d.clone().multiplyScalar(Math.cos(t)).addScaledVector(u, Math.sin(t)).normalize(), n = w.clone().lerp(V(0, 1, 0), .3).normalize(), side = q.clone().cross(w).multiplyScalar(.024), L = .62 * (.8 + r() * .3), m = hub.clone().addScaledVector(q, L * .5); const A = leaf.v(hub, n, c), B = leaf.v(m.clone().add(side), n, c), C = leaf.v(m.clone().sub(side), n, c), D = leaf.v(hub.clone().addScaledVector(q, L).add(V(0, -.07, 0)), n, c.map(x => x * 1.2)); leaf.tri(A, B, C); leaf.tri(B, D, C); } }
  return { trunk: null, leaf: leaf.build() };
}
window.Flora = { palm, pine, palmetto, rng, Geo, tube };
})();
