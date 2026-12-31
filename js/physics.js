/* Golf ball physics. Pure functions, SI units, loadable in the browser and in node (tests/physics.test.js).
   World axes: x right, y up, -z downrange. */
(root => {
const MPH = .44704, YD = .9144, RPM = Math.PI * 2 / 60, rad = Math.PI / 180, G = 9.81, M = .04593, R = .02135, AREA = Math.PI * R * R;
const AIR = { rho: 1.194 };
// Aerodynamic coefficients, fitted to tour launch-monitor averages (carry and apex, driver to wedge) by tests/fit-aero.js
const AERO = { cd0: .1864, cd1: .1480, cd2: .2447, cl0: .4509, cl1: .4201, decay: .0409 };

const v3 = (x, y, z) => ({ x, y, z }), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, len = a => Math.hypot(a.x, a.y, a.z);
const cross = (a, b) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x), add = (a, b, k = 1) => v3(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k), mul = (a, k) => v3(a.x * k, a.y * k, a.z * k);

let ax, ay, az; // result of accel(), kept out of the heap: it runs about 4000 times per drive
function accel(vx, vy, vz, w, wx, wy, wz) {
  const ux = vx - wx, uy = vy - wy, uz = vz - wz, s = Math.hypot(ux, uy, uz); ax = az = 0; ay = -G; if (s < .01) return;
  const spin = len(w), S = Math.min(R * spin / s, .9), slow = Math.max(0, 1 - s / 62); // drag rises as the ball slows (falling Reynolds number)
  const cd = AERO.cd0 + AERO.cd1 * S + AERO.cd2 * slow, q = .5 * AIR.rho * AREA * s * s / M, d = -q * cd * COND.drag / s;
  ax = d * ux; ay += d * uy; az = d * uz; if (spin <= 1) return;
  const cl = Math.min(AERO.cl0 * Math.pow(S, AERO.cl1), .36), lx = w.y * uz - w.z * uy, ly = w.z * ux - w.x * uz, lz = w.x * uy - w.y * ux, l = Math.hypot(lx, ly, lz), k = q * cl / Math.max(l, 1e-6) * Math.min(1, l / (spin * s)); ax += lx * k; ay += ly * k; az += lz * k;
}

/** Turf behaviour on a dry, normal day. e scales restitution (hard = fixed restitution instead), mu friction, soft = pitch-mark depth factor,
 *  roll = rolling deceleration in m/s2 (a ball stays put on slopes up to about roll / 7; greens follow the stimpmeter), wild = how uneven the surface is. */
const STIMP = { '-1': 11.5, 0: 10, 1: 9, 2: 7.5 }, stimpRoll = ft => 1.83 * 1.83 / (2 * ft * .3048); // the meter releases a ball at 1.83 m/s
const BASE = {
  fairway: { e: .92, mu: .5, soft: 1.15, roll: 1.5 }, tee: { e: .92, mu: .5, soft: 1.15, roll: 1.5 }, green: { e: .82, mu: .46, soft: 1.25, roll: stimpRoll(10) }, fringe: { e: .85, mu: .5, soft: 1.15, roll: 1 },
  rough: { e: .62, mu: .55, soft: 1.3, roll: 4.2 }, ob: { e: .62, mu: .55, soft: 1.3, roll: 4.2 }, heavy: { e: .3, mu: .7, soft: 1.8, roll: 9 }, sand: { e: .18, mu: .8, soft: 2, roll: 4.6 }, beach: { e: .4, mu: .7, soft: 1.3, roll: 3.2 },
  path: { hard: .68, mu: .3, soft: 0, roll: .5 }, rock: { hard: .6, mu: .4, soft: 0, roll: 1.4, wild: .45 }, water: { e: 0, mu: 1, soft: 1, roll: 99 } };
/** What wet or baked ground does to the grass (sand, rock and paths do not change): factors on e, mu, soft, roll */
const WET = { '-1': [1.08, .95, .8, .8], 0: [1, 1, 1, 1], 1: [.78, 1.02, 1.3, 1.35], 2: [.45, 1.05, 1.5, 2.1] };
const TURF = {}, COND = { wet: 0, rain: false, drag: 1, spin: 1 };
/** wet -1 firm, 0 normal, 1 soft, 2 soaked. Rain thickens the drag and lubricates the face. {0, false} is the calibrated baseline. */
// Gameplay presets in feet. These are course character, not measured daily readings.
const GREEN_PACE = { augusta: 11.8, pebble: 11, champions: 10.8, bryan: 10, beachwood: 9.4, gillespie: 9.2, pine: 9.6, meadowlands: 10.4, national: 10.2, oaks: 10.5, crooked: 9.7,
  blowingrock: 11, countryhills: 9.5, oldehomeplace: 9.8, tanglewood: 10.6, reynolds: 9.7, raleigh: 11, astorcreek: 10, keithorange: 10, keithblack: 10, keithwhite: 10 };
function setConditions({ wet = 0, rain = false, course, greenSpeed = 0, season } = {}) {
  wet = Math.max(-1, Math.min(2, Math.round(wet))); Object.assign(COND, { wet, rain: !!rain, drag: rain ? 1.035 : 1, spin: rain ? .93 : 1 }); const [e, mu, soft, roll] = WET[wet];
  COND.growth = wet * .44 + (season === 'winter' ? -.42 : season === 'spring' ? .25 : 0);
  COND.stimp = Math.max(7, Math.min(13, (greenSpeed || GREEN_PACE[course] || 10) * STIMP[wet] / 10));
  for (const k in BASE) { const t = { ...BASE[k] }; if (GRASS.has(k)) { t.e *= e; t.mu *= mu; t.soft *= soft; t.roll = k === 'green' ? stimpRoll(COND.stimp) : t.roll * roll; } TURF[k] = t; }
}
const GRASS = new Set(['fairway', 'tee', 'green', 'fringe', 'rough', 'ob', 'heavy']), stimp = () => COND.stimp; setConditions();

/** Equivalent level distance in metres. A 45° descent gives one yard per yard
 * of rise. On a putt, convert the rolling sphere's uphill work to flat roll.
 * The club and power planner still simulates the actual terrain separately. */
function playsLike(distance, rise, putt = false) {
  const factor = putt ? G * 5 / 7 / TURF.green.roll : 1;
  return Math.max(0, distance + rise * factor);
}

const HOLE = .054, CATCH = 1.63; // hole radius (m); fastest dead-centre ball that still drops (m/s, Holmes 1991)
// Use the same patch of grass for the lie, run-out and visible nest of blades.
function roughDepth(x, z, lie) {
  if (lie !== 'rough' && lie !== 'heavy' && lie !== 'ob') return 0;
  const d = .5 + .27 * Math.sin(.58 * x + .24 * z) + .23 * Math.cos(.91 * z - .36 * x);
  return lie === 'heavy' ? .45 + d * .55 : d;
}
/** Average the stance plane over a club length, avoiding isolated bumps at the ball.
 * Up is the slope toward the target. Cross rises away from a right-hander's feet. */
function stance(site, at, aim, lie, buried = 0) {
  if (lie === 'tee' || lie === 'green' || !site) return {};
  const a = aim * rad, x = Math.sin(a), z = -Math.cos(a);
  const rise = (u, v) => {
    const h = d => site.height(at.x + u * d, at.z + v * d);
    return Math.max(-.25, Math.min(.25, (h(.56) - h(-.56)) / 1.12));
  };
  const plane = { up: rise(x, z), cross: rise(-z, x), depth: 0, buried: 0 };
  // Smooth patches in course coordinates. A saved ball or a scramble partner
  // gets the same lie. Only the direction of play relative to the grain turns.
  const limit = n => Math.max(-1, Math.min(1, n));
  if (lie === 'rough' || lie === 'heavy') {
    const direction = 2.8 * Math.sin(.08 * at.x + .043 * at.z) + 1.7 * Math.cos(.09 * at.z);
    plane.depth = roughDepth(at.x, at.z, lie);
    // Positive values resist the club. Grain is strongest directly against the swing.
    plane.grass = {
      grain: -Math.cos(a - direction),
      growth: COND.rain || COND.wet === 2 ? 1 : limit(.55 * Math.sin(.18 * at.x - .13 * at.z) + .45 * Math.cos(.33 * at.z) + COND.growth),
      thickness: limit(.6 * Math.sin(.63 * at.x + .47 * at.z) + .4 * Math.cos(.78 * at.x) + (lie === 'heavy' ? .65 : 0))
    };
  } else if (lie === 'sand') {
    plane.buried = buried;
    const wet = COND.rain || COND.wet === 2;
    const patch = .55 * Math.cos(.58 * at.x) + .45 * Math.sin(.42 * at.z);
    plane.sand = { wet, softness: wet ? .8 + .2 * patch : limit(patch + COND.wet * .65) };
  }
  return plane;
}

/** Rasterize the lee of each crown once per wind direction. Gusts are sampled along
 * the flight so a predicted shot and an actual swing see the same moving air. */
function windField(site, wind, foliage = 1) {
  const speed = Math.hypot(wind.x, wind.z);
  if (!speed) return wind;
  const dx = wind.x / speed, dz = wind.z / speed, shade = new Map();
  const cell = (x, z) => Math.floor(x / 5) * 4096 + Math.floor(z / 5);
  for (const [x, z, h, , width] of site.trees || []) {
    if (h < 3) continue;
    for (let d = 0; d < h * 1.8; d += 4) {
      const roof = h - d * .54;
      for (let j = -1; j <= 1; j++) {
        const r = j * Math.min(width || h * .21, 4);
        const k = cell(x + dx * d - dz * r, z + dz * d + dx * r);
        shade.set(k, Math.max(shade.get(k) || 0, roof));
      }
    }
  }
  return { ...wind, factor(x, z, height, t) {
    const canopy = shade.get(cell(x, z)) || 0;
    const lee = Math.min(1, Math.max(0, (canopy - height) / 7));
    const gust = Math.sin(t * 1.37 + x * .047 + z * .026) * .105 + Math.sin(t * .68 - z * .04) * .055;
    return (1 + gust) * (1 - .52 * foliage * lee);
  } };
}

/** One ball. ground: a site ({height, ground}, quicker) or a function (x, z) -> {h, nx, ny, nz, type}; wind is m/s at 10 m height. */
class Ball {
  constructor(p, v, w, ground, wind = v3(0, 0, 0)) {
    const site = typeof ground === 'function' ? null : ground;
    Object.assign(this, { p: { ...p }, v: { ...v }, w: { ...w }, ground: site ? (x, z) => site.ground(x, z) : ground, height: site ? (x, z) => site.height(x, z) : (x, z) => ground(x, z).h, wind, t: 0, state: 'air', apex: p.y, start: { ...p }, carry: null, landAngle: null, bounces: 0, events: [], pin: null, flagIn: true, lip: null, still: null, under: null, fine: .004 });
  }
  step(dt) {
    this.p = { ...this.p }; this.v = { ...this.v };
    // Sample putts on one clock. A fractional frame at the lip must not
    // decide whether two otherwise identical putts go in.
    if (this.pin && this.state === 'roll') {
      const h = .002, time = dt + (this.remainder || 0);
      let n = Math.floor(time / h);
      this.remainder = time - n * h;
      while (n-- && (this.state === 'air' || this.state === 'roll')) this.sub(h);
      return;
    }
    let n = Math.max(1, Math.ceil(dt / this.fine));
    const h = dt / n;
    while (n-- && (this.state === 'air' || this.state === 'roll')) this.sub(h);
  }
  sub(h) {
    this.t += h; const p = this.p, v = this.v, w = this.w, x0 = p.x, y0 = p.y, z0 = p.z;
    if (this.sink) return this.fallIn(h);
    if (this.state === 'air') {
      const W = this.wind; let wx = 0, wy = 0, wz = 0; if (W.x || W.y || W.z) { const hgt = Math.max(0, y0 - this.height(x0, z0)), shear = Math.min(1.25, Math.pow(Math.max(hgt, .5) / 10, .16)); const factor = shear * (W.factor ? W.factor(x0, z0, hgt, this.t) : 1); wx = W.x * factor; wy = W.y * factor; wz = W.z * factor; }
      accel(v.x, v.y, v.z, w, wx, wy, wz); const mx = v.x + ax * h / 2, my = v.y + ay * h / 2, mz = v.z + az * h / 2; accel(mx, my, mz, w, wx, wy, wz); // midpoint
      p.x += mx * h; p.y += my * h; p.z += mz * h; v.x += ax * h; v.y += ay * h; v.z += az * h; const d = Math.exp(-AERO.decay * h); this.w = mul(w, d); if (p.y > this.apex) this.apex = p.y;
      this.hitPin(x0, y0, z0); const gap = p.y - this.height(p.x, p.z) - R; if (gap <= 0) {
        const gap0 = y0 - this.height(x0, z0) - R; if (gap0 > 0) { const f = gap0 / (gap0 - gap); p.x = x0 + (p.x - x0) * f; p.z = z0 + (p.z - z0) * f; } // back to where it touched, so cliffs and frame rates do not matter
        const g = this.ground(p.x, p.z); if (v.x * g.nx + v.y * g.ny + v.z * g.nz < 0) this.bounce(g); else p.y = Math.max(p.y, g.h + R);
      }
    } else this.rollStep(h, x0, y0, z0);
    if (this.t > 90) this.state = 'rest';
  }
  bounce(g) {
    const T = TURF[g.type] || TURF.fairway; let n = v3(g.nx, g.ny, g.nz); this.p.y = g.h + R; const sp = len(this.v), vn0 = -dot(this.v, n);
    if (!this.carry) { const d = add(this.p, this.start, -1); this.carry = { x: this.p.x, z: this.p.z, dist: Math.hypot(d.x, d.z), t: this.t }; this.landAngle = Math.asin(Math.min(1, vn0 / sp)) / rad; this.landSpeed = sp; }
    if (this.pin && sp < 14 && vn0 > .35 * sp && Math.hypot(this.p.x - this.pin.x, this.p.z - this.pin.z) < HOLE * .85) return this.drop(); // straight in on the fly
    this.events.push({ type: 'bounce', t: this.t, lie: g.type, speed: vn0, direction: Math.atan2(this.v.x, this.v.z), p: { ...this.p } });
    this.bounces++;
    if (g.type === 'water') { this.state = 'water'; return; }
    // A steep first landing can plug in a bunker. Shallow runners still skip through.
    if (g.type === 'sand' && this.bounces === 1 && vn0 > 12 && vn0 > sp * .69) {
      this.buried = Math.min(1, .34 + (vn0 - 12) / 19);
      return this.rest();
    }
    if (T.wild) { const r = k => { const s = Math.sin(this.p.x * 127.1 * k + this.p.z * 311.7) * 43758.5; return (s - Math.floor(s) - .5) * 2 * T.wild; }; n.x += r(1); n.z += r(1.7); n = mul(n, 1 / len(n)); if (dot(this.v, n) > -.2 * vn0) n = v3(g.nx, g.ny, g.nz); } // which facet it finds depends only on the spot
    // Penner: a steep, fast ball digs in, which effectively tips the turf back towards it
    let tan = add(this.v, n, -dot(this.v, n)); const ts = len(tan); if (ts > .01 && T.soft) { const phi = Math.atan2(ts, vn0) / rad, th = Math.min(22, 15.4 * (sp / 18.6) * (phi / 44.4)) * T.soft * rad * .95, b = mul(tan, -1 / ts); n = v3(n.x * Math.cos(th) + b.x * Math.sin(th), n.y * Math.cos(th) + b.y * Math.sin(th), n.z * Math.cos(th) + b.z * Math.sin(th)); }
    const vn = -dot(this.v, n), e = T.hard || (vn > 20 ? .12 : .510 - .0375 * vn + .000903 * vn * vn) * T.e; tan = add(this.v, n, vn);
    const slip = add(tan, cross(this.w, mul(n, -R))), ss = len(slip), j = ss > 1e-6 ? Math.min(T.mu * (1 + e) * vn, 2 / 7 * ss) : 0, dv = ss > 1e-6 ? mul(slip, -j / ss) : v3(0, 0, 0);
    // On a steep, spinning approach the ball makes a depression in the green.
    // Part of the braking force acts up the face of that depression, with less
    // leverage to unwind the backspin. The NEXT contact then checks the ball.
    let lever = 1;
    if (this.bounces === 1 && g.type === 'green' && ts > .01) {
      const back = dot(this.w, cross(v3(g.nx, g.ny, g.nz), this.v)) * -R / ts;
      const grip = Math.min(1, Math.max(0, (back - 9) / 6)) * Math.min(1, vn0 / 13, vn0 / ts);
      lever -= .31 * grip * (COND.wet < 0 ? .63 : 1 / (1 + COND.wet));
    }
    this.v = add(add(tan, dv), n, e * vn); this.w = add(this.w, cross(n, dv), -5 * lever / (2 * R));
    const g2 = v3(g.nx, g.ny, g.nz), up = dot(this.v, g2); if (up < .45 || this.bounces > 40) { this.v = add(this.v, g2, -up); this.state = 'roll'; }
  }
  rollStep(h, x0, y0, z0) {
    const p = this.p, v = this.v, here = this.under, g = here && here.x === p.x && here.z === p.z ? here.g : this.ground(p.x, p.z), T = TURF[g.type] || TURF.fairway, n = g; if (g.type === 'water') { this.state = 'water'; this.events.push({ type: 'bounce', lie: 'water', speed: len(v), p: { ...p } }); return; }
    // gravity along the slope for a rolling sphere (the rest of it goes into spin)
    const k = G * 5 / 7, sx = k * n.ny * n.nx, sy = k * (n.ny * n.ny - 1), sz = k * n.ny * n.nz, pull = Math.hypot(sx, sy, sz), s0 = len(v), vx = v.x, vy = v.y, vz = v.z;
    if (s0 < .04 && pull < T.roll * 1.12) return this.rest(); // a ball at rest sits down in the grass and needs a little extra to start again
    v.x += sx * h; v.y += sy * h; v.z += sz * h;
    // left-over spin from the flight skids against the turf until the ball rolls true
    const w = this.w, cx = v.x + (w.z * n.ny - w.y * n.nz) * R, cy = v.y + (w.x * n.nz - w.z * n.nx) * R, cz = v.z + (w.y * n.nx - w.x * n.ny) * R, rs = Math.hypot(cx, cy, cz);
    if (rs > .05) { const f = Math.min(T.mu * G * .7 * h, rs / 3.5) / rs, d = v3(-cx * f, -cy * f, -cz * f); v.x += d.x; v.y += d.y; v.z += d.z; this.w = add(w, cross(v3(n.nx, n.ny, n.nz), d), -5 / (2 * R)); }
    // rolling resistance only ever slows the ball, it cannot turn it round
    const depth = roughDepth(x0, z0, g.type);
    const s = len(v), hold = T.roll * n.ny * h * (1 + depth * (.45 + Math.min(.55, s * .1)));
    if (s <= hold) { v.x = v.y = v.z = 0; if (pull < T.roll * 1.12 && rs < .2) return this.rest(); } else { const f = 1 - hold / s; v.x *= f; v.y *= f; v.z *= f; }
    // Once rolling, resistance slows the rotation too. Otherwise tall grass
    // can leave enough residual spin to kick the ball forward a frame later.
    if (rs <= .05) this.w = v3((n.ny * v.z - n.nz * v.y) / R, (n.nz * v.x - n.nx * v.z) / R, (n.nx * v.y - n.ny * v.x) / R);
    p.x += (v.x + vx) * h / 2; p.y += (v.y + vy) * h / 2; p.z += (v.z + vz) * h / 2; const g2 = this.ground(p.x, p.z), vn = v.x * g2.nx + v.y * g2.ny + v.z * g2.nz;
    if (vn > .5 && p.y > g2.h + R) { this.state = 'air'; return; } // the ground fell away: over a lip or a cliff
    v.x -= vn * g2.nx; v.y -= vn * g2.ny; v.z -= vn * g2.nz; p.y = g2.h + R; this.under = { x: p.x, z: p.z, g: g2 }; this.hitPin(x0, y0, z0); if (this.pin) this.cup(h);
    // rocking in a crease of the terrain counts as stopped
    const c = this.still; if (!c || Math.hypot(p.x - c.x, p.z - c.z) > .03) this.still = { x: p.x, z: p.z, t: this.t }; else if (this.t - c.t > 1.5) this.rest();
  }
  rest() { this.state = 'rest'; this.v = v3(0, 0, 0); this.w = v3(0, 0, 0); }
  // Capture and scoring are separate. Stay in the active simulation while the
  // ball banks around the rim and falls, so replays see the same contact path.
  drop() {
    const p = this.p, q = this.pin, v = this.v, dx = p.x - q.x, dz = p.z - q.z;
    const d = Math.hypot(dx, dz), speed = Math.hypot(v.x, v.z), air = this.state === 'air';
    const tangent = (dx * v.z - dz * v.x) / Math.max(.001, d);
    const edge = Math.min(1, Math.abs(tangent) / Math.max(.1, speed));
    // Support at the lip lasts longer on a grazing entry. Keep the ball
    // outside the pole and inside the liner once it clears the edge.
    const wrap = air ? 0 : Math.max(0, Math.min(1, (edge - .27) / .48));
    const bank = air ? .012 : .048 / (1 + speed) + wrap * wrap * .34;
    const inside = HOLE - R - .001;
    this.sink = { q, t: 0, d, y: p.y, angle: Math.atan2(dz, dx), bank,
      inside: this.flagIn ? inside : Math.min(d, inside),
      turn: tangent * bank / (HOLE - R * .42), down: air ? Math.min(3, -v.y) : 0,
      travel: this.flagIn || air ? 0 : Math.min(.054, speed * .074) * (1 - wrap) };
    this.state = 'roll';
    if (wrap > .4 && !this.lip) this.events.push({ type: 'rim', p: { ...p }, speed });
  }
  fallIn(h) {
    const s = this.sink, p = this.p, q = s.q, t = s.t += h, u = Math.min(1, t / s.bank);
    const fall = Math.max(0, t - s.bank), a = s.angle + s.turn * u * (1 - .17 * u);
    const r = s.d + (s.inside - s.d) * u * (.8 + .2 * u) - s.travel * Math.min(1, fall / .09);
    const x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r;
    const y = s.y + (q.h - s.y) * u ** 3 - s.down * fall - .5 * G * fall * fall;
    if (h > 0) this.v = v3((x - p.x) / h, (y - p.y) / h, (z - p.z) / h);
    if (u < 1) this.w = v3(this.v.z / R, 0, -this.v.x / R);
    p.x = x; p.y = y; p.z = z;
    if (y > q.h - .08) return;
    this.state = 'holed'; this.sink = null; this.v = this.w = v3(0, 0, 0);
    p.x = q.x; p.z = q.z; p.y = q.h - .08;
    this.events.push({ type: 'holed' });
  }
  /** A rolling ball over the hole. How fast it may go and still drop falls away towards the edges; anything faster catches the rim. */
  cup(h) {
    const v = this.v, dx = this.p.x - this.pin.x, dz = this.p.z - this.pin.z, d = Math.hypot(dx, dz); if (d > HOLE) { if (d > HOLE * 1.4) this.lip = null; return; }
    const s = Math.hypot(v.x, v.z), off = s > 1e-4 ? (dx * v.z - dz * v.x) / s : 0, edge = Math.abs(off) / HOLE, max = CATCH * (1 - edge * edge);
    if (s < (this.lip ? .3 : max) || s < .05) return this.drop(); if (this.flagIn && Math.abs(off) < R + .008 && dx * v.x + dz * v.z < 0) return; // the stick gets it first
    if (!this.lip) {
      const k = Math.min(1, (max + .25) / s) ** 2, time = 2 * HOLE * Math.sqrt(Math.max(.1, 1 - edge * edge)) / s;
      this.lip = { start: this.t, turn: Math.sign(off) * 1.9 * edge * k / time, slow: (.12 + .5 * k) / time, left: time };
      this.events.push({ type: 'lip', speed: s, p: { ...this.p } });
    }
    const L = this.lip;
    // A runner drops a little in free flight over the opening and rides
    // back up the far edge. The circular rim bounds how far it can dip.
    const inset = Math.min(R, HOLE - d);
    this.p.y -= Math.min(.5 * G * (this.t - L.start) ** 2, R - Math.sqrt(R * R - inset * inset), .72 * R);
    if (L.left > 0) {
      const dt = Math.min(h, L.left), a = L.turn * dt, c = Math.cos(a), q = Math.sin(a), f = 1 - L.slow * dt, x = v.x;
      v.x = (x * c - v.z * q) * f; v.z = (x * q + v.z * c) * f; L.left -= dt;
    }
  }
  /** flagstick: thin cylinder, 2.1 m tall */
  hitPin(x0, y0, z0) {
    const q = this.pin, p = this.p, v = this.v; if (!q || !this.flagIn || p.y > q.h + 2.1 || (this.pinCool || 0) > this.t) return; const r = R + .008, ax = x0 - q.x, az = z0 - q.z, dx = p.x - x0, dz = p.z - z0, A = dx * dx + dz * dz, t = A ? Math.max(0, Math.min(1, -(ax * dx + az * dz) / A)) : 0, cx = ax + dx * t, cz = az + dz * t, d = Math.hypot(cx, cz);
    if (d > r || A < 1e-12) return; const nx = cx / (d || 1), nz = cz / (d || 1), vn = v.x * nx + v.z * nz; this.pinCool = this.t + .1; this.events.push({ type: 'pin', speed: len(v), p: { ...p } });
    const k = vn < 0 ? -1.45 * vn : 0; v.x = (v.x + k * nx) * .42; v.z = (v.z + k * nz) * .42; v.y *= .6; p.x = q.x + nx * (r + .002); p.z = q.z + nz * (r + .002); this.w = mul(this.w, .4);
  }
}

/* Delivery of a smooth club golfer, full swing: club speed (mph), smash, launch (deg), spin (rpm), spin loft (deg), attack (deg), wood head?
   The speeds are solved by tests/calibrate.js so that each club CARRIES Matt's own distance (CARRY, yards) in calm air; roll comes on top. */
const CARRY = { D: 230, '5W': 205, '21H': 195, '24H': 185, '5i': 170, '6i': 150, '7i': 140, '8i': 130, '9i': 115, PW: 100, 50: 90, 54: 70 };
const DELIVERY = {
  D: [101.736, 1.46, 13.4, 2750, 15, 1, true],
  '5W': [94.094, 1.44, 15, 3900, 20, -1.5, true],
  '21H': [93.561, 1.40, 14.8, 4100, 22, -2.5, true],
  '24H': [88.287, 1.42, 17.8, 4900, 25, -2.5, true],
  '5i': [86.128, 1.37, 18.2, 5050, 26, -3, false],
  '6i': [80.04, 1.35, 19, 5500, 28, -3, false],
  '7i': [77.919, 1.32, 20.4, 6100, 31, -3, false],
  '8i': [75.924, 1.29, 22.2, 6700, 34, -3.5, false],
  '9i': [72.3, 1.25, 24.4, 7200, 37, -3.5, false],
  PW: [69.376, 1.19, 26.8, 7600, 41, -4, false],
  50: [68.954, 1.12, 29.8, 7800, 44.5, -4, false],
  54: [63.218, 1.04, 33, 8000, 48, -4, false]
};

// Same shot model and conditions for all golfers. Calibrate Eddie's stock
// swings with his TP5x and P790 set so changing the ball still affects flight.
const EDDIE_CARRY = { D: CARRY.D, '3W': 225, '7W': 215, '5H': 200, '6i': 180, '7i': 165, '8i': 145, '9i': 135, PW: 120, 52: 100, 56: 85, 60: 75 };
const EDDIE_DELIVERY = {
  D: [101.585, ...DELIVERY.D.slice(1)],
  '3W': [99.626, 1.46, 13.2, 3300, 17, -1, true],
  '7W': [97.688, 1.43, 16.5, 4200, 22, -1.5, true],
  '5H': [94.01, 1.41, 18, 4600, 25, -2.5, true],
  '6i': [91.151, ...DELIVERY['6i'].slice(1)],
  '7i': [87.676, ...DELIVERY['7i'].slice(1)],
  '8i': [82.016, ...DELIVERY['8i'].slice(1)],
  '9i': [81.049, ...DELIVERY['9i'].slice(1)],
  PW: [78.84, ...DELIVERY.PW.slice(1)],
  52: [76.614, 1.09, 31, 7900, 46, -4, false],
  56: [73.667, 1.02, 34, 8200, 50, -4, false],
  60: [71.211, .98, 37, 8500, 54, -4, false]
};
// David carries one hybrid, 4 through pitching wedge and a single 56° wedge.
// Club speeds are calibrated with his standard ball and normal swing setting.
const DAVID_CARRY = { D: 240, '21H': 200, '4i': 190, '5i': 180, '6i': 170, '7i': 160, '8i': 150, '9i': 140, PW: 120, 56: 70 };
const DAVID_DELIVERY = {
  D: [104.833, ...DELIVERY.D.slice(1)],
  '21H': [95.168, ...DELIVERY['21H'].slice(1)],
  '4i': [92.081, 1.39, 16.4, 4550, 23, -2.8, false],
  '5i': [89.712, ...DELIVERY['5i'].slice(1)],
  '6i': [87.406, ...DELIVERY['6i'].slice(1)],
  '7i': [85.702, ...DELIVERY['7i'].slice(1)],
  '8i': [84.197, ...DELIVERY['8i'].slice(1)],
  '9i': [83.357, ...DELIVERY['9i'].slice(1)],
  PW: [78.873, ...DELIVERY.PW.slice(1)],
  56: [64.597, ...EDDIE_DELIVERY[56].slice(1)]
};
function carryFor(id, profile) {
  if (profile?.preset === 'david') return DAVID_CARRY[id];
  if (profile?.preset === 'eddie') return EDDIE_CARRY[id];
  return CARRY[id] ?? EDDIE_CARRY[id] ?? DAVID_CARRY[id];
}
function deliveryFor(id, gear) {
  if (gear?.preset === 'david') return DAVID_DELIVERY[id];
  if (gear?.preset === 'eddie') return EDDIE_DELIVERY[id];
  return DELIVERY[id] ?? EDDIE_DELIVERY[id] ?? DAVID_DELIVERY[id];
}

/** Mouse samples are [time, x, y]. Measure a fixed length of the finish, regardless of event rate.
 *  Ignore the return trip if the player starts bringing the mouse back before impact. */
function mouseFinish(pts, top, length, sensitivity = 100) {
  let end = top, minY = pts[top][2];
  for (let i = top + 1; i < pts.length; i++) {
    if (pts[i][2] > minY + 5) break;
    minY = Math.min(minY, pts[i][2]);
    end = i; // a sideways flick can dip a few pixels while the button is being released
  }
  let remaining = Math.max(24, Math.min(85, length * .32)), dx = 0, rise = 0;
  for (let i = end; i > top && remaining > 0; i--) {
    const x = pts[i][1] - pts[i - 1][1], y = pts[i - 1][2] - pts[i][2], d = Math.hypot(x, y);
    if (!d) continue;
    const fraction = Math.min(1, remaining / d);
    dx += x * fraction; rise += y * fraction; remaining -= d;
  }
  const angle = Math.abs(dx) < 1.5 ? 0 : Math.atan2(dx, Math.max(0, rise)) / rad;
  // Leave two degrees of wiggle room. Split the angle between face and path so the ball
  // starts near the aim line and curves in flight. Positive means open to the path (fade).
  const bend = Math.sign(angle) * Math.min(15, Math.max(0, Math.abs(angle) - 2) * .39 * sensitivity / 100);
  return { angle, face: bend * .28, path: -bend * .72 };
}

/** What the lie takes away: ball speed lost by a wedge and by a driver (clubs in between blend), factor on spin, degrees of launch, scatter with o.rng.
 *            wedge  long   spin  launch scatter */
const LIE = {
  tee:       [0,     0,     1,     0,    0],
  fairway:   [0,     0,     1,     0,    0],
  green:     [0,     0,     1,     0,    0],
  fringe:    [.005,  .02,   .96,   0,    .1],
  rough:     [.07,   .15,   .70,   .8,   .5],
  ob:        [.07,   .15,   .70,   .8,   .5],
  heavy:     [.22,   .48,   .45,   1.2,  1],
  sand:      [.04,   .36,   .88,   .5,   .5],
  beach:     [.04,   .30,   .90,   0,    .5],
  path:      [.12,   .20,   .60,  -2,    .7],
  rock:      [.22,   .36,   .50,  -2,    1.6] };

/** Impact -> launch conditions.
 *  o: power 0..1.1 (about the fraction of the full distance), pace (1 = Matt's own distances), face/path deg (+ = right), toe -1..1 (heel..toe), high -1..1 (low/fat .. high), height -1|0|1, aim deg,
 *  lie (see LIE), rng (a Math.random; without it the lie costs its average and nothing is random) */
function launch(id, o) {
  const [cs0, sm, la0, sp0, sl, attack, wood] = deliveryFor(id, o.gear), power = Math.pow(Math.max(.03, o.power ?? 1), .72), pace = o.pace ?? 1, cs = cs0 * pace * power;
  const toe = o.toe || 0, hi = o.high || 0, ht = o.height || 0, fat = !wood && hi < 0 ? -hi : 0, thin = !wood && hi > 0 ? hi : 0;
  const { up = 0, cross: bank = 0, depth = 0, buried = 0, grass, sand } = o.stance || {};
  const resistance = grass ? .34 * grass.grain + .28 * grass.growth + .38 * grass.thickness : sand?.softness ?? 0;
  const L = LIE[o.lie] || LIE.fairway, long = Math.max(0, Math.min(1, (48 - sl) / 33));
  const scatter = L[4] * (1 + .2 * resistance + .24 * buried);
  const rnd = o.rng && scatter ? k => (o.rng() + o.rng() - 1) * scatter * k : () => 0;
  let lieV = 1 - (L[0] + (L[1] - L[0]) * long) * (1 + rnd(.8)), lieS = L[2] * (1 + rnd(.35));
  if ((o.lie === 'rough' || o.lie === 'ob') && o.rng && sl > 24 && o.rng() < .15) { lieV = 1.01; lieS = .5; } // flier: grass between face and ball, hardly any spin
  const splash = o.lie === 'sand' ? (1 - long) * Math.max(0, Math.min(1, (.85 - (o.power ?? 1)) / .45)) : 0; lieV *= 1 - .38 * splash; // a soft swing with a wedge from a bunker takes sand: high, short, and it needs a bigger swing
  const slope = Math.atan(up) / rad;
  const side = -Math.atan(bank) / rad * Math.min(.78, sl / 72);
  lieV *= (1 - resistance * (sand ? .035 : .055)) * (1 - depth * (.035 + long * .10)) * (1 - buried * (.23 + .32 * long)) * (1 - Math.abs(up) * .22);
  lieS *= (1 - resistance * .10) * (1 - depth * .23) * (1 - buried * .53);
  const gear = o.gear;
  const loss = (1 - .085 * toe * toe * (gear?.miss ?? 1)) * (wood ? 1 - .05 * hi * hi : (1 - .30 * fat ** 1.4) * (1 - .07 * thin * thin)), ball = cs * sm * loss * lieV, slow = 1 - Math.min(power, 1);
  let la = la0 + (1 - pace) * (wood ? 12 : 8) + slow * (wood ? 5 : 3) + ht * (wood ? 2.6 : 3.4) + (wood ? hi * 1.9 : -thin * 8 + fat * 1.5) + L[3] + 13 * splash + rnd(2), spin = sp0 * Math.pow(pace * power, .85) * (1 + ht * (wood ? .10 : .07)) * (wood ? 1 - hi * .17 : (1 - .35 * fat) * (1 - .18 * thin)) * lieS * COND.spin;
  if (gear) {
    la += gear.launch + (!wood && sl < 50 ? gear.lift : 0);
    spin *= 1 + (gear.spin - 1) * (1 - .55 * long);
  }
  la = Math.max(2, la + slope * .74 - 7 * buried); const face = o.face || 0, path = o.path || 0, kf = wood ? .85 : .76, dir = (o.aim || 0) + side + face * kf + path * (1 - kf) + (wood ? toe * .9 : 0) + rnd(2.5);
  let axis = Math.atan(Math.sin((face - path) * rad) / Math.sin((sl + ht * 2) * rad)) / rad; axis += side * .72; if (wood) axis -= toe * 9; axis = Math.max(-55, Math.min(55, axis)); // gear effect
  return { clubSpeed: cs, ballSpeed: ball, launch: la, spin, axis, dir, smash: ball / cs, face, path, attack };
}
/** Launch numbers (mph, deg, rpm) -> velocity and spin vectors in SI */
function vectors(L) {
  const s = L.ballSpeed * MPH, a = L.launch * rad, d = L.dir * rad, v = v3(Math.sin(d) * Math.cos(a) * s, Math.sin(a) * s, -Math.cos(d) * Math.cos(a) * s), w = L.spin * RPM, t = L.axis * rad;
  const right = v3(Math.cos(d), 0, Math.sin(d)), fwd = mul(v, 1 / s), up = cross(right, fwd); // pure backspin about `right`; a positive axis tips it to curve right
  return { v, w: add(mul(right, w * Math.cos(t)), up, -w * Math.sin(t)) };
}
const FLAT = () => ({ h: 0, nx: 0, ny: 1, nz: 0, type: 'fairway' });
/** Fly a shot to rest; returns summary in yards / degrees. ground is a site or a function. */
function simulate(L, { ground = FLAT, wind, start = v3(0, R, 0), path = false, fine = .004 } = {}) {
  const { v, w } = vectors(L), b = new Ball(start, v, w, ground, wind), pts = []; b.fine = fine; while (b.state === 'air' || b.state === 'roll') { b.step(1 / 60); if (path) pts.push({ ...b.p }); }
  const c = b.carry || { x: b.p.x, z: b.p.z, dist: 0, t: 0 }; return { carry: -(c.z - start.z) / YD, carryDist: c.dist / YD, apex: (b.apex - start.y) / YD, side: (c.x - start.x) / YD, total: Math.hypot(b.p.x - start.x, b.p.z - start.z) / YD, totalSide: (b.p.x - start.x) / YD, land: b.landAngle, time: c.t, ball: b, pts };
}
/** Power in [.03, max] at which f (metres past the target) is nearest zero; null when even max is short. Real ground makes f jump (banks, bunkers, water), so it keeps the best try. */
function solve(f, max, guess, tol) {
  let hi = max, fh = f(hi); if (fh < -tol && guess * 1.06 < max) fh = f(hi = guess * 1.06); if (fh < -tol) return null; // a full swing may run into a bank or the sea that less would not
  let lo = .03, fl = -1e9, best = hi, err = Math.abs(fh), x = guess; const tryAt = p => { const y = f(p); if (Math.abs(y) < err) { err = Math.abs(y); best = p; } if (y > 0) { hi = p; fh = y; } else { lo = p; fl = y; } };
  for (let i = 0; i < 12 && err > tol && hi - lo > 5e-4; i++) { tryAt(Math.max(lo, Math.min(hi, x))); const mid = (lo + hi) / 2; x = fl < -1e8 ? Math.max(lo, hi * .8) : i % 3 === 2 ? mid : lo + (hi - lo) * Math.max(.04, Math.min(.96, -fl / (fh - fl))); }
  return best;
}
/** Power for a TOTAL distance in yards on flat fairway, calm, in the current conditions; null when out of reach. opts go to launch(), max is the hardest swing allowed. */
function powerFor(id, yards, opts = {}) { const max = opts.max ?? 1.1; return solve(p => (simulate(launch(id, { ...opts, aim: 0, power: p })).total - yards) * YD, max, Math.min(max, yards / (carryFor(id, opts.gear) * (opts.pace ?? 1))), .1); }
/** Power whose shot finishes level with a target dist metres away along aim (deg), over the real ground of a site, in opts.wind (calm without it); null when out of reach. */
function need(id, site, from, aim, dist, opts = {}) {
  const max = opts.max ?? 1.1, start = v3(from.x, site.height(from.x, from.z) + R, from.z), ax = Math.sin(aim * rad), az = -Math.cos(aim * rad);
  const plane = opts.stance || stance(site, from, aim, opts.lie, opts.buried);
  return solve(p => { const b = simulate(launch(id, { ...opts, aim, stance: plane, power: p }), { ground: site, start, fine: .0084, wind: opts.wind }).ball.p; return (b.x - from.x) * ax + (b.z - from.z) * az - dist; }, max, Math.min(max, dist / YD / (carryFor(id, opts.gear) * (opts.pace ?? 1))), .4);
}
/** A ball rolling so that it would travel dist metres on a flat green now; dir in degrees, 0 = -z, + = right. The caller makes the Ball and sets state = 'roll'. */
function putt(dist, dir = 0) { const s = Math.sqrt(2 * TURF.green.roll * dist), v = v3(Math.sin(dir * rad) * s, 0, -Math.cos(dir * rad) * s); return { v, w: v3(v.z / R, 0, -v.x / R) }; }
const api = { stance, roughDepth, HOLE, playsLike, windField, GREEN_PACE, MPH, YD, R, AERO, AIR, TURF, LIE, CARRY, DELIVERY, EDDIE_CARRY, EDDIE_DELIVERY, DAVID_CARRY, DAVID_DELIVERY, carryFor, deliveryFor, Ball, mouseFinish, launch, vectors, simulate, setConditions, stimp, powerFor, need, putt, v3 };
if (typeof module !== 'undefined') module.exports = api; else root.Phys = api;
})(globalThis);
