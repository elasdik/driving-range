/* Fireworks for a great shot. Each spark's whole flight is worked out in the vertex shader, so a show costs almost nothing per frame. */
(() => {
const SHELLS = 9, SPARKS = 240, TRAIL = 6, RISE = 14, N = SHELLS * (SPARKS * TRAIL + RISE), LIFE = 2.9;
const COLORS = [[1, .07, .03], [1, .50, .04], [.06, .28, 1], [.08, .90, .14], [1, .10, .50], [1, .72, .30]];
class Fireworks {
  constructor(scene) {
    const g = this.g = new THREE.BufferGeometry(); this.a = { position: new Float32Array(N * 3), vel: new Float32Array(N * 3), tint: new Float32Array(N * 3), info: new Float32Array(N * 4) }; // info: birth, size, trail lag, rocket?
    for (const k in this.a) g.setAttribute(k, new THREE.BufferAttribute(this.a[k], k === 'info' ? 4 : 3)); this.t = 99;
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: { value: 99 }, h: { value: 900 }, gain: { value: 1 } },
      vertexShader: `attribute vec3 vel, tint; attribute vec4 info; uniform float time, h, gain; varying vec4 c;
        void main(){ float t = time - info.x - info.z, life = info.w > .5 ? .95 : ${LIFE.toFixed(1)}; vec3 p = position; float k = 1.55;
          if (info.w > .5) p += vel * t * (1. - .28 * t); else p += vel * (1. - exp(-k * t)) / k - vec3(0., 2.1 * t * t, 0.);
          float u = t / life, on = step(0., t) * step(u, 1.); vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; if (on < .5) gl_Position = vec4(2., 2., 2., 1.);
          float tw = u > .55 && info.w < .5 ? .55 + .45 * sin(t * 38. + position.x + vel.x * 9.) : 1.; float lag = info.z / .24; gl_PointSize = max(1.5, info.y * (1. - .6 * lag) * h / -v.z);
          c = vec4(mix(vec3(1., .97, .88), tint, smoothstep(.02, .13, u)) * (1.7 - .7 * u) * gain, (1. - u * u) * (1. - .7 * lag) * tw); }`,
      fragmentShader: 'varying vec4 c; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; float a = smoothstep(1., .1, d); gl_FragColor = vec4(c.rgb * (.7 + .8 * smoothstep(.5, 0., d)), c.a * a); }' });
    this.p = new THREE.Points(g, this.m); this.p.frustumCulled = false; this.p.renderOrder = 6; scene.add(this.p);
  }
  /** at: where the player is looking from; dir: horizontal unit vector to stage the show along. Returns shell burst times. */
  launch(at, dir) {
    const { position: P, vel: W, tint: C, info: I } = this.a, r = (a, b) => a + Math.random() * (b - a), side = { x: -dir.z, z: dir.x }, bursts = []; let i = 0;
    const put = (p, v, c, b, s, l, w) => { P.set(p, i * 3); W.set(v, i * 3); C.set(c, i * 3); I.set([b, s, l, w], i * 4); i++; };
    for (let s = 0; s < SHELLS; s++) {
      const go = s < 7 ? s * .42 + r(0, .12) : 3.35 + (s - 7) * .12, d = r(62, 92), x = s < 7 ? [-.5, .55, 0, -.95, .95, -.25, .3][s] * 30 + r(-3, 3) : (s === 7 ? -13 : 13), h = r(30, 45), top = [at.x + dir.x * d + side.x * x, at.y + h, at.z + dir.z * d + side.z * x], hit = go + .9, A = COLORS[(s * 2 + (Math.random() * 2 | 0)) % 6], B = COLORS[(s + 3) % 6], ring = s % 3 === 2, pw = r(25, 33) * (s > 6 ? 1.2 : 1); bursts.push(hit);
      const vy = h / (.9 * (1 - .28 * .9)); for (let k = 0; k < RISE; k++) put([top[0], at.y, top[2]], [0, vy, 0], [1, .75, .4], go, .60 - k * .032, k * .012, 1);
      for (let k = 0; k < SPARKS; k++) { const y = 1 - 2 * (k + .5) / SPARKS, q = Math.sqrt(1 - y * y), a = k * 2.39996, j = r(.82, 1.06) * pw * (k % 3 === 0 ? .55 : 1); let v = [Math.cos(a) * q * j, y * j + 2, Math.sin(a) * q * j]; if (ring) { const e = k / SPARKS * 6.2832 * 2, R = k % 2 ? pw : pw * .5; v = [side.x * Math.cos(e) * R, Math.sin(e) * R + 2, side.z * Math.cos(e) * R]; } for (let l = 0; l < TRAIL; l++) put(top, v, k % 3 === 0 ? B : A, hit, .85, l * .040, 0); }
    }
    for (const k in this.a) this.g.attributes[k].needsUpdate = true; this.t = 0; this.p.visible = true; return bursts;
  }
  stop() { this.t = 99; this.m.uniforms.time.value = 99; this.p.visible = false; }
  update(dt, h) { if (this.t > 9) { this.p.visible = false; return; } this.t += dt; this.m.uniforms.time.value = this.t; this.m.uniforms.h.value = h; }
}
window.Fireworks = Fireworks;
})();
