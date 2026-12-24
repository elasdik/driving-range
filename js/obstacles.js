/* Trees and buildings the ball can hit. Loadable in the browser and in node. Units and axes as in physics.js.
   Obstacles.build(site, rng) -> {hit(p0, ball, dt)}: call after every ball.step with the position before it. */
(root => {
const R = .02135, CELL = 8, STEP = 1.2;
/** Crown by tree kind: base = where it starts (fraction of the height), r = widest radius (fraction of the height), max = its limit in metres, wide = how far up it is widest,
 *  low = radius at the bottom (fraction of r), trunk radius (fraction of the height), leaves = hits per metre flown through, branch = how many of those are wood. */
const KIND = [
  { name: 'cypress', base: .45, r: .46, max: 9, wide: .62, low: .4, trunk: .026, leaves: .3, branch: .2 },
  { name: 'pine', base: .55, r: .24, max: 6, wide: .4, low: .5, trunk: .018, leaves: .3, branch: .2 },
  { name: 'shrub', base: 0, r: .6, max: 2.5, wide: .3, low: .85, trunk: 0, leaves: 3.5, branch: .12 },
  { name: 'broadleaf', base: .25, r: .3, max: 8, wide: .5, low: .7, trunk: .022, leaves: .45, branch: .18 },
  { name: 'palm', base: .78, r: .21, max: 3.6, wide: .53, low: .45, trunk: .014, leaves: .45, branch: .07 },
  { name: 'palmetto', base: .10, r: .48, max: 2.6, wide: .56, low: .58, trunk: .015, leaves: 2.8, branch: .08 }];
const widest = (K, h) => Math.min(K.r * h, K.max);
/** Crown radius of a tree of height h at height y above its foot; 0 outside the crown. r = its widest radius when surveyed. */
function crown(kind, h, y, r) {
  const K = KIND[kind] || KIND[0], t = (y / h - K.base) / (1 - K.base); if (t < 0 || t > 1) return 0;
  return (r || widest(K, h)) * (t < K.wide ? K.low + (1 - K.low) * Math.sin(t / K.wide * Math.PI / 2) : Math.sqrt(1 - ((t - K.wide) / (1 - K.wide)) ** 2));
}

function build(site, rng = Math.random, density = [1, 1, 1, 1]) {
  const cells = new Map(), put = (o, x0, z0, x1, z1) => { for (let i = Math.floor((x0 - STEP) / CELL); i <= Math.floor((x1 + STEP) / CELL); i++) for (let j = Math.floor((z0 - STEP) / CELL); j <= Math.floor((z1 + STEP) / CELL); j++) { const k = i * 4096 + j, c = cells.get(k); c ? c.push(o) : cells.set(k, [o]); } };
  for (const [x, z, h, kind, wide] of site.trees || []) { const q = density[kind] ?? 1, K = q < 1 ? { ...(KIND[kind] || KIND[0]), leaves: (KIND[kind] || KIND[0]).leaves * q, branch: Math.min(.7, (KIND[kind] || KIND[0]).branch / q) } : KIND[kind] || KIND[0], r = wide || widest(K, h); put({ x, z, h, kind, K, r, y: site.height(x, z), tr: K.trunk * h }, x - r, z - r, x + r, z + r); }
  for (const { p, h } of site.buildings || []) { const xs = p.map(q => q[0]), zs = p.map(q => q[1]); put({ p, top: p.reduce((s, q) => s + site.height(q[0], q[1]), 0) / p.length + h }, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)); }
  if (!cells.size) return { hit: () => null };

  const damp = (b, k) => { b.w = { x: b.w.x * k, y: b.w.y * k, z: b.w.z * k }; };
  /** off a solid face with horizontal normal (nx, nz); e = liveliness */
  const wall = (b, x, y, z, nx, nz, e) => { const v = b.v, vn = v.x * nx + v.z * nz; b.p = { x, y, z }; if (vn < 0) { v.x = (v.x - (1 + e) * vn * nx) * .8; v.z = (v.z - (1 + e) * vn * nz) * .8; v.y *= .8; } damp(b, .3); };
  /** Earliest contact of the path a -> c with a circle: the fraction along it, or -1 */
  const circle = (o, r, a, c) => { const ax = a.x - o.x, az = a.z - o.z, dx = c.x - a.x, dz = c.z - a.z, A = dx * dx + dz * dz, B = ax * dx + az * dz, C = ax * ax + az * az - r * r; if (C < 0) return 0; if (A < 1e-12 || B >= 0) return -1; const D = B * B - A * C; if (D < 0) return -1; const t = (-B - Math.sqrt(D)) / A; return t <= 1 ? t : -1; };

  function tree(o, a, b) {
    const c = b.p, y = c.y - o.y; if (y > o.h || y < -1) return null;
    if (o.tr && y < o.h * .8) { const r = o.tr * (1 - .6 * y / o.h) + R, t = circle(o, r, a, c); if (t >= 0) { const x = a.x + (c.x - a.x) * t, z = a.z + (c.z - a.z) * t, d = Math.hypot(x - o.x, z - o.z) || 1, turn = (rng() - .5) * .7, nx = (x - o.x) / d, nz = (z - o.z) / d, k = r + .003; // bark is lumpy, so never quite a clean rebound
      const mx = nx * Math.cos(turn) - nz * Math.sin(turn), mz = nx * Math.sin(turn) + nz * Math.cos(turn); wall(b, o.x + nx * k, a.y + (c.y - a.y) * t, o.z + nz * k, mx, mz, .42); const back = b.v.x * nx + b.v.z * nz; if (back < .1) { b.v.x += (.1 - back) * nx; b.v.z += (.1 - back) * nz; } return 'wood'; } }
    const r = crown(o.kind, o.h, y, o.r); if (!r || Math.hypot(c.x - o.x, c.z - o.z) > r) return null;
    const v = b.v, ds = Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z), thin = Math.exp(-.035 * ds * o.K.leaves); v.x *= thin; v.y *= thin; v.z *= thin; // twigs all the way through
    if (rng() > 1 - Math.exp(-o.K.leaves * ds)) return null;
    const wood = rng() < o.K.branch, s = Math.hypot(v.x, v.y, v.z), keep = wood ? .12 + .33 * rng() : .55 + .4 * rng(), k = s * keep, bend = wood ? 1.6 : .28, g = () => (rng() + rng() - 1) * bend * k;
    v.x = v.x * keep + g(); v.y = v.y * keep + g() - (wood ? .1 * k : 0); v.z = v.z * keep + g(); damp(b, wood ? .3 : .6); return wood ? 'wood' : 'leaves';
  }
  const inside = (P, x, z) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > z !== P[j][1] > z && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) on = !on; return on; };
  function building(o, a, b) {
    const c = b.p; if (c.y > o.top + R || !inside(o.p, c.x, c.z)) return null;
    let best = 1e9, nx = 0, nz = 0, ex = 0, ez = 0; const P = o.p, inA = inside(P, a.x, a.z), q = inA ? c : a; // the wall it came through, or the nearest one
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [x0, z0] = P[j], dx = P[i][0] - x0, dz = P[i][1] - z0, l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue;
      let t; const den = (c.x - a.x) * dz - (c.z - a.z) * dx; if (!inA && Math.abs(den) > 1e-9) { const f = ((x0 - a.x) * dz - (z0 - a.z) * dx) / den, u = ((x0 - a.x) * (c.z - a.z) - (z0 - a.z) * (c.x - a.x)) / den; if (f < 0 || f > 1 || u < 0 || u > 1 || f >= best) continue; best = f; t = u; }
      else { t = Math.max(0, Math.min(1, ((q.x - x0) * dx + (q.z - z0) * dz) / l2)); const d = Math.hypot(x0 + dx * t - q.x, z0 + dz * t - q.z) + 2; if (d >= best) continue; best = d; }
      ex = x0 + dx * t; ez = z0 + dz * t; const l = Math.sqrt(l2); nx = dz / l; nz = -dx / l; if (inside(P, ex + nx * .02, ez + nz * .02)) { nx = -nx; nz = -nz; } }
    if (a.y >= o.top - .05 && (b.v.y < 0 || inA)) { // roof: bounces and runs off the nearest side
      const v = b.v; c.y = o.top + R; v.y = Math.abs(v.y) * .45; v.x *= .8; v.z *= .8; const out = v.x * nx + v.z * nz; if (out < 1.2) { v.x += (1.2 - out) * nx; v.z += (1.2 - out) * nz; } damp(b, .5); b.state = 'air'; return 'building'; }
    wall(b, ex + nx * (R + .004), c.y, ez + nz * (R + .004), nx, nz, .5); return 'building';
  }
  const RANK = { leaves: 1, wood: 2, building: 3 };
  return { hit(p0, ball, dt) {
    if (ball.state !== 'air' && ball.state !== 'roll') return null; const end = ball.p, far = Math.hypot(end.x - p0.x, end.z - p0.z), n = Math.max(1, Math.ceil(far / STEP)); let a = p0, got = null;
    for (let i = 1; i <= n; i++) { const t = i / n, c = i === n ? end : { x: p0.x + (end.x - p0.x) * t, y: p0.y + (end.y - p0.y) * t, z: p0.z + (end.z - p0.z) * t }, near = cells.get(Math.floor(c.x / CELL) * 4096 + Math.floor(c.z / CELL)); if (near) { ball.p = c; for (const o of near) { const r = o.p ? building(o, a, ball) : tree(o, a, ball); if (r && (!got || RANK[r] > RANK[got])) got = r; if (ball.p !== c) break; } if (got === 'wood' || got === 'building') return got; } a = c; }
    ball.p = end; return got;
  } };
}
const api = { build, crown, KIND };
if (typeof module !== 'undefined') module.exports = api; else root.Obstacles = api;
})(globalThis);
