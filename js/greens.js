/* Reading a green: a grid draped on the turf with beads running downhill, and a caddie's one-line read of the putt. */
(root => {
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), S = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const PACE = 15; // bead speed in m/s per unit of slope: 2% crawls at 30 cm/s, 6% runs at 90

/* ---- the grid: one instanced quad per cell edge, so it is a single draw call */
const VERT = `attribute vec4 a, b, c; uniform vec2 res; uniform float dpr; varying float vS, vY, vPx, vFade, vGrad, vNear; varying vec2 vP; varying vec4 vC;
  void main() {
    vec4 A = viewMatrix * vec4(a.xyz, 1.), B = viewMatrix * vec4(b.xyz, 1.); float n = -.08, s = position.x; vC = vec4(c.z, c.w, distance(a.xyz, b.xyz), 0.);
    if (A.z > n && B.z > n) { gl_Position = vec4(2., 2., 2., 1.); return; }
    float t0 = A.z > n ? (n - A.z) / (B.z - A.z) : 0., t1 = B.z > n ? (n - A.z) / (B.z - A.z) : 1.; s = mix(t0, t1, s); vec4 A2 = mix(A, B, t0), B2 = mix(A, B, t1); // edges that pass the camera are cut at the near plane
    vec4 p = mix(A, B, s), ca = projectionMatrix * A2, cb = projectionMatrix * B2, cl = projectionMatrix * p;
    vec2 d = (cb.xy / cb.w - ca.xy / ca.w) * res; d = length(d) > 1e-4 ? normalize(d) : vec2(1., 0.); vPx = projectionMatrix[1][1] * res.y * .5 / -p.z; // pixels per metre here
    float w = clamp(.023 * vPx, 1.9 * dpr, 6. * dpr) * 1.5 + 1.5; vY = position.y * w; cl.xy += vec2(-d.y, d.x) * vY * 2. / res * cl.w;
    vec4 q = projectionMatrix * vec4(p.xyz * (1. - min(.22, -p.z * .04) / length(p.xyz)), 1.); cl.z = q.z / q.w * cl.w; // depth only is pulled towards the eye: never fights the turf, still hides behind people and flags
    vNear = smoothstep(1.6, 3.5, length(p.xyz)); vS = s * vC.z; vFade = mix(a.w, b.w, s); vGrad = mix(c.x, c.y, s); vP = mix(a.xz, b.xz, s); gl_Position = cl;
  }`;
const FRAG = `uniform float time, on, dpr; uniform vec2 ball, pin; varying float vS, vY, vPx, vFade, vGrad, vNear; varying vec2 vP; varying vec4 vC;
  vec3 ramp(float g) { vec3 c = mix(vec3(.05, .34, 1.), vec3(.74, .93, 1.), smoothstep(.003, .013, g)); c = mix(c, vec3(1., .66, .01), smoothstep(.014, .027, g)); c = mix(c, vec3(1., .19, .0), smoothstep(.028, .043, g)); return mix(c, vec3(.92, .012, .01), smoothstep(.043, .062, g)); }
  void main() {
    float px = 1. / max(length(vec2(dFdx(vS), dFdy(vS))), 1e-5), v = vC.x, L = vC.z, y = abs(vY), clear = smoothstep(.10, .34, distance(vP, ball)) * smoothstep(.13, .36, distance(vP, pin));
    float thin = mix(.45, 1., vNear), R = clamp(.023 * vPx, 1.9 * dpr, 6. * dpr) * thin; // at the player's feet the grid is finer and fainter, so it never crowds the ball
    R = max(min(R, .3 * L * px), 1.3 * dpr); float lw = clamp(.0055 * vPx, .55 * dpr, 1.5 * dpr) * thin;
    float ph = fract(vC.y + time * v / L), u = (vS - ph * L) * px, d = length(vec2(u, y)), life = smoothstep(0., .16, ph) * smoothstep(1., .84, ph) * smoothstep(.0015, .006, abs(v) / ${PACE.toFixed(1)});
    float back = -u * sign(v), T = max(abs(v) * .45 * px, 1.), tail = step(0., back) * (1. - clamp(back / T, 0., 1.)) * smoothstep(R * .75 + .5, 0., y) * .75;
    float bead = smoothstep(R + .7, R - .7, d) * life, halo = smoothstep(R * 1.5 + 1., R * .6, d) * life * .38, line = smoothstep(lw + .7, lw - .5, y) * .38; tail *= life;
    float k = max(max(bead, tail), line), al = max(k, halo) * vFade * clear * on * mix(.3, 1., vNear); if (al < .004) discard;
    vec3 col = ramp(vGrad);  gl_FragColor = vec4(mix(vec3(.01, .03, .015), col * 1.55, k / max(max(k, halo), .001)), al);
    #include <colorspace_fragment>
  }`;

class Grid {
  constructor(scene) {
    const V2 = () => new THREE.Vector2(), u = this.u = { time: { value: 0 }, on: { value: 0 }, dpr: { value: 1 }, res: { value: V2() }, ball: { value: V2() }, pin: { value: V2() } };
    this.mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 2; scene.add(this.mesh);
    this.mesh.onBeforeRender = r => { const t = r.getRenderTarget(); if (t) u.res.value.set(t.width, t.height); else r.getDrawingBufferSize(u.res.value); u.dpr.value = r.getPixelRatio(); };
  }
  show(site, ball, pin) {
    const dx = pin.x - ball.x, dz = pin.z - ball.z, L = Math.hypot(dx, dz), fx = L > .01 ? dx / L : 0, fz = L > .01 ? dz / L : -1; let sp = clamp(.55 + L * .02, .6, 1); if (L > sp) sp = L / Math.ceil(L / sp); // ball and hole both sit on a crossing
    const side = Math.ceil(clamp(L * .4, 3.6, 8) / sp), i0 = -Math.ceil(2.4 / sp), i1 = Math.round(L / sp) + Math.ceil(3 / sp), W = 2 * side + 1, N = (i1 - i0 + 1) * W, P = new Float32Array(N * 5);
    const on = (x, z) => { const t = site.type(x, z); return t === 'green' ? 1 : t === 'fringe' ? .45 : 0; }, E = .35;
    for (let i = i0, k = 0; i <= i1; i++) for (let j = -side; j <= side; j++, k += 5) {
      const s = i * sp, q = j * sp, x = ball.x + fx * s - fz * q, z = ball.z + fz * s + fx * q; P[k] = x; P[k + 1] = site.height(x, z) + .014; P[k + 2] = z; P[k + 4] = Math.hypot(site.height(x + E, z) - site.height(x - E, z), site.height(x, z + E) - site.height(x, z - E)) / (2 * E);
      const edge = S(side * sp + .2, side * sp * .55, Math.abs(q)) * S(i0 * sp - .2, i0 * sp + 1.4, s) * S(i1 * sp + .2, i1 * sp - 2, s);
      if (edge) P[k + 3] = edge * S(.45, 1, (on(x, z) * 2 + on(x + .5, z) + on(x - .5, z) + on(x, z + .5) + on(x, z - .5)) / 6);
    }
    const A = [], B = [], C = [], rnd = k => { const s = Math.sin(k * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
    const edge = (k, m, seed) => { k *= 5; m *= 5; if (!P[k + 3] && !P[m + 3]) return; A.push(P[k], P[k + 1], P[k + 2], P[k + 3]); B.push(P[m], P[m + 1], P[m + 2], P[m + 3]); C.push(P[k + 4], P[m + 4], clamp((P[k + 1] - P[m + 1]) / sp * PACE, -1.3, 1.3), seed); };
    for (let k = 0; k < N; k++) { const i = k / W | 0, j = k % W; if (j < W - 1) edge(k, k + 1, rnd(i)); if (k + W < N) edge(k, k + W, rnd(j + 400)); }
    const g = new THREE.InstancedBufferGeometry(), at = (n, d) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(d), 4)); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); at('a', A); at('b', B); at('c', C); g.instanceCount = A.length / 4;
    this.mesh.geometry.dispose(); this.mesh.geometry = g; this.u.ball.value.set(ball.x, ball.z); this.u.pin.value.set(pin.x, pin.z); this.u.on.value = 0; this.u.time.value = 0; this.mesh.visible = g.instanceCount > 0;
  }
  hide() { this.mesh.visible = false; }
  update(dt) { if (!this.mesh.visible) return; this.u.time.value += dt; this.u.on.value = Math.min(1, this.u.on.value + dt * 2.5); }
}

