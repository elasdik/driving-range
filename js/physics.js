/* Golf ball physics. Pure functions, SI units, loadable in the browser and in node (tests/physics.test.js).
   World axes: x right, y up, -z downrange. */
(root => {
const MPH = .44704, YD = .9144, RPM = Math.PI * 2 / 60, rad = Math.PI / 180, G = 9.81, M = .04593, R = .02135, AREA = Math.PI * R * R;
const AIR = { rho: 1.194 };
// Aerodynamic coefficients, fitted to tour launch-monitor averages (carry and apex, driver to wedge) by tests/fit-aero.js
const AERO = { cd0: .1864, cd1: .1480, cd2: .2447, cl0: .4509, cl1: .4201, decay: .0409 };

const v3 = (x, y, z) => ({ x, y, z }), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, len = a => Math.hypot(a.x, a.y, a.z);
const cross = (a, b) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x), add = (a, b, k = 1) => v3(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k), mul = (a, k) => v3(a.x * k, a.y * k, a.z * k);

function accel(v, w, wind) {
  const u = add(v, wind, -1), s = len(u); if (s < .01) return v3(0, -G, 0);
  const spin = len(w), S = Math.min(R * spin / s, .9), slow = Math.max(0, 1 - s / 62); // drag rises as the ball slows (falling Reynolds number)
  const cd = AERO.cd0 + AERO.cd1 * S + AERO.cd2 * slow, cl = Math.min(AERO.cl0 * Math.pow(S, AERO.cl1), .36), q = .5 * AIR.rho * AREA * s * s / M;
  const a = v3(-q * cd * u.x / s, -G - q * cd * u.y / s, -q * cd * u.z / s); if (spin > 1) { const l = cross(w, u), k = q * cl / Math.max(len(l), 1e-6) * Math.min(1, len(l) / (spin * s)); a.x += l.x * k; a.y += l.y * k; a.z += l.z * k; }
  return a;
}

/** Turf behaviour by lie: e scales restitution, mu friction, soft = pitch-mark depth factor, roll = rolling deceleration (m/s2). */
const TURF = {
  fairway: { e: .92, mu: .5, soft: 1, roll: 2.3 }, tee: { e: .92, mu: .5, soft: .9, roll: 2.1 }, green: { e: .82, mu: .46, soft: 1.15, roll: .62 },
  rough: { e: .62, mu: .55, soft: 1.3, roll: 4.2 }, sand: { e: .18, mu: .8, soft: 2, roll: 11 }, path: { e: 1.5, mu: .3, soft: 0, roll: .5 }, water: { e: 0, mu: 1, soft: 1, roll: 99 } };

/** One ball. ground(x, z) -> {h, nx, ny, nz, type}; wind is m/s at 10 m height. */
class Ball {
  constructor(p, v, w, ground, wind = v3(0, 0, 0)) { Object.assign(this, { p: { ...p }, v: { ...v }, w: { ...w }, ground, wind, t: 0, state: 'air', apex: p.y, start: { ...p }, carry: null, landAngle: null, bounces: 0, events: [], pin: null }); }
  step(dt) { let n = Math.max(1, Math.ceil(dt / .004)); const h = dt / n; while (n-- && this.state !== 'rest' && this.state !== 'holed' && this.state !== 'water') this.sub(h); }
  sub(h) {
    this.t += h; const p0 = { ...this.p };
    if (this.state === 'air') {
      const g0 = this.ground(this.p.x, this.p.z).h, hgt = Math.max(0, this.p.y - g0), shear = Math.min(1.25, Math.pow(Math.max(hgt, .5) / 10, .16)), wd = mul(this.wind, shear);
      const a = accel(this.v, this.w, wd), vm = add(this.v, a, h / 2), am = accel(vm, this.w, wd); // midpoint
      this.p = add(this.p, vm, h); this.v = add(this.v, am, h); this.w = mul(this.w, Math.exp(-AERO.decay * h)); this.apex = Math.max(this.apex, this.p.y);
      this.hitPin(p0); const g = this.ground(this.p.x, this.p.z); if (this.p.y <= g.h + R && dot(this.v, v3(g.nx, g.ny, g.nz)) < 0) this.bounce(g);
    } else this.rollStep(h, p0);
    if (this.t > 60) this.state = 'rest';
  }
  bounce(g) {
    const T = TURF[g.type] || TURF.fairway; let n = v3(g.nx, g.ny, g.nz); this.p.y = g.h + R; const sp = len(this.v), vn0 = -dot(this.v, n);
    if (!this.carry) { const d = add(this.p, this.start, -1); this.carry = { x: this.p.x, z: this.p.z, dist: Math.hypot(d.x, d.z), t: this.t }; this.landAngle = Math.asin(Math.min(1, vn0 / sp)) / rad; this.landSpeed = sp; }
    this.events.push({ type: 'bounce', lie: g.type, speed: vn0, p: { ...this.p } }); this.bounces++; if (g.type === 'water') { this.state = 'water'; return; }
    // Penner: a steep, fast ball digs in, which effectively tips the turf back towards it
    let tan = add(this.v, n, vn0); const ts = len(tan); if (ts > .01) { const phi = Math.atan2(ts, vn0) / rad, th = Math.min(20, 15.4 * (sp / 18.6) * (phi / 44.4)) * T.soft * rad * .95, b = mul(tan, -1 / ts); n = v3(n.x * Math.cos(th) + b.x * Math.sin(th), n.y * Math.cos(th) + b.y * Math.sin(th), n.z * Math.cos(th) + b.z * Math.sin(th)); }
    const vn = -dot(this.v, n), e = (vn > 20 ? .12 : .510 - .0375 * vn + .000903 * vn * vn) * T.e; tan = add(this.v, n, vn);
    const slip = add(tan, cross(this.w, mul(n, -R))), ss = len(slip), j = ss > 1e-6 ? Math.min(T.mu * (1 + e) * vn, 2 / 7 * ss) : 0, dv = ss > 1e-6 ? mul(slip, -j / ss) : v3(0, 0, 0);
    this.v = add(add(tan, dv), n, e * vn); this.w = add(this.w, cross(n, dv), -5 / (2 * R));
    const g2 = v3(g.nx, g.ny, g.nz), up = dot(this.v, g2); if (up < .45 || this.bounces > 25) { this.v = add(this.v, g2, -up); this.state = 'roll'; }
  }
  rollStep(h, p0) {
    const g = this.ground(this.p.x, this.p.z), T = TURF[g.type] || TURF.fairway, n = v3(g.nx, g.ny, g.nz); if (g.type === 'water') { this.state = 'water'; return; }
    const s = len(this.v), slope = mul(add(v3(0, -1, 0), n, n.y), G * 5 / 7), backspin = this.spinUp ??= 0; // along-slope gravity for a rolling sphere
    if (s < .06 && len(slope) < T.roll) { this.state = 'rest'; this.v = v3(0, 0, 0); return; }
    let a = s > 1e-4 ? add(slope, this.v, -T.roll / s) : slope;
    // residual spin skids back into the ball's motion until it is truly rolling
    const roll = add(this.v, cross(this.w, mul(n, -R))), rs = len(roll); if (rs > .05) { const f = Math.min(T.mu * G * .7, rs / h / 3.5); a = add(a, roll, -f / rs); this.w = add(this.w, cross(n, mul(roll, -f / rs * h)), -5 / (2 * R)); } else this.w = mul(cross(n, this.v), 1 / R);
    this.v = add(this.v, a, h); this.p = add(this.p, this.v, h); const g2 = this.ground(this.p.x, this.p.z); this.p.y = g2.h + R; const vn = dot(this.v, v3(g2.nx, g2.ny, g2.nz)); this.v = add(this.v, v3(g2.nx, g2.ny, g2.nz), -vn); this.hitPin(p0);
    if (this.pin) { const d = Math.hypot(this.p.x - this.pin.x, this.p.z - this.pin.z); if (d < .054 && len(this.v) < 1.7) { this.state = 'holed'; this.p.x = this.pin.x; this.p.z = this.pin.z; this.p.y = g2.h - .08; this.events.push({ type: 'holed' }); } }
  }
  /** flagstick: thin cylinder, 2.1 m tall */
  hitPin(p0) {
    if (!this.pin || this.p.y > this.pin.h + 2.1 || (this.pinCool || 0) > this.t) return; const r = R + .008, ax = p0.x - this.pin.x, az = p0.z - this.pin.z, dx = this.p.x - p0.x, dz = this.p.z - p0.z, A = dx * dx + dz * dz, t = A ? Math.max(0, Math.min(1, -(ax * dx + az * dz) / A)) : 0, cx = ax + dx * t, cz = az + dz * t, d = Math.hypot(cx, cz);
    if (d > r || A < 1e-10) return; const nx = cx / (d || 1), nz = cz / (d || 1), vn = this.v.x * nx + this.v.z * nz; this.pinCool = this.t + .1; this.events.push({ type: 'pin', speed: len(this.v), p: { ...this.p } });
    const k = vn < 0 ? -1.45 * vn : 0; this.v.x = (this.v.x + k * nx) * .42; this.v.z = (this.v.z + k * nz) * .42; this.v.y *= .6; this.p.x = this.pin.x + nx * (r + .002); this.p.z = this.pin.z + nz * (r + .002);
  }
}

/* Delivery numbers per club at tour speed: club speed (mph), smash, launch (deg), spin (rpm), spin loft (deg) */
const DELIVERY = {
  D: [113, 1.48, 11.0, 2690, 14], '3W': [107, 1.48, 9.4, 3650, 18], '5W': [103, 1.47, 9.8, 4350, 20], '4H': [99, 1.45, 11, 4500, 23], '5i': [95, 1.39, 12.3, 5360, 26], '6i': [93, 1.37, 14.1, 6230, 28], '7i': [91, 1.33, 16.3, 7100, 31],
  '8i': [88, 1.31, 18.1, 8000, 34], '9i': [86, 1.27, 20.4, 8650, 37], PW: [84, 1.22, 24.2, 9300, 41], GW: [82, 1.14, 27.0, 9800, 44], SW: [80, 1.04, 30.5, 10200, 48], LW: [78, .94, 33.5, 10300, 51] };

/** Impact -> launch conditions.
 *  o: power 0..1.1, pace (fraction of tour speed), face/path deg (+ = right), toe -1..1 (heel..toe), high -1..1 (low/fat .. high), height -1|0|1, aim deg */
function launch(id, o) {
  const [cs0, sm, la0, sp0, sl] = DELIVERY[id], wood = /[DWH]/.test(id) && id.length < 3 && !/^[PGSL]W$/.test(id), power = Math.pow(Math.max(.12, o.power ?? 1), .72), pace = o.pace ?? 1, cs = cs0 * pace * power;
  const toe = o.toe || 0, hi = o.high || 0, ht = o.height || 0, fat = !wood && hi < 0 ? -hi : 0, thin = !wood && hi > 0 ? hi : 0;
  const loss = (1 - .085 * toe * toe) * (wood ? 1 - .05 * hi * hi : (1 - .30 * fat ** 1.4) * (1 - .07 * thin * thin)), ball = cs * sm * loss;
  let la = la0 + (1 - pace) * (wood ? 12 : 8) + (1 - Math.min(power, 1)) * 5 + ht * (wood ? 2.6 : 3.4) + (wood ? hi * 1.9 : -thin * 8 + fat * 1.5), spin = sp0 * Math.pow(pace * power, .85) * (1 + ht * (wood ? .10 : .07)) * (wood ? 1 - hi * .17 : (1 - .35 * fat) * (1 - .18 * thin));
  la = Math.max(2, la); const face = o.face || 0, path = o.path || 0, kf = wood ? .85 : .76, dir = (o.aim || 0) + face * kf + path * (1 - kf) + (wood ? toe * .9 : 0);
  let axis = Math.atan(Math.sin((face - path) * rad) / Math.sin((sl + ht * 2) * rad)) / rad; if (wood) axis -= toe * 9; axis = Math.max(-55, Math.min(55, axis)); // gear effect
  return { clubSpeed: cs, ballSpeed: ball, launch: la, spin, axis, dir, smash: ball / cs, face, path, attack: wood && id === 'D' ? 1.5 : -3.5 - (sl - 26) * .06 };
}
/** Launch numbers (mph, deg, rpm) -> velocity and spin vectors in SI */
function vectors(L) {
  const s = L.ballSpeed * MPH, a = L.launch * rad, d = L.dir * rad, v = v3(Math.sin(d) * Math.cos(a) * s, Math.sin(a) * s, -Math.cos(d) * Math.cos(a) * s), w = L.spin * RPM, t = L.axis * rad;
  const right = v3(Math.cos(d), 0, Math.sin(d)), fwd = mul(v, 1 / s), up = cross(right, fwd); // pure backspin about `right`; a positive axis tips it to curve right
  return { v, w: add(mul(right, w * Math.cos(t)), up, -w * Math.sin(t)) };
}
const FLAT = () => ({ h: 0, nx: 0, ny: 1, nz: 0, type: 'fairway' });
/** Fly a shot to rest; returns summary in yards / degrees */
function simulate(L, { ground = FLAT, wind, start = v3(0, R, 0), path = false } = {}) {
  const { v, w } = vectors(L), b = new Ball(start, v, w, ground, wind), pts = []; while (b.state !== 'rest' && b.state !== 'water') { b.step(1 / 60); if (path) pts.push({ ...b.p }); }
  const c = b.carry || { x: b.p.x, z: b.p.z, dist: 0, t: 0 }; return { carry: -(c.z - start.z) / YD, carryDist: c.dist / YD, apex: (b.apex - start.y) / YD, side: (c.x - start.x) / YD, total: Math.hypot(b.p.x - start.x, b.p.z - start.z) / YD, totalSide: (b.p.x - start.x) / YD, land: b.landAngle, time: c.t, ball: b, pts };
}
const api = { MPH, YD, R, AERO, AIR, TURF, DELIVERY, Ball, launch, vectors, simulate, v3 };
if (typeof module !== 'undefined') module.exports = api; else root.Phys = api;
})(globalThis);
