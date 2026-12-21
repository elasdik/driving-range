/* Renders the practice range or any course hole from its site: sky and light, turf, sand, rock, ocean, trees, buildings, pins and tees. */
(() => {
const ART = window.ART = Object.assign({ grass: 1, trees: 1, atmo: 1, ao: 1 }, window.ART || {}); const { tex } = Golf, V = (x, y, z) => new THREE.Vector3(x, y, z), rad = Math.PI / 180, hyp = Math.hypot, S01 = Range.smooth, v2 = (x, y) => new THREE.Vector2(x, y), v4 = (...a) => new THREE.Vector4(...a);
// Kept for the life of the page so the next hole starts quickly. Materials are never disposed for the same reason: three.js drops a shader with its last user.
const shared = { t: null, sky: {}, env: {}, pass: {}, far: {} };
const TEE = { black: 0x18191b, yellow: 0xffdf25, blue: 0x1f4fae, gold: 0xd9a520, white: 0xf4f4f0, green: 0x1f7a3d, red: 0xc3271f };
// cell sizes of each sprite sheet in metres
const ATLAS = { trees: { cols: 4, rows: 2, size: [5.13, 4.29, 17.56, 21.26, 19.45, 10.72, 4.87, 4.26] }, coast: { cols: 4, rows: 2 } };
// course sprites: spreading and upright cypress, Monterey pine, scrub, oak, maple, two loblollies; [height, width] as a share of the cell
const FIT = [[.708, .98], [.864, .98], [.98, .71], [.347, .98], [.98, .97], [.98, .79], [.98, .53], [.98, .445]];
// what js/data/textures.js (range and title) and textures-course.js (fetched when the course menu opens) hold; tools/bake_textures.py writes both
const TEXKEYS = { range: ['trees', 'treesN', 'turf', 'turfN', 'bark', 'barkN', 'sand', 'sandN', 'concrete', 'concreteN', 'planks', 'planksN'], course: ['coast', 'coastN', 'rock', 'rockN'] };
/** runs a data script (once) and decodes its pictures into the waiting textures; a failed download leaves them blank rather than stalling the game */
function fillTex(t, keys, file, name) {
  const data = (window.Boot ? Boot.load(file) : Promise.resolve()).then(() => window[name]);
  const all = keys.map(k => { const d = t[k]; return d.ready = data.then(D => { if (!D?.[k]) return; const s = tex(D[k], d.colorSpace !== THREE.NoColorSpace, d.wrapS === THREE.RepeatWrapping, Golf.texMax); return s.ready.then(() => { if (!s.image) return; d.image = s.image; d.flipY = s.flipY; d.needsUpdate = true; }); }).catch(() => { }); });
  return data.then(() => Promise.all(all));
}

/* haze: exp2 up close, then a straight exponential on clear days so mountains miles away still show through it */
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogX = fogDensity * vFogDepth, fogFactor = 1. - exp(-min(fogX * fogX, fogX * (.28 + 8. * smoothstep(.0009, .003, fogDensity))));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;
const FS = 'varying vec2 uv0; void main(){ uv0 = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
// float heights, filtered by hand: half floats are 3 cm coarse at 50 m, and filtering of real floats is not everywhere
const HEIGHT = `uniform highp sampler2D hMap; uniform vec4 hx;
  float hAt(vec2 p){ ivec2 s = textureSize(hMap, 0); vec2 g = clamp((p - hx.xy) * hx.zw, vec2(0.), vec2(s) - 1.001); ivec2 i = ivec2(g); vec2 f = g - vec2(i);
    return mix(mix(texelFetch(hMap, i, 0).r, texelFetch(hMap, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(hMap, i + ivec2(0, 1), 0).r, texelFetch(hMap, i + ivec2(1, 1), 0).r, f.x), f.y); }
`;
const SKY = `uniform sampler2D map; uniform float off, rows, gain; uniform vec3 haze, tint; uniform float thick;
  vec3 skyAt(vec3 n){ float el = asin(clamp(n.y, -1., 1.)), y = (1.5707963 - max(el, .004)) / 3.14159265; vec3 c = texture2D(map, vec2(atan(n.z, n.x) / 6.2831853 + .5 + off, 1. - y / rows)).rgb; c = pow(c, vec3(2.2)); c = c / max(1. - c, vec3(.02)) * tint * gain; return mix(haze, c, smoothstep(-.02, .10 + .30 * thick, n.y) * (.85 - .1 * thick) + .15 * (1. - thick)); }
`;
// painted shadows only take the sun away, the sky still lights the ground
// shadows of drifting clouds on partly cloudy days: two sizes of noise, 80 m and 27 m cells, blown along
const CLOUD = 'float cloudAt(vec2 p){ if (cloud <= 0.) return 0.; vec2 q = p + time * vec2(2.4, .9); return cloud * smoothstep(.40, .70, textureLod(noiseT, q / 20480., 0.).r * .65 + textureLod(noiseT, q / 6900. + .5, 0.).g * .35); }';
/** a golf ball's dimples as a normal map over the sphere's own uv: rows of dimples, fewer towards the poles */
function dimples() {
  const w = 512, h = 256, d = .19, R0 = d * .47, PI = Math.PI, H = new Float32Array(w * h), o = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) { const lat = ((y + .5) / h - .5) * PI, sl = Math.sin(lat), cl = Math.cos(lat), i0 = Math.round((lat + PI / 2) / d); for (let x = 0; x < w; x++) { const lon = (x + .5) / w * 2 * PI; let best = 9;
    for (let i = i0 - 1; i <= i0 + 1; i++) { const la = i * d - PI / 2; if (la < -PI / 2 || la > PI / 2) continue; const n = Math.max(1, Math.round(2 * PI * Math.cos(la) / d)), off = (i & 1) * .5, k = Math.round(lon / (2 * PI) * n - off); for (let j = k - 1; j <= k + 1; j++) { const c = sl * Math.sin(la) + cl * Math.cos(la) * Math.cos(lon - (j + off) / n * 2 * PI); best = Math.min(best, Math.acos(Math.min(1, c))); } }
    H[y * w + x] = best < R0 ? (1 - (best / R0) ** 2) ** 1.5 : 0; } }
  for (let y = 0; y < h; y++) { const cl = Math.max(.08, Math.cos(((y + .5) / h - .5) * PI)); for (let x = 0; x < w; x++) { const k = y * w + x, dx = (H[y * w + (x + 1) % w] - H[y * w + (x + w - 1) % w]) / (4 * PI / w * cl), dy = (H[Math.min(h - 1, y + 1) * w + x] - H[Math.max(0, y - 1) * w + x]) / (2 * PI / h), s = .03, l = Math.hypot(dx * s, dy * s, 1); o.set([(dx * s / l * .5 + .5) * 255, (dy * s / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255, 255], k * 4); } }
  const t = new THREE.DataTexture(o, w, h); t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const MACRO = 'vec3 macroAt(vec2 p, float k){ vec4 a = texture2D(noiseT, p / 384.), b = texture2D(noiseT, p / 2300. + .37), c = texture2D(noiseT, p / 11500. + .71); float hue = clamp(.5 + (a.r - .5) * .32 + (b.g - .5) * .8 + (c.b - .5) * .8, 0., 1.), val = 1. + ((a.g - .5) * .16 + (b.r - .5) * .26 + (c.g - .5) * .20) * k; return mix(vec3(1.13, 1.03, .76), vec3(.89, .99, 1.15), hue) * val; }';
const MOW = `
  #ifdef COURSE
    vec2 mowAt(vec2 uv){ float a = (texture2D(tint, uv).a - .5) * 6.2831853; return vec2(mow.x * cos(a) - mow.y * sin(a), mow.x * sin(a) + mow.y * cos(a)); }
  #else
    vec2 mowAt(vec2 uv){ return vec2(0., 1.); }
  #endif`;
const SHADED = ['#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float k = mix(1. - .9 * shadeK, 1., shV); reflectedLight.directDiffuse *= k; reflectedLight.directSpecular *= k; reflectedLight.indirectDiffuse *= mix(1. - .3 * shadeK, 1., shV); }'];

const QUAD = { position: [[-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3], uv: [[0, 0, 1, 0, 1, 1, 0, 1], 2], normal: [[0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3] };
const geo = (attrs, index, G = THREE.BufferGeometry) => { const g = new G(); for (const k in attrs) g.setAttribute(k, new THREE.Float32BufferAttribute(...attrs[k])); if (index) g.setIndex(index); return g; };
const inst = (g, o, n) => { for (const k in o) g.setAttribute(k, new THREE.InstancedBufferAttribute(o[k], 4)); g.instanceCount = n; return g; };
/** draw a full screen shader into a render target; materials are cached by name */
function pass(r, key, target, frag, uniforms, o = {}) {
  const P = shared.pass, m = P[key] ??= new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false, uniforms: Object.fromEntries(Object.keys(uniforms).map(k => [k, { value: null }])), ...o }); for (const k in uniforms) m.uniforms[k].value = uniforms[k].value; m.uniformsNeedUpdate = true; // three.js keeps the first uniforms object, so only values may change
  if (!P.mesh) { P.scene = new THREE.Scene(); P.cam = new THREE.Camera(); P.mesh = new THREE.Mesh(geo({ position: [[-1, -1, 0, 3, -1, 0, -1, 3, 0], 3] })); P.mesh.frustumCulled = false; P.scene.add(P.mesh); } P.mesh.material = m; m.target = target; // remembered for World.redraw
  const old = r.getRenderTarget(); r.setRenderTarget(target); r.render(P.scene, P.cam); r.setRenderTarget(old); return target;
}
/** metres to the nearest dry cell (two sweeps, then a light blur), as a filterable texture */
function shoreMap(dry, w, h, step, far) {
  const d = new Float32Array(w * h); for (let i = 0; i < d.length; i++) d[i] = dry(i) ? 0 : far; const a = step, b = step * 1.41, at = (k, j, c) => { const v = d[j] + c; if (v < d[k]) d[k] = v; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; if (x) at(k, k - 1, a); if (y) { at(k, k - w, a); if (x) at(k, k - w - 1, b); if (x < w - 1) at(k, k - w + 1, b); } }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const k = y * w + x; if (x < w - 1) at(k, k + 1, a); if (y < h - 1) { at(k, k + w, a); if (x) at(k, k + w - 1, b); if (x < w - 1) at(k, k + w + 1, b); } }
  const o = new Uint16Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; let s = d[k] * 2, n = 2; if (d[k] && x && y && x < w - 1 && y < h - 1) { s += d[k - 1] + d[k + 1] + d[k - w] + d[k + w]; n = 6; } o[k] = THREE.DataUtils.toHalfFloat(s / n); }
  const t = new THREE.DataTexture(o, w, h, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

class World {
  constructor(renderer, quality, site = Range) {
    const C = this.course = !!site.course; this.r = renderer; this.q = quality; this.site = site; this.scene = new THREE.Scene(); this.gone = []; this.pins = []; this.sprites = []; this.waits = [];
    this.uni = { time: { value: 0 }, wind: { value: v2(1, 0) }, sunDir: { value: V(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 1, 1) }, focus: { value: V(0, 0, 0) }, ext: { value: v4(site.X0, site.Z0, 1 / site.W, 1 / site.D) }, shadeK: { value: 1 }, wet: { value: 0 }, coast: { value: site.region === 'piedmont' ? 0 : 1 }, near: { value: v4(0, 1, ...(C ? [-2, -1] : [9, 16])) }, noiseT: { value: null }, cloud: { value: 0 }, ball: { value: V(0, -1e4, 0) }, mow: { value: v2(0, 1) } }; // ball: where the ball is, for the dark spot it makes in the turf // near: where the painted shade hands over to the real shadow map
    this.HEIGHT = HEIGHT; this.stands = []; this.tinted = []; Object.assign(this.uni, { sea: { value: Array.from({ length: 7 }, () => v4(0, 0, 0, 0)) }, seaPatch: { value: 0 }, litA: { value: v4(0, 0, 0, 0) }, litB: { value: v4(0, 0, 0, 0) }, litM: { value: V(0, 0, 0) }, leafK: { value: 1 }, flowers: { value: 0 } }); this.wear(Season.current); this.t = shared.t ??= this.loadTextures(); if (C) World.courseTextures().catch(() => { }); this.uni.noiseT.value = this.t.noise;
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.setScalar(quality.shadow); s.bias = -.00025; s.normalBias = .022; s.radius = 2.2; this.scene.add(this.sun, this.sun.target); this.fill = new THREE.PointLight(0xfff3e6, 0, 12, 1.2); this.scene.add(this.fill);
    this.ballMat = shared.ballMat ??= new THREE.MeshPhysicalMaterial({ color: 0xf8f8f4, roughness: .32, clearcoat: .8, clearcoatRoughness: .18, normalMap: dimples() }); this.ballGeo = shared.ballGeo ??= new THREE.SphereGeometry(.02135, 20, 14); this.ballGeo.userData.keep = true;
    this.sky(); this.heights(); if (C) this.courseMaps(); else this.maps(); this.terrain(); this.grass();
    if (C) { if (this.sea_ = site.sea !== false) this.ocean(); else this.ponds(); this.farLand(); this.courseTrees(); this.buildings(); this.bridges(); this.courseMarks(); } else { this.trees(); this.palms(); this.water(); this.targets(); this.teeArea(); this.looseBalls(); this.picker(); }
    this.leftBalls(); this.limitTextures(); this.rustle(); // the rain is the game's (js/game.js), one for every place
  }
  /* ---- seasons (js/season.js): numbers go into uniforms and material tints; only the sprites and the painted maps have to be made again */
  wear(key) {
    const L = this.season = Season.look(key, this.site.region || (this.course ? 'coast' : 'range')), U = this.uni; L.turf.surf.forEach((c, i) => U.sea.value[i].set(...c)); U.seaPatch.value = L.turf.patch; U.litA.value.set(...L.litter.a, L.litter.amount); U.litB.value.set(...L.litter.b, L.litter.open); U.litM.value.set(...L.litter.m); U.leafK.value = L.trees; U.flowers.value = L.flowers;
    for (const [m, k] of this.tinted) m.color.setRGB(...L[k]);
    if (L.file && !Season.sheet(L)) this.waits.push(Season.load(key, L.region).then(s => { if (s && !this.dead && this.season.key === key) this.replant(); }));
  }
  /** fall only, live: share of leaves left on the trees and how thickly they lie on the ground, both 0..1. Only numbers change; the shade map is repainted with the next frame */
  setLeaves() { if (this.season.key !== 'fall') return; const L = this.season = Season.look('fall', this.season.region); if (this.uni.leafK.value !== L.trees) this.reshade = true; this.uni.leafK.value = L.trees; this.uni.litA.value.w = L.litter.amount; }
  /** a material whose colour the season multiplies: k is woods, floor or hills in Season.look */
  dye(m, k) { this.tinted.push([m, k]); m.color.setRGB(...this.season[k]); return m; }
  /** change season here and now */
  async setSeason(key) { this.pendingSeason = key; const L = Season.look(key, this.season.region); await Season.load(key, L.region); if (this.dead || this.pendingSeason !== key) return; this.wear(key); if (this.course) this.courseMaps(); else this.rangeMaps(); this.limitTextures(); this.replant(); this.rustle(); }
  /** leaves on the ground round the camera and in the air */
  rustle() { const L = this.season; this.leaves?.dispose(); this.leaves = L.key === 'fall' || L.litter.amount || L.drift ? new Season.Leaves(this, L) : null; if (this.leaves && this.time) this.leaves.light(this.time); }
  /** leaves gather against the banks of ponds and creeks: a run of small drifts along every shore */
  banks() { if (this.bankGeo !== undefined) return this.bankGeo; const P = [], L = [], q = Flora.rng(3); for (const { p } of this.site.ponds || []) for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const l = hyp(p[i][0] - p[j][0], p[i][1] - p[j][1]), n = Math.max(1, Math.round(l / 1.6)); for (let k = 0; k < n; k++) { const t = (k + q()) / n; P.push(p[j][0] + (p[i][0] - p[j][0]) * t, 0, p[j][1] + (p[i][1] - p[j][1]) * t, 0); L.push(.25 + q() * .6, .2 + q() * .5, 1.2 + q() * 1.4, 0); } }
    const g = this.bankGeo = P.length ? inst(geo(QUAD, [0, 1, 2, 0, 2, 3], THREE.InstancedBufferGeometry), { iPos: new Float32Array(P), iLit: new Float32Array(L) }, P.length / 4) : null; if (g) this.gone.push(g); return g; }
  replant() { const S = this.stands; this.stands = []; this.sprites = this.sprites.filter(s => !s.stand); for (const s of S) { for (const me of s.meshes) { me.removeFromParent(); me.geometry.dispose(); me.material.dispose(); me.customDepthMaterial?.dispose(); } this.billboards(s.atlas, s.list, s.shade); } this.modelTrees(); if (this.sunDir) this.paintShade(this.sunDir); }
  /** empty textures the materials can use at once; the pictures arrive with textures.js (and textures-course.js) and fill them in */
  loadTextures() {
    const t = {}; for (const k of [...TEXKEYS.range, ...TEXKEYS.course]) { const s = t[k] = new THREE.Texture(), atlas = /^(trees|coast)/.test(k); s.colorSpace = /N$/.test(k) ? THREE.NoColorSpace : THREE.SRGBColorSpace; s.anisotropy = /^turf/.test(k) ? 16 : atlas ? 4 : 8; if (!atlas) s.wrapS = s.wrapT = THREE.RepeatWrapping; s.ready = Promise.resolve(); }
    fillTex(t, TEXKEYS.range, 'js/data/textures.js', 'TEX');
    const r = Flora.rng(8), n = t.noise = new THREE.DataTexture(new Uint8Array(256 * 256 * 4).map(() => r() * 256), 256, 256); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.magFilter = THREE.LinearFilter; n.minFilter = THREE.LinearMipmapLinearFilter; n.generateMipmaps = true; n.needsUpdate = true; return t;
  }
  /** course trees and cliff rock: fetched when the course menu opens (or by the first hole at the latest) */
  static courseTextures() { if (!shared.t) return Promise.resolve(); return shared.courseT ??= fillTex(shared.t, TEXKEYS.course, 'js/data/textures-course.js', 'TEX_COURSE').catch(e => { shared.courseT = null; throw e; }); }
  limitTextures() { if (!this.q.aniso) return; for (const t of [...Object.values(this.t), this.tint, this.prop]) t.anisotropy = Math.min(t.anisotropy, this.q.aniso); }
  ready() { return Promise.all([...Object.values(this.t).map(t => t.ready), ...this.waits]); }
  /** frees this hole's geometry and maps; everything in `shared` stays */
  dispose() { this.dead = true; this.scene.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); for (const o of this.gone) o.dispose(); this.sun.dispose(); }
  /** the surface you would see there: ground, or water where there is any */
  surface(x, z) { const s = this.site; return s.POND && s.type(x, z) === 'water' ? s.POND.y : s.ground(x, z).h; }
  bind(s, names) { for (const n of names.split(' ')) s.uniforms[n] = this.uni[n]; }

  /* ---- height raster for the shaders, nodes on whole steps so it matches the mesh */
  heights() {
    const s = this.site, st = s.hres || 1, w = Math.round(s.W / st) + 1, h = Math.round(s.D / st) + 1; let d = s.H; if (!d) { d = new Float32Array(w * h); for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++) d[k++] = s.height(s.X0 + i * st, s.Z0 + j * st); }
    const t = this.hMap = new THREE.DataTexture(this.hData = d, w, h, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; this.uni.hMap = { value: t }; this.uni.hx = { value: v4(s.X0, s.Z0, 1 / st, 1 / st) };
    const px = this.course ? 1.5 : 2, rt = this.shadeRT = new THREE.WebGLRenderTarget(Math.min(1024, s.W * px | 0), Math.min(1024, s.D * px | 0), { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.gone.push(t, rt); this.uni.shade = { value: rt.texture };
  }

  maps() { const k = this.rangeMaps(); this.tint = k.tint; this.prop = k.prop; this.uni.tint = { value: k.tint }; this.uni.prop = { value: k.prop }; }
  /** the range's tint and prop maps, drawn by the graphics card in one pass (the same picture the old per-pixel JavaScript painted, without the freeze) */
  rangeMaps() {
    const R = this.site, r = Flora.rng(3), perm = new THREE.DataTexture(Float32Array.from({ length: 64 * 64 }, () => r()), 64, 64, THREE.RedFormat, THREE.FloatType); perm.needsUpdate = true;
    const rt = shared.range?.rt || new THREE.WebGLRenderTarget(832, 1248, { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: this.q.aniso || 16 }); rt.textures[0].colorSpace = THREE.SRGBColorSpace;
    pass(this.r, 'rangeMaps', rt, `layout(location = 0) out vec4 oTint; layout(location = 1) out vec4 oProp; in vec2 uv0; uniform highp sampler2D perm; uniform vec4 box, greens[6], bunk[12], pond; uniform float bph[12]; uniform vec2 fairEnd; uniform vec4 sea[7]; uniform float seaPatch; vec3 turned(vec3 c, int i, float n){ return mix(c, sea[i].rgb * dot(c, vec3(.3, .59, .11)), clamp(sea[i].a * (1. + (n - .5) * 2.4 * seaPatch), 0., 1.)); } // the season's colour at the same brightness, uneven where the grass is going to sleep

      const float PI = 3.141592653589793; const vec3 ROUGH0 = vec3(62., 86., 44.), FAIR0 = vec3(84., 117., 50.), GREEN0 = vec3(98., 138., 64.), TEE0 = vec3(84., 120., 49.), SAND = vec3(226., 214., 188.), PATH = vec3(176., 172., 164.);
      float S(float a, float b, float x){ float t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); } // smoothstep that also runs downhill
      float P(float a, float b){ return texelFetch(perm, ivec2(mod(a, 64.), mod(b, 64.)), 0).r; }
      float vn(vec2 p){ vec2 i = floor(p), f = p - i, u = f * f * (3. - 2. * f); return mix(mix(P(i.x, i.y), P(i.x + 1., i.y), u.x), mix(P(i.x, i.y + 1.), P(i.x + 1., i.y + 1.), u.x), u.y); }
      float ell(vec4 o, float ph, vec2 p){ vec2 d = (p - o.xy) / o.zw; float a = atan(d.y, d.x); return length(d) / (1. + .12 * sin(a * 3. + ph) + .072 * sin(a * 2. - ph * 2.)); }
      float greenR(vec4 g, vec2 p){ vec2 d = p - g.xy; float a = atan(d.y, d.x); return length(d) / (g.z * (1. + .07 * sin(a * 2. + g.w) + .05 * sin(a * 3. - g.w))); }
      vec3 lin(vec3 c){ c /= 255.; return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); } // the target stores sRGB, so hand it linear values
      vec3 un(vec3 c){ return pow(c, vec3(1. / 2.2)) * 255.; } vec3 seaT(vec3 c, int i, float n){ return sea[i].a > 0. ? un(turned(pow(c / 255., vec3(2.2)), i, n)) : c; }
      void main(){ vec2 p = box.xy + uv0 * box.zw; float x = p.x, z = p.y, pt = vn(p * .11 + 2.) * .6 + vn(p * .4) * .4; vec3 ROUGH = seaT(ROUGH0, 0, pt), FAIR = seaT(FAIR0, 1, pt), GREEN = seaT(GREEN0, 2, pt), TEE = seaT(TEE0, 3, pt);
        float big = vn(vec2(x * .05 + 9., z * .05)) * .6 + vn(vec2(x * .17, z * .17 + 5.)) * .4, fine = vn(p * .9);
        float fair = S(1.2, -1.2, abs(x) - (fairEnd.x + 4. * sin(z * .04))) * S(fairEnd.y - 1., fairEnd.y + 1., z) * S(-7.4, -8.6, z); vec3 c = mix(ROUGH * mix(.84, 1.12, vn(p * .45 + 3.)), FAIR, fair); /* rough darker and bluer than the cut, in 2-8 m clumps */ float gh = mix(1., .34, fair), stripe = fair * (S(-.12, .12, sin((x + 60.) * PI / 5.5)) - .5), sand = 0., path = 0.;
        float tee = S(8.3, 7.7, abs(z)) * S(24.4, 23.6, abs(x)); c = mix(c, TEE, tee); gh = mix(gh, .30, tee); stripe = mix(stripe, S(-.15, .15, sin(x * PI / 1.6)) - .5, tee);
        for (int i = 0; i < 6; i++) { vec4 g = greens[i]; if (abs(x - g.x) > 24. || abs(z - g.y) > 24.) continue; float e = greenR(g, p), col = S(1.28, 1.2, e), on = S(1.03, .97, e); c = mix(mix(c, TEE, col * .7), GREEN, on); gh = mix(mix(gh, .22, col), .05, on); stripe = mix(stripe, (S(-.2, .2, sin((x * .8 + z * .6) * PI / 1.3)) - .5) * .8, on); }
        float b1 = mix(.86, 1.16, big) * mix(.95, 1.05, fine), dry = S(.62, .9, vn(vec2(x * .031 + 3., z * .027 + 8.))) * .35 * (1. - gh * .2); c = vec3(c.r * b1 + dry * 34., c.g * b1 + dry * 12., c.b * b1);
        for (int i = 0; i < 12; i++) { vec4 b = bunk[i]; if (abs(x - b.x) > 9. || abs(z - b.y) > 9.) continue; float e = ell(b, bph[i], p), on = S(1.02, .95, e), lip = S(1.12, 1.02, e) * (1. - on); c = mix(c * (1. - .25 * lip), SAND * mix(.92, 1.03, fine), on); sand = max(sand, on); gh *= 1. - on; }
        float pd = ell(pond, 0., p); if (pd < 1.6) { float m = S(1.22, 1.02, pd); c = mix(c, vec3(96., 92., 66.), m); gh *= 1. - m; gh = mix(gh, 1.2, S(1.45, 1.3, pd) * (1. - m)); }
        path = S(9.4, 9.6, z) * S(12.9, 12.7, z); c = mix(c, PATH, path); float bed = S(13.2, 13.6, z) * S(17.5, 17., z) * S(5., 5.6, abs(x)); c = mix(c, vec3(206., 190., 168.), bed); sand = max(sand, bed); gh *= (1. - path) * (1. - bed);
        oTint = vec4(lin(floor(clamp(c, 0., 255.))), 1.); oProp = vec4(floor(clamp(vec4(gh * 200., sand * 255., path * 255., (stripe + .5) * 255.), 0., 255.)) / 255.); }`,
      { perm: { value: perm }, box: { value: v4(R.X0, R.Z0, R.W, R.D) }, greens: { value: R.GREENS.map(g => v4(g.cx, g.cz, g.r, g.ph)) }, bunk: { value: R.BUNKERS.map(b => v4(b.x, b.z, b.rx, b.rz)) }, bph: { value: R.BUNKERS.map(b => b.ph) }, pond: { value: v4(R.POND.x, R.POND.z, R.POND.rx, R.POND.rz) }, fairEnd: { value: v2(R.FAIR, R.END) }, sea: this.uni.sea, seaPatch: this.uni.seaPatch }, { glslVersion: THREE.GLSL3 });
    perm.dispose(); return shared.range = { tint: rt.textures[0], prop: rt.textures[1], rt };
  }
  /** after the graphics card was reset: three.js uploads its own things again, but what was drawn once (ground maps, waves, the light map) is blank, so draw it again. setSky() must follow: it makes the light map and the painted shade */
  static redraw(r) { for (const k in shared.pass) { const m = shared.pass[k]; if (m.target) pass(r, k, m.target, '', m.uniforms); } shared.env = {}; }
  /** the same maps for a hole, drawn by the graphics card from the surface codes: smooth outlines, mowing lines, natural colour variation.
      A third map, kind: r rock, g native grass, b beach, a putting surface */
  courseMaps() {
    const s = this.site, U = this.uni, img = (d, w, h, f) => { const t = new THREE.DataTexture(d, w, h, f); t.unpackAlignment = 1; t.needsUpdate = true; return t; }, codes = img(s.codes, s.tw, s.th, THREE.RedFormat), k = Math.min(2, (this.q.msaa ? 4096 : 2048) / Math.max(s.tw, s.th)), G = s.hole.green, L = s.hole.line; let mac = null;
    if (s.macro) { const { w, h, rgb } = s.macro, a = new Uint8Array(w * h * 4).fill(255); for (let i = 0; i < w * h; i++) for (let q = 0; q < 3; q++) a[i * 4 + q] = rgb[i * 3 + q]; mac = img(a, w, h, THREE.RGBAFormat); mac.magFilter = mac.minFilter = THREE.LinearFilter; }
    const rt = new THREE.WebGLRenderTarget(Math.round(s.tw * k), Math.round(s.th * k), { count: 3, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: this.q.aniso || 16 }); rt.textures[0].colorSpace = THREE.SRGBColorSpace; [this.tint, this.prop, this.kind] = rt.textures; this.mapsRT?.dispose(); this.mapsRT = rt; if (!this.gone.some(o => o.isMaps)) this.gone.push({ isMaps: true, dispose: () => this.mapsRT.dispose() });
    pass(this.r, 'maps', rt, `layout(location = 0) out vec4 oTint; layout(location = 1) out vec4 oProp; layout(location = 2) out vec4 oKind; in vec2 uv0; uniform sampler2D codes, macro, noiseT; uniform vec4 ext; uniform vec2 line[16]; uniform vec3 green; uniform vec2 mow; uniform float res, hasMac, coast; uniform vec4 sea[7]; uniform float seaPatch; vec3 turned(vec3 c, int i, float n){ return mix(c, sea[i].rgb * dot(c, vec3(.3, .59, .11)), clamp(sea[i].a * (1. + (n - .5) * 2.4 * seaPatch), 0., 1.)); } // the season's colour at the same brightness, uneven where the grass is going to sleep
      float n1(vec2 p){ return texture(noiseT, p / 256.).r; } float fbm(vec2 p){ return n1(p) * .5 + n1(p * 2.1 + 17.) * .3 + n1(p * 4.3 + 41.) * .2; }
      // share of each surface type round a point
      void kinds(vec2 p, float sig, out float m[12]){ vec2 q = (p - ext.xy) / res - .5; ivec2 b = ivec2(floor(q)), sz = textureSize(codes, 0); float sum = 0.; for (int i = 0; i < 12; i++) m[i] = 0.; for (int y = -3; y < 5; y++) for (int x = -3; x < 5; x++) { ivec2 c = b + ivec2(x, y); vec2 d = (vec2(c) - q) * res; float w = exp(-dot(d, d) / (2. * sig * sig)); int k = int(texelFetch(codes, clamp(c, ivec2(0), sz - 1), 0).r * 255. + .5); for (int i = 0; i < 12; i++) if (i == k) m[i] += w; sum += w; } for (int i = 0; i < 12; i++) m[i] /= sum; }
      vec3 s3(float r, float g, float b){ return pow(vec3(r, g, b) / 255., vec3(2.2)); } float band(float x, float w){ return smoothstep(-.14, .14, sin(x * 3.14159 / w)) - .5; }
      void main(){ vec2 p = ext.xy + uv0 / ext.zw; float m[12], raw[12], nat[12]; kinds(p, res * 1.45, raw); m = raw; kinds(p + (vec2(fbm(p * .9), fbm(p * .9 + 77.)) - .5) * 1.6, res * 1.1, nat); m[7] = nat[7]; m[9] = nat[9]; m[8] = nat[8];
        float sum = 0.; for (int i = 0; i < 12; i++) { m[i] = pow(m[i], 5.); sum += m[i]; } for (int i = 0; i < 12; i++) m[i] /= max(sum, 1e-6);
        float big = fbm(p * .05), mid = fbm(p * .31 + 9.), fine = n1(p * 2.3); vec3 mac = hasMac > .5 ? pow(texture(macro, uv0).rgb, vec3(2.2)) : vec3(.11, .12, .06); float mL = dot(mac, vec3(.3, .6, .1));
        // signed distance across the centreline gives the mowing lanes
        float bd = 1e9, side = 0., along = 0., acc = 0.; vec2 tn = mow; for (int i = 0; i < 15; i++) { vec2 a = line[i], e = line[i + 1] - a; float l = length(e); if (l < .01) continue; vec2 g = p - a; float d = length(g - e * clamp(dot(g, e) / (l * l), 0., 1.)); if (d < bd) { bd = d; side = (e.x * g.y - e.y * g.x) / l; along = acc + dot(g, e) / l; tn = e / l; } acc += l; }
        vec2 gd = p - green.xy, ax = normalize(line[0] - green.xy); float ac_ = dot(gd, vec2(-ax.y, ax.x));
        float dry = smoothstep(.46, .66, big * .6 + mid * .4); vec3 fair = mix(s3(84., 118., 48.), s3(108., 126., 58.), dry * .35) * mix(1., clamp(mL / .10, .75, 1.3), .3), rough = mix(s3(60., 86., 42.), s3(112., 114., 56.), dry * .38) * mix(1., clamp(mL / .10, .6, 1.5), .4);
        vec3 straw = mix(s3(172., 146., 84.), s3(112., 110., 54.), smoothstep(.44, .66, mid * .5 + big * .5)), ob = mix(rough, straw, .3); straw = mix(straw, mL * vec3(1.65, 1.30, .62), .45); ob = mix(ob, mL * vec3(1.05, 1.15, .55), .45);
        vec3 sand = s3(230., 219., 194.) * mix(.95, 1.04, fine), beach = s3(206., 193., 164.) * mix(.86, 1.08, mid), path = s3(158., 153., 144.) * mix(.9, 1.06, mid), rock = s3(134., 121., 100.);
        if (coast < .5) { // Carolina parkland: lush summer turf, red clay where it is bare, leaf litter under the trees
          fair = mix(s3(82., 122., 46.), s3(100., 128., 54.), dry * .3) * mix(1., clamp(mL / .10, .75, 1.3), .25); rough = mix(s3(56., 88., 38.), s3(96., 112., 50.), dry * .35) * mix(1., clamp(mL / .10, .7, 1.4), .3); straw = mix(s3(122., 122., 62.), s3(82., 102., 42.), smoothstep(.36, .60, mid * .5 + big * .5)) * mix(1., clamp(mL / .10, .7, 1.4), .3);
          ob = hasMac > .5 ? min(mix(vec3(mL), mac, 1.35) * .72, vec3(.30)) : s3(78., 92., 42.); rock = s3(156., 92., 60.); sand = s3(226., 211., 182.) * mix(.95, 1.04, fine); }
        float pt = clamp((mid * .55 + big * .45 - .5) * 1.8 + .5, 0., 1.); fair = turned(fair, 1, pt); rough = turned(rough, 0, pt); straw = turned(straw, 4, pt); ob = mix(ob, turned(ob, 6, pt), coast > .5 ? 1. : smoothstep(-.012, .012, ob.g - max(ob.r, ob.b)));
        float gr = mix(.84, 1.16, big) * mix(.95, 1.05, fine); vec3 c = (m[0] * rough * mix(.84, 1.12, fbm(p * .45 + 3.)) + m[1] * fair * mix(.95, 1.05, n1(p * .22 + 8.)) + m[2] * turned(s3(112., 145., 70.), 2, pt) + m[3] * turned(s3(88., 124., 52.), 3, pt) + m[10] * turned(s3(94., 128., 54.), 5, pt) + m[11] * ob) * gr + m[4] * sand + m[5] * path + m[6] * s3(112., 104., 80.) + m[7] * straw * mix(.75, 1.2, mid) + m[8] * beach + m[9] * rock;
        float obG = coast > .5 ? 1.1 : 1.1 * smoothstep(.0, .025, mac.g - max(mac.r, mac.b)); // beyond the fence: grass blades only on lawns, not on streets and roofs
        float gh = (m[0] + m[1] * .30 + m[2] * .05 + m[3] * .24 + m[10] * .19 + m[11] * obG + m[7] * 1.15) * (1. - smoothstep(.10, .42, raw[4] + raw[5] + raw[8] + raw[6] + raw[9]));
        float st = m[1] * (band(side, 5.4) + .3 * band(along, 5.4)) + m[2] * band(ac_, 1.15) * .6 + (m[3] + m[10] * .5) * band(side, 1.5) * .7;
        oTint = vec4(c, true ? clamp(atan(mow.x * tn.y - mow.y * tn.x, dot(mow, tn)) / 6.2831853 + .5, 0., 1.) : 1.); oProp = vec4(gh * .784, raw[4], m[5], clamp(st + .5, 0., 1.)); oKind = vec4(m[9], m[7], raw[8], m[2] + m[10] * .4); }`,
      { mow: (U.mow.value.set(L[L.length - 1][0] - L[0][0], L[L.length - 1][1] - L[0][1]).normalize(), U.mow), codes: { value: codes }, macro: { value: mac || this.t.noise }, hasMac: { value: mac ? 1 : 0 }, coast: U.coast, noiseT: U.noiseT, ext: U.ext, line: { value: Array.from({ length: 16 }, (_, i) => v2(...L[Math.min(i, L.length - 1)])) }, green: { value: V(G.cx, G.cz, G.r) }, res: { value: s.res }, sea: U.sea, seaPatch: U.seaPatch }, { glslVersion: THREE.GLSL3 });
    codes.dispose(); mac?.dispose(); for (const k of ['tint', 'prop', 'kind']) (U[k] ??= { value: null }).value = this[k]; // same objects, so the materials follow
  }

  /* ---- sky dome, sun, image based light */
  sky() {
    this.skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: { map: { value: null }, off: { value: 0 }, rows: { value: .5 }, haze: { value: new THREE.Color() }, tint: { value: new THREE.Color(1, 1, 1) }, gain: { value: 1 }, thick: { value: 0 }, env: { value: 0 }, sun: { value: V(0, 1, 0) }, sunC: { value: new THREE.Color(0, 0, 0) } },
      vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 d; uniform float env; uniform vec3 sun, sunC; ${SKY}
        void main(){ vec3 n = normalize(d), c = skyAt(n); if (env < .5) { float mu = max(dot(n, sun), 0.), up = max(n.y, 0.); c *= mix(vec3(1.), vec3(.80, .88, 1.02), smoothstep(.15, .85, up) * (1. - thick)); c += sunC * (pow(mu, 6.) * .10 + pow(mu, 48.) * .35 + pow(1. - up, 8.) * pow(mu, 2.) * .12); } if (env > .5) c = mix(vec3(.085,.12,.045), min(c, vec3(9.)), smoothstep(-.04, .02, n.y)); gl_FragColor = vec4(c, 1.); }` });
    this.dome = new THREE.Mesh(shared.domeGeo ??= new THREE.SphereGeometry(10, 48, 32), this.skyMat); this.dome.geometry.userData.keep = true; this.dome.frustumCulled = false; this.dome.renderOrder = -1; this.scene.add(this.dome);
    this.scene.fog = new THREE.FogExp2(0xffffff, .0012);
  }
  /** skies are big, so each is fetched when first used: a light one to start, then (hd) a sharp one */
  skyFor(k, hd = '') { return shared.sky[k + hd] ??= (async () => { await loadScript(`js/data/sky-${k}${hd}.js`); const t = tex(SKIES[k + hd].img, false); t.wrapS = THREE.RepeatWrapping; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; await t.ready; return t; })(); }
  async sharpenSky() { const k = this.wanted; if (!this.q.msaa || this.r.capabilities.maxTextureSize < 8192) return; try { const t = await this.skyFor(k, '-hd'); if (this.wanted === k) this.skyMat.uniforms.map.value = t; } catch { } }
  setTime(k) { return this.setSky({ time: k, weather: 'partly', wet: 0 }); }
  async setSky({ time, weather, wet = 0 }) {
    const T = Weather.look(time, weather, wet, this.course), k = this.wanted = T.sky, air = this.season.air; for (const q of ['sat', 'power', 'env', 'fog']) T[q] *= air[q] || 1; T.con += air.con || 0; T.sun = T.sun.map((v, i) => v * (air.tint?.[i] || 1)); this.leaves?.light(T);
    const [sky] = await Promise.all([this.skyFor(k), ...Object.keys(ATLAS).map(a => this.t[a].ready)]); if (this.wanted !== k || this.dead) return;
    this.time = T; const S = SKIES[k], a = T.az * rad - (this.course ? this.site.geo.rot : 0), dir = V(Math.sin(a) * Math.cos(T.el * rad), Math.sin(T.el * rad), -Math.cos(a) * Math.cos(T.el * rad)), u = this.skyMat.uniforms, U = this.uni, hz = S.horizon.map((v, i) => v * T.tint[i] * T.skyGain);
    u.map.value = sky; u.rows.value = S.rows; u.off.value = S.sunU - (Math.atan2(dir.z, dir.x) / (2 * Math.PI) + .5); u.haze.value.setRGB(...hz.map(v => v * .95)); u.tint.value.setRGB(...T.tint); u.gain.value = T.skyGain; u.thick.value = S01(.0012, .0035, T.fog); if (ART.atmo) { u.sun.value.copy(dir); u.sunC.value.setRGB(...T.sun).multiplyScalar(Math.max(0, T.power - .8) / 3.5 * (T.shade ?? 1) * T.skyGain); } // rain and murk swallow the horizon
    this.scene.fog.color.setRGB(...hz.map(v => Math.min(1, v))); this.scene.fog.density = T.fog; if (this.seaMat) this.seaMat.uniforms.fogD.value = T.fog; this.sunDir = dir; U.sunDir.value.copy(dir); U.sunCol.value.setRGB(...T.sun).multiplyScalar(T.power); this.sun.color.setRGB(...T.sun); this.sun.intensity = T.power; this.r.toneMappingExposure = T.exp; U.shadeK.value = T.shade; U.cloud.value = T.cloud; U.wet.value = T.wet;
    const ek = k + T.tint; if (!shared.env[ek]) { const s = new THREE.Scene(), m = this.skyMat.clone(); m.uniforms.map.value = sky; m.uniforms.off.value = S.sunU; m.uniforms.env.value = 1; m.uniforms.gain.value = 1; m.uniforms.thick.value = 0; m.uniforms.haze.value.setRGB(...S.horizon.map((v, i) => v * .95 * T.tint[i])); m.depthWrite = true; s.add(new THREE.Mesh(this.dome.geometry, m)); const p = new THREE.PMREMGenerator(this.r); shared.env[ek] = p.fromScene(s, .01, .1, 50).texture; p.dispose(); }
    this.scene.environment = shared.env[ek]; this.scene.environmentRotation.y = (u.off.value - S.sunU) * 2 * Math.PI; this.scene.environmentIntensity = T.env; // one light map per sky, turned to suit the hole
    if (this.seaMat) { const rt = shared.skyLo ??= new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping }); this.seaMat.uniforms.sky.value = rt.texture; pass(this.r, 'skyLo', rt, `varying vec2 uv0; ${SKY} void main(){ float a = (uv0.x - .5) * 6.2831853, e = (uv0.y - .5) * 3.14159265; gl_FragColor = vec4(min(skyAt(vec3(cos(a) * cos(e), abs(sin(e)), sin(a) * cos(e))), vec3(6.)), 1.); }`, u); } // what the sea mirrors
    this.paintShade(dir); this.focus(U.focus.value); const G = World.grade; G.lift.value.setRGB(...T.lift); G.gain.value.setRGB(...T.gain); G.con.value = T.con; G.vig.value = T.vig;
  }
  /** keep the crisp shadow map centred on what the camera is watching */
  focus(p, size = 13) { this.uni.focus.value.copy(p); const c = this.sun.shadow.camera; if (c.right !== size) { c.left = c.bottom = -size; c.right = c.top = size; c.near = 1; c.far = 160; c.updateProjectionMatrix(); } const st = size * 2 / this.q.shadow * 8, q = V(Math.round(p.x / st) * st, p.y, Math.round(p.z / st) * st); this.sun.target.position.copy(q); this.sun.position.copy(q).addScaledVector(this.sunDir || V(0, 1, 0), 80); this.sun.target.updateMatrixWorld(); }
  /** soft long shadows for everything too far away for the shadow map: hills and cliffs by walking towards the sun, trees by laying their outline on the ground */
  paintShade(dir) {
    const U = this.uni, rt = this.shadeRT, r = this.r, l = hyp(dir.x, dir.z);
    pass(r, 'hills', rt, `varying vec2 uv0; uniform vec4 ext; uniform vec3 sunDir; ${HEIGHT}
      void main(){ vec2 p = ext.xy + uv0 / ext.zw, d = normalize(sunDir.xz); float h = hAt(p) + .25, k = sunDir.y / length(sunDir.xz), lit = 1., t = 2.; for (int i = 0; i < 28; i++) { vec2 q = p + d * t, e = (q - ext.xy) * ext.zw; if (any(lessThan(e, vec2(0.))) || any(greaterThan(e, vec2(1.)))) break; lit = min(lit, 1. - smoothstep(-.02, .06, (hAt(q) - h) / t - k)); t *= 1.16; } gl_FragColor = vec4(lit, 1., 1., 1.); }`, { ext: U.ext, sunDir: U.sunDir, hMap: U.hMap, hx: U.hx });
    const m = shared.treeShade ??= new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { map: { value: null }, grid: { value: v2(4, 2) }, ext: { value: null }, dir: { value: V() }, thin: { value: 1 } },
      vertexShader: `attribute vec4 iPos, iCell; uniform vec4 ext; uniform vec3 dir; uniform vec2 grid; varying vec2 u0; varying float up, box; void main(){ box = iCell.x < 0. ? 1. : 0.; vec2 p = iPos.xz + vec2(-dir.y, dir.x) * position.x * iPos.w * abs(iCell.z) + dir.xy * position.y * iPos.w * dir.z, u = uv; gl_Position = vec4((p - ext.xy) * ext.zw * 2. - 1., 0., 1.); if (iCell.z < 0.) u.x = 1. - u.x; up = u.y; u0 = box > .5 ? uv : vec2((iCell.x + mix(.004, .996, u.x)) / grid.x, 1. - (iCell.y + 1. - u.y) / grid.y); }`,
      fragmentShader: 'varying vec2 u0; varying float up, box; uniform sampler2D map; uniform float thin; void main(){ float a = box > .5 ? smoothstep(0., .18, u0.x) * smoothstep(1., .82, u0.x) * smoothstep(1., .75, u0.y) : texture2D(map, u0, 1. + 2.5 * up).a * thin; gl_FragColor = vec4(1. - a * .92, 1., 1., 1.); }' });
    const lm = shared.litter ??= new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { ext: { value: null } }, // a soft round of fallen leaves under each tree, blown a little to one side
      vertexShader: 'attribute vec4 iPos, iLit; uniform vec4 ext; varying vec2 q, l; void main(){ q = vec2(position.x * 2., position.y * 2. - 1.); l = iLit.xy; vec2 p = iPos.xz + vec2(.12, .08) * iLit.z + q * iLit.z; gl_Position = vec4((p - ext.xy) * ext.zw * 2. - 1., 0., 1.); }',
      fragmentShader: 'varying vec2 q, l; void main(){ float d = l.x * (1. - smoothstep(.25, 1., length(q))); gl_FragColor = vec4(1., 1. - d, 1. - d * l.y, 1.); }' });
    m.uniforms.ext.value = U.ext.value; m.uniforms.dir.value.set(-dir.x / l, -dir.z / l, Math.min(6.5, l / dir.y)); const old = r.getRenderTarget(), ac = r.autoClear, sc = shared.shadeScene ??= new THREE.Scene(), cam = shared.pass.cam; r.autoClear = false; r.setRenderTarget(rt);
    for (const s of this.sprites) { m.uniforms.map.value = s.map; m.uniforms.thin.value = s.season ? .35 + .65 * U.leafK.value : 1; m.uniforms.grid.value.set(s.cols, s.rows); const me = new THREE.Mesh(s.geo, m); me.frustumCulled = false; sc.add(me); r.render(sc, cam); if (s.geo.attributes.iLit) { lm.uniforms.ext.value = U.ext.value; me.material = lm; r.render(sc, cam); } sc.remove(me); }
    if (this.season.litter.amount) { const g = this.banks(); if (g) { lm.uniforms.ext.value = U.ext.value; const me = new THREE.Mesh(g, lm); me.frustumCulled = false; sc.add(me); r.render(sc, cam); sc.remove(me); } } r.setRenderTarget(old); r.autoClear = ac;
  }

  /* ---- ground */
  terrain() {
    const s = this.site, m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0, envMapIntensity: .75 }), t = this.t; if (this.course) m.defines = { ...m.defines, COURSE: 1 };
    m.onBeforeCompile = s => {
      this.bind(s, 'tint prop shade sunDir sunCol ext shadeK wet near noiseT coast time cloud ball mow litA litB litM flowers' + (this.course ? ' kind' : '')); const G = ART.grass; Object.assign(s.uniforms, { turf: { value: t.turf }, turfN: { value: t.turfN }, sandT: { value: t.sand }, sandN: { value: t.sandN }, pathT: { value: t.concrete }, rockT: { value: t.rock }, rockN: { value: t.rockN } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp, gn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = position; gn = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 wp, gn; uniform sampler2D tint, prop, kind, shade, turf, turfN, sandT, sandN, pathT, noiseT, rockT, rockN; uniform vec3 sunDir, sunCol; uniform vec4 ext, near; uniform float shadeK, wet, coast, time, cloud; uniform vec3 ball; vec4 gProp; float gD, shV, gRock, gBeach, gWet, gPud, gGrass, gFuzz; vec3 gTri, gEdge; vec2 gLay; uniform vec2 mow; ${CLOUD} ${MACRO} ${MOW}
${Season.GROUND}`)
        .replace('#include <map_fragment>', `vec2 muv = (wp.xz - ext.xy) * ext.zw; gProp = texture2D(prop, muv); vec3 raw = texture2D(tint, muv).rgb, base = mix(vec3(dot(raw, vec3(.3, .59, .11))), raw, .8) * .96; gD = length(cameraPosition - wp); vec3 V0 = (cameraPosition - wp) / gD; gRock = gBeach = gPud = 0.; gFuzz = 1.; gEdge = vec3(0.); gWet = wet;
          vec2 r1 = mat2(.8, -.6, .6, .8) * wp.xz; float rough = smoothstep(.45, .9, gProp.r);
          vec3 d1 = texture2D(turf, wp.xz * mix(1.35, .62, rough)).rgb, d2 = texture2D(turf, r1 * .31).rgb, d3 = texture2D(turf, wp.xz * .063 + .3).rgb; vec3 mean = vec3(.1044, .1665, .019);
          float l1 = dot(d1, vec3(.4,.5,.1)) / .127, l2 = dot(d2, vec3(.4,.5,.1)) / .127, l3 = dot(d3, vec3(.4,.5,.1)) / .127; float nearK = exp(-gD * .045);
          vec3 grassC = base * mix(1., l1, mix(.35, .95, nearK)) * ${G ? 'mix(1., l2, mix(.50, .78, rough)) * mix(1., l3, .34)' : 'mix(1., l2, .42) * mix(1., l3, .22)'}; grassC *= mix(vec3(1.), d1 / max(l1, .2) / mean, .30 * nearK);
          float st = (gProp.a - .5) * 2.; gLay = vec2(0.);
          ${G ? `gLay = mowAt(muv) * st; vec2 vh = normalize(V0.xz + 1e-5); float graze = smoothstep(.8, .05, V0.y), away = -dot(gLay, vh); // the mower lays the grass over: seen from behind it is light, into the tips it is dark, so the stripes swap as you turn round
          grassC *= macroAt(wp.xz, mix(.75, 1.5, rough)); grassC *= 1. + st * .03 + away * mix(.12, .30, graze); grassC = mix(grassC, grassC * vec3(1.09, 1.05, .80), clamp(away, 0., 1.) * .32);
          { vec2 so = normalize(sunDir.xz + 1e-4) * .45 * ext.zw, vo = vh * .40 * ext.zw; float rs = smoothstep(.45, .9, texture2D(prop, muv + so).r), rv = smoothstep(.45, .9, texture2D(prop, muv - vo).r); // rough stands above the cut: it shades the fairway on its sunny side, catches light on the other, and shows a dark face towards the eye
            grassC *= 1. - .32 * max(rs - rough, 0.) * shadeK + .14 * max(rough - rs, 0.) - .22 * max(rv - rough, 0.); }` : 'grassC *= 1. + st * mix(.05, .20, smoothstep(.5, .02, V0.y)) * mix(.5, 1., smoothstep(4., 30., gD)); grassC = mix(grassC, grassC * vec3(1.1, 1.06, .78), max(st, 0.) * .35);'}
          vec3 sandC = raw * mix(1., dot(texture2D(sandT, wp.xz * .45).rgb, vec3(.33)) / .20, .5); vec3 pathC = raw * mix(1., dot(texture2D(pathT, wp.xz * .6).rgb, vec3(.33)) / .062, .5);
          #ifdef COURSE
            vec4 kd = texture2D(kind, muv); gFuzz = 1. - .88 * kd.a; vec4 nz = texture2D(noiseT, wp.xz / 700.), nf = texture2D(noiseT, wp.xz / 110.); // noise cells of about 2.7 m and 0.4 m
            float aa = clamp(gD * .006, .015, .45), bunk = smoothstep(.5 - aa, .5 + aa, gProp.g + (nf.r - .5) * .24 + (nz.g - .5) * .12), lip = smoothstep(.10, .48, gProp.g) * (1. - bunk);
            // bunker faces: which way is into the sand, so the wall on the sun side shades the sand below it and the far wall catches the light
            if (gProp.g > .02 && gProp.g < .98) { vec2 sg = vec2(texture2D(prop, muv + vec2(.3 * ext.z, 0.)).g, texture2D(prop, muv + vec2(0., .3 * ext.w)).g) - gProp.g; float sl = length(sg), rim = smoothstep(.42, .62, gProp.g) * (1. - smoothstep(.72, .97, gProp.g)) * smoothstep(.01, .05, sl); vec2 into = sg / max(sl, 1e-4); float toSun = dot(into, normalize(sunDir.xz + 1e-4));
              gEdge = vec3(into, rim * bunk * (1. - kd.b)); sandC *= (1. - .30 * gEdge.z) * (1. + .22 * gEdge.z * toSun); lip *= 1. + .6 * smoothstep(.3, .5, gProp.g); }
            // cart paths: a crisp edge near the camera, a shaded kerb and worn grass along it
            float pa = clamp(gD * .006, .015, .4), pth = smoothstep(.5 - pa, .5 + pa, gProp.b + (nf.g - .5) * .10), wear = smoothstep(.04, .45, gProp.b) * (1. - pth); grassC = mix(grassC, grassC * vec3(1.10, .97, .70) * .80, wear * .85); pathC *= 1. - .28 * pth * (1. - smoothstep(.5, .72, gProp.b)); gProp.b = pth; gBeach = smoothstep(.35, .65, kd.b + (nf.g - .5) * .5) * (1. - bunk); float inSand = smoothstep(.5, .92, gProp.g); gProp.g = max(bunk, gBeach);
            grassC = mix(grassC, base * mix(1., dot(texture2D(turf, wp.xz * 4.3).rgb, vec3(.4,.5,.1)) / .127, .40 * exp(-gD * .10)) * mix(1., l2, .16) * (1. + st * .075), kd.a); // shaved turf: fine grain, faint mowing lines
            grassC = mix(grassC, base * mix(.6, 1.4, l2 * .5) * mix(.72, 1.28, nf.b) * mix(.85, 1.15, nz.r), kd.g * .6) * (1. - .45 * lip); sandC *= mix(.82 + .18 * inSand, 1., gBeach);
            gRock = max(smoothstep(.35, .65, kd.r + (nz.b - .5) * .6 + (nf.r - .5) * .3), smoothstep(.80, .60, gn.y + (nz.r - .5) * .20)) * (1. - bunk) * coast; gTri = pow(abs(gn), vec3(4.)); gTri /= gTri.x + gTri.y + gTri.z;
            if (gRock > .004) { vec3 q = wp * .17; vec3 rk = texture2D(rockT, q.zy).rgb * gTri.x + texture2D(rockT, q.xz).rgb * gTri.y + texture2D(rockT, q.xy).rgb * gTri.z; float big = dot(texture2D(rockT, vec2(wp.x + wp.z, wp.y * 1.6 + wp.z * .3) * .023).rgb, vec3(.33)) / ROCKL; rk = rk / ROCKL * mix(vec3(.205, .165, .115), vec3(.15, .135, .115), nz.a) * mix(.6, 1.4, big * .5) * mix(.7, 1.1, smoothstep(.1, .8, gn.y)); grassC = mix(grassC, rk, gRock); sandC = mix(sandC, rk, gRock * gBeach); }
            gWet = max(wet, smoothstep(1.3 + nz.a * 1.1, .35, wp.y) * max(gRock, gBeach));
          #endif
          gGrass = (1. - gProp.g) * (1. - gProp.b) * (1. - gRock); ${G && this.q.grass ? 'grassC *= 1. - .34 * smoothstep(.12, .9, gProp.r) * smoothstep(17., 5., gD) - .14 * smoothstep(.02, .3, gProp.r) * smoothstep(4.5, 1.5, gD);' : ''} diffuseColor.rgb = mix(mix(grassC, sandC, gProp.g), pathC, gProp.b); vec4 shT = texture2D(shade, muv); shV = mix(1., shT.r, smoothstep(near.z, near.w, length(wp.xz - near.xy))) * (1. - cloudAt(wp.xz));
          if (litA.a > 0.) {
            #ifdef COURSE
              float putt = kd.a;
            #else
              float putt = smoothstep(.09, .06, gProp.r) * (1. - gProp.g) * (1. - gProp.b);
            #endif
            diffuseColor.rgb = litterOn(diffuseColor.rgb, wp.xz, litterAt(wp.xz, shT.gb, gProp, putt, litA.a), shT.g > .99 ? .35 : (1. - shT.b) / (1. - shT.g), gD); }
          #ifdef COURSE
            if (flowers > 0.) diffuseColor.rgb = bloomOn(diffuseColor.rgb, wp.xz, smoothstep(.5, .95, kd.g), gD);
          #endif
          { vec2 cd = wp.xz - ball.xz; float bh = ball.y - .0214 - wp.y; diffuseColor.rgb *= 1. - .6 * exp(-dot(cd, cd) / .0016) * exp(-max(bh, 0.) * 30.) * step(-.03, bh); } // the ball sits in the turf, not on it
          gPud = gProp.b * smoothstep(.50, .58, texture2D(noiseT, wp.xz / 1100.).b * .65 + texture2D(noiseT, wp.xz / 300.).r * .35) * smoothstep(.3, 1., wet); diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.72, .78, .70), vec3(.55), 1. - gGrass), gWet) * (1. - .4 * gPud);`.replaceAll('ROCKL', '.149'))
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(mix(${G ? 'mix(roughness, .74, gGrass)' : 'roughness'}, mix(mix(.80, .6, gProp.g), .34, max(gProp.b, gRock)), gWet), .05, gPud);`)
        .replace('#include <normal_fragment_maps>', `{ vec3 t1 = texture2D(turfN, wp.xz * 1.35).xyz * 2. - 1., t2 = texture2D(sandN, wp.xz * .45).xyz * 2. - 1.; vec2 k = mix(t1.xy * .75 * exp(-gD * .05) * gFuzz, t2.xy * .8, max(gProp.g, gProp.b)) * (1. - gPud) * (1. - gRock); ${G ? 'vec3 t3 = texture2D(turfN, wp.xz * .17 + .4).xyz * 2. - 1.; k += t3.xy * .55 * gFuzz * gGrass * (1. - exp(-gD * .05)); /* a 6 m copy of the turf normals carries on where the fine one fades, so the middle distance is never flat */' : ''} vec3 wn = normalize(inverseTransformDirection(normal, viewMatrix) + vec3(k.x, 0., -k.y) + vec3(gEdge.x, 0., gEdge.y) * 1.1 * gEdge.z);
          #ifdef COURSE
            float px = fwidth(wp.x) + fwidth(wp.z), rake = gProp.g * (1. - gBeach) * smoothstep(.06, .015, px); if (rake > .01) { float w = texture2D(noiseT, wp.xz / 2600.).r * 9.; vec2 rd = vec2(cos(w), sin(w)); wn = normalize(wn + vec3(rd.x, 0., rd.y) * cos(dot(wp.xz, rd) * 78.) * .20 * rake); } // furrows 8 cm apart
            if (gRock > .004) { vec3 q = wp * .17, rx = texture2D(rockN, q.zy).xyz * 2. - 1., ry = texture2D(rockN, q.xz).xyz * 2. - 1., rz = texture2D(rockN, q.xy).xyz * 2. - 1.; wn = normalize(wn + (vec3(0., rx.y, rx.x) * gTri.x + vec3(ry.x, 0., -ry.y) * gTri.y + vec3(rz.x, rz.y, 0.) * gTri.z) * 1.6 * gRock); }
          #endif
          normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`).replace(...SHADED)
        .replace('#include <emissivemap_fragment>', `{ vec3 vd = normalize(wp - cameraPosition); float back = pow(max(dot(vd, sunDir), 0.), 4.) * gGrass * mix(1. - shadeK * .8, 1., shV); totalEmissiveRadiance += diffuseColor.rgb * sunCol * back * .16; ${G ? 'float sheen = pow(max(dot(reflect(vd, vec3(0., 1., 0.)), sunDir), 0.), 5.) * smoothstep(.5, .05, -vd.y); totalEmissiveRadiance += (diffuseColor.rgb * 2.2 + .02) * sunCol * sheen * .10 * gGrass * mix(1. - shadeK * .9, 1., shV);' : ''} }`);
    };
    this.ground = new THREE.Group(); this.scene.add(this.ground); if (this.course) return this.courseGround(m);
    const g = new THREE.PlaneGeometry(s.W, s.D, s.W, s.D); g.rotateX(-Math.PI / 2); g.translate(s.X0 + s.W / 2, 0, s.Z0 + s.D / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, this.hData[i]); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; this.ground.add(mesh);
    const skirt = new THREE.Mesh(new THREE.RingGeometry(120, 1400, 48), new THREE.MeshStandardMaterial({ color: 0x35461f, roughness: 1 })); skirt.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(fogColor, gl_FragColor.rgb, exp(-fogDensity * fogDensity * vFogDepth * vFogDepth * 2.));'); }; skirt.rotation.x = -Math.PI / 2; skirt.position.set(0, -.8, -150); this.scene.add(skirt);
  }
  /** square blocks at 0.5, 1 or 2 m spacing, fine where the ball is played; a block's edge follows its coarser neighbour so there are no cracks */
  courseGround(m) {
    const s = this.site, B = 16, nx = Math.ceil(s.W / B), nz = Math.ceil(s.D / B), lev = new Uint8Array(nx * nz), H = s.height, X1 = s.X0 + s.W, Z1 = s.Z0 + s.D;
    // bumps on the fairway sharper than a 1 m triangle can follow within a centimetre
    const bent = (x, z) => { const i = Math.max(1, Math.min(s.hw - 2, Math.round(x / s.hres))), j = Math.max(1, Math.min(s.hh - 2, Math.round(z / s.hres))), k = j * s.hw + i, h = s.H[k] * 2; return Math.abs(s.H[k - 1] + s.H[k + 1] - h) + Math.abs(s.H[k - s.hw] + s.H[k + s.hw] - h) > .05; };
    for (let j = 0; j < s.th; j++) for (let i = 0; i < s.tw; i++) { const c = s.codes[j * s.tw + i], k = (j * s.res / B | 0) * nx + (i * s.res / B | 0); if (lev[k] === 2 || c === 6) continue; lev[k] = c === 2 || c === 10 || c === 4 || c === 3 || c === 1 && bent(i * s.res, j * s.res) ? 2 : 1; }
    const step = (a, b) => [2, 1, .5][lev[b * nx + a]], C = 8;
    for (let cz = 0; cz < nz; cz += C) for (let cx = 0; cx < nx; cx += C) {
      let nv = 0, ni = 0; for (let b = cz; b < Math.min(nz, cz + C); b++) for (let a = cx; a < Math.min(nx, cx + C); a++) { const n = B / step(a, b); nv += (n + 1) * (n + 1); ni += n * n * 6; } const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), idx = new Uint32Array(ni); let v = 0, q = 0;
      for (let b = cz; b < Math.min(nz, cz + C); b++) for (let a = cx; a < Math.min(nx, cx + C); a++) {
        const st = step(a, b), n = B / st, x0 = s.X0 + a * B, z0 = s.Z0 + b * B, o = v, nb = (i, j) => i < 0 || j < 0 || i >= nx || j >= nz ? st : step(i, j), W = nb(a - 1, b), E = nb(a + 1, b), N = nb(a, b - 1), S = nb(a, b + 1);
        for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
          const x = Math.min(X1, x0 + i * st), z = Math.min(Z1, z0 + j * st), ex = i === 0 ? W : i === n ? E : st, ez = j === 0 ? N : j === n ? S : st; let h = H(x, z);
          if (ex > st) { const t = (j * st) % ex; if (t) h = H(x, z - t) + (H(x, z - t + ex) - H(x, z - t)) * t / ex; } if (ez > st) { const t = (i * st) % ez; if (t) h = H(x - t, z) + (H(x - t + ez, z) - H(x - t, z)) * t / ez; }
          const hx = (H(x + .7, z) - H(x - .7, z)) / 1.4, hz = (H(x, z + .7) - H(x, z - .7)) / 1.4, l = 127 / Math.sqrt(hx * hx + hz * hz + 1); pos[v * 3] = x; pos[v * 3 + 1] = h; pos[v * 3 + 2] = z; nor[v * 4] = -hx * l; nor[v * 4 + 1] = l; nor[v * 4 + 2] = -hz * l; v++;
          if (i < n && j < n) { const k = o + j * (n + 1) + i; idx[q++] = k; idx[q++] = k + n + 1; idx[q++] = k + 1; idx[q++] = k + 1; idx[q++] = k + n + 1; idx[q++] = k + n + 2; }
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); const me = new THREE.Mesh(g, m); me.receiveShadow = true; this.ground.add(me);
    }
    // a curtain down from the rim hides the join with the land around
    const p = [], ix = [], rim = []; for (let x = s.X0; x < X1; x += 2) rim.push([x, s.Z0]); for (let z = s.Z0; z < Z1; z += 2) rim.push([X1, z]); for (let x = X1; x > s.X0; x -= 2) rim.push([x, Z1]); for (let z = Z1; z > s.Z0; z -= 2) rim.push([s.X0, z]); rim.push(rim[0]); rim.forEach(([x, z], i) => { const h = H(x, z); p.push(x, h, z, x, h - 8, z); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2, i * 2 - 1, i * 2, i * 2 + 1, i * 2 - 1); }); this.ground.add(new THREE.Mesh(geo({ position: [p, 3], normal: [p.map((_, i) => +(i % 3 === 1)), 3] }, ix), m));
  }

  /* ---- real blades near the camera; the patch wraps as the camera moves */
  grass() {
    this.blades = []; const layer = (count, size, per, width, tall, fade0) => {
      const r = Flora.rng(count), pos = [], tipA = [], idx = []; for (let b = 0; b < per; b++) { const a = r() * 6.28, d = Math.sqrt(r()) * size / Math.sqrt(count) * .75, x = Math.cos(a) * d, z = Math.sin(a) * d, t = r() * 6.28, w = width * (.7 + r() * .6), bend = (.25 + r() * .75) * (ART.grass ? tall * (ART.bend ?? 1.1) : 1), h = .6 + r() * .6, c = Math.cos(t), s = Math.sin(t), i = pos.length / 3; pos.push(x - c * w, 0, z - s * w, x + c * w, 0, z + s * w, x - s * bend * .45 - c * w * .7, h * .6, z + c * bend * .45 - s * w * .7, x - s * bend * .45 + c * w * .7, h * .6, z + c * bend * .45 + s * w * .7, x - s * bend, h, z + c * bend); const j = r(); tipA.push(0, j, 0, j, .6, j, .6, j, 1, j); idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2, i + 2, i + 3, i + 4); }
      const o = new Float32Array(count * 4); for (let i = 0; i < count; i++) { o[i * 4] = r() * size; o[i * 4 + 1] = r() * size; o[i * 4 + 2] = r() * 6.28; o[i * 4 + 3] = .75 + r() * .5; }
      const g = inst(geo({ position: [pos, 3], tip: [tipA, 2], normal: [pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3] }, idx, THREE.InstancedBufferGeometry), { inst: o }, count);
      const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .95, envMapIntensity: .75 }), cen = { value: V(0, 0, 0) }, lay = { value: V(size, tall, fade0) }; if (this.course) m.defines = { ...m.defines, COURSE: 1 };
      m.onBeforeCompile = s => {
        this.bind(s, 'tint prop hMap hx shade time wind sunDir sunCol ext shadeK wet near noiseT cloud ball mow litA litB litM' + (this.course ? ' kind' : '')); const G = ART.grass; s.uniforms.cen = cen; s.uniforms.layer = lay;
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 inst; attribute vec2 tip; uniform sampler2D tint, prop, kind, shade, noiseT; uniform float time, cloud; uniform vec3 ball; ${CLOUD} uniform vec2 wind, mow; uniform vec3 cen, layer; uniform vec4 ext, near; varying vec3 gCol, wp; varying float sh0; ${HEIGHT} ${MACRO} ${MOW}
uniform vec4 litA, litB; uniform vec3 litM; ${Season.LIE}`)
          .replace('#include <begin_vertex>', `float sz = layer.x, wide = 1.; vec2 c2 = mod(inst.xy - cen.xz + sz * .5, sz) - sz * .5 + cen.xz; vec2 uv2 = (c2 - ext.xy) * ext.zw; vec4 pr = textureLod(prop, uv2, 0.);
            float gh = pr.r * 1.275, fade = smoothstep(sz * .5, sz * layer.z, length(c2 - cen.xz));
            #ifdef COURSE
              float nat = textureLod(kind, uv2, 0.).g; gh *= 1. + nat * 2.4; wide += nat * .4; if (any(lessThan(uv2, vec2(0.))) || any(greaterThan(uv2, vec2(1.)))) gh = 0.;
            #endif
            float H = layer.y * gh * inst.w * fade * step(${G ? 'sz > 50. ? .5 : .07' : '.07'}, gh); ${G ? 'float rgh = smoothstep(.5, .85, gh); H *= mix(1., 1.45, rgh) * mix(1., .7, smoothstep(1.15, 2., gh)); { vec2 bd = c2 - ball.xz; H *= mix(.4, 1., smoothstep(.04, .22, length(bd))); } /* rough stands well clear of the cut; it parts round the ball so the ball still shows */' : ''} if (litA.a > 0.) { float lt = litterAt(c2, textureLod(shade, uv2, 0.).gb, pr, 0., litA.a); H *= 1. - .85 * smoothstep(.15, .9, lt); } float ca = cos(inst.z), sa = sin(inst.z);
            vec3 q = position; q.xz = mat2(ca, sa, -sa, ca) * q.xz * mix(.8, 1.25, smoothstep(.3, 1., gh)) * wide; float lay = (pr.a - .5) * .9; vec3 transformed = vec3(q.x, position.y * H, q.z); float gust = sin(time * 2.1 + c2.x * .7 + c2.y * .5) * .5 + sin(time * 5.3 + c2.x * 2.1) * .25 + .55; transformed.xz += (wind * gust * .055 + ${G ? 'mowAt(uv2)' : 'vec2(0., 1.)'} * lay * .35) * tip.x * tip.x * H * 6.; transformed.xz = mix(vec2(0.), transformed.xz, step(.0005, H));
            transformed += vec3(c2.x, hAt(c2) - .004, c2.y); wp = transformed; vec3 base = textureLod(tint, uv2, 0.).rgb; base = mix(vec3(dot(base, vec3(.3, .59, .11))), base, .8) * .96; sh0 = mix(1., textureLod(shade, uv2, 0.).r, smoothstep(near.z, near.w, length(c2 - near.xy))) * (1. - cloudAt(c2)); vec2 fc = c2 - ball.xz; float bh = ball.y - .0254 - wp.y + position.y * H; gCol = base * (1. - .55 * exp(-dot(fc, fc) / .004) * exp(-max(bh, 0.) * 30.) * step(-.03, bh)) * mix(.45, 1.42, tip.x) * mix(.72, 1.28, tip.y) * mix(vec3(1.), vec3(1.14, 1.05, .82), tip.x * tip.y * .7) * (1. + (pr.a - .5) * .25); ${G ? 'float cl = fract(inst.z * 7.13), cv = fract(inst.z * 3.71); gCol *= macroAt(c2, mix(.75, 1.5, rgh)) * mix(vec3(1.12, 1.02, .80), vec3(.90, 1., 1.10), cl) * mix(.84, 1.16, cv); gCol = mix(gCol, dot(gCol, vec3(.35, .55, .1)) * vec3(1.9, 1.55, .85), rgh * step(.86, tip.y) * tip.x * .7); /* each clump its own green, and a few straw tips in the rough */' : ''}`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 gCol, wp; varying float sh0; float shV; uniform vec3 sunDir, sunCol; uniform float shadeK, wet;').replace('#include <color_fragment>', 'shV = clamp(sh0, 0., 1.); diffuseColor.rgb = max(gCol, 0.) * mix(vec3(1.), vec3(.72, .78, .70), wet);').replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(${G ? '.62' : 'roughness'}, .80, wet);`).replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace(...SHADED)
          .replace('#include <emissivemap_fragment>', '{ float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 3.) * mix(1. - shadeK * .8, 1., shV); totalEmissiveRadiance += gCol * sunCol * back * .12; }');
      };
      const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; me.userData.cen = cen; this.scene.add(me); this.blades.push(me);
    };
    if (this.q.grass) { layer(this.q.grass, 9, 9, ART.grass ? .0026 : .0019, .046, .30); layer(this.q.grass, 34, 9, ART.grass ? .0075 : .0055, .062, .26); if (ART.grass && ART.grass3 !== 0 && this.q.grass >= 24000) layer(this.q.grass, 96, 9, .016, .058, .22); /* third layer: rough only, out to 48 m */ }
  }

  /* ---- trees: relit sprites from a baked atlas. list: {c cell, x, z, s cell size in metres, f flip, t brightness, y if not on the hole} */
  billboards(atlas, list, shade = true) {
    this.uni.tree3 ??= { value: v4(0, 0, -2, -1) };  /* tree3: camera x, z, and the two radii between which sprites give way to models */ const stand = { atlas, list, shade, meshes: [] }; this.stands.push(stand); const L = this.season, S = Season.sheet(L), now = [], old = [];
    for (const t of list) { // broadleaves may change sprite; everything else changes colour
      if ((atlas === 'coast' && (t.c === 4 || t.c === 5)) || (atlas === 'trees' && t.c <= 1)) { const [fh, fw] = atlas === 'coast' ? FIT[t.c] : [.90, .91], h = t.s * fh, k = Season.broadleaf(L, t.x, t.z, h); if (k && S && k.cell != null) { const [gh, gw] = S.fit[k.cell], s = h / gh, wide = Math.max(.8, Math.min(1.45, Math.abs(t.f) * t.s * fw / (s * gw))); now.push({ ...t, c: k.cell, s, f: Math.sign(t.f) * wide, k, r: s * gw * wide * .62 }); } else old.push({ ...t, k: k?.tint ? k : null, r: h * .4 }); }
      else old.push({ ...t, k: { tint: atlas === 'coast' ? t.c === 3 ? L.shrub : L.pines : t.c === 5 || t.c === 7 ? null : L.pines, litter: atlas === 'coast' && t.c >= 6 ? L.litter.straw : 0, hue: .3 }, r: t.s * .22 }); }
    this.stand(stand, atlas, old, shade, null); if (list === this.palmShade) return stand.meshes.forEach(me => me.removeFromParent()); this.stand(stand, null, now, shade, S);
  }
  /** one draw of sprites from one atlas, or from the season's sheet S */
  stand(stand, atlas, list, shade, S) {
    const A = S ? { cols: 4, rows: 1 } : ATLAS[atlas], n = list.length, a = new Float32Array(n * 4), b = new Float32Array(n * 4); if (!n) return; list.forEach((t, i) => { const j = .9 + .2 * ((Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453 % 1 + 1) % 1); a.set([t.x, (t.y ?? this.site.height(t.x, t.z)) - t.s * .006, t.z, t.s * j], i * 4); b.set([t.c % A.cols, t.c / A.cols | 0, t.f / j, t.t], i * 4); }); /* heights vary by a tenth either way, widths stay */ const g = inst(geo(QUAD, [0, 1, 2, 0, 2, 3], THREE.InstancedBufferGeometry), { iPos: a, iCell: b, iA: new Float32Array(list.flatMap(t => [...(S ? t.k.a : t.k?.tint || [1, 1, 1]), t.k?.late || 0])), iB: new Float32Array(list.flatMap(t => [...(t.k?.b || [0, 0, 0]), t.k?.hold || 0])), iLit: new Float32Array(list.flatMap(t => [t.k?.litter || 0, t.k?.hue || 0, t.r, 0])) }, n), map = S ? S.col : this.t[atlas], bark = this.season.bark;
    const m = new THREE.MeshStandardMaterial({ map, normalMap: S ? S.aux : this.t[atlas + 'N'], roughness: .9, alphaTest: S ? .12 : .42, alphaToCoverage: this.q.msaa > 0, side: THREE.DoubleSide, envMapIntensity: .9 }), grid = { value: v2(A.cols, A.rows) }; if (S) m.defines.SEASON = 1;
    m.onBeforeCompile = s => {
      this.bind(s, 'time sunDir sunCol tree3'); s.uniforms.grid = grid; s.uniforms.barkA = { value: V(...bark[0]) }; s.uniforms.barkB = { value: V(...bark[1]) }; s.uniforms.leafK = this.uni.leafK; s.uniforms.auxT = { value: S?.aux || Season.blank() }; s.uniforms.bareT = { value: S?.bare || Season.blank() };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iPos, iCell, iA, iB; uniform float time, leafK; uniform vec2 grid; uniform vec4 tree3; varying float tn, hy, hh, fd, f3, lev; varying vec3 wp, cA, cB;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n{ vec2 u = uv; if (iCell.z < 0.) u.x = 1. - u.x; u = mix(vec2(.004), vec2(.996), u); u = vec2((iCell.x + u.x) / grid.x, 1. - (iCell.y + 1. - u.y) / grid.y); vMapUv = u; vNormalMapUv = u; tn = iCell.w; }')
        .replace('#include <beginnormal_vertex>', 'vec3 toC = cameraPosition - iPos.xyz; toC.y = 0.; toC = normalize(toC); vec3 objectNormal = toC;')
        .replace('#include <begin_vertex>', 'vec3 rt = vec3(toC.z, 0., -toC.x); vec3 transformed = iPos.xyz + rt * position.x * iPos.w * abs(iCell.z) + vec3(0., position.y * iPos.w, 0.); transformed.x += sin(time * .9 + iPos.x) * .010 * iPos.w * position.y * position.y; wp = transformed; hy = position.y; hh = fract(sin(dot(iPos.xz, vec2(12.9898, 78.233))) * 43758.5453); fd = smoothstep(.10 * iPos.w + 1., .28 * iPos.w + 3.5, length(cameraPosition.xz - iPos.xz)); f3 = 1. - smoothstep(tree3.z, tree3.w, length(iPos.xz - tree3.xy)); cA = iA.rgb; cB = iB.rgb; lev = max(clamp(leafK + iA.w * min(leafK, 1. - leafK) * .55, 0., 1.), iB.w);');
      // each tree its own shade of green, darker low in the crown, and dissolved when the camera comes close enough to pass through it
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float tn, hy, hh, fd, f3, lev; varying vec3 wp, cA, cB; uniform vec3 sunDir, sunCol, barkA, barkB; float leaf; ${Season.SHADE}`).replace('#include <map_fragment>', `float dth = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))); if ((fd < .999 && fd < dth) || dth < f3) discard;
          #ifdef SEASON
            vec4 tx = seasonTree(map, vMapUv, -.5, cA, cB, mix(barkA, barkB, hh), lev, leaf); diffuseColor.rgb = tx.rgb; float al = tx.a; // twigs are thinner than a pixel: part cover becomes part of the samples, or a dither where there is only one
            #ifdef ALPHA_TO_COVERAGE
              diffuseColor.a = clamp(al + (dth - .5) * .24 * step(.01, al), 0., 1.);
            #else
              diffuseColor.a = al > .04 + .92 * dth ? 1. : 0.;
            #endif
          #else
            diffuseColor *= texture2D(map, vMapUv, -.8); leaf = smoothstep(-.02, .12, (diffuseColor.g - diffuseColor.r) / (diffuseColor.g + .001)); diffuseColor.rgb *= mix(vec3(1.), cA, leaf);
          #endif
          diffuseColor.rgb *= tn;
          #ifndef SEASON
            diffuseColor.rgb *= mix(vec3(1.), mix(vec3(1.10, 1.03, .78), vec3(.86, .98, 1.10), hh), leaf * .8);
          #endif
          diffuseColor.rgb *= mix(.62, 1., smoothstep(.02, .55, hy));`).replace('#include <alphatest_fragment>', `#ifdef SEASON
            if (diffuseColor.a < .1) discard;
          #else
            #include <alphatest_fragment>
          #endif`).replace('#include <normal_fragment_maps>', `#ifdef SEASON
            normal = normalize(tbn * seasonNormal(vNormalMapUv));
          #else
            #include <normal_fragment_maps>
          #endif`)
        .replace('#include <emissivemap_fragment>', ART.trees ? `{ float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 3.), thin = 1. - texture2D(map, vMapUv, 3.5).a; /* the blurred outline: thin at the edge of the crown, where most light comes through */
          totalEmissiveRadiance += diffuseColor.rgb * sunCol * back * (.30 + 1.1 * thin) * leaf;
          #if NUM_DIR_LIGHTS > 0
            diffuseColor.rgb *= mix(.70, 1.10, smoothstep(-.45, .65, dot(normal, directionalLights[0].direction))); // the side away from the sun sits in its own shade
          #endif
          }` : '{ float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 5.); totalEmissiveRadiance += diffuseColor.rgb * sunCol * back * .35 * leaf; }'); // light through leaves, not through trunks
    };
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; this.scene.add(me); stand.meshes.push(me); if (shade) this.sprites.push({ geo: g, map, cols: A.cols, rows: A.rows, stand: true, season: !!S });
    if (shade && this.course && this.q.shadow >= 2048) { // trees within 35 m of the ball also throw real shadows: in the shadow pass each card turns to face the sun. Further off, the painted shade does
      const d = me.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: S ? .3 : .5, side: THREE.DoubleSide }); me.castShadow = true;
      d.onBeforeCompile = s => { s.uniforms.leafK = this.uni.leafK; s.uniforms.auxT = { value: S?.aux || Season.blank() }; s.uniforms.bareT = { value: S?.bare || Season.blank() }; s.uniforms.sea = { value: S ? 1 : 0 }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D auxT, bareT; uniform float sea; varying float lev;').replace('#include <map_fragment>', '#include <map_fragment>\nif (sea > .5 && lev < .995) { vec3 lm = vec3(.299, .587, .114), t = texture2D(map, vMapUv).rgb; if ((t.r - dot(t, lm)) > 0. && (dot(texture2D(auxT, vMapUv).rgb, lm) - .25) * 2. > lev) diffuseColor.a = texture2D(bareT, vMapUv).a; }'); s.uniforms.grid = grid; s.uniforms.focus = this.uni.focus; s.uniforms.tree3 = this.uni.tree3; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iPos, iCell, iA, iB; uniform vec2 grid; uniform vec3 focus; uniform vec4 tree3; uniform float leafK; varying float lev;').replace('#include <uv_vertex>', '#include <uv_vertex>\n{ vec2 u = uv; if (iCell.z < 0.) u.x = 1. - u.x; u = mix(vec2(.004), vec2(.996), u); vMapUv = vec2((iCell.x + u.x) / grid.x, 1. - (iCell.y + 1. - u.y) / grid.y); }')
        .replace('#include <begin_vertex>', 'lev = max(clamp(leafK + iA.w * min(leafK, 1. - leafK) * .55, 0., 1.), iB.w); vec3 toC = cameraPosition - iPos.xyz; toC.y = 0.; toC = normalize(toC); vec3 transformed = iPos.xyz + (vec3(toC.z, 0., -toC.x) * position.x * iPos.w * abs(iCell.z) + vec3(0., position.y * iPos.w, 0.)) * step(length(iPos.xz - focus.xz), 35.) * step(tree3.w, length(iPos.xz - tree3.xy));'); }; // the models throw their own shadows
    }
  }
  /** things without a sprite that still throw a painted shadow: {x, z, h, w} */
  boxShade(list) { if (!list.length) return; const g = inst(geo(QUAD, [0, 1, 2, 0, 2, 3], THREE.InstancedBufferGeometry), { iPos: new Float32Array(list.flatMap(o => [o.x, 0, o.z, o.h])), iCell: new Float32Array(list.flatMap(o => [-1, 0, o.w / o.h, 0])) }, list.length); this.gone.push(g); this.sprites.push({ geo: g, map: this.t.trees, cols: 1, rows: 1 }); }
  trees() {
    const r = Flora.rng(21), list = [], SIZE = ATLAS.trees.size, add = (c, x, z, s) => list.push({ c, x, z, s: s * SIZE[c], f: r() < .5 ? 1 : -1, t: .82 + r() * .36 });
    const pick = () => { const a = r(); return a < .30 ? [2 + (r() * 3 | 0), .72 + r() * .5] : a < .80 ? [r() * 2 | 0, 1.9 + r() * 1.3] : a < .88 ? [5, .85 + r() * .35] : [6, 1.1 + r() * .8]; };
    const belt = (n, f, under = .8) => { for (let i = 0; i < n; i++) { const [x, z] = f(r(), r()); const [c, s] = pick(); add(c, x, z, s); if (r() < under) { const c2 = r() < .6 ? 7 : 6; add(c2, x + (r() - .5) * 5, z + (r() - .5) * 5, (c2 === 7 ? .75 : .9) + r() * .5); } } };
    const N = this.q.trees;
    for (const s of [-1, 1]) { belt(120 * N, (a, b) => [s * (76 + b * b * 34), -12 - a * 300]); belt(40 * N, (a, b) => [s * (25 + b * 45), 24 + a * 22]); belt(38 * N, (a, b) => [s * (62 + b * 34), -14 + a * 42]); for (let i = 0; i < 60 * N; i++) add(r() < .6 ? 7 : 6, s * (73 + r() * 5), -18 - r() * 285, .7 + r() * .6); }
    belt(190 * N, (a, b) => [-125 + a * 250, -306 - b * 28]); belt(50 * N, (a, b) => [-40 + a * 80, 26 + b * 20]); for (let i = 0; i < 90 * N; i++) add(r() < .6 ? 7 : 6, -118 + r() * 236, -303 + r() * 4, .8 + r() * .7);
    for (const [c, x, z, s] of [[0, -67, -70, 2.3], [1, 66, -52, 2.4], [2, -64, -120, 1], [3, 69, -112, .95], [0, -66, -200, 2.6], [4, 64, -232, 1], [5, -60, -36, 1.05], [5, 61, -84, 1.1], [5, -62, -158, 1.1], [5, 30, -190, .9], [5, 66, -140, 1], [7, 33, -142, .7], [7, 30, -172, .8], [6, 62, -176, .9]]) add(c, x, z, s);
    this.billboards('trees', list);
    // dark wall behind the belts so no horizon shows through the trunks
    const back = new THREE.MeshStandardMaterial({ color: 0x2a3a1c, roughness: 1 }); for (const [x, z, w, ry] of [[0, -334, 300, 0], [-114, -150, 380, Math.PI / 2], [114, -150, 380, -Math.PI / 2], [0, 47, 240, Math.PI]]) { const gq = new THREE.PlaneGeometry(w, 7, w * 1.6 | 0, 1), p = gq.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, 2.6 + Math.sin(p.getX(i) * .31) * .8 + Math.sin(p.getX(i) * .83 + 2) * .6 + r() * 1.5); const q = new THREE.Mesh(gq, back); q.position.set(x, 1, z); q.rotation.y = ry; this.scene.add(q); }
  }

  palms() {
    const R = this.site, spr = []; let mulch;
    const bark = new THREE.MeshStandardMaterial({ map: this.t.bark, normalMap: this.t.barkN, vertexColors: true, color: 0xffffff, roughness: .95 }); bark.color.setScalar(3.1);
    const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: THREE.DoubleSide }), U = this.uni;
    leaf.onBeforeCompile = s => { Object.assign(s.uniforms, { time: U.time, wind: U.wind, sunDir: U.sunDir, sunCol: U.sunCol }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time; uniform vec2 wind; varying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat rr = length(position.xz); vec3 ph = (modelMatrix * vec4(0.,0.,0.,1.)).xyz; float sw = sin(time * 1.3 + ph.x + rr * .6) * .5 + sin(time * 3.1 + position.x * 2. + ph.z) * .22 + .35; transformed += vec3(wind.x, -.25, wind.y) * sw * rr * rr * .012; wp = (modelMatrix * vec4(transformed, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wp; uniform vec3 sunDir, sunCol;').replace('#include <emissivemap_fragment>', '{ float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 3.) * .4 + .05; totalEmissiveRadiance += diffuseColor.rgb * sunCol * back * vec3(1.1, 1., .5); }'); };
    const kinds = [5, 17, 29].map((s, i) => Flora.palm(s, { h: 6.6 + i * 1.1 }));
    [[-11.5, -3.5, 0, 1], [-16.5, 1.5, 1, 1.05], [-13.2, 6.2, 2, .95], [-23, -6, 2, 1.1], [14.5, -2.5, 1, 1], [19.5, 3.5, 0, 1.1], [26, -7, 2, 1.05], [-7.5, 15.2, 1, .95], [7, 15.4, 2, 1], [15, 15.6, 0, 1.05], [-16, 15.5, 2, 1.1], [-31, -22, 1, 1.15], [34, -24, 0, 1.1]].forEach(([x, z, k, s], i) => {
      const g = new THREE.Group(); for (const p of ['trunk', 'leaf']) { const m = new THREE.Mesh(kinds[k][p], p === 'trunk' ? bark : leaf); m.castShadow = m.receiveShadow = true; g.add(m); } g.position.set(x, R.height(x, z) - .05, z); g.scale.setScalar(s); g.rotation.y = i * 1.9; this.scene.add(g); spr.push({ c: 5, x, z, s: 9.3 * s, f: 1, t: 1 });
      const ring = new THREE.Mesh(new THREE.CircleGeometry(.85, 28), mulch ??= new THREE.MeshStandardMaterial({ map: this.t.sand, color: 0x8a6a4c, roughness: 1 })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, R.height(x, z) + .03, z); ring.receiveShadow = true; this.scene.add(ring);
    });
    this.palmShade = spr; this.billboards('trees', spr); // real palms, so only the painted shadow uses the sprite
  }

  /* ---- still water: the range pond, and the ponds of an inland course (each {p: outline, y: surface}) */
  water() { const P = this.site.POND, w = new THREE.Mesh(new THREE.CircleGeometry(1.35, 64).rotateX(-Math.PI / 2), this.pondMat()); w.position.set(P.x, P.y, P.z); w.scale.set(P.rx, 1, P.rz); this.scene.add(w); }
  ponds() { const p = [], ix = []; for (const { p: o, y } of this.site.ponds || []) { const k = p.length / 3, c = o.map(q => v2(...q)); if (THREE.ShapeUtils.isClockWise(c)) c.reverse(); for (const q of c) p.push(q.x, y, q.y); for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(c, [])) ix.push(k + a, k + d, k + b); } if (p.length) this.scene.add(new THREE.Mesh(geo({ position: [p, 3], normal: [p.map((_, i) => +(i % 3 === 1)), 3] }, ix), this.pondMat())); }
  /** timber cart bridges {a, b, ya, yb, w} */
  bridges() {
    const wood = new THREE.MeshStandardMaterial({ map: this.t.planks, normalMap: this.t.planksN, roughness: .85 }); for (const { a, b, ya, yb, w } of this.site.bridges || []) {
      const g = new THREE.Group(), l = hyp(b[0] - a[0], yb - ya, b[1] - a[1]), box = (x, y, z, sx, sy, sz) => { const me = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), wood); me.position.set(x, y, z); me.castShadow = me.receiveShadow = true; g.add(me); }; box(0, -.12, 0, w, .24, l); for (const s of [-1, 1]) { box(s * (w / 2 - .06), .42, 0, .10, .08, l); box(s * (w / 2 - .06), .08, 0, .14, .14, l); const n = Math.max(2, Math.round(l / 1.8)); for (let i = 0; i <= n; i++) box(s * (w / 2 - .06), .2, (i / n - .5) * (l - .15), .10, .5, .10); }
      g.position.set((a[0] + b[0]) / 2, (ya + yb) / 2, (a[1] + b[1]) / 2); g.lookAt(b[0], yb, b[1]); this.scene.add(g);
    }
  }
  pondMat() {
    const m = new THREE.MeshPhysicalMaterial({ color: 0x1d2d2a, roughness: .06, metalness: 0, envMapIntensity: 1.5, transparent: true, opacity: .93 }), U = this.uni;
    m.onBeforeCompile = s => { s.uniforms.time = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = (modelMatrix * vec4(position, 1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wp; uniform float time;').replace('#include <normal_fragment_maps>', '{ vec2 p = wp.xz; vec2 n = vec2(0.); float f = 1.1, a = .011, th = .4; for (int i = 0; i < 7; i++) { vec2 d = vec2(cos(th), sin(th)); n += d * cos(dot(p, d) * f + time * (.7 + f * .35) + float(i) * 1.7 + sin(dot(p, d.yx) * f * .37 + float(i))) * a; f *= 1.63; a *= .86; th += 2.1; } n *= mix(1., .25, smoothstep(40., 160., distance(wp, cameraPosition))); normal = normalize((viewMatrix * vec4(normalize(vec3(n.x, 1., n.y)), 0.)).xyz); }').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 rd = reflect(normalize(wp - cameraPosition), inverseTransformDirection(normal, viewMatrix)); reflectedLight.indirectSpecular *= mix(vec3(.16, .22, .12), vec3(1.), smoothstep(.05, .34, rd.y)); }'); }; // low down it mirrors the trees on the far bank
    return m;
  }

  /* ---- the Pacific: a disc that follows the camera, sea level is y = 0 */
  ocean() {
    const s = this.site, U = this.uni, r = this.r, w = Math.floor(s.W / 2) + 1, h = Math.floor(s.D / 2) + 1, k = 2 / s.hres, near = shoreMap(i => s.H[((i / w | 0) * s.hw + (i % w)) * k] > .02, w, h, 2, 90); this.gone.push(near);
    if (!shared.seaGeo) { const p = [], ix = [], R = 78, A = 112; for (let i = 0; i < R; i++) for (let j = 0; j < A; j++) { const q = i ? 3 * Math.pow(1.128, i) : 0, a = j / A * 6.28318; p.push(Math.cos(a) * q, 0, Math.sin(a) * q); if (i) { const a0 = (i - 1) * A, b = i * A, n = (j + 1) % A; ix.push(a0 + j, a0 + n, b + j, a0 + n, b + n, b + j); } } shared.seaGeo = geo({ position: [p, 3] }, ix); shared.seaGeo.userData.keep = true; }
    if (!shared.waves) { // one tile of wind waves: slope xy, height, and squared slope, whose mipmaps tell how rough the water below a pixel is
      const o = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 }, q = Flora.rng(4), W = Array.from({ length: 48 }, (_, i) => { const f = 2 + Math.pow(i / 47, 1.5) * 30, a = (q() - .5) * 2.4; return v4(Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), q() * 6.28, 1 / Math.pow(f, .55)); });
      shared.waves = pass(r, 'waves', new THREE.WebGLRenderTarget(512, 512, o), 'varying vec2 uv0; uniform vec4 w[48]; void main(){ vec2 s = vec2(0.); float h = 0., e = 0.; for (int i = 0; i < 48; i++) { float a = dot(w[i].xy, uv0) * 6.2831853 + w[i].z, l = length(w[i].xy); s += w[i].xy / l * w[i].w * cos(a); h += w[i].w / l * sin(a); e += w[i].w * w[i].w * .5; } s /= sqrt(e); gl_FragColor = vec4(s, h, dot(s, s)); }', { w: { value: W } });
      shared.foam = pass(r, 'foam', new THREE.WebGLRenderTarget(512, 512, { ...o, type: THREE.UnsignedByteType }), `varying vec2 uv0; vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
        float lace(vec2 p, float n){ p *= n; vec2 c = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), o = h2(mod(c + g, n)); float d = length(g + o - f); if (d < a) { b = a; a = d; } else b = min(b, d); } return 1. - smoothstep(0., .30, b - a); }
        float blob(vec2 p, float n){ p *= n; vec2 c = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h2(mod(c, n)).x, h2(mod(c + vec2(1, 0), n)).x, f.x), mix(h2(mod(c + vec2(0, 1), n)).x, h2(mod(c + 1., n)).x, f.x), f.y); }
        void main(){ vec2 q = uv0 + (vec2(blob(uv0, 8.), blob(uv0 + .37, 8.)) - .5) * .07; float b = blob(uv0, 6.) * .5 + blob(uv0, 14.) * .3 + blob(uv0, 40.) * .2; gl_FragColor = vec4(max(lace(q, 9.) * .8, lace(q + .1, 22.) * .7), b, lace(uv0, 40.), 1.); }`, {});
    }
    const g = s.geo, O = shared.org ??= [Math.round(g.e), Math.round(g.n)], none = shared.noShore ??= shoreMap(() => false, 2, 2, 2, 90), u = { time: U.time, sunDir: U.sunDir, sunCol: U.sunCol, ext: U.ext, hMap: U.hMap, hx: U.hx, shade: U.shade, shadeK: U.shadeK, noiseT: U.noiseT, wind: U.wind, shoreN: { value: near }, shoreF: { value: none }, farBox: { value: v4(0, 0, 1, 1) }, place: { value: v4(g.e - O[0], g.n - O[1], Math.cos(g.rot), Math.sin(g.rot)) }, sky: { value: null }, waveT: { value: shared.waves.texture }, foamT: { value: shared.foam.texture }, fogC: { value: this.scene.fog.color }, fogD: { value: 0 } };
    const m = this.seaMat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, defines: this.q.msaa ? { FULL: 1 } : {},
      vertexShader: `uniform float time; varying vec3 wp; varying float swell; void main(){ wp = (modelMatrix * vec4(position, 1.)).xyz; float D = length(position.xz), k = smoothstep(420., 60., D); vec2 p = wp.xz;
          swell = (sin(dot(p, vec2(.10, .055)) + time * .95) * .6 + sin(dot(p, vec2(.034, .15)) + time * 1.15 + 1.7) * .4) * k; wp.y += swell * .14 + sin(time * .9) * .05; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.); }`,
      fragmentShader: `varying vec3 wp; varying float swell; uniform float time, shadeK, fogD; uniform vec3 sunDir, sunCol, fogC; uniform vec4 ext, farBox, place; uniform vec2 wind; uniform sampler2D shade, noiseT, shoreN, shoreF, waveT, foamT, sky; ${HEIGHT}
        vec3 skyL(vec3 n, float lod){ return textureLod(sky, vec2(atan(n.z, n.x) / 6.2831853 + .5, asin(clamp(n.y, -1., 1.)) / 3.14159265 + .5), lod).rgb; } float nz(vec2 p){ return texture2D(noiseT, p / 256.).r; } float lodN; float nl(vec2 p){ return textureLod(noiseT, p / 256., lodN).r; }
        void main(){ vec3 vd = cameraPosition - wp; float D = length(vd); vec3 v = vd / D; vec2 p = wp.xz, e = vec2(place.x + p.x * place.z - p.y * place.w, place.y - p.x * place.w - p.y * place.z), m = (p - ext.xy) * ext.zw; // e: metres east and north, so every hole shares one sea
          vec2 edge = min(m, 1. - m) / ext.zw; float inS = smoothstep(0., 12., min(edge.x, edge.y)), sF = texture2D(shoreF, vec2(e.x - farBox.x, farBox.y - e.y) * farBox.zw).r, s = mix(sF, texture2D(shoreN, clamp(m, 0., 1.)).r, inS); s = mix(s, max(s, sF), step(60., s)); float deep = inS > 0. ? wp.y - hAt(p) : s * .1;
          // three sizes of wave drifting in with the wind; slope spread below pixel size goes into the gloss
          vec2 we = e + (texture2D(noiseT, e / 43000.).rg - .5) * 60. + (texture2D(noiseT, e / 9000.).ba - .5) * 9.; // bent a little so the tile never lines up with itself
          vec4 a = texture2D(waveT, we / 14. + time * vec2(-.051, -.012)), b = texture2D(waveT, mat2(.83, .56, -.56, .83) * we / 73. + time * vec2(-.024, .008)), c = texture2D(waveT, mat2(.6, -.8, .8, .6) * we / 530. + time * vec2(-.006, -.004));
          float calm = mix(.45, 1., smoothstep(4., 60., s)) * mix(.7, 1.3, texture2D(noiseT, e / 60000.).g); b = mix(b, texture2D(waveT, mat2(.31, -.95, .95, .31) * we / 127. + time * vec2(-.013, .006)), smoothstep(.25, .75, texture2D(noiseT, e / 2600.).r * .7 + texture2D(noiseT, e / 900.).g * .3)); float fp = length(fwidth(we)), fa = smoothstep(1.1, .22, fp) * smoothstep(420., 90., D), fb = smoothstep(7., 1.4, fp) * smoothstep(2600., 500., D);
          float cats = mix(.5, 1.4, smoothstep(.2, .8, texture2D(noiseT, e / 1800. + time * .0004).b * .6 + texture2D(noiseT, e / 620.).a * .4)); // cat's paws: rougher and calmer patches, so the tiles never line up into a weave // tiles that would show as a weave from afar hand over to gloss
          vec3 K = vec3(.105, .088, .060) * calm * vec3(cats, mix(1., cats, .8), 1.); a.xy *= fa; b.xy *= mix(.45, 1., fb); vec2 sl = a.xy * K.x + b.xy * K.y + c.xy * K.z; float var = max(a.a - dot(a.xy, a.xy), 0.) * K.x * K.x + max(b.a - dot(b.xy, b.xy), 0.) * K.y * K.y + max(c.a - dot(c.xy, c.xy), 0.) * K.z * K.z, sg = sqrt(var);
          vec3 n = normalize(vec3(-sl.x, 1., -sl.y)); float nv = max(dot(n, v), .012), sh = mix(1., mix(1. - .9 * shadeK, 1., texture2D(shade, m).r), inS);
          float F = .02 + .98 * pow(1. - nv, 5. * exp(-2.69 * sg)) / (1. + 22.7 * pow(sg, 1.5)); vec3 rd = reflect(-v, n); rd.y = abs(rd.y) + sg * .55; vec3 refl = min(skyL(normalize(rd), 1.5 + sg * 9.), vec3(2.4)) * .92;
          // body of the water
          vec3 amb = skyL(vec3(0., 1., 0.), 7.), lit = sunCol * max(sunDir.y, 0.) * .32 * sh + amb * .75; float dp = deep + s * .045 + swell * .3; vec3 body = mix(vec3(.06, .31, .29), vec3(.008, .07, .112), 1. - exp(-dp * .42)); body = mix(body, vec3(.003, .026, .062), 1. - exp(-s * .011));
          #ifdef FULL
            float kelp = smoothstep(.50, .62, nz(e / 21.) * .6 + nz(e / 7. + 31.) * .4) * smoothstep(14., 45., s) * smoothstep(330., 160., s); body = mix(body, vec3(.022, .030, .014), kelp * .6);
          #endif
          body *= lit * (1. + swell * .22); body += vec3(.01, .06, .05) * sunCol * sh * pow(max(dot(-v, sunDir), 0.), 3.) * max(sl.x + .1, 0.);
          // sun glitter from the spread of wave slopes
          vec3 hv = normalize(sunDir + v); vec2 zs = -hv.xz / hv.y - sl * vec2(1.); float s2 = var + .0011, P = exp(-dot(zs, zs) / (2. * s2)) / (6.2832 * s2), hy = hv.y * hv.y; vec3 spec = sunCol * sh * P * (.02 + .98 * pow(1. - max(dot(hv, v), 0.), 5.)) / (4. * max(nv, .06) * hy * hy) * .32;
          vec3 col = body * (1. - F) + refl * F + min(spec, vec3(9.));
          // surf: rollers break over the last 45 m, wash runs up the sand and round the rocks. Skipped further out, which is most of the sea
          vec2 gx = dFdx(p), gy = dFdy(p); float foam = 0.; lodN = max(0., log2(D * .0004)); if (s < 58.) {
            float j = (nl(p / 47.) - .5) * 18. + (nl(p / 11.) - .5) * 11. + (nl(p / 3.1) - .5) * 2.6 + (nl(p / .9) - .5) * .8 * smoothstep(120., 30., D), sj = s + j, ph = sj / 12.5 + time / 6.8, id = floor(ph), fr = ph - id, seg = smoothstep(.44, .64, nl(p / 31. + id * 7.3) * .7 + nl(p / 8. + id * 3.1) * .3), seg2 = smoothstep(.38, .60, nl(p / 31. + id * 7.3 + 7.3) * .7 + nl(p / 8. + id * 3.1 + 3.1) * .3), zone = smoothstep(44., 10., sj), wd = .015 + .30 * nl(p / 4. + id * 5.) * nl(p / 17. + id), roll = (smoothstep(0., .02, fr) * smoothstep(wd + .07, wd, fr) * 1.15 + smoothstep(.02, .10, fr) * exp(-fr * 3.1) * .66) * zone * seg, wash = smoothstep(8., .3, s + j * .6) * (.80 + .25 * sin(time * .9 + nl(p / 12.) * 12.)), drift = smoothstep(40., 4., s) * smoothstep(.46, .70, nl(p / 13. + time * .02) * .6 + nl(p / 4.1) * .4) * .55;
            vec4 f1 = textureGrad(foamT, p / 5.3 + time * vec2(.006, .004), gx / 5.3, gy / 5.3), f2 = textureGrad(foamT, mat2(.8, .6, -.6, .8) * p / 2.1 - time * .01, gx / 2.1, gy / 2.1); float cov = clamp(max(roll, drift) + wash, 0., 1.4), tx = mix(.5, f1.r * .20 + f1.g * .38 + f2.r * .28 + f2.g * .26, smoothstep(160., 40., D) * .8 + .2); foam = clamp((cov - (1. - tx) * .95) * 2.2, 0., 1.) * smoothstep(0., .15, cov); foam *= .74 + .26 * f2.g; col *= 1. - .30 * zone * seg2 * smoothstep(.86, .99, fr) * smoothstep(1., .0, foam); // the dark face ahead of each roller
          }
          #ifdef FULL
            vec2 wq = e / 5.5 + time * vec2(-.22, -.05); float cap = smoothstep(.80, .90, nz(wq) * .7 + nz(e / 31. - time * .05) * .42) * smoothstep(30., 80., s) * smoothstep(.2, 1.2, length(wind)); foam = max(foam, cap * .55 * texture2D(foamT, p / 5.3).g);
          #endif
          col = mix(col, vec3(.80, .83, .84) * (sunCol * (.30 * max(sunDir.y, .0) + .05) * sh + amb * .85), foam * .93);
          float x = fogD * D; col = mix(col, fogC, 1. - exp(-min(x * x, x * (.28 + 8. * smoothstep(.0009, .003, fogD))))); float al = mix(smoothstep(0., 2., sF), smoothstep(.0, .28, deep), step(.001, inS)); if (al < .004) discard; gl_FragColor = vec4(col, max(al, foam * smoothstep(0., .04, deep))); }` });
    const me = this.sea = new THREE.Mesh(shared.seaGeo, m); me.frustumCulled = false; this.scene.add(me);
  }

  /* ---- land beyond the hole: real terrain round the bay, and the mountains in the haze. One mesh in east/north metres, turned to suit each hole */
  farLand() {
    const id = this.site.id.replace(/-\d+$/, ''), s = this.site, g = s.geo; this.waits.push((async () => {
      const F = await (shared.far[id] ??= Course.far(id).then(d => d && this.buildFar(d))); if (this.dead) return; if (!F) return this.woods();
      const grp = new THREE.Group(), c = Math.cos(g.rot), sn = Math.sin(g.rot), e = g.e - shared.org[0], n = g.n - shared.org[1], M = new THREE.Matrix4().set(c, 0, sn, -(e * c - n * sn), 0, 1, 0, 0, -sn, 0, c, e * sn + n * c, 0, 0, 0, 1); // x east, z south
      for (const o of F.parts) { const me = new THREE.Mesh(o.geo, this.farMat(F, o)); grp.add(me); } grp.matrixAutoUpdate = false; grp.matrix.copy(M); this.scene.add(grp);
      const p = V(), r = Flora.rng(6), list = [], far = (this.q.trees > .6 ? 900 : 500), X1 = s.X0 + s.W, Z1 = s.Z0 + s.D, pied = s.region === 'piedmont'; for (const [x, y, z, h] of F.woods) { p.set(x, y, z).applyMatrix4(M); const d = hyp(Math.max(s.X0 - p.x, p.x - X1, 0), Math.max(s.Z0 - p.z, p.z - Z1, 0)), q = r(), w = r(); if (d < 4 || d > far || q > this.q.trees) continue; const c = pied ? 4 + (w * 4 | 0) : w < .35 ? 0 : w < .6 ? 1 : 2; list.push({ c, x: p.x, y: p.y, z: p.z, s: h * (pied ? 1.3 : 1) / FIT[c][0], f: q * 8 % 1 < .5 ? 1 : -1, t: .8 + w * .35 }); } this.billboards('coast', list, false); this.seaMat.uniforms.shoreF.value = F.shore; this.seaMat.uniforms.farBox.value.copy(F.box);
    })().catch(e => console.warn('no surroundings', e)));
  }
  /** inland there is nothing to see past the trees: the ground runs on from the hole's edge under a belt of woodland */
  woods() {
    const s = this.site, H = s.height, X1 = s.X0 + s.W, Z1 = s.Z0 + s.D, P = [], N = [], C = [], I = [], r = Flora.rng(13), at = (x, z) => H(Math.max(s.X0, Math.min(X1, x)), Math.max(s.Z0, Math.min(Z1, z))), rim = []; for (let x = s.X0; x < X1; x += 8) rim.push([x, s.Z0, 0, -1]); for (let z = s.Z0; z < Z1; z += 8) rim.push([X1, z, 1, 0]); for (let x = X1; x > s.X0; x -= 8) rim.push([x, Z1, 0, 1]); for (let z = Z1; z > s.Z0; z -= 8) rim.push([s.X0, z, -1, 0]);
    const cx = s.X0 + s.W / 2, cz = s.Z0 + s.D / 2, mean = rim.reduce((a, [x, z]) => a + H(x, z), 0) / rim.length, out = [0, 30, 120, 500, 4000], n = rim.length; for (const d of out) for (const [x, z] of rim) { const l = hyp(x - cx, z - cz), k = 1 + d / l, h = H(x, z); P.push(cx + (x - cx) * k, h + (mean - h) * S01(10, 400, d) - (d ? 0 : .3), cz + (z - cz) * k); N.push(0, 1, 0); C.push(...(d < 60 ? [.055, .085, .028] : [.030, .050, .018])); }
    for (let j = 0; j < out.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; I.push(a, b, a + n, b, b + n, a + n); } const g = geo({ position: [P, 3], normal: [N, 3], color: [C, 3] }, I), me = new THREE.Mesh(g, this.dye(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), 'floor')); me.receiveShadow = true; this.scene.add(me);
    const wall = (d, top) => { const p = [], c = [], ix = []; for (let i = 0; i <= n * 4; i++) { const u = i / 4, k = Math.floor(u) % n, f = u % 1, a = rim[k], b = rim[(k + 1) % n], x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f, l = hyp(x - cx, z - cz), q = 1 + d / l, h = at(x, z), g = h + (mean - h) * S01(10, 400, d), t = top * (.8 + .22 * Math.sin(u * .9) * Math.sin(u * .37 + 1) + r() * .16); p.push(cx + (x - cx) * q, g - 2, cz + (z - cz) * q, cx + (x - cx) * q, g + t, cz + (z - cz) * q); c.push(.012, .018, .008, .034, .056, .020); if (i) { const o = i * 2; ix.push(o - 2, o, o - 1, o, o + 1, o - 1); } } const me = new THREE.Mesh(geo({ position: [p, 3], normal: [p.map((_, i) => +(i % 3 === 1)), 3], color: [c, 3] }, ix), this.dye(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), 'woods')); this.scene.add(me); }; wall(120, 16); wall(420, 24); wall(1300, 42); // solid tree lines behind the sprites
    const list = [], per = 2 * (s.W + s.D), add = (d0, d1, gap) => { for (let i = 0; i < per / gap * this.q.trees; i++) { const [x, z] = rim[r() * n | 0], d = d0 + r() * (d1 - d0), l = hyp(x - cx, z - cz), px = cx + (x - cx) * (1 + d / l) + (r() - .5) * 9, pz = cz + (z - cz) * (1 + d / l) + (r() - .5) * 9, w = r(), c = w < .34 ? 4 : w < .66 ? 5 : 6 + (r() * 2 | 0); if (px > s.X0 && px < X1 && pz > s.Z0 && pz < Z1) continue; list.push({ c, x: px, z: pz, y: at(px, pz) + (mean - at(px, pz)) * S01(10, 400, d), s: (c > 5 ? 19 + r() * 9 : 13 + r() * 8) / FIT[c][0], f: r() < .5 ? 1 : -1, t: .72 + r() * .36 }); } }; add(2, 14, 3.2); add(14, 45, 2.6); add(45, 110, 3); this.billboards('coast', list, false);
  }
  farMat(F, o) {
    const m = this.dye(new THREE.MeshStandardMaterial({ roughness: .95, envMapIntensity: .7, vertexColors: true }), 'hills'), hole = { value: o.outer || this.uni.ext.value }, g = this.site.geo, place = { value: o.outer ? v4(0, 0, 1, 0) : v4(g.e - shared.org[0], g.n - shared.org[1], Math.cos(g.rot), Math.sin(g.rot)) };
    m.onBeforeCompile = s => { s.uniforms.hole = hole; s.uniforms.place = place; s.uniforms.noiseT = this.uni.noiseT; // sink below whatever more detailed land lies inside `hole`
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 hole, place; varying vec2 q; varying float inn;').replace('#include <begin_vertex>', `#include <begin_vertex>
        q = position.xz; vec2 d = vec2(position.x - place.x, -position.z - place.y), l = vec2(d.x * place.z - d.y * place.w, -d.x * place.w - d.y * place.z), m = (l - hole.xy) * hole.zw, e = min(m, 1. - m) / abs(hole.zw); inn = min(e.x, e.y); transformed.y -= smoothstep(-2., 14., inn) * 5.;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 q; varying float inn; uniform sampler2D noiseT;').replace('#include <color_fragment>', '#include <color_fragment>\nif (inn > 16.) discard; diffuseColor.rgb *= .72 + .56 * (texture2D(noiseT, q / 2200.).r * .6 + texture2D(noiseT, q / 500.).g * .4);'); };
    return m;
  }
  buildFar(data) {
    const parts = [], L = data.levels.map(l => ({ ...l, e0: l.e0 - shared.org[0], n0: l.n0 - shared.org[1] })); // metres from the first hole: full map coordinates are too big for the graphics card
    L.forEach((f, li) => {
      const { w, h, res, H, rgb } = f, C = 60, land = k => H[k] > .02; let outer = null; if (li) { const p = L[li - 1]; outer = v4(p.e0, -p.n0, 1 / (p.w * p.res), 1 / (p.h * p.res)); }
      for (let cy = 0; cy < h - 1; cy += C) for (let cx = 0; cx < w - 1; cx += C) {
        const nx = Math.min(C, w - 1 - cx), ny = Math.min(C, h - 1 - cy), P = [], N = [], Q = [], I = []; let any = false;
        for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
          const x = cx + i, y = cy + j, k = y * w + x, dx = (H[k + (x < w - 1 ? 1 : 0)] - H[k - (x ? 1 : 0)]) / (2 * res), dy = (H[k + (y < h - 1 ? w : 0)] - H[k - (y ? w : 0)]) / (2 * res), l = 1 / hyp(dx, dy, 1), z = H[k]; P.push(f.e0 + (x + .5) * res, z > 0 ? z : Math.min(z, -1.5), -f.n0 + (y + .5) * res); N.push(-dx * l, l, -dy * l);
          if (rgb) { const c = [0, 1, 2].map(q => Math.pow(rgb[k * 3 + q] / 255, 2.2)), m = c[0] * .3 + c[1] * .6 + c[2] * .1; Q.push((m + (c[0] - m) * 1.5) * .84, (m + (c[1] - m) * 1.5) * .72, (m + (c[2] - m) * 1.5) * .50); } // the aerial picture is hazy blue else Q.push(.06, .07, .035);
          if (li && !rgb) { const n = S01(.35, .7, .5 + .25 * Math.sin(x * .7 + y * 1.3) * Math.sin(x * .31 - y * .47) + dy * .9), o = Q.length; Q[o - 3] = .035 + .085 * n; Q[o - 2] = .055 + .045 * n; Q[o - 1] = .022 + .020 * n; } // no survey colour that far out: pine woods, dry grass on the sunny slopes
          if (i < nx && j < ny && (land(k) || land(k + 1) || land(k + w) || land(k + w + 1))) { any = true; const o = j * (nx + 1) + i; I.push(o, o + nx + 1, o + 1, o + 1, o + nx + 1, o + nx + 2); }
        }
        if (any) { const g = geo({ position: [P, 3], normal: [N, 3], color: [Q, 3] }, I); g.userData.keep = true; parts.push({ geo: g, outer }); }
      }
    });
    // woods of the Del Monte Forest: wherever the aerial picture is dark or green. [east, height, south, size]
    const f = L[0], r = Flora.rng(17), woods = []; if (f.rgb) for (let y = 1; y < f.h - 1; y++) for (let x = 1; x < f.w - 1; x++) { const k = y * f.w + x, [R, G, B] = f.rgb.subarray(k * 3, k * 3 + 3), l = (R + G + B) / 3, p = S01(125, 78, l) * .55 + S01(0, 10, G - R) * .35 - (f.H[k] < 4 ? 1 : 0); for (let q = 0; q < 2; q++) if (r() < p * .62) { const a = r() - .5, b = r() - .5; woods.push([f.e0 + (x + .5 + a) * f.res, f.H[k] + (a * (f.H[k + 1] - f.H[k - 1]) + b * (f.H[k + f.w] - f.H[k - f.w])) * .5, -f.n0 + (y + .5 + b) * f.res, 8 + r() * 10]); } }
    return { parts, woods, shore: shoreMap(i => f.H[i] > .02, f.w, f.h, f.res, 2000), box: v4(f.e0, f.n0, 1 / (f.w * f.res), 1 / (f.h * f.res)) };
  }

  courseTrees() {
    const r = Flora.rng(5), pied = this.site.region === 'piedmont', pick = [(h, w) => w / h > 1.15 ? 0 : 1, () => pied ? 6 + (r() * 2 | 0) : 2, () => 3, (h, w) => w / h > .85 ? 4 : 5];
    const list = this.site.trees.map(([x, z, h, k, cr]) => { const c = pick[k](h, cr * 2 || h), [fh, fw] = FIT[c], s = h / fh, wide = cr ? Math.max(.75, Math.min(1.35, cr * 2 / (s * fw))) : 1; return { c, x, z, s, f: (r() < .5 ? 1 : -1) * wide, t: (k === 0 ? 1.05 : .9) + r() * .3 }; }); this.billboards('coast', list); // f: mirrored or not, times a stretch to the surveyed crown width
    this.modelList = list; this.modelTrees();
  }
  modelTrees() {
    const list = this.modelList; if (!list) return;
    if (this.t3) { for (const { leaf, trunk } of Object.values(this.t3.mesh)) for (const o of [leaf, trunk]) { o.removeFromParent(); o.dispose(); o.material.dispose(); } this.t3 = null; }
    this.uni.tree3.value.set(0,0,-2,-1);
    const n3 = !Season.sheet(this.season) && ART.trees ? ART.tree3 ?? ({ 4096: 18, 2048: 8 }[this.q.shadow] || 0) : 0; if (n3 && window.Trees) this.trees3d(list, n3, ART.lod ?? (this.q.shadow >= 4096 ? 5 : 12));
  }
  /** real trees round the camera: the models the sprites were baked from (js/trees3d.js), thinned lod times. The n nearest within 66 m are drawn; sprites take over through a dither */
  trees3d(list, n, lod) {
    const NAMES = ['cypA', 'cypB', 'mpine', 'scrub', 'oak', 'maple', 'lobA', 'lobB'], G = shared.tree3 ??= {}, dither = 'fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))))';
    const mat = leaf => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: leaf ? THREE.DoubleSide : THREE.FrontSide, roughness: leaf ? .78 : .95, envMapIntensity: .9 });
      m.onBeforeCompile = s => { this.bind(s, 'time sunDir sunCol tree3');
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time; uniform vec4 tree3; varying float f3; varying vec3 wp;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 ic = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.); f3 = 1. - smoothstep(tree3.z, tree3.w, length(ic.xz - tree3.xy)); transformed.xz += sin(time * vec2(1.1, .9) + ic.xz + position.y * .35) * .010 * position.y; wp = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float f3; varying vec3 wp; uniform vec3 sunDir, sunCol;')
          .replace('#include <color_fragment>', `#include <color_fragment>\nif (f3 < .999 && f3 <= ${dither}) discard; diffuseColor.rgb *= ${leaf ? (ART.leafGain ?? 1.24).toFixed(2) : '.8'};`);
        if (leaf) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;') // leaves keep the crown's rounded normal on both faces
          .replace('#include <emissivemap_fragment>', '{ float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 3.); totalEmissiveRadiance += diffuseColor.rgb * sunCol * (back * .40 + .04); }'); }; // light through the leaves
      return m; }, leafM = mat(true), barkM = mat(false);
    const trees = list.map(t => { const j = .9 + .2 * ((Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453 % 1 + 1) % 1), [fh] = FIT[t.c]; return { c: t.c, x: t.x, z: t.z, y: (t.y ?? this.site.height(t.x, t.z)) - .05, h: t.s * j * fh, wide: Math.abs(t.f) / j, rot: (t.x * 7.31 + t.z * 3.17) % 6.2832, tone: t.t, d: 0 }; }), mesh = {};
    for (const c of new Set(trees.map(t => t.c))) { const g = G[c + '/' + lod] ??= (() => { window.TREE_LOD = lod; const g = Trees[NAMES[c]](); window.TREE_LOD = 1; g.leaf.computeBoundingBox(); g.h = g.leaf.boundingBox.max.y; g.leaf.userData.keep = g.trunk.userData.keep = true; return g; })();
      const a = new THREE.InstancedMesh(g.leaf, leafM, n), b = new THREE.InstancedMesh(g.trunk, barkM, n); for (const o of [a, b]) { o.count = 0; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; this.scene.add(o); } a.setColorAt(0, new THREE.Color(1, 1, 1)); mesh[c] = { leaf: a, trunk: b, h: g.h }; }
    this.t3 = { trees, mesh, n, px: 1e9, pz: 1e9 };
  }
  near3(cam) {
    const T = this.t3, p = cam.position, U = this.uni.tree3.value; U.x = p.x; U.y = p.z; if (hyp(p.x - T.px, p.z - T.pz) < 3) return; T.px = p.x; T.pz = p.z;
    for (const o of T.trees) o.d = hyp(o.x - p.x, o.z - p.z); const near = T.trees.filter(o => o.d < 75).sort((a, b) => a.d - b.d), r1 = Math.min(66, (near[T.n]?.d ?? 1e9) - 5); U.z = r1 - 9; U.w = r1;
    const M = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), col = new THREE.Color(), up = V(0, 1, 0); for (const c in T.mesh) T.mesh[c].leaf.count = 0;
    for (const o of near.slice(0, T.n)) { if (o.d > r1 + 4) break; const m = T.mesh[o.c], i = m.leaf.count++, s = o.h / m.h, hh = (Math.sin(o.x * 12.9898 + o.z * 78.233) * 43758.5453 % 1 + 1) % 1; M.compose(V(o.x, o.y, o.z), Q4.setFromAxisAngle(up, o.rot), V(s * o.wide, s, s * o.wide)); m.leaf.setMatrixAt(i, M); m.trunk.setMatrixAt(i, M); m.leaf.setColorAt(i, col.setRGB(o.tone * (1.04 - .16 * hh), o.tone * (1.03 - .05 * hh), o.tone * (.78 + .30 * hh))); }
    for (const c in T.mesh) { const m = T.mesh[c]; m.trunk.count = m.leaf.count; m.leaf.instanceMatrix.needsUpdate = m.trunk.instanceMatrix.needsUpdate = true; if (m.leaf.instanceColor) m.leaf.instanceColor.needsUpdate = true; }
  }

  /* ---- houses: walls round the footprint, windows drawn by the shader, hipped roof */
  buildings() {
    const B = this.site.buildings; if (!B.length) return; const P = [], N = [], C = [], T = [], I = [], r = Flora.rng(12), hex = c => new THREE.Color(c).toArray(), WALL = [0xd9cdb6, 0xc9bda6, 0xe6e0d2, 0x9c8468, 0xb9ad9a, 0x8a7a66].map(hex), ROOF = [0x5b5650, 0x6d6257, 0x8a5a42, 0x4e4a47, 0x7a6f62].map(hex), sh = [];
    const face = (ps, n, c, ts) => { const o = P.length / 3, flip = ps[1].clone().sub(ps[0]).cross(ps[2].clone().sub(ps[0])).dot(n) < 0; ps.forEach((p, i) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); C.push(...c); T.push(...ts[i]); }); for (let i = 2; i < ps.length; i++) flip ? I.push(o, o + i, o + i - 1) : I.push(o, o + i - 1, o + i); }; // front faces outwards, or the double-sided material turns the normal round and the face goes black
    const sound = (q, p, area) => { const a = THREE.ShapeUtils.area(q); if (!(a > area * .04)) return false; for (let i = 0; i < q.length; i++) { const j = (i + 1) % q.length; if ((q[j].x - q[i].x) * (p[j].x - p[i].x) + (q[j].y - q[i].y) * (p[j].y - p[i].y) <= 0) return false; } return true; }; // an inset outline that hasn't turned inside out
    for (const b of B) {
      let p = b.p.map(([x, z]) => v2(x, z)); if (THREE.ShapeUtils.isClockWise(p)) p.reverse(); const n = p.length, area = Math.abs(THREE.ShapeUtils.area(p)); let per = 0, lo = 1e9, cx = 0, cz = 0; p.forEach((q, i) => { per += q.distanceTo(p[(i + 1) % n]); lo = Math.min(lo, this.site.height(q.x, q.y)); cx += q.x / n; cz += q.y / n; });
      const off = d => p.map((q, i) => { const a = q.clone().sub(p[(i + n - 1) % n]).normalize(), c = p[(i + 1) % n].clone().sub(q).normalize(), m = v2(-a.y - c.y, a.x + c.x), k = Math.max(.45, 1 + a.dot(c)); return q.clone().addScaledVector(m, d / k); }); // inwards for positive d
      let inset = Math.min(4.5, area / per * .92), ridge = off(inset); while (inset > .2 && !sound(ridge, p, area)) ridge = off(inset *= .5); if (!sound(ridge, p, area)) { inset = 0; ridge = p; } // L and U shaped houses: a lower ridge, or a flat top
      const rise = Math.max(.25, inset * .46), top = lo + Math.max(2.6, b.h - rise), wc = WALL[r() * WALL.length | 0], rc = ROOF[r() * ROOF.length | 0], eave = off(-.55), at = (q, y) => V(q.x, y, q.y); let u = 0;
      for (let i = 0; i < n; i++) { const a = p[i], c = p[(i + 1) % n], l = a.distanceTo(c); if (l < .05) continue; const nn = V(c.y - a.y, 0, a.x - c.x).normalize(), k = Math.round(l / 3.4) * 3.4 / l || 0, y0 = lo - 1.5; face([at(a, y0), at(a, top), at(c, top), at(c, y0)], nn, wc, [[0, -1.5], [0, top - lo], [l * k, top - lo], [l * k, -1.5]]); // whole windows per wall
        const e0 = at(eave[i], top - .18), e1 = at(eave[(i + 1) % n], top - .18), r0 = at(ridge[i], top + rise), r1 = at(ridge[(i + 1) % n], top + rise), rn = r0.clone().sub(e0).cross(e1.clone().sub(e0)).normalize(); if (rn.y < 0) rn.negate(); face([e0, r0, r1, e1], rn, rc, [[0, -9], [0, -9], [0, -9], [0, -9]]); face([at(a, top - .02), e0, e1, at(c, top - .02)], V(0, -1, 0), wc.map(v => v * .7), [[0, -9], [0, -9], [0, -9], [0, -9]]); }
      const o = P.length / 3; ridge.forEach(q => { P.push(q.x, top + rise, q.y); N.push(0, 1, 0); C.push(...rc); T.push(0, -9); }); for (const t of THREE.ShapeUtils.triangulateShape(ridge, [])) { const [a, b, c] = t.map(k => ridge[k]); (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) < 0 ? I.push(o + t[0], o + t[2], o + t[1]) : I.push(o + t[0], o + t[1], o + t[2]); }
      sh.push({ x: cx, z: cz, h: top + rise - lo, w: Math.sqrt(area) * 1.1 });
    }
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 wall; varying vec2 wv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwv = wall;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 wv; float glass;').replace('#include <color_fragment>', `#include <color_fragment>
        vec2 c = vec2(fract(wv.x / 3.4) * 3.4, mod(wv.y, 2.9)), a = fwidth(wv) + .01; float on = step(0., wv.y), id = fract(sin(dot(floor(vec2(wv.x / 3.4, wv.y / 2.9)), vec2(12.99, 78.2))) * 43758.5); vec2 hf = vec2(id > .7 ? 1.25 : .62, .68), q = abs(c - vec2(1.7, 1.55)); float fr = on * step(id, .86) * (1. - smoothstep(hf.x + .1 - a.x, hf.x + .1 + a.x, q.x)) * (1. - smoothstep(hf.y + .1 - a.y, hf.y + .1 + a.y, q.y)); glass = fr * (1. - smoothstep(hf.x - a.x, hf.x + a.x, q.x)) * (1. - smoothstep(hf.y - a.y, hf.y + a.y, q.y)) * smoothstep(.0, .05 + a.x, q.x); diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(.72), fr), vec3(.02, .027, .03), glass);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .12, glass);'); };
    const g = geo({ position: [P, 3], normal: [N, 3], color: [C, 3], wall: [T, 2] }, I), me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; this.scene.add(me); this.boxShade(sh);
  }

  /* ---- tee markers, flag and cup */
  courseMarks() {
    const s = this.site, h = s.hole, g = new THREE.SphereGeometry(.065, 24, 16), [a, b] = h.line, l = hyp(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    for (const k in h.tees) { const [x, z] = h.tees[k], m = new THREE.MeshPhysicalMaterial({ color: TEE[k], roughness: .35, clearcoat: .7 }); for (const q of [-2.9, 2.9]) { const px = x + d[0] * .35 - d[1] * q, pz = z + d[1] * .35 + d[0] * q, me = new THREE.Mesh(g, m); me.position.set(px, s.height(px, pz) + .058, pz); me.castShadow = true; this.scene.add(me); } }
    const G = h.green, onGreen = (x, z) => { const t = s.type(x, z); return t === 'green'; }; this.addPin(0xe0231c, s.pin(0), a => { let q = 1; while (q < 45 && onGreen(G.cx + Math.cos(a) * q, G.cz + Math.sin(a) * q)) q += .25; return q + .3; }, G);
  }

  /* ---- flags, cups and the glowing ring round a green; outline(angle) is the green's radius that way */
  addPin(color, pos, outline, G) {
    const U = this.uni, H = this.site.height, i = this.pins.length, g = new THREE.Group(), stick = new THREE.Group(), pole = new THREE.Mesh(shared.poleGeo ??= new THREE.CylinderGeometry(.011, .013, 2.15, 10), new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: .5 })); pole.position.y = 1.07; pole.castShadow = true; pole.geometry.userData.keep = true;
    const fg = new THREE.PlaneGeometry(.62, .42, 14, 6); fg.translate(.31, 0, 0); const fm = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: .75 }); fm.onBeforeCompile = s => { s.uniforms.time = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sin(position.x * 9. - time * 8.) * .07 * position.x / .62; transformed.y += sin(position.x * 6. - time * 6.) * .03 * position.x - position.x * .10;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(-(cos(position.x * 9. - time * 8.) * .63 * position.x + sin(position.x * 9. - time * 8.) * .07) / .62, 0., 1.));'); /* the folds catch the light */ };
    const flag = new THREE.Mesh(fg, fm); flag.position.y = 1.92; flag.castShadow = true; const cap = new THREE.Mesh(shared.capGeo ??= new THREE.CylinderGeometry(.015, .015, .045, 10), shared.capMat ??= new THREE.MeshStandardMaterial({ color: 0xcfa640, metalness: .85, roughness: .3 })); cap.geometry.userData.keep = true; cap.position.y = 2.16; stick.add(pole, flag, cap);
    // the cup is a decal that looks down into a 108 mm hole: painted rim, white liner, dark bottom. It swells a little with distance so a putter can always find it
    const cup = new THREE.Mesh(shared.cupGeo ??= new THREE.PlaneGeometry(.15, .15).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, uniforms: { sunCol: U.sunCol, sunDir: U.sunDir },
      vertexShader: 'varying vec3 p, v; varying float k; void main(){ vec3 c = (modelMatrix * vec4(0., 0., 0., 1.)).xyz, t = cameraPosition - c; k = clamp(.8 + length(t) * .08, 1., 2.2); p = position * k; vec4 w = modelMatrix * vec4(p, 1.); v = transpose(mat3(modelMatrix)) * (cameraPosition - w.xyz); w.xyz += normalize(t) * .012; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 p, v; varying float k; uniform vec3 sunCol, sunDir; void main(){ float R = .054 * k, r = length(p.xz), a = fwidth(r); vec3 d = -normalize(v); float b = dot(p.xz, d.xz), A = max(dot(d.xz, d.xz), 1e-5), t = (-b + sqrt(max(b * b - A * (r * r - R * R), 0.))) / A, dep = -d.y * t / k; // where the line of sight meets the wall of the hole
        vec3 L = sunCol * .22 * max(sunDir.y, .15) + .20; vec3 c = mix(vec3(.16, .15, .14), vec3(.004), smoothstep(.004, .045, dep)); c = mix(c, vec3(1.05), smoothstep(R - a, R, r)); float al = 1. - smoothstep(R * 1.14, R * 1.14 + a, r); if (al < .01) discard; gl_FragColor = vec4(c * L, al); }` })); cup.geometry.userData.keep = true; cup.renderOrder = 2;
    g.add(stick, cup); this.scene.add(g); const pts = []; for (let k = 0; k <= 96; k++) { const a = k / 96 * 6.2832, r = outline(a), x = G.cx + Math.cos(a) * r, z = G.cz + Math.sin(a) * r; pts.push(V(x, H(x, z) + .05, z)); }
    const ring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, .055, 6, true), new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0, toneMapped: false })); ring.visible = false; this.scene.add(ring); this.pins.push({ g, flag, stick, cup, ring }); this.setPin(i, pos);
  }
  setPin(i, p) { const P = this.pins[i], e = .15, H = this.site.height; P.g.position.set(p.x, p.h, p.z); P.pos = p; P.cup.quaternion.setFromUnitVectors(V(0, 1, 0), V(H(p.x - e, p.z) - H(p.x + e, p.z), 2 * e, H(p.x, p.z - e) - H(p.x, p.z + e)).normalize()); P.cup.position.y = .004; }
  /** flag pulled for putting (true); the cup stays */
  flagOut(out) { for (const p of this.pins) p.stick.visible = !out; }
  ring(i, on, color = 0xffd84a) { this.pins.forEach((p, k) => { const v = on && (i === k || i === -1); p.ring.visible = v; p.ring.material.opacity = v ? .85 : 0; p.ring.material.color.set(color); }); }

  /* ---- range furniture from here on: yardage boards, the hitting bay, the picker */
  textPlane(lines, w, h, bg, fg, font = 700) { const c = document.createElement('canvas'); c.width = 512; c.height = 512 * h / w; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach(([t, s, y]) => { g.font = `${font} ${s * c.height}px "Barlow Condensed", Arial Narrow, Arial`; g.fillText(t, c.width / 2, y * c.height); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.gone.push(t); return t; }
  targets() {
    const R = this.site, sh = []; R.GREENS.forEach((G, i) => this.addPin(G.color, R.pin(i), a => { let lo = 0, hi = 2; for (let q = 0; q < 14; q++) { const md = (lo + hi) / 2; R.greenR(G, G.cx + Math.cos(a) * G.r * md, G.cz + Math.sin(a) * G.r * md) < 1.06 ? lo = md : hi = md; } return G.r * lo; }, G));
    const post = new THREE.MeshStandardMaterial({ color: 0xe9e7df, roughness: .7 });
    for (const yd of [50, 100, 150, 200, 250, 300]) for (const s of [-1, 1]) { const x = s * (R.FAIR - 5), z = -yd * .9144; if (R.ell(R.POND, x, z) < 1.5) continue; const y = R.height(x, z), g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, .08), [post, post, post, post, new THREE.MeshStandardMaterial({ map: this.textPlane([[String(yd), .92, .54]], 2.6, 1.5, '#f6f5ef', '#15311f'), roughness: .7 }), post]); b.position.y = 1.75; for (const q of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.1, 2.2, .1), post); p.position.set(q * 1.05, 1.05, -.06); g.add(p); } g.add(b); g.traverse(o => { o.castShadow = true; }); g.position.set(x, y, z); g.rotation.y = -s * .25 * (1 - yd / 420); this.scene.add(g); sh.push({ x, z, h: 2.4, w: 2.2 }); }
    this.boxShade(sh);
    // dashed long-drive corridor
    this.grid = new THREE.Group(); this.grid.visible = false; const gm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55, toneMapped: false }); for (const s of [-1, 1]) for (let z = -90; z > -285; z -= 6) { const x = s * 22.9, b = new THREE.Mesh(new THREE.PlaneGeometry(.35, 3), gm); b.rotation.x = -Math.PI / 2; b.position.set(x, R.height(x, z) + .08, z); this.grid.add(b); } this.scene.add(this.grid);
  }

  /* ---- the hitting bay */
  teeArea() {
    const S = this.scene, R = this.site, M = (color, roughness = .6, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o }), wood = M(0xffffff, .85, 0, { map: this.t.planks, normalMap: this.t.planksN }), white = M(0xf3f2ec, .45), green = M(0x123c2a, .55), blk = M(0x141516, .6), steel = M(0xb9bec2, .28, 1), rubber = M(0x1a1a1a, .85);
    const box = (g, w, h, d, m, x, y, z, r = .012) => { const b = new THREE.Mesh(new THREE.RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; }, cyl = (g, r0, r1, h, m, x, y, z, s = 24) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, s), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
    const put = (g, x, z, ry = 0, dy = 0) => { g.position.set(x, R.height(x, z) + dy, z); g.rotation.y = ry; S.add(g); return g; };
    // striped bay markers and rope
    for (const x of [-21, -15, -9, 5, 11, 17]) { const g = new THREE.Group(); cyl(g, .02, .02, .5, white, 0, .25, 0, 12); const b = new THREE.Mesh(new THREE.SphereGeometry(.045, 20, 14), green); b.position.y = .52; b.castShadow = true; g.add(b); put(g, x, -1.6); put(g.clone(), x, 1.8); }
    // pyramid of range balls and a wire basket
    const bm = this.ballMat, bg = this.ballGeo, pile = []; for (let l = 0; l < 5; l++) for (let a = 0; a < 5 - l; a++) for (let b = 0; b < 5 - l; b++) pile.push([(a - (4 - l) / 2) * .0427, .0214 + l * .0302, (b - (4 - l) / 2) * .0427]);
    const pyr = new THREE.InstancedMesh(bg, bm, pile.length), mt = new THREE.Matrix4(); pile.forEach((p, i) => pyr.setMatrixAt(i, mt.makeTranslation(...p))); pyr.castShadow = true; const pg = new THREE.Group(); pg.add(pyr); box(pg, .26, .012, .26, green, 0, -.004, 0); put(pg, 1.78, .30, .4, .012);
    const bk = new THREE.Group(), r = Flora.rng(5), inB = new THREE.InstancedMesh(bg, bm, 90); for (let i = 0; i < 90; i++) { const l = i / 90, a = r() * 6.28, d = Math.sqrt(r()) * (.085 + l * .03); inB.setMatrixAt(i, mt.makeTranslation(Math.cos(a) * d, .03 + l * .17, Math.sin(a) * d)); } inB.castShadow = true; bk.add(inB); for (let k = 0; k < 18; k++) { const a = k / 18 * 6.283, w = cyl(bk, .002, .002, .24, green, Math.cos(a) * .125, .12, Math.sin(a) * .125, 6); w.rotation.set(Math.sin(a) * .17, 0, -Math.cos(a) * .17); } for (const [y, q] of [[.005, .105], [.08, .118], [.16, .132], [.24, .146]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(q, .003, 6, 40), green); t.rotation.x = Math.PI / 2; t.position.y = y; t.castShadow = true; bk.add(t); } const hd = new THREE.Mesh(new THREE.TorusGeometry(.146, .0035, 6, 30, Math.PI), steel); hd.position.y = .24; hd.rotation.x = .9; bk.add(hd); put(bk, 2.05, -.15, 0, .006);
    // launch monitor
    const lm = new THREE.Group(); box(lm, .30, .24, .045, M(0xd8481f, .4), 0, .17, 0, .02); box(lm, .26, .20, .012, blk, 0, .17, -.022, .01); box(lm, .16, .012, .12, steel, 0, .02, .03); cyl(lm, .006, .006, .06, steel, 0, .04, .01); put(lm, .42, 2.6, .06);
    // bench
    const be = new THREE.Group(); for (let k = 0; k < 4; k++) box(be, 1.6, .035, .095, wood, 0, .45, -.15 + k * .105, .006); for (let k = 0; k < 3; k++) { const b = box(be, 1.6, .095, .03, wood, 0, .62 + k * .115, .24 + k * .03, .006); b.rotation.x = .22; } for (const s of [-1, 1]) { box(be, .05, .45, .42, blk, s * .62, .225, 0); box(be, .05, .5, .05, blk, s * .62, .68, .25).rotation.x = .22; } put(be, 3.4, 5.4, 0); put(be.clone(), -5.6, 5.6, 0);
    // carts parked along the path
    const cart = c => {
      const g = new THREE.Group(), paint = new THREE.MeshPhysicalMaterial({ color: c, roughness: .3, clearcoat: 1, clearcoatRoughness: .1 }), seat = M(0xe4ddcf, .7), glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .04, transparent: true, opacity: .16 }); box(g, 1.16, .10, 2.3, blk, 0, .33, 0, .04); box(g, 1.18, .34, .62, paint, 0, .52, -.98, .13); const hood = box(g, 1.08, .30, .42, paint, 0, .72, -.82, .11); hood.rotation.x = .28; box(g, 1.18, .42, .78, paint, 0, .55, .62, .12); box(g, 1.08, .13, .52, seat, 0, .83, .42, .06); const bkr = box(g, 1.08, .48, .11, seat, 0, 1.10, .72, .05); bkr.rotation.x = .16; box(g, 1.1, .05, .42, blk, 0, .78, 1.05, .02);
      for (const x of [-.54, .54]) { for (const [z, t] of [[-.72, -.18], [.92, .06]]) { const p = cyl(g, .019, .019, 1.18, steel, x, 1.36, z + t * .3, 10); p.rotation.x = t; } for (const z of [-.86, .70]) { const w = cyl(g, .235, .235, .19, rubber, x, .235, z, 28); w.rotation.z = Math.PI / 2; const h = cyl(g, .135, .135, .20, steel, x, .235, z, 20); h.rotation.z = Math.PI / 2; } } box(g, 1.26, .065, 1.95, M(0xf4f2ea, .5), 0, 1.97, .05, .03); const ws = box(g, 1.02, .78, .012, glass, 0, 1.42, -.84, .004); ws.rotation.x = -.12; ws.castShadow = false; const sw = new THREE.Mesh(new THREE.TorusGeometry(.16, .014, 10, 30), blk); sw.position.set(-.27, 1.02, -.42); sw.rotation.x = -.9; g.add(sw); for (const x of [-.4, .4]) { const l = new THREE.Mesh(new THREE.SphereGeometry(.06, 16, 12), white); l.scale.set(1.3, .8, .5); l.position.set(x, .60, -1.285); g.add(l); } return g; };
    [[8.2, 8.6, .25, 0xf1efe8], [10.4, 8.4, .18, 0x22415f], [12.6, 8.6, .3, 0xf1efe8], [14.8, 8.5, .22, 0x2c5a41], [-9.6, 8.7, -.3, 0xf1efe8]].forEach(([x, z, a, c]) => put(cart(c), x, z, a));
    // low hedge and flowering bed behind the path
    const hd2 = new THREE.MeshStandardMaterial({ color: 0x2f4a22, roughness: 1 }), hg = new THREE.IcosahedronGeometry(.55, 3), hp = hg.attributes.position, hr = Flora.rng(9); for (let i = 0; i < hp.count; i++) { const k = .82 + hr() * .34; hp.setXYZ(i, hp.getX(i) * k, hp.getY(i) * k, hp.getZ(i) * k); } hg.computeVertexNormals(); const hedge = new THREE.InstancedMesh(hg, hd2, 56); for (let i = 0; i < 56; i++) { const x = -27 + i * .98, z = 17.6 + (hr() - .5) * .5, s = .85 + hr() * .5; hedge.setMatrixAt(i, mt.compose(V(x, R.height(x, z) + .28, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), hr() * 6), V(s, s, s))); } hedge.castShadow = true; S.add(hedge);
  }

  looseBalls() {
    const R = this.site, n = this.q.trees > .6 ? 520 : 260, m = new THREE.InstancedMesh(this.ballGeo, this.ballMat, n), r = Flora.rng(77), mt = new THREE.Matrix4(); let i = 0; while (i < n) { const d = 35 + Math.pow(r(), .8) * 190, x = (r() + r() + r() - 1.5) * .62 * d * .62, z = -d, t = R.type(x, z); if (Math.abs(x) > 60 || t === 'water') continue; m.setMatrixAt(i++, mt.makeTranslation(x, R.height(x, z) + .018, z)); } m.frustumCulled = false; this.scene.add(m);
  }
  /** the tee peg, and balls left lying where they finished */
  leftBalls() {
    this.peg = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: 0xf0c27a, roughness: .6 }); for (const [b, t, l, y, n] of [[.0022, .0028, .05, 0, 10], [.0026, .0062, .009, .0295, 14]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(t, b, l, n), m); c.position.y = y; c.castShadow = c.receiveShadow = true; this.peg.add(c); } this.scene.add(this.peg);
    const mt = new THREE.Matrix4(), h = this.hits = new THREE.InstancedMesh(this.ballGeo, this.ballMat, 60); h.frustumCulled = false; h.castShadow = true; this.hitN = 0; for (let k = 0; k < 60; k++) h.setMatrixAt(k, mt.makeTranslation(0, -50, 0)); this.scene.add(h);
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
  movePicker(dt) { const p = this.pick; p.hit = Math.max(0, p.hit - dt); p.t += dt * .021 * (p.hit > 0 ? 0 : 1); const f = t => [Math.sin(t * 2.0) * 38, -118 + Math.sin(t * 4.0 + .6) * 34 - 20 * Math.sin(t)], [x, z] = f(p.t), [x2, z2] = f(p.t + .003); p.x = x; p.z = z; const n = this.site.ground(x, z); p.g.position.set(x, n.h, z); p.g.rotation.set(0, Math.atan2(-(x2 - x), -(z2 - z)), p.hit > 0 ? Math.sin(p.hit * 30) * .03 * p.hit : 0); p.ry = p.g.rotation.y; p.y = n.h; }
  /** does segment p0-p1 strike the picker cage? */
  pickerHit(b) { const p = this.pick, dx = b.x - p.x, dz = b.z - p.z, c = Math.cos(-p.ry), s = Math.sin(-p.ry), lx = dx * c + dz * s, lz = -dx * s + dz * c; return p.hit <= 0 && Math.abs(lx) < .72 && lz > -1.2 && lz < 1.2 && b.y < p.y + 2.25 && b.y > p.y; }

  update(dt, cam, wind) {
    this.leaves?.update(cam); if (this.reshade) { this.reshade = false; this.paintShade(this.sunDir); }
    if (this.t3) this.near3(cam);
    if (!this.ballObj?.parent) this.scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.geometry === this.ballGeo) this.ballObj = o; }); const bo = this.ballObj; if (bo?.visible && bo.parent?.visible !== false) bo.getWorldPosition(this.uni.ball.value); else this.uni.ball.value.set(0, -1e4, 0);
    if (this.course && cam.far < 30000) { cam.far = 30000; cam.updateProjectionMatrix(); } // the bay and the mountains
    const t = this.uni.time.value += dt, s = hyp(wind.x, wind.z); this.uni.wind.value.set(wind.x, wind.z).multiplyScalar(.22); for (const p of this.pins) { p.flag.rotation.y = Math.atan2(-wind.z, wind.x || .001) + Math.sin(t * 1.4 + p.pos.x) * .18; p.flag.rotation.z = -Math.max(0, 1.1 - s * .35); if (p.ring.visible) p.ring.material.opacity = (this.ringDim ? .18 : .55) + (this.ringDim ? .05 : .3) * Math.sin(t * 3); }
    this.dome.position.copy(cam.position); const f = V(0, 0, -1).applyQuaternion(cam.quaternion); f.y = 0; f.normalize(); const alt = cam.position.y - this.site.height(cam.position.x, cam.position.z); this.bladesOn = alt < (this.bladesOn === false ? 14 : 18); this.blades.forEach((b, i) => { b.userData.cen.value.copy(cam.position).addScaledVector(f, [3.2, 13, 40][i]); b.visible = this.bladesOn; }); // blades can't be seen from the air if (this.pick) this.movePicker(dt); if (this.sea) this.sea.position.set(cam.position.x, 0, cam.position.z);
  }
}
/** the final grade, shared by every hole: shadow and highlight tints, S-curve, vignette (the pass lives in js/game.js) */
World.grade = { lift: { value: new THREE.Color(1, 1, 1) }, gain: { value: new THREE.Color(1, 1, 1) }, con: { value: .2 }, vig: { value: .2 } };
window.World = World; window.TIMES = { afternoon: { name: 'Afternoon' }, golden: { name: 'Golden hour' }, sunset: { name: 'Sunset' } };
})();