/* ---- the read */
/** plain rolling on the slope: quick, so it finds the pace */
function slopeRoll(site, from, f, dist, L) {
  const turf = root.Phys?.TURF, green = turf?.green?.roll ?? .6, h = .02; let x = from.x, z = from.z, v = Math.sqrt(2 * green * dist), vx = f.x * v, vz = f.z * v, run = 0, off = null;
  for (let n = 0; n < 1500; n++) {
    const g = site.ground(x, z), roll = turf?.[g.type]?.roll ?? green, sp = Math.hypot(vx, vz), ax = g.nx * g.ny * 9.81 * 5 / 7, az = g.nz * g.ny * 9.81 * 5 / 7; if (sp < .02 && Math.hypot(ax, az) < roll) break; const k = sp > 1e-4 ? roll / sp : 0, nx = vx + (ax - vx * k) * h, nz = vz + (az - vz * k) * h; if (n && nx * vx + nz * vz < 0 && Math.hypot(ax, az) < roll) break;
    vx = nx; vz = nz; x += vx * h; z += vz * h; const s = (x - from.x) * f.x + (z - from.z) * f.z; if (s > run) run = s; if (off === null && s >= L) off = (x - from.x) * -f.z + (z - from.z) * f.x; if (s < -2 || s > L * 2.5 + 4) break;
  }
  return { run, off: off ?? (x - from.x) * -f.z + (z - from.z) * f.x };
}
/** one roll of the game's own ball at that pace, flag and hole out of the way; started along dir (degrees) when given, measured along f */
function ballRoll(site, from, f, dist, L, dir) {
  const P = root.Phys, { v, w } = P.putt(dist, dir ?? Math.atan2(f.x, -f.z) * 180 / Math.PI), b = new P.Ball(P.v3(from.x, site.height(from.x, from.z) + P.R, from.z), v, w, (x, z) => site.ground(x, z)); b.state = 'roll'; let run = 0, off = null;
  for (let n = 0; n < 900 && b.state === 'roll'; n++) { b.step(.04); const x = b.p.x - from.x, z = b.p.z - from.z, s = x * f.x + z * f.z; if (s > run) run = s; if (off === null && s >= L) off = x * -f.z + z * f.x; if (s < -2 || s > L * 2.5 + 4) break; }
  return { run, off: off ?? (b.p.x - from.x) * -f.z + (b.p.z - from.z) * f.x };
}
/** how far along the line to the hole a good putt runs: a little past, a tap-in barely more */
const past = L => L + Math.min(.35, L * .5 + .05);
const toward = (from, pin) => { const dx = pin.x - from.x, dz = pin.z - from.z, L = Math.hypot(dx, dz); return { L, f: L > 1e-3 ? { x: dx / L, z: dz / L } : { x: 0, z: -1 } }; };
/** pace for a putt started along dir (degrees) over the real slope, as the flat-green distance Phys.putt takes: it runs level with the hole and a little past */
function pace(site, from, pin, dir) {
  const { L, f } = toward(from, pin), W = past(L); let d = W; if (!root.Phys?.putt || L < .05) return d;
  for (let k = 0; k < 6; k++) { const r = ballRoll(site, from, f, d, L, dir); if (Math.abs(r.run - W) < .02 + L * .008) break; d = clamp(d * clamp(W / Math.max(r.run, .05), .5, 2), .05, 60); }
  return d;
}
/** the caddie's line: start direction (degrees) and pace that roll the ball over the hole */
function line(site, from, pin) {
  const { L, f } = toward(from, pin), W = past(L); let dir = Math.atan2(f.x, -f.z) * 180 / Math.PI, d = W; if (!root.Phys?.putt || L < .05) return { dir, d };
  for (let k = 0; k < 9; k++) { const r = ballRoll(site, from, f, d, L, dir); if (Math.abs(r.off) < .008 && Math.abs(r.run - W) < .02 + L * .008) break; dir -= Math.atan2(r.off, L) * 180 / Math.PI * .9; d = clamp(d * clamp(W / Math.max(r.run, .05), .5, 1.8), .05, 60); }
  return { dir, d };
}
const say =(m, units) => { if (units === 'm') { const c = Math.round(m * 100); return c < 100 ? c + ' cm' : (c / 100).toFixed(1) + ' m'; } const i = Math.round(m / .0254); return i < 12 ? i + ' in' : `${i / 12 | 0} ft${i % 12 ? ` ${i % 12} in` : ''}`; };
/** rise to the hole in metres, how far a ball started straight at it with sensible pace misses (+ = breaks right), and the caddie's line (degrees) with its pace */
function read(site, from, pin, units = 'yd') {
  const dx = pin.x - from.x, dz = pin.z - from.z, L = Math.hypot(dx, dz), up = site.height(pin.x, pin.z) - site.height(from.x, from.z), want = L + .4; let off = 0;
  if (L > .15) { const f = { x: dx / L, z: dz / L }; let d = want; for (let k = 0; k < 4; k++) { const r = slopeRoll(site, from, f, d, L); off = r.off; if (Math.abs(r.run - want) < .12 + L * .02) break; d *= clamp(want / Math.max(r.run, .1), .35, 3); } if (root.Phys?.putt) off = ballRoll(site, from, f, d, L).off; }
  const flat = Math.abs(up) < .015, straight = Math.abs(off) < .02, a = flat ? 'Level' : `${say(Math.abs(up), units)} ${up > 0 ? 'uphill' : 'downhill'}`, b = straight ? 'straight' : `breaks ${say(Math.abs(off), units)} ${off > 0 ? 'right' : 'left'}`;
  const ln = line(site, from, pin); return { up, breakCm: off * 100, text: `${a}, ${b}`, line: ln.dir, linePace: ln.d };
}
const api = { Grid, read, pace, line };
if (typeof module !== 'undefined') module.exports = api; else root.Greens = api;
})(globalThis);
