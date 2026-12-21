/* Lie of the land: heights and surface types, shared by the physics and the renderer. Metres; -z is downrange, tee ball at the origin. */
(root => {
const YD = .9144, S = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const GREENS = [ // yards from the tee, yards right of centre, radius in metres
  { yd: 75, x: -15, r: 8.5, color: '#f4f4f0' }, { yd: 100, x: 17, r: 9, color: '#d8362a' }, { yd: 135, x: -24, r: 10, color: '#f2c230' },
  { yd: 165, x: 8, r: 11, color: '#2f6fd0' }, { yd: 200, x: -18, r: 12, color: '#f4f4f0' }, { yd: 245, x: 16, r: 13, color: '#d8362a' }]
  .map((g, i) => ({ ...g, i, cx: g.x * YD, cz: -Math.sqrt(g.yd * g.yd - g.x * g.x) * YD, tilt: [(i % 2 ? 1 : -1) * .012, .022], ph: i * 1.7 }));
const BUNKERS = GREENS.flatMap((g, i) => (i % 2 ? [[1.25, .25, 4.2, 2.8], [-1.2, .35, 3.4, 2.6]] : [[-1.25, .15, 4.4, 2.9], [.35, 1.3, 5, 2.4]]).map(([a, b, rx, rz]) => ({ x: g.cx + a * g.r, z: g.cz + b * g.r, rx, rz, ph: i + a })));
const POND = { x: 47, z: -158, rx: 17, rz: 30, y: -.62 };
const FAIR = 58, END = -292;

const ell = (o, x, z, w = .12) => { const dx = (x - o.x) / o.rx, dz = (z - o.z) / o.rz, a = Math.atan2(dz, dx); return Math.hypot(dx, dz) / (1 + w * Math.sin(a * 3 + (o.ph || 0)) + w * .6 * Math.sin(a * 2 - (o.ph || 0) * 2)); };
// cheap bounding test before ell(): the wobble never stretches an outline past 1.192 of its radii, so beyond sqrt(k) radii ell() > sqrt(k) / 1.192
const near = (o, x, z, k) => { const dx = (x - o.x) / o.rx, dz = (z - o.z) / o.rz; return dx * dx + dz * dz < k; };
const greenR = (g, x, z) => { const dx = x - g.cx, dz = z - g.cz, a = Math.atan2(dz, dx); return Math.hypot(dx, dz) / (g.r * (1 + .07 * Math.sin(a * 2 + g.ph) + .05 * Math.sin(a * 3 - g.ph))); };

function height(x, z) {
  let h = .34 * Math.sin(x * .043 + 1.3) * Math.cos(z * .031) + .22 * Math.sin(x * .021 - z * .052 + .7) + .07 * Math.sin(x * .16 + z * .11);
  h *= S(6, 34, Math.hypot(x * .8, z)); h += 1.5 * S(-200, -300, z) + 1.7 * S(56, 92, Math.abs(x)) * S(-4, -40, z) + .95 * S(-26, -8, z);
  if (near(POND, x, z, 5.3)) { const p = ell(POND, x, z); if (p < 1.9) h += (-1.9 - h * .8) * S(1.75, .7, p); }
  for (const g of GREENS) { const dx = x - g.cx, dz = z - g.cz; if (dx * dx + dz * dz > 6.8 * g.r * g.r) continue; const r = greenR(g, x, z); if (r < 2.3) { const t = S(2.2, .95, r), top = .75 + g.tilt[0] * (x - g.cx) - g.tilt[1] * (z - g.cz) + .05 * Math.sin((x - g.cx) * .35 + g.ph) * Math.cos((z - g.cz) * .3); h += (top - h * .85) * t; } }
  for (const b of BUNKERS) { if (!near(b, x, z, 2.7)) continue; const r = ell(b, x, z); if (r < 1.35) h -= .55 * S(1.12, .45, r) - .10 * S(1.35, 1.15, r) * S(.95, 1.1, r); }
  return h;
}
function type(x, z) {
  if (ell(POND, x, z) < 1.2 && height(x, z) < POND.y) return 'water';
  for (const b of BUNKERS) if (near(b, x, z, 1.5) && ell(b, x, z) < 1) return 'sand';
  for (const g of GREENS) { const dx = x - g.cx, dz = z - g.cz; if (dx * dx + dz * dz < 1.3 * g.r * g.r && greenR(g, x, z) < 1) return 'green'; }
  if (z > 9.5 && z < 12.8) return 'path'; if (z > -8 && z < 8 && Math.abs(x) < 24) return 'tee';
  return Math.abs(x) < FAIR + 4 * Math.sin(z * .04) && z > END && z < -8 && ell(POND, x, z) > 1.35 ? 'fairway' : 'rough';
}
function ground(x, z) { const e = .12, h = height(x, z), hx = (height(x + e, z) - height(x - e, z)) / (2 * e), hz = (height(x, z + e) - height(x, z - e)) / (2 * e), l = Math.hypot(hx, 1, hz); return { h, nx: -hx / l, ny: 1 / l, nz: -hz / l, type: type(x, z) }; }
/** Pin position on a green; n varies it */
function pin(i, n = 0) { const g = GREENS[i], a = n * 2.4 + .6, r = g.r * (n ? .48 : .12), x = g.cx + Math.cos(a) * r, z = g.cz + Math.sin(a) * r; return { x, z, h: height(x, z), green: i }; }
const api = { id: 'range', course: false, X0: -130, Z0: -340, W: 260, D: 390, GREENS, BUNKERS, POND, YD, FAIR, END, height, type, ground, pin, greenR, ell, smooth: S };
if (typeof module !== 'undefined') module.exports = api; else root.Range = api;
})(globalThis);
