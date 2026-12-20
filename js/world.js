/* Renders the range: sky and light, turf, trees, pond, greens and the tee area. */
(() => {
const { tex } = Golf, R = Range, V = (x, y, z) => new THREE.Vector3(x, y, z), rad = Math.PI / 180;
const X0 = -130, Z0 = -340, W = 260, D = 390; // terrain extent
const TIMES = { // sun azimuth in degrees clockwise from straight downrange
  afternoon: { name: 'Afternoon', az: -142, el: 44, sun: [1, .95, .86], power: 3.5, env: .95, exp: .86, fog: .0008 },
  golden: { name: 'Golden hour', az: -118, el: 13, sun: [1, .80, .55], power: 3.4, env: .85, exp: .95, fog: .0010 },
  sunset: { name: 'Sunset', az: -38, el: 9, sun: [1, .62, .36], power: 2.5, env: .95, exp: 1.0, fog: .0011 } };

class World {
  constructor(renderer, quality) {
    this.r = renderer; this.q = quality; this.scene = new THREE.Scene(); this.uni = { time: { value: 0 }, wind: { value: new THREE.Vector2(1, 0) }, sunDir: { value: V(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 1, 1) }, focus: { value: V(0, 0, 0) } };
    this.t = {}; for (const k in TEX) this.t[k] = tex(TEX[k], !/N$/.test(k), !/^trees/.test(k)); this.t.turf.anisotropy = this.t.turfN.anisotropy = 16;
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.setScalar(quality.shadow); s.bias = -.00025; s.normalBias = .022; s.radius = 2.2; this.scene.add(this.sun, this.sun.target); this.fill = new THREE.PointLight(0xfff3e6, 0, 12, 1.2); this.scene.add(this.fill);
    this.maps(); this.sky(); this.terrain(); this.grass(); this.trees(); this.palms(); this.water(); this.targets(); this.teeArea(); this.looseBalls(); this.picker(); this.limitTextures();
  }
  limitTextures() { if (!this.q.aniso) return; for (const t of [...Object.values(this.t), this.tint, this.prop]) t.anisotropy = Math.min(t.anisotropy, this.q.aniso); }
  ready() { return Promise.all(Object.values(this.t).map(t => t.ready)); }

  /* ---- baked maps: surface tint (rgb) and properties (r grass height, g sand, b path, a stripe) */
  maps() {
    const w = 832, h = 1248, tint = new Uint8Array(w * h * 4), prop = new Uint8Array(w * h * 4), r = Flora.rng(3), perm = Array.from({ length: 64 * 64 }, () => r());
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), f = x - xi, g = y - yi, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), P = (a, b) => perm[(a & 63) + (b & 63) * 64]; return (P(xi, yi) * (1 - u) + P(xi + 1, yi) * u) * (1 - v) + (P(xi, yi + 1) * (1 - u) + P(xi + 1, yi + 1) * u) * v; };
    const S = R.smooth, mix = (a, b, t) => a + (b - a) * t, C = { fair: [84, 117, 50], rough: [82, 98, 50], green: [98, 138, 64], tee: [84, 120, 49], sand: [226, 214, 188], path: [176, 172, 164] }, inst = R.BUNKERS;
    const mapH = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = X0 + (i + .5) / w * W, z = Z0 + (j + .5) / h * D, k = (j * w + i) * 4; mapH[j * w + i] = R.height(x, z);
      const big = vn(x * .05 + 9, z * .05) * .6 + vn(x * .17, z * .17 + 5) * .4, fine = vn(x * .9, z * .9);
      const fair = S(1.2, -1.2, Math.abs(x) - (R.FAIR + 4 * Math.sin(z * .04))) * S(R.END - 1, R.END + 1, z) * S(-7.4, -8.6, z); let c = C.rough.map((v, q) => mix(v, C.fair[q], fair)), gh = mix(1, .34, fair), stripe = fair * (S(-.12, .12, Math.sin((x + 60) * Math.PI / 5.5)) - .5), sand = 0, path = 0;
      const tee = S(8.3, 7.7, Math.abs(z)) * S(24.4, 23.6, Math.abs(x)); c = c.map((v, q) => mix(v, C.tee[q], tee)); gh = mix(gh, .30, tee); stripe = mix(stripe, S(-.15, .15, Math.sin(x * Math.PI / 1.6)) - .5, tee);
      for (const g of R.GREENS) { if (Math.abs(x - g.cx) > 24 || Math.abs(z - g.cz) > 24) continue; const e = R.greenR(g, x, z), col = S(1.28, 1.2, e), on = S(1.03, .97, e); c = c.map((v, q) => mix(mix(v, C.tee[q], col * .7), C.green[q], on)); gh = mix(mix(gh, .22, col), .05, on); stripe = mix(stripe, (S(-.2, .2, Math.sin((x * .8 + z * .6) * Math.PI / 1.3)) - .5) * .8, on); }
      const b1 = mix(.86, 1.16, big) * mix(.95, 1.05, fine), dry = S(.62, .9, vn(x * .031 + 3, z * .027 + 8)) * .35 * (1 - gh * .2); c = [c[0] * b1 + dry * 34, c[1] * b1 + dry * 12, c[2] * b1];
      for (const b of inst) { if (Math.abs(x - b.x) > 9 || Math.abs(z - b.z) > 9) continue; const e = R.ell(b, x, z), on = S(1.02, .95, e), lip = S(1.12, 1.02, e) * (1 - on); c = c.map((v, q) => mix(v * (1 - .25 * lip), C.sand[q] * mix(.92, 1.03, fine), on)); sand = Math.max(sand, on); gh *= 1 - on; }
      const pd = R.ell(R.POND, x, z); if (pd < 1.6) { const m = S(1.22, 1.02, pd); c = c.map((v, q) => mix(v, [96, 92, 66][q], m)); gh *= 1 - m; gh = mix(gh, 1.2, S(1.45, 1.3, pd) * (1 - m)); }
      path = S(9.4, 9.6, z) * S(12.9, 12.7, z); c = c.map((v, q) => mix(v, C.path[q], path)); const bed = S(13.2, 13.6, z) * S(17.5, 17, z) * S(5, 5.6, Math.abs(x)); c = c.map((v, q) => mix(v, [206, 190, 168][q], bed)); sand = Math.max(sand, bed); if (path || bed) gh *= (1 - path) * (1 - bed);
      tint[k] = c[0]; tint[k + 1] = c[1]; tint[k + 2] = c[2]; tint[k + 3] = 255; prop[k] = Math.min(255, gh * 200); prop[k + 1] = sand * 255; prop[k + 2] = path * 255; prop[k + 3] = (stripe + .5) * 255;
    }
    const T = (d, srgb) => { const t = new THREE.DataTexture(d, w, h); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 16; t.needsUpdate = true; return t; };
    this.tint = T(tint, true); this.prop = T(prop, false); const hf = new Uint16Array(w * h); for (let i = 0; i < hf.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(mapH[i]);
    this.hMap = new THREE.DataTexture(hf, w, h, THREE.RedFormat, THREE.HalfFloatType); this.hMap.minFilter = this.hMap.magFilter = THREE.LinearFilter; this.hMap.needsUpdate = true;
    const cv = this.shadeCv = document.createElement('canvas'); cv.width = 520; cv.height = 780; this.shade = new THREE.CanvasTexture(cv); this.shade.flipY = false; this.uni.tint = { value: this.tint }; this.uni.prop = { value: this.prop }; this.uni.hMap = { value: this.hMap }; this.uni.shade = { value: this.shade };
  }

  /* ---- sky dome, sun, image based light */
  sky() {
    this.skyTex = {};
    this.skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: { map: { value: null }, off: { value: 0 }, rows: { value: .5 }, haze: { value: new THREE.Color() }, env: { value: 0 }, lift: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 d; uniform sampler2D map; uniform float off, rows, env, lift; uniform vec3 haze;
        void main(){ vec3 n = normalize(d); float el = asin(clamp(n.y, -1., 1.)); float y = (1.5707963 - max(el + lift, 0.004)) / 3.14159265; vec3 c = texture2D(map, vec2(atan(n.z, n.x) / 6.2831853 + .5 + off, 1. - y / rows)).rgb;
          c = pow(c, vec3(2.2)); c = c / max(1. - c, vec3(.02)); c = mix(haze, c, smoothstep(-.02, .10, n.y) * .85 + .15); if (env > .5) c = mix(vec3(.085,.12,.045), min(c, vec3(9.)), smoothstep(-.04, .02, n.y)); gl_FragColor = vec4(c, 1.); }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), this.skyMat); this.dome.frustumCulled = false; this.dome.renderOrder = -1; this.scene.add(this.dome); this.envs = {};
    this.scene.fog = new THREE.FogExp2(0xffffff, .0012);
  }
  /** skies are big, so each is fetched when first used: a light one to start, then (hd) a sharp one */
  skyFor(k, hd = '') { return this.skyTex[k + hd] ??= (async () => { await loadScript(`js/data/sky-${k}${hd}.js`); const t = tex(SKIES[k + hd].img, false); t.wrapS = THREE.RepeatWrapping; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; await t.ready; return t; })(); }
  async sharpenSky() { const k = this.wanted; if (!this.q.msaa || this.r.capabilities.maxTextureSize < 8192) return; try { const t = await this.skyFor(k, '-hd'); if (this.wanted === k) this.skyMat.uniforms.map.value = t; } catch { } }
  async setTime(k) {
    this.wanted = k; const sky = await this.skyFor(k); if (this.wanted !== k) return;
    const T = this.time = TIMES[k], S = SKIES[k], a = T.az * rad, dir = V(Math.sin(a) * Math.cos(T.el * rad), Math.sin(T.el * rad), -Math.cos(a) * Math.cos(T.el * rad)), u = this.skyMat.uniforms;
    u.map.value = sky; u.rows.value = S.rows; u.off.value = S.sunU - (Math.atan2(dir.z, dir.x) / (2 * Math.PI) + .5); u.haze.value.setRGB(...S.horizon.map(v => v * .95)); u.lift.value = 0;
    this.scene.fog.color.setRGB(...S.horizon.map(v => Math.min(1, v))); this.scene.fog.density = T.fog; this.sunDir = dir; this.uni.sunDir.value.copy(dir); this.uni.sunCol.value.setRGB(...T.sun).multiplyScalar(T.power); this.sun.color.setRGB(...T.sun); this.sun.intensity = T.power; this.r.toneMappingExposure = T.exp;
    if (!this.envs[k]) { const s = new THREE.Scene(), m = this.skyMat.clone(); m.uniforms.map.value = sky; m.uniforms.env.value = 1; m.depthWrite = true; s.add(new THREE.Mesh(this.dome.geometry, m)); const p = new THREE.PMREMGenerator(this.r); this.envs[k] = p.fromScene(s, .01, .1, 50).texture; p.dispose(); }
    this.scene.environment = this.envs[k]; this.scene.environmentIntensity = T.env; this.paintShade(dir); this.focus(this.uni.focus.value);
  }
  /** keep the crisp shadow map centred on what the camera is watching */
  focus(p, size = 13) { this.uni.focus.value.copy(p); const c = this.sun.shadow.camera; if (c.right !== size) { c.left = c.bottom = -size; c.right = c.top = size; c.near = 1; c.far = 160; c.updateProjectionMatrix(); } const st = size * 2 / this.q.shadow * 8, q = V(Math.round(p.x / st) * st, p.y, Math.round(p.z / st) * st); this.sun.target.position.copy(q); this.sun.position.copy(q).addScaledVector(this.sunDir, 80); this.sun.target.updateMatrixWorld(); }
  /** soft long shadows for everything too far away for the shadow map */
  paintShade(dir) {
    const out = this.shadeCv, c = document.createElement('canvas'); c.width = out.width / 2; c.height = out.height / 2; const g = c.getContext('2d'), sx = c.width / W, sz = c.height / D, L = Math.min(5.5, 1 / Math.tan(Math.asin(dir.y))), dx = -dir.x / Math.hypot(dir.x, dir.z), dz = -dir.z / Math.hypot(dir.x, dir.z); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    for (const t of this.shadowers) { const x = (t.x - X0) * sx, z = (t.z - Z0) * sz, len = t.h * L, r = t.w * .42; g.fillStyle = `rgba(0,0,0,${t.a ?? .5})`; for (let k = 0; k < 4; k++) { const f = t.crown + (1 - t.crown) * (k + .5) / 4; g.beginPath(); g.ellipse(x + dx * len * f * sx, z + dz * len * f * sz, Math.max(r, len * (1 - t.crown) * .2) * sx, r * sx, Math.atan2(dz, dx), 0, 7); g.fill(); } g.strokeStyle = g.fillStyle; g.lineWidth = Math.max(.7, .4 * sx); g.beginPath(); g.moveTo(x, z); g.lineTo(x + dx * len * t.crown * sx, z + dz * len * t.crown * sz); g.stroke(); }
    const o = out.getContext('2d'); o.imageSmoothingQuality = 'high'; o.drawImage(c, 0, 0, out.width, out.height); this.shade.needsUpdate = true; // the upscale is the blur
  }

  /* ---- ground */
  terrain() {
    const nx = 260, nz = 390, g = new THREE.PlaneGeometry(W, D, nx, nz); g.rotateX(-Math.PI / 2); g.translate(X0 + W / 2, 0, Z0 + D / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, R.height(p.getX(i), p.getZ(i))); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0, envMapIntensity: .75 }), U = this.uni, t = this.t;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { tint: U.tint, prop: U.prop, shade: U.shade, turf: { value: t.turf }, turfN: { value: t.turfN }, sandT: { value: t.sand }, sandN: { value: t.sandN }, pathT: { value: t.concrete }, sunDir: U.sunDir, sunCol: U.sunCol });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 wp; uniform sampler2D tint, prop, shade, turf, turfN, sandT, sandN, pathT; uniform vec3 sunDir, sunCol; vec4 gProp; float gD;`)
        .replace('#include <map_fragment>', `vec2 muv = vec2((wp.x - ${X0.toFixed(1)}) / ${W.toFixed(1)}, (wp.z - ${Z0.toFixed(1)}) / ${D.toFixed(1)}); gProp = texture2D(prop, muv); vec3 base = texture2D(tint, muv).rgb; gD = length(cameraPosition - wp);
          vec2 r1 = mat2(.8, -.6, .6, .8) * wp.xz; float rough = smoothstep(.45, .9, gProp.r);
          vec3 d1 = texture2D(turf, wp.xz * mix(1.35, .62, rough)).rgb, d2 = texture2D(turf, r1 * .31).rgb, d3 = texture2D(turf, wp.xz * .063 + .3).rgb; vec3 mean = vec3(.1044, .1665, .019);
          float l1 = dot(d1, vec3(.4,.5,.1)) / .127, l2 = dot(d2, vec3(.4,.5,.1)) / .127, l3 = dot(d3, vec3(.4,.5,.1)) / .127; float nearK = exp(-gD * .045);
          vec3 grassC = base * mix(1., l1, mix(.35, .95, nearK)) * mix(1., l2, .42) * mix(1., l3, .22); grassC *= mix(vec3(1.), d1 / max(l1, .2) / mean, .30 * nearK);
          vec3 V0 = normalize(cameraPosition - wp); float st = (gProp.a - .5) * 2.; grassC *= 1. + st * mix(.05, .20, smoothstep(.5, .02, V0.y)) * mix(.5, 1., smoothstep(4., 30., gD)); grassC = mix(grassC, grassC * vec3(1.1, 1.06, .78), max(st, 0.) * .35);
          vec3 sandC = base * mix(1., dot(texture2D(sandT, wp.xz * .45).rgb, vec3(.33)) / .20, .5); vec3 pathC = base * mix(1., dot(texture2D(pathT, wp.xz * .6).rgb, vec3(.33)) / .062, .5);
          diffuseColor.rgb = mix(mix(grassC, sandC, gProp.g), pathC, gProp.b); float sh = texture2D(shade, muv).r; sh = mix(1., sh, smoothstep(9., 16., length(wp.xz - vec2(0., 1.)))); diffuseColor.rgb *= mix(.38, 1., sh);`)
        .replace('#include <normal_fragment_maps>', `{ vec3 t1 = texture2D(turfN, wp.xz * 1.35).xyz * 2. - 1., t2 = texture2D(sandN, wp.xz * .45).xyz * 2. - 1.; vec2 k = mix(t1.xy * .75 * exp(-gD * .05), t2.xy * .8, max(gProp.g, gProp.b)); vec3 wn = normalize(inverseTransformDirection(normal, viewMatrix) + vec3(k.x, 0., -k.y)); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`)
        .replace('#include <emissivemap_fragment>', `{ vec3 vd = normalize(wp - cameraPosition); float back = pow(max(dot(vd, sunDir), 0.), 4.) * (1. - max(gProp.g, gProp.b)); totalEmissiveRadiance += diffuseColor.rgb * sunCol * back * .16; }`);
    };
    const mesh = this.ground = new THREE.Mesh(g, m); mesh.receiveShadow = true; this.scene.add(mesh);
    const skirt = new THREE.Mesh(new THREE.RingGeometry(120, 1400, 48), new THREE.MeshStandardMaterial({ color: 0x35461f, roughness: 1 })); skirt.rotation.x = -Math.PI / 2; skirt.position.set(0, -.8, -150); this.scene.add(skirt);
  }

  /* ---- real blades near the camera; the patch wraps as the camera moves */
  grass() {
    this.blades = []; const layer = (count, size, per, width, tall, fade0) => {
      const r = Flora.rng(count), pos = [], tipA = [], idx = []; for (let b = 0; b < per; b++) { const a = r() * 6.28, d = Math.sqrt(r()) * size / Math.sqrt(count) * .75, x = Math.cos(a) * d, z = Math.sin(a) * d, t = r() * 6.28, w = width * (.7 + r() * .6), bend = .25 + r() * .75, h = .6 + r() * .6, c = Math.cos(t), s = Math.sin(t), i = pos.length / 3; pos.push(x - c * w, 0, z - s * w, x + c * w, 0, z + s * w, x - s * bend * .45 - c * w * .7, h * .6, z + c * bend * .45 - s * w * .7, x - s * bend * .45 + c * w * .7, h * .6, z + c * bend * .45 + s * w * .7, x - s * bend, h, z + c * bend); const j = r(); tipA.push(0, j, 0, j, .6, j, .6, j, 1, j); idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2, i + 2, i + 3, i + 4); }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tip', new THREE.Float32BufferAttribute(tipA, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx);
      const o = new Float32Array(count * 4); for (let i = 0; i < count; i++) { o[i * 4] = r() * size; o[i * 4 + 1] = r() * size; o[i * 4 + 2] = r() * 6.28; o[i * 4 + 3] = .75 + r() * .5; } g.setAttribute('inst', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = count;
      const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .95, envMapIntensity: .75 }), U = this.uni, cen = { value: V(0, 0, 0) };
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, { tint: U.tint, prop: U.prop, hMap: U.hMap, shade: U.shade, time: U.time, wind: U.wind, cen, sunDir: U.sunDir, sunCol: U.sunCol });
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 inst; attribute vec2 tip; uniform sampler2D tint, prop, hMap, shade; uniform float time; uniform vec2 wind; uniform vec3 cen; varying vec3 gCol; varying vec3 wp;`)
          .replace('#include <begin_vertex>', `float sz = ${size.toFixed(2)}; vec2 c2 = mod(inst.xy - cen.xz + sz * .5, sz) - sz * .5 + cen.xz; vec2 uv2 = vec2((c2.x - ${X0.toFixed(1)}) / ${W.toFixed(1)}, (c2.y - ${Z0.toFixed(1)}) / ${D.toFixed(1)}); vec4 pr = textureLod(prop, uv2, 0.);
            float gh = pr.r * 1.275, fade = smoothstep(sz * .5, sz * ${fade0.toFixed(2)}, length(c2 - cen.xz)); float H = ${tall.toFixed(4)} * gh * inst.w * fade * step(.04, gh); float ca = cos(inst.z), sa = sin(inst.z);
            vec3 q = position; q.xz = mat2(ca, sa, -sa, ca) * q.xz * mix(.8, 1.25, smoothstep(.3, 1., gh)); float lay = (pr.a - .5) * .9; vec3 transformed = vec3(q.x, position.y * H, q.z); float gust = sin(time * 2.1 + c2.x * .7 + c2.y * .5) * .5 + sin(time * 5.3 + c2.x * 2.1) * .25 + .55; transformed.xz += (wind * gust * .055 + vec2(0., lay * .35)) * tip.x * tip.x * H * 6.; transformed.xz = mix(vec2(0.), transformed.xz, step(.0005, H));
            transformed += vec3(c2.x, textureLod(hMap, uv2, 0.).r - .004, c2.y); wp = transformed; vec3 base = textureLod(tint, uv2, 0.).rgb; float sh = mix(1., textureLod(shade, uv2, 0.).r, smoothstep(9., 16., length(c2 - vec2(0., 1.)))); gCol = base * mix(.45, 1.42, tip.x) * mix(.72, 1.28, tip.y) * mix(vec3(1.), vec3(1.14, 1.05, .82), tip.x * tip.y * .7) * mix(.38, 1., sh) * (1. + (pr.a - .5) * .25);`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 gCol; varying vec3 wp; uniform vec3 sunDir, sunCol;').replace('#include <color_fragment>', 'diffuseColor.rgb = gCol;').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
          .replace('#include <emissivemap_fragment>', '{ float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 3.); totalEmissiveRadiance += gCol * sunCol * back * .12; }');
      };
      const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; me.userData.cen = cen; this.scene.add(me); this.blades.push(me);
    };
    if (this.q.grass) { layer(this.q.grass, 9, 9, .0019, .046, .30); layer(this.q.grass, 34, 9, .0055, .062, .26); }
  }

  /* ---- distant trees: relit sprites from the baked atlas */
  trees() {
    const r = Flora.rng(21), list = [], SIZE = [5.13, 4.29, 17.56, 21.26, 19.45, 10.72, 4.87, 4.26], add = (c, x, z, s) => list.push({ c, x, z, s, f: r() < .5 ? 1 : -1, t: .82 + r() * .36 });
    const pick = () => { const a = r(); return a < .30 ? [2 + (r() * 3 | 0), .72 + r() * .5] : a < .80 ? [r() * 2 | 0, 1.9 + r() * 1.3] : a < .88 ? [5, .85 + r() * .35] : [6, 1.1 + r() * .8]; };
    const belt = (n, f, under = .8) => { for (let i = 0; i < n; i++) { const [x, z] = f(r(), r()); const [c, s] = pick(); add(c, x, z, s); if (r() < under) { const c2 = r() < .6 ? 7 : 6; add(c2, x + (r() - .5) * 5, z + (r() - .5) * 5, (c2 === 7 ? .75 : .9) + r() * .5); } } };
    const N = this.q.trees;
    for (const s of [-1, 1]) { belt(120 * N, (a, b) => [s * (76 + b * b * 34), -12 - a * 300]); belt(40 * N, (a, b) => [s * (25 + b * 45), 24 + a * 22]); belt(38 * N, (a, b) => [s * (62 + b * 34), -14 + a * 42]); for (let i = 0; i < 60 * N; i++) add(r() < .6 ? 7 : 6, s * (73 + r() * 5), -18 - r() * 285, .7 + r() * .6); }
    belt(190 * N, (a, b) => [-125 + a * 250, -306 - b * 28]); belt(50 * N, (a, b) => [-40 + a * 80, 26 + b * 20]); for (let i = 0; i < 90 * N; i++) add(r() < .6 ? 7 : 6, -118 + r() * 236, -303 + r() * 4, .8 + r() * .7);
    for (const [c, x, z, s] of [[0, -67, -70, 2.3], [1, 66, -52, 2.4], [2, -64, -120, 1], [3, 69, -112, .95], [0, -66, -200, 2.6], [4, 64, -232, 1], [5, -60, -36, 1.05], [5, 61, -84, 1.1], [5, -62, -158, 1.1], [5, 30, -190, .9], [5, 66, -140, 1], [7, 33, -142, .7], [7, 30, -172, .8], [6, 62, -176, .9]]) add(c, x, z, s);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(list.length * 4), b = new Float32Array(list.length * 4); list.forEach((t, i) => { const s = t.s * SIZE[t.c]; a.set([t.x, R.height(t.x, t.z) - s * .006, t.z, s], i * 4); b.set([t.c % 4, t.c >> 2, t.f, t.t], i * 4); }); g.setAttribute('iPos', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iCell', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = list.length;
    for (const t of [this.t.trees, this.t.treesN]) { t.anisotropy = 4; }
    const m = new THREE.MeshStandardMaterial({ map: this.t.trees, normalMap: this.t.treesN, roughness: .9, alphaTest: .42, alphaToCoverage: this.q.msaa > 0, side: THREE.DoubleSide, envMapIntensity: .9 }), U = this.uni;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { time: U.time, sunDir: U.sunDir, sunCol: U.sunCol });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iPos, iCell; uniform float time; varying float tn; varying vec3 wp;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n{ vec2 u = uv; if (iCell.z < 0.) u.x = 1. - u.x; u = mix(vec2(.004), vec2(.996), u); u = vec2((iCell.x + u.x) / 4., 1. - (iCell.y + 1. - u.y) / 2.); vMapUv = u; vNormalMapUv = u; tn = iCell.w; }')
        .replace('#include <beginnormal_vertex>', 'vec3 toC = cameraPosition - iPos.xyz; toC.y = 0.; toC = normalize(toC); vec3 objectNormal = toC;')
        .replace('#include <begin_vertex>', 'vec3 rt = vec3(toC.z, 0., -toC.x); vec3 transformed = iPos.xyz + rt * position.x * iPos.w + vec3(0., position.y * iPos.w, 0.); transformed.x += sin(time * .9 + iPos.x) * .010 * iPos.w * position.y * position.y; wp = transformed;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float tn; varying vec3 wp; uniform vec3 sunDir, sunCol;').replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, -.8); diffuseColor.rgb *= tn;')
        .replace('#include <emissivemap_fragment>', '{ float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 5.); totalEmissiveRadiance += diffuseColor.rgb * sunCol * back * .35; }');
    };
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; this.scene.add(me); const CW = [.95, 1, .34, .30, .34, .42, 1, 1], CR = [.35, .45, .55, .55, .55, .82, .2, .1];
    this.shadowers = list.filter(t => Math.abs(t.x) < 100 && (t.c < 6 || t.s > 1)).map(t => ({ x: t.x, z: t.z, h: t.s * SIZE[t.c] * (t.c > 5 ? .45 : 1), w: t.s * SIZE[t.c] * CW[t.c], crown: CR[t.c], a: .42 }));
    // dark wall behind the belts so no horizon shows through the trunks
    const back = new THREE.MeshStandardMaterial({ color: 0x2a3a1c, roughness: 1 }); for (const [x, z, w, ry] of [[0, -334, 300, 0], [-114, -150, 380, Math.PI / 2], [114, -150, 380, -Math.PI / 2], [0, 47, 240, Math.PI]]) { const gq = new THREE.PlaneGeometry(w, 7, w * 1.6 | 0, 1), p = gq.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, 2.6 + Math.sin(p.getX(i) * .31) * .8 + Math.sin(p.getX(i) * .83 + 2) * .6 + r() * 1.5); const q = new THREE.Mesh(gq, back); q.position.set(x, 1, z); q.rotation.y = ry; this.scene.add(q); }
  }

  palms() {
    const bark = new THREE.MeshStandardMaterial({ map: this.t.bark, normalMap: this.t.barkN, vertexColors: true, color: 0xffffff, roughness: .95 }); bark.color.setScalar(3.1);
    const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: THREE.DoubleSide }), U = this.uni;
    leaf.onBeforeCompile = s => { Object.assign(s.uniforms, { time: U.time, wind: U.wind, sunDir: U.sunDir, sunCol: U.sunCol }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time; uniform vec2 wind; varying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat rr = length(position.xz); vec3 ph = (modelMatrix * vec4(0.,0.,0.,1.)).xyz; float sw = sin(time * 1.3 + ph.x + rr * .6) * .5 + sin(time * 3.1 + position.x * 2. + ph.z) * .22 + .35; transformed += vec3(wind.x, -.25, wind.y) * sw * rr * rr * .012; wp = (modelMatrix * vec4(transformed, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wp; uniform vec3 sunDir, sunCol;').replace('#include <emissivemap_fragment>', '{ float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 3.) * .4 + .05; totalEmissiveRadiance += diffuseColor.rgb * sunCol * back * vec3(1.1, 1., .5); }'); };
    const kinds = [5, 17, 29].map((s, i) => Flora.palm(s, { h: 6.6 + i * 1.1 }));
    [[-11.5, -3.5, 0, 1], [-16.5, 1.5, 1, 1.05], [-13.2, 6.2, 2, .95], [-23, -6, 2, 1.1], [14.5, -2.5, 1, 1], [19.5, 3.5, 0, 1.1], [26, -7, 2, 1.05], [-7.5, 15.2, 1, .95], [7, 15.4, 2, 1], [15, 15.6, 0, 1.05], [-16, 15.5, 2, 1.1], [-31, -22, 1, 1.15], [34, -24, 0, 1.1]].forEach(([x, z, k, s], i) => {
      const g = new THREE.Group(); for (const p of ['trunk', 'leaf']) { const m = new THREE.Mesh(kinds[k][p], p === 'trunk' ? bark : leaf); m.castShadow = m.receiveShadow = true; g.add(m); } g.position.set(x, R.height(x, z) - .05, z); g.scale.setScalar(s); g.rotation.y = i * 1.9; this.scene.add(g); this.shadowers.push({ x, z, h: 8 * s, w: 4.4, crown: .86, a: .34 });
      const ring = new THREE.Mesh(new THREE.CircleGeometry(.85, 28), this.mulch ??= new THREE.MeshStandardMaterial({ map: this.t.sand, color: 0x8a6a4c, roughness: 1 })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, R.height(x, z) + .03, z); ring.receiveShadow = true; this.scene.add(ring);
    });
  }

  water() {
    const P = R.POND, g = new THREE.CircleGeometry(1.35, 64); g.rotateX(-Math.PI / 2); const m = new THREE.MeshPhysicalMaterial({ color: 0x1d2d2a, roughness: .06, metalness: 0, envMapIntensity: 1.5, transparent: true, opacity: .93 }), U = this.uni;
    m.onBeforeCompile = s => { s.uniforms.time = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = (modelMatrix * vec4(position, 1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wp; uniform float time;').replace('#include <normal_fragment_maps>', '{ vec2 p = wp.xz; vec2 n = vec2(0.); float f = 1.1, a = .011, th = .4; for (int i = 0; i < 7; i++) { vec2 d = vec2(cos(th), sin(th)); n += d * cos(dot(p, d) * f + time * (.7 + f * .35) + float(i) * 1.7 + sin(dot(p, d.yx) * f * .37 + float(i))) * a; f *= 1.63; a *= .86; th += 2.1; } n *= mix(1., .25, smoothstep(40., 160., distance(wp, cameraPosition))); normal = normalize((viewMatrix * vec4(normalize(vec3(n.x, 1., n.y)), 0.)).xyz); }'); };
    const w = new THREE.Mesh(g, m); w.position.set(P.x, P.y, P.z); w.scale.set(P.rx, 1, P.rz); this.scene.add(w);
  }

  /* ---- greens: flags, cups, yardage boards */
  textPlane(lines, w, h, bg, fg, font = 700) { const c = document.createElement('canvas'); c.width = 512; c.height = 512 * h / w; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach(([t, s, y]) => { g.font = `${font} ${s * c.height}px "Barlow Condensed", Arial Narrow, Arial`; g.fillText(t, c.width / 2, y * c.height); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  targets() {
    const white = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: .5 }), dark = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1 }), U = this.uni; this.pins = [];
    R.GREENS.forEach((G, i) => {
      const g = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(.011, .013, 2.15, 10), white); pole.position.y = 1.07; pole.castShadow = true; const cup = new THREE.Mesh(new THREE.CircleGeometry(.054, 24), dark); cup.rotation.x = -Math.PI / 2; cup.position.y = .004;
      const fg = new THREE.PlaneGeometry(.62, .42, 14, 6); fg.translate(.31, 0, 0); const fm = new THREE.MeshStandardMaterial({ color: G.color, side: THREE.DoubleSide, roughness: .75 }); fm.onBeforeCompile = s => { s.uniforms.time = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sin(position.x * 9. - time * 8.) * .07 * position.x / .62; transformed.y += sin(position.x * 6. - time * 6.) * .03 * position.x - position.x * .10;'); };
      const flag = new THREE.Mesh(fg, fm); flag.position.y = 1.92; flag.castShadow = true; g.add(pole, cup, flag); this.scene.add(g); this.pins.push({ g, flag }); this.setPin(i, R.pin(i));
      // highlight ring used by the challenge modes
      const pts = []; for (let k = 0; k <= 96; k++) { const a = k / 96 * 6.2832; let lo = 0, hi = 2; for (let q = 0; q < 14; q++) { const md = (lo + hi) / 2; R.greenR(G, G.cx + Math.cos(a) * G.r * md, G.cz + Math.sin(a) * G.r * md) < 1.06 ? lo = md : hi = md; } const x = G.cx + Math.cos(a) * G.r * lo, z = G.cz + Math.sin(a) * G.r * lo; pts.push(V(x, R.height(x, z) + .05, z)); }
      const ring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, .055, 6, true), new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0, toneMapped: false })); ring.visible = false; this.scene.add(ring); this.pins[i].ring = ring;
    });
    const post = new THREE.MeshStandardMaterial({ color: 0xe9e7df, roughness: .7 });
    for (const yd of [50, 100, 150, 200, 250, 300]) for (const s of [-1, 1]) { const x = s * (R.FAIR - 5), z = -yd * .9144; if (R.ell(R.POND, x, z) < 1.5) continue; const y = R.height(x, z), g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, .08), [post, post, post, post, new THREE.MeshStandardMaterial({ map: this.textPlane([[String(yd), .92, .54]], 2.6, 1.5, '#f6f5ef', '#15311f'), roughness: .7 }), post]); b.position.y = 1.75; for (const q of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.1, 2.2, .1), post); p.position.set(q * 1.05, 1.05, -.06); g.add(p); } g.add(b); g.traverse(o => { o.castShadow = true; }); g.position.set(x, y, z); g.rotation.y = -s * .25 * (1 - yd / 420); this.scene.add(g); this.shadowers.push({ x, z, h: 2.4, w: 2.2, crown: .5, a: .4 }); }
    // dashed long-drive corridor
    this.grid = new THREE.Group(); this.grid.visible = false; const gm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55, toneMapped: false }); for (const s of [-1, 1]) for (let z = -90; z > -285; z -= 6) { const x = s * 22.9, b = new THREE.Mesh(new THREE.PlaneGeometry(.35, 3), gm); b.rotation.x = -Math.PI / 2; b.position.set(x, R.height(x, z) + .08, z); this.grid.add(b); } this.scene.add(this.grid);
  }
  setPin(i, p) { this.pins[i].g.position.set(p.x, p.h, p.z); this.pins[i].pos = p; }
  ring(i, on, color = 0xffd84a) { this.pins.forEach((p, k) => { const v = on && (i === k || i === -1); p.ring.visible = v; p.ring.material.opacity = v ? .85 : 0; p.ring.material.color.set(color); }); }

  /* ---- the hitting bay */
  teeArea() {
    const S = this.scene, M = (color, roughness = .6, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o }), wood = M(0xffffff, .85, 0, { map: this.t.planks, normalMap: this.t.planksN }), white = M(0xf3f2ec, .45), green = M(0x123c2a, .55), blk = M(0x141516, .6), steel = M(0xb9bec2, .28, 1), tan = M(0xb98a56, .65), navy = M(0x16243c, .62), rubber = M(0x1a1a1a, .85);
    const box = (g, w, h, d, m, x, y, z, r = .012) => { const b = new THREE.Mesh(new THREE.RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; }, cyl = (g, r0, r1, h, m, x, y, z, s = 24) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, s), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
    const put = (g, x, z, ry = 0, dy = 0) => { g.position.set(x, R.height(x, z) + dy, z); g.rotation.y = ry; S.add(g); return g; };
    // striped bay markers and rope
    for (const x of [-21, -15, -9, 5, 11, 17]) { const g = new THREE.Group(); cyl(g, .02, .02, .5, white, 0, .25, 0, 12); const b = new THREE.Mesh(new THREE.SphereGeometry(.045, 20, 14), green); b.position.y = .52; b.castShadow = true; g.add(b); put(g, x, -1.6); put(g.clone(), x, 1.8); }
    // pyramid of range balls and a wire basket
    const bm = this.ballMat = new THREE.MeshPhysicalMaterial({ color: 0xf8f8f4, roughness: .32, clearcoat: .8, clearcoatRoughness: .18 }), bg = this.ballGeo = new THREE.SphereGeometry(.02135, 20, 14), pile = []; for (let l = 0; l < 5; l++) for (let a = 0; a < 5 - l; a++) for (let b = 0; b < 5 - l; b++) pile.push([(a - (4 - l) / 2) * .0427, .0214 + l * .0302, (b - (4 - l) / 2) * .0427]);
    const pyr = new THREE.InstancedMesh(bg, bm, pile.length), mt = new THREE.Matrix4(); pile.forEach((p, i) => pyr.setMatrixAt(i, mt.makeTranslation(...p))); pyr.castShadow = true; const pg = new THREE.Group(); pg.add(pyr); box(pg, .26, .012, .26, green, 0, -.004, 0); put(pg, 1.78, .30, .4, .012);
    const bk = new THREE.Group(), r = Flora.rng(5), inB = new THREE.InstancedMesh(bg, bm, 90); for (let i = 0; i < 90; i++) { const l = i / 90, a = r() * 6.28, d = Math.sqrt(r()) * (.085 + l * .03); inB.setMatrixAt(i, mt.makeTranslation(Math.cos(a) * d, .03 + l * .17, Math.sin(a) * d)); } inB.castShadow = true; bk.add(inB); for (let k = 0; k < 18; k++) { const a = k / 18 * 6.283, w = cyl(bk, .002, .002, .24, green, Math.cos(a) * .125, .12, Math.sin(a) * .125, 6); w.rotation.set(Math.sin(a) * .17, 0, -Math.cos(a) * .17); } for (const [y, q] of [[.005, .105], [.08, .118], [.16, .132], [.24, .146]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(q, .003, 6, 40), green); t.rotation.x = Math.PI / 2; t.position.y = y; t.castShadow = true; bk.add(t); } const hd = new THREE.Mesh(new THREE.TorusGeometry(.146, .0035, 6, 30, Math.PI), steel); hd.position.y = .24; hd.rotation.x = .9; bk.add(hd); put(bk, 2.05, -.15, 0, .006);
    // launch monitor
    const lm = new THREE.Group(); box(lm, .30, .24, .045, M(0xd8481f, .4), 0, .17, 0, .02); box(lm, .26, .20, .012, blk, 0, .17, -.022, .01); box(lm, .16, .012, .12, steel, 0, .02, .03); cyl(lm, .006, .006, .06, steel, 0, .04, .01); put(lm, .42, 2.6, .06);
    // bag on its stand with clubs
    const bag = new THREE.Group(), body = new THREE.Group(); cyl(body, .125, .135, .80, navy, 0, .42, 0, 32); cyl(body, .14, .14, .05, white, 0, .83, 0, 32); cyl(body, .13, .13, .04, blk, 0, .03, 0, 32); box(body, .20, .30, .09, navy, 0, .30, .135, .04); box(body, .17, .17, .07, white, 0, .60, .125, .03); box(body, .05, .42, .10, navy, .145, .42, 0, .03); box(body, .05, .42, .10, navy, -.145, .42, 0, .03);
    const mono = new THREE.Mesh(new THREE.PlaneGeometry(.13, .10), new THREE.MeshStandardMaterial({ map: this.textPlane([['ML', .8, .55]], .13, .1, '#f3f2ec', '#16243c'), roughness: .7 })); mono.position.set(0, .60, .1615); body.add(mono);
    [[-.07, -.05, 'D'], [.0, -.07, '3W'], [.07, -.05, '5W'], [-.08, .02, '5i'], [-.03, .03, '7i'], [.03, .02, '8i'], [.08, .03, '9i'], [-.05, .08, 'PW'], [.04, .08, 'SW']].forEach(([x, z, id], i) => { const spec = Golf.CLUBS.find(c => c.id === id), c = Golf.buildClub(spec), h = new THREE.Group(); c.rotation.z = Math.PI / 2; c.position.y = -.0; h.add(c); h.position.set(x, .04, z); h.rotation.set(z * .8, i * 1.3, -x * .8, 'XZY'); c.position.y = 0; body.add(h); if (/D|W$/.test(id) && !/P|S/.test(id)) { const sock = new THREE.Mesh(new THREE.SphereGeometry(.062, 24, 18), i % 2 ? navy : white); sock.scale.set(1, 1.35, 1); sock.position.y = spec.len; sock.castShadow = true; h.add(sock); } });
    body.rotation.x = -.30; bag.add(body); for (const s of [-1, 1]) { const l = cyl(bag, .008, .008, .86, steel, s * .17, .40, -.36, 8); l.rotation.set(.46, 0, s * .26); } put(bag, -2.15, 1.35, 2.5);
    // bench
    const be = new THREE.Group(); for (let k = 0; k < 4; k++) box(be, 1.6, .035, .095, wood, 0, .45, -.15 + k * .105, .006); for (let k = 0; k < 3; k++) { const b = box(be, 1.6, .095, .03, wood, 0, .62 + k * .115, .24 + k * .03, .006); b.rotation.x = .22; } for (const s of [-1, 1]) { box(be, .05, .45, .42, blk, s * .62, .225, 0); box(be, .05, .5, .05, blk, s * .62, .68, .25).rotation.x = .22; } put(be, 3.4, 5.4, 0); put(be.clone(), -5.6, 5.6, 0);
    // carts parked along the path
    const cart = c => {
      const g = new THREE.Group(), paint = new THREE.MeshPhysicalMaterial({ color: c, roughness: .3, clearcoat: 1, clearcoatRoughness: .1 }), seat = M(0xe4ddcf, .7), glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .04, transparent: true, opacity: .16 }); box(g, 1.16, .10, 2.3, blk, 0, .33, 0, .04); box(g, 1.18, .34, .62, paint, 0, .52, -.98, .13); const hood = box(g, 1.08, .30, .42, paint, 0, .72, -.82, .11); hood.rotation.x = .28; box(g, 1.18, .42, .78, paint, 0, .55, .62, .12); box(g, 1.08, .13, .52, seat, 0, .83, .42, .06); const bkr = box(g, 1.08, .48, .11, seat, 0, 1.10, .72, .05); bkr.rotation.x = .16; box(g, 1.1, .05, .42, blk, 0, .78, 1.05, .02);
      for (const x of [-.54, .54]) { for (const [z, t] of [[-.72, -.18], [.92, .06]]) { const p = cyl(g, .019, .019, 1.18, steel, x, 1.36, z + t * .3, 10); p.rotation.x = t; } for (const z of [-.86, .70]) { const w = cyl(g, .235, .235, .19, rubber, x, .235, z, 28); w.rotation.z = Math.PI / 2; const h = cyl(g, .135, .135, .20, steel, x, .235, z, 20); h.rotation.z = Math.PI / 2; } } box(g, 1.26, .065, 1.95, M(0xf4f2ea, .5), 0, 1.97, .05, .03); const ws = box(g, 1.02, .78, .012, glass, 0, 1.42, -.84, .004); ws.rotation.x = -.12; ws.castShadow = false; const sw = new THREE.Mesh(new THREE.TorusGeometry(.16, .014, 10, 30), blk); sw.position.set(-.27, 1.02, -.42); sw.rotation.x = -.9; g.add(sw); for (const x of [-.4, .4]) { const l = new THREE.Mesh(new THREE.SphereGeometry(.06, 16, 12), white); l.scale.set(1.3, .8, .5); l.position.set(x, .60, -1.285); g.add(l); } return g; };
    [[8.2, 8.6, .25, 0xf1efe8], [10.4, 8.4, .18, 0x22415f], [12.6, 8.6, .3, 0xf1efe8], [14.8, 8.5, .22, 0x2c5a41], [-9.6, 8.7, -.3, 0xf1efe8]].forEach(([x, z, a, c]) => put(cart(c), x, z, a));
    // low hedge and flowering bed behind the path
    const hd2 = new THREE.MeshStandardMaterial({ color: 0x2f4a22, roughness: 1 }), hg = new THREE.IcosahedronGeometry(.55, 3), hp = hg.attributes.position, hr = Flora.rng(9); for (let i = 0; i < hp.count; i++) { const k = .82 + hr() * .34; hp.setXYZ(i, hp.getX(i) * k, hp.getY(i) * k, hp.getZ(i) * k); } hg.computeVertexNormals(); const hedge = new THREE.InstancedMesh(hg, hd2, 56); for (let i = 0; i < 56; i++) { const x = -27 + i * .98, z = 17.6 + (hr() - .5) * .5, s = .85 + hr() * .5; hedge.setMatrixAt(i, mt.compose(V(x, R.height(x, z) + .28, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), hr() * 6), V(s, s, s))); } hedge.castShadow = true; S.add(hedge);
    // contact shade under the ball and feet comes from the shadow map; this is the tee peg
    this.peg = new THREE.Group(); cyl(this.peg, .0022, .0028, .05, M(0xf0c27a, .6), 0, 0, 0, 10); const cupT = new THREE.Mesh(new THREE.CylinderGeometry(.0062, .0026, .009, 14), M(0xf0c27a, .6)); cupT.position.y = .0295; this.peg.add(cupT); S.add(this.peg);
  }

  looseBalls() {
    const n = this.q.trees > .6 ? 520 : 260, m = new THREE.InstancedMesh(this.ballGeo, this.ballMat, n), r = Flora.rng(77), mt = new THREE.Matrix4(); let i = 0; while (i < n) { const d = 35 + Math.pow(r(), .8) * 190, x = (r() + r() + r() - 1.5) * .62 * d * .62, z = -d, t = R.type(x, z); if (Math.abs(x) > 60 || t === 'water') continue; m.setMatrixAt(i++, mt.makeTranslation(x, R.height(x, z) + .018, z)); } m.frustumCulled = false; this.scene.add(m);
    this.hits = new THREE.InstancedMesh(this.ballGeo, this.ballMat, 60); this.hits.frustumCulled = false; this.hits.castShadow = true; this.hitN = 0; for (let k = 0; k < 60; k++) this.hits.setMatrixAt(k, mt.makeTranslation(0, -50, 0)); this.scene.add(this.hits);
  }
  leaveBall(p) { this.hits.setMatrixAt(this.hitN++ % 60, new THREE.Matrix4().makeTranslation(p.x, p.y - .003, p.z)); this.hits.instanceMatrix.needsUpdate = true; }

  /* ---- the ball picker trundling about; hitting it is a range tradition */
  picker() {
    const g = new THREE.Group(), M = (color, roughness = .6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness }), red = M(0xb3261c, .4), blk = M(0x17181a, .8), wire = M(0x9aa0a4, .5, .8), box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.RoundedBoxGeometry(w, h, d, 2, .04), m); b.position.set(x, y, z); b.castShadow = true; g.add(b); return b; };
    box(1.2, .5, 2.2, red, 0, .62, 0); box(1.15, .28, .8, red, 0, .95, -.75); box(.9, .5, .2, blk, 0, 1.15, .35); box(.36, .6, .28, M(0x2d5c88), 0, 1.3, .12); const hd = new THREE.Mesh(new THREE.SphereGeometry(.13, 20, 16), M(0xc98d6a)); hd.position.set(0, 1.76, .1); g.add(hd); const hat = new THREE.Mesh(new THREE.CylinderGeometry(.14, .22, .12, 20), M(0xe9dfc3)); hat.position.set(0, 1.88, .1); g.add(hat);
    for (const x of [-.6, .6]) for (const z of [-.75, .8]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .24, 24), blk); w.rotation.z = Math.PI / 2; w.position.set(x, .3, z); w.castShadow = true; g.add(w); }
    for (let a = -3; a <= 3; a++) { for (const z of [-1.05, .95]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 1.3, 6), wire); b.position.set(a * .2, 1.55, z); g.add(b); } for (const x of [-.62, .62]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 1.3, 6), wire); b.position.set(x, 1.55, a * .32 - .05); g.add(b); } } for (let a = -3; a <= 3; a++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 2, 6), wire); b.rotation.x = Math.PI / 2; b.position.set(a * .2, 2.2, -.05); g.add(b); }
    for (const x of [-1.5, 0, 1.5]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, 1.35, 22), blk); d.rotation.z = Math.PI / 2; d.position.set(x, .24, 1.95 + (x ? .5 : 0)); d.castShadow = true; g.add(d); } box(3.6, .06, .06, wire, 0, .5, 1.65);
    this.pick = { g, t: 0, x: 0, z: 0, hit: 0 }; this.scene.add(g); this.movePicker(0);
  }
  movePicker(dt) { const p = this.pick; p.hit = Math.max(0, p.hit - dt); p.t += dt * .021 * (p.hit > 0 ? 0 : 1); const f = t => [Math.sin(t * 2.0) * 38, -118 + Math.sin(t * 4.0 + .6) * 34 - 20 * Math.sin(t)], [x, z] = f(p.t), [x2, z2] = f(p.t + .003); p.x = x; p.z = z; const n = R.ground(x, z); p.g.position.set(x, n.h, z); p.g.rotation.set(0, Math.atan2(-(x2 - x), -(z2 - z)), p.hit > 0 ? Math.sin(p.hit * 30) * .03 * p.hit : 0); p.ry = p.g.rotation.y; p.y = n.h; }
  /** does segment p0-p1 strike the picker cage? */
  pickerHit(b) { const p = this.pick, dx = b.x - p.x, dz = b.z - p.z, c = Math.cos(-p.ry), s = Math.sin(-p.ry), lx = dx * c + dz * s, lz = -dx * s + dz * c; return p.hit <= 0 && Math.abs(lx) < .72 && lz > -1.2 && lz < 1.2 && b.y < p.y + 2.25 && b.y > p.y; }

  update(dt, cam, wind) {
    this.uni.time.value += dt; const s = Math.hypot(wind.x, wind.z); this.uni.wind.value.set(wind.x, wind.z).multiplyScalar(.22); for (const p of this.pins) { p.flag.rotation.y = Math.atan2(-wind.z, wind.x || .001) + Math.sin(this.uni.time.value * 1.4 + p.pos.x) * .18; p.flag.scale.y = 1; p.flag.rotation.z = -Math.max(0, 1.1 - s * .35); if (p.ring.visible) p.ring.material.opacity = (this.ringDim ? .18 : .55) + (this.ringDim ? .05 : .3) * Math.sin(this.uni.time.value * 3); }
    this.dome.position.copy(cam.position); const f = V(0, 0, -1).applyQuaternion(cam.quaternion); f.y = 0; f.normalize(); this.blades.forEach((b, i) => b.userData.cen.value.copy(cam.position).addScaledVector(f, i ? 13 : 3.2)); this.movePicker(dt);
  }
}
window.World = World; window.TIMES = TIMES;
})();
