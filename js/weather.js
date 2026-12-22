/* Weather: how the sky, sun and air look for each time of day and forecast, plus the falling rain. */
(() => {
const TIME = { // sun azimuth in degrees clockwise: from downrange on the range, from north (Monterey) on the course
  morning: { az: 130, bearing: 98, el: 14, sun: [1, .89, .72] },
  afternoon: { az: -142, bearing: 225, el: 44, sun: [1, .95, .86] }, golden: { az: -118, bearing: 262, el: 13, sun: [1, .80, .55] }, sunset: { az: -38, bearing: 285, el: 9, sun: [1, .62, .36] } };
/* power sun strength, env sky light, exp exposure (Neutral tone mapping), fog density per metre, gain and tint colour the sky picture (and the light it gives), sat colourfulness of the final picture, shade strength of shadows,
   con S-curve, vig vignette, lift and gain tint the shadows and the highlights of the final picture */
// Scene-linear daylight at the horizon, above the treeline and overhead,
// plus the skylight and direct light on the two sides of a cumulus cloud.
// 'rose' controls the strength of a low band of warm scattered light.
const SKY = {
  morning: {
    horizon: [1.03, .77, .61], low: [.245, .51, .79], high: [.073, .218, .48],
    shadow: [.355, .403, .556], light: [1.18, .878, .695], glow: [.92, .415, .14],
    belt: [.88, .545, .56], rose: .29, shift: .084
  },
  afternoon: {
    horizon: [.69, .868, .994], low: [.06, .326, .756], high: [.039, .114, .344],
    shadow: [.33, .448, .598], light: [1.49, 1.53, 1.55], glow: [.65, .616, .49],
    belt: [.56, .75, .98], rose: 0, shift: 0
  },
  golden: {
    horizon: [1.03, .618, .292], low: [.124, .358, .641], high: [.06, .155, .348],
    shadow: [.326, .298, .37], light: [1.378, .838, .419], glow: [1.15, .516, .126],
    belt: [.99, .59, .363], rose: .36, shift: .043
  },
  sunset: {
    horizon: [1.05, .473, .135], low: [.113, .17, .355], high: [.053, .084, .215],
    shadow: [.167, .119, .241], light: [1.35, .421, .145], glow: [1.06, .326, .061],
    belt: [.805, .169, .189], rose: .72, shift: -.029
  }
};

const LOOK = {
  sunny: {
    afternoon: { sky: 'clear', power: 4.8, env: .82, exp: 1.02, fog: .0004, sat: .95, gain: .95, tint: [1.06, 1, .94] },
    golden: { sky: 'clearlow', power: 4.4, env: 1, exp: 1.1, fog: .0007, sat: .95, tint: [1.1, .96, .82] },
    sunset: { sky: 'clearlow', power: 3.2, env: 1.15, exp: 1.25, fog: .0009, sat: .92, gain: .85, tint: [1.28, .92, .76] } },
  partly: {
    afternoon: { sky: 'afternoon', power: 4.3, env: .9, exp: 1.0, fog: .0008, sat: .95 },
    golden: { sky: 'golden', power: 4, env: 1, exp: 1.08, fog: .0010, sat: .95 },
    sunset: { sky: 'sunset', power: 2.7, env: 1.15, exp: 1.28, fog: .0011, sat: .92 } },
  cloudy: {
    afternoon: { sky: 'overcast', power: .6, env: 1.1, exp: .95, fog: .0013, gain: 1.45, sat: .85, shade: .3, con: .14 },
    golden: { sky: 'overcast', power: .5, env: 1.05, exp: .95, fog: .0015, gain: 1.25, sat: .86, shade: .2, tint: [1.12, 1.01, .84], con: .14 },
    sunset: { sky: 'overcast', power: .45, env: .98, exp: .95, fog: .0016, gain: .95, sat: .86, shade: .2, tint: [1.22, 1, .76], con: .14 } },
  rain: {
    afternoon: { sky: 'storm', power: .15, env: .8, exp: .86, fog: .004, gain: .75, sat: .7, shade: .1, tint: [.90, 1, 1.12], con: .1 },
    golden: { sky: 'storm', power: .15, env: .75, exp: .84, fog: .004, gain: .68, sat: .7, shade: .1, tint: [.98, 1, 1.02], con: .1 },
    sunset: { sky: 'storm', power: .15, env: .68, exp: .82, fog: .0042, gain: .55, sat: .7, shade: .1, tint: [.97, .97, 1.08], con: .1 } } };
/* the grade by time of day: cool shadows and warm highlights low in the sky, neutral at noon */
const GRADE = { afternoon: { lift: [.99, 1, 1.02], gain: [1.01, 1, .98], con: .22 }, golden: { lift: [.985, .995, 1.02], gain: [1.04, 1, .94], con: .18 }, sunset: { lift: [.98, .99, 1.025], gain: [1.03, 1, .95], con: .16 } };

/** course holes are longer than the range, so the air there is clearer. wet is the ground, on the physics scale: -1 firm, 0 normal, 1 soft, 2 soaked */
function look(time, weather, wet = 0, course = false) {
  const preset = time === 'morning' ? 'golden' : time;
  const T = TIME[time] || TIME.afternoon, L = (LOOK[weather] || LOOK.partly)[preset] || LOOK.partly.afternoon, rain = weather === 'rain' ? 1 : 0, g = GRADE[preset] || GRADE.afternoon, soft = weather === 'cloudy' || rain ? .5 : 1, tone = c => c.map(v => 1 + (v - 1) * soft);
  return { atmosphere: SKY[time] || SKY.afternoon, forecast: ({ sunny: 0, partly: 1, cloudy: 2, rain: 3 })[weather] ?? 1,
    dew: time === 'morning' && !rain ? 1 : 0, lift: tone(g.lift), gain: tone(g.gain), con: L.con ?? g.con, vig: L.vig ?? .2, sky: L.sky, az: course ? T.bearing : T.az, el: T.el, sun: L.sun || T.sun, power: L.power, env: L.env, exp: L.exp, fog: (L.fog + (time === 'morning' ? .00075 : 0)) * (course ? .7 : 1), skyGain: L.gain ?? 1, tint: L.tint || [1, 1, 1], sat: L.sat ?? 1, shade: L.shade ?? 1, cloud: L.cloud ?? (weather === 'partly' ? .62 : 0), wet: Math.max(rain * .8, Math.min(1, Math.max(0, wet) / 2)), rain };
}

/* Streaks fill a box that wraps around the camera and are moved entirely in the vertex shader; splashes are scattered on the ground just ahead. */
const FALL = 8.6, LIFE = .26;
class Rain {
  constructor(scene, q) {
    const n = this.n = q.flat ? 900 : q.grass > 30000 ? 16000 : q.grass > 12000 ? 9000 : 3500, m = this.m = q.flat ? 0 : q.grass > 12000 ? 600 : 200;
    this.height = () => 0; this.amount = this.want = 0; this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group); this.fog = scene.fog;
    const U = this.uni = { off: { value: new THREE.Vector3() }, vel: { value: new THREE.Vector3(0, -FALL, 0) }, cen: { value: new THREE.Vector3() }, px: { value: .001 }, amt: { value: 0 }, col: { value: new THREE.Color() } };
    const quad = (attr, data, size, count) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute(attr, new THREE.InstancedBufferAttribute(data, size)); g.instanceCount = count; return g; };
    const add = (g, vertexShader, fragmentShader) => { const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: U, vertexShader, fragmentShader })); o.frustumCulled = false; o.renderOrder = 4; this.group.add(o); return o; };
    // px is the size of one pixel at one metre: a drop is far thinner than that, so it is drawn a pixel wide and fainter instead of flickering
    const r = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) r[i] = Math.random(); for (let i = 0; i < n; i++) r[i * 4 + 3] = i / n;
    this.streaks = add(quad('inst', r, 4, n), `attribute vec4 inst; uniform vec3 off, vel, cen; uniform float px, amt; varying float a, s, e;
      void main(){ float big = step(.22, inst.w), k = .85 + .3 * fract(inst.w * 97.); vec3 box = mix(vec3(9., 7., 9.), vec3(44., 22., 44.), big), c = cen + vec3(0., big * 3., 0.); vec3 p = mod(inst.xyz * box + off * k - c + box * .5, box) - box * .5; vec2 f = abs(p.xz) / (box.xz * .5); float edge = smoothstep(1., .7, max(f.x, f.y)); p += c;
        vec3 d = normalize(vel), t = p - cameraPosition; float len = mix(.20, .55, big) * (.7 + .6 * fract(inst.w * 31.)); vec3 x = normalize(cross(d, t) + 1e-5); float z = length(t), w = max(mix(.0013, .0030, big), px * z * .55);
        a = edge * smoothstep(1., 2.8, z) * mix(.0013, .0030, big) / w * mix(1., .9, big) * smoothstep(0., .5, amt); s = position.x; e = position.y; gl_Position = projectionMatrix * viewMatrix * vec4(p + x * position.x * w + d * (position.y - .5) * len, 1.); if (fract(inst.w * 53.7) > amt) gl_Position = vec4(2., 2., 2., 1.); }`,
      'varying float a, s, e; uniform vec3 col; void main(){ gl_FragColor = vec4(col, a * (1. - s * s * .6) * smoothstep(0., .35, e) * smoothstep(1., .8, e) * .62); }');
    if (m) { // water thrown up by each drop: a puff at the base and a few beads
      this.sp = new Float32Array(m * 4).fill(-99); this.age = new Float32Array(m); for (let i = 0; i < m; i++) this.age[i] = Math.random() * LIFE;
      this.splash = add(quad('inst', this.sp, 4, m), `attribute vec4 inst; uniform float px, amt; varying vec2 v; varying float u, a, j; void main(){ u = fract(inst.w); j = floor(inst.w); vec3 t = inst.xyz - cameraPosition; float z = length(t), sz = max(.030 + .006 * mod(j, 5.), px * z * 2.2); vec3 x = normalize(vec3(-t.z, 0., t.x)); v = position.xy; a = smoothstep(9.5, 6., z) * smoothstep(.8, 1.6, z) * smoothstep(0., .4, amt) * min(1., .036 / sz); gl_Position = projectionMatrix * viewMatrix * vec4(inst.xyz + x * position.x * sz + vec3(0., position.y * sz * 1.5 - .004, 0.), 1.); }`,
        `varying vec2 v; varying float u, a, j; uniform vec3 col; void main(){ float b = .55 * (1. - u) * (1. - u) * smoothstep(.55, .0, length((v - vec2(0., .10 + .25 * u)) * vec2(1. - .3 * u, 1.5))); for (int i = 0; i < 7; i++) { vec2 h = fract(sin(vec2(float(i) * 12.9 + j * 7.7, float(i) * 78.2 + j * 3.1)) * 43758.5); vec2 d = vec2((h.x - .5) * 1.9 * u, (1.6 + 2.2 * h.y) * u * (1. - u)); b = max(b, (.4 + .6 * h.y) * smoothstep(.095, .02, length((v - d) * vec2(1., 1.5)))); } gl_FragColor = vec4(col * 1.1, b * (1. - u * u) * a * .75); }`);
    }
    this.streaks.onBeforeRender = (R, s, cam) => { const t = R.getRenderTarget(), h = t ? t.height : R.domElement.height; U.px.value = 2 / (cam.projectionMatrix.elements[5] * h); };
  }
  /** 0 dry to 1 heavy; eases in and out */
  set(amount) { this.want = amount; if (amount > 0) this.group.visible = true; }
  update(dt, cam, wind) {
    if (!this.want && !this.amount) return; const U = this.uni; this.amount += Math.sign(this.want - this.amount) * Math.min(Math.abs(this.want - this.amount), dt * .6); if (!this.amount) { this.group.visible = false; return; }
    const v = U.vel.value.set(wind.x * .9, -FALL, wind.z * .9), f = this.f ??= new THREE.Vector3(), p = cam.position; U.amt.value = this.amount; U.off.value.addScaledVector(v, dt); cam.getWorldDirection(f); U.cen.value.copy(p); U.col.value.copy(this.fog.color).multiplyScalar(1.5).addScalar(.03); this.streaks.geometry.instanceCount = this.n;
    if (!this.splash) return; f.y = 0; f.normalize(); const s = this.sp; for (let i = 0; i < this.m; i++) {
      if ((this.age[i] += dt) >= LIFE) { this.age[i] %= LIFE; const d = 1.3 + Math.sqrt(Math.random()) * 8, a = (Math.random() - .5) * 1.7, c = Math.cos(a), n = Math.sin(a), x = p.x + (f.x * c - f.z * n) * d, z = p.z + (f.z * c + f.x * n) * d; s[i * 4] = x; s[i * 4 + 1] = i / this.m < this.amount ? this.height(x, z) : -99; s[i * 4 + 2] = z; }
      s[i * 4 + 3] = i + Math.min(.999, this.age[i] / LIFE); }
    this.splash.geometry.attributes.inst.needsUpdate = true;
  }
  dispose() { this.group.removeFromParent(); for (const o of this.group.children) { o.geometry.dispose(); o.material.dispose(); } }
}
window.Weather = { look, Rain };
})();
