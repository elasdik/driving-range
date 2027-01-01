/* Renders the practice range or any course hole from its site: sky and light, turf, sand, rock, ocean, trees, buildings, pins and tees. */
(() => {
const ART = window.ART = Object.assign({ grass: 1, trees: 1, atmo: 1, ao: 1 }, window.ART || {}); const { tex } = Golf, V = (x, y, z) => new THREE.Vector3(x, y, z), rad = Math.PI / 180, hyp = Math.hypot, S01 = Range.smooth, v2 = (x, y) => new THREE.Vector2(x, y), v4 = (...a) => new THREE.Vector4(...a);
// Kept for the life of the page so the next hole starts quickly. Materials are never disposed for the same reason: three.js drops a shader with its last user.
const shared = { t: null, sky: {}, env: {}, pass: {}, far: {}, origins: {} };
const TEE = {
  usopen: 0x182640, tufts: 0xa99158, putterboy: 0x9f7e46, lad: 0x3a878a,
  fazio: 0x587889, cardinal: 0xb22132, jones: 0x375779, fairwoods: 0x296046,
  fairlady: 0x973854, centennial: 0xc3ab72, national: 0x466c51, goldenbear: 0xd9a520,
  bluewhite: 0x5c88cc, whitegreen: 0x65ac80, greenred: 0x328559, greenredw: 0x328559,
  blackwhite: 0x55575a, whitegold: 0xd5b560, goldred: 0xbb6132,
  ross: 0xc89a4b, burgundy: 0x80203c, astor: 0x138572, gray: 0x969a9c, orange: 0xee6919, black: 0x18191b, yellow: 0xffdf25, blue: 0x1f4fae, gold: 0xd9a520, white: 0xf4f4f0, green: 0x1f7a3d, red: 0xc3271f };
// what js/data/textures.js (range and title) and textures-course.js (fetched when the course menu opens) hold; tools/bake_textures.py writes both
const TEXKEYS = { range: ['turf', 'turfN', 'sand', 'sandN', 'concrete', 'concreteN', 'planks', 'planksN'], course: ['rock', 'rockN'] };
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
// The dome and the ocean sample the same atmosphere. The diffuse lighting
// probe retains the measured HDR panorama, without the visible solar disc.
const SKY = `
  uniform sampler2D map, cumulus, skyNoise;
  uniform float off, rows, gain, thick, sunShift, forecast, rose, cloudShift;
  uniform vec3 haze, tint, sun, sunC, skyline, lowSky, highSky, cloudShade, cloudLight, glow, belt;
  uniform vec2 flow;
  const float TAU = 6.28318530718;
  vec3 panorama(float az, float el, bool soften) {
    vec2 uv = vec2(az, 1. - (.5 - max(.004, el) * (2. / TAU)) / rows);
    vec3 c = texture2D(map, uv).rgb;
    if (soften) {
      // Soften JPEG block boundaries in the blue-to-white transition. Keep
      // high contrast edges and sample the smaller phone panorama more widely.
      vec2 dx = vec2(2.5, 1.25) / vec2(textureSize(map, 0));
      vec2 dy = vec2(-dx.x * .5, dx.y * 2.);
      vec3 local = (texture2D(map, uv + dx).rgb + texture2D(map, uv - dx).rgb
                  + texture2D(map, uv + dy).rgb + texture2D(map, uv - dy).rgb) * .25;
      c = mix(c, local, .7 * (1. - smoothstep(.027, .104, length(local - c))));
    }
    c = pow(c, vec3(2.2));
    return c / max(1. - c, vec3(.02)) * tint * gain;
  }

  vec3 skyAt(vec3 n) {
    float up = max(0., n.y), el = asin(min(1., up));
    float az = atan(n.z, n.x) / TAU + .5 + off;
    float mu = clamp(dot(sun, n), 0., 1.), toward = mu * mu;
    // Curl the edges in angular space rather than screen space. The azimuth
    // frequencies tile at the panorama seam, even as the camera turns.
    vec2 plane = vec2(az + flow.x, el / TAU);
    vec3 bank = texture2D(skyNoise, plane).rgb - .5;
    vec3 curl = texture2D(skyNoise, plane * 4. + bank.rg * .004).rgb - .5;
    vec3 tuft = texture2D(skyNoise, plane * 17. + curl.gr * .005).rgb - .5;
    vec2 edge = (bank.xy * .007 + curl.xy * .004 + tuft.xy * .0019) * (1. - smoothstep(.962, .999, mu));
    float relief = dot(vec3(bank.b, curl.b, tuft.b), vec3(.17, .095, .044));
    // Align the photographed sun with the light that casts the shadows.
    // Pin the bright core and let the distant cloud layer move around it.
    float alignSun = smoothstep(.62, .97, mu);
    float drift = .045 * sin(flow.x * TAU) * (1. - alignSun) * (1. - smoothstep(.5, .98, up));
    vec2 warp = edge * (forecast < .5 ? 1. : 1.6);
    vec3 field = panorama(az + drift + warp.x / TAU, el + sunShift * alignSun + warp.y, forecast > .5);
    vec3 air = mix(lowSky, highSky, smoothstep(.02, .71, up));
    air = mix(air, skyline, exp2(-up * 21.));
    float band = 1. - smoothstep(.0, .118, abs(up - .06));
    air = mix(air, belt, rose * band);
    air += glow * toward * (.066 + .29 * toward * toward) * (1. - up * .75);

    if (forecast < .5) {
      // Long, translucent ice streaks above the much lower cumulus layer.
      vec2 high = n.xz / (.14 + up) * vec2(.007, .027) + flow.y;
      vec3 ice = texture2D(skyNoise, high).rgb - .5;
      float strands = texture2D(skyNoise, high * 3. + ice.rg * .008).b;
      float veil = smoothstep(.12, .59, ice.b * .65 + strands * .39 + bank.b * .12 + curl.g * .08);
      air = mix(air, cloudLight, veil * .102 * smoothstep(.015, .235, up));
      vec2 uv = vec2(plane.x + cloudShift + edge.x / TAU, (el * 1.58 + .024 + edge.y) / .6872234);
      vec2 clouds = texture2D(cumulus, uv).rg;
      float amount = smoothstep(.01, .094, up) * (1. - smoothstep(.272, .405, up));
      float coverage = smoothstep(.06, .98, clouds.r + relief * .28);
      float light = clamp(clouds.g / max(clouds.r, .02) + relief, .0, 1.);
      // Lit vapour around the rim scatters light even on the shadow side.
      float rim = 1. - texture2D(cumulus, uv + vec2(.00045, .010)).r;
      float scatter = mix(light * light, .83, rim * .66);
      vec3 c = mix(cloudShade, cloudLight, scatter * (1. - rose * .31));
      c += glow * (light * .18 + rim * .52) * toward;
      air = mix(air, min(field, vec3(1.45)), .065 + alignSun * .09);
      air = mix(air, c, coverage * amount * (1. - smoothstep(.981, .999, mu)));
    } else if (forecast < 1.5) {
      // Partly cloudy. The camera faces a new bearing on every hole.
      float lum = dot(field, vec3(.23,.68,.09));
      float pale = 1. - smoothstep(.016, .58, (field.b - field.r) / (lum + .089));
      float sunlit = smoothstep(.32, 1.46, lum + relief * .44);
      vec3 clouds = mix(cloudShade, cloudLight, sunlit);
      clouds *= .73 + .44 * min(lum, 1.1) + relief * .65;
      float shape = max(pale, smoothstep(.61, 1.15, lum));
      air = mix(air, mix(clouds, min(field, vec3(1.72)), .47), shape * .9);
    } else {
      // Low clouds and rain retain texture down to the tree line. A soft
      // break in the cloud deck picks up the time of day through the mist.
      float storm = step(2.5, forecast);
      vec3 grey = mix(vec3(.51, .64, .795), vec3(.26, .334, .428), storm);
      float density = dot(field, vec3(.28, .56, .16)) / mix(.66, .405, storm);
      vec3 bank = grey * clamp((density - .91) * 1.38 + .88 + relief * .48, .23, 1.77);
      air = mix(bank, air, (.12 + toward * .17) * (1. - storm * .64));
    }
    float nearHorizon = smoothstep(-.018, .081 + thick * .08, n.y);
    vec3 horizon = mix(haze, lowSky, rose * .25 * (1. - toward) * (1. - thick));
    return mix(horizon, air, nearHorizon);
  }
`;
const OCEAN_SKY = `
  varying vec2 uv0;
  ${SKY}
  void main(){
    float a = (uv0.x - .5) * TAU, e = (uv0.y - .5) * .5 * TAU;
    vec3 ray = vec3(cos(a) * cos(e), abs(sin(e)), sin(a) * cos(e));
    gl_FragColor = vec4(min(skyAt(ray), vec3(6.)), 1.);
  }`;
// painted shadows only take the sun away, the sky still lights the ground
// shadows of drifting clouds on partly cloudy days: two sizes of noise, 80 m and 27 m cells, blown along
const CLOUD = 'float cloudAt(vec2 p){ if (cloud <= 0.) return 0.; vec2 q = p + time * vec2(2.4, .9); return cloud * smoothstep(.40, .70, textureLod(noiseT, q / 20480., 0.).r * .65 + textureLod(noiseT, q / 6900. + .5, 0.).g * .35); }';
// Periodic value noise at six scales. Store the normal's two slopes, the
// roughness (green) and small cavity shadows in one mipmapped texture.
function surfaceGrain() {
  const N = 256, H = new Float32Array(N * N), random = Flora.rng(317);
  const ease = x => x * x * (3 - 2 * x);
  for (let n = 8, weight = .36; n <= N; n *= 2, weight *= .79) {
    const grid = Float32Array.from({ length: n * n }, () => random() - .5);
    for (let y = 0; y < N; ++y) {
      const v = y * n / N, j = Math.floor(v), a = j * n, b = (j + 1) % n * n, t = ease(v - j);
      for (let x = 0; x < N; ++x) {
        const u = x * n / N, i = Math.floor(u), r = (i + 1) % n, f = ease(u - i);
        H[y * N + x] += weight * ((grid[a + i] * (1 - f) + grid[a + r] * f) * (1 - t)
          + (grid[b + i] * (1 - f) + grid[b + r] * f) * t);
      }
    }
  }
  const bytes = new Uint8ClampedArray(N * N * 4);
  for (let i = 0; i < H.length; ++i) {
    const x = i % N, row = i - x;
    const l = H[row + (x + N - 1) % N], r = H[row + (x + 1) % N];
    const t = H[(i + H.length - N) % H.length], b = H[(i + N) % H.length];
    bytes[4*i] = 128 + (l - r) * 575;
    bytes[4*i+1] = 128 - H[i] * 343;
    bytes[4*i+2] = 128 + (t - b) * 575;
    bytes[4*i+3] = 255 - Math.max(0, (l+r+t+b) * .25 - H[i]) * 730;
  }
  const map = new THREE.DataTexture(new Uint8Array(bytes.buffer), N, N);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
  return map;
}

// The ball's normal and roughness maps share the same dimple heights.
// Each latitude contains an integer number of dimples, fewer near the poles.
function dimples() {
  const w = 512, h = 256, d = .19, R0 = d * .47, PI = Math.PI, H = new Float32Array(w * h), o = new Uint8Array(w * h * 4);
  // A row's nearest dimple longitude depends only on the column. Reuse it
  // across scanlines, and take the angle only for pixels inside a dimple.
  const rows = [], rim = Math.cos(R0);
  for (let i = 0; i * d <= PI; i++) {
    const la = i * d - PI / 2, c = Math.cos(la), n = Math.max(1, Math.round(2 * PI * c / d)), off = (i & 1) * .5;
    const lonCos = new Float64Array(w);
    for (let x = 0; x < w; x++) {
      const lon = (x + .5) / w * 2 * PI, k = Math.round(lon / (2 * PI) * n - off);
      lonCos[x] = Math.cos(lon - (k + off) / n * 2 * PI);
    }
    rows.push({ s: Math.sin(la), c, lonCos });
  }
  for (let y = 0; y < h; y++) {
    const lat = ((y + .5) / h - .5) * PI, sl = Math.sin(lat), cl = Math.cos(lat), i0 = Math.round((lat + PI / 2) / d);
    const first = Math.max(0, i0 - 1), last = Math.min(rows.length - 1, i0 + 1);
    for (let x = 0; x < w; x++) {
      let best = rim;
      for (let i = first; i <= last; i++) {
        const row = rows[i];
        best = Math.max(best, sl * row.s + cl * row.c * row.lonCos[x]);
      }
      if (best > rim) H[y * w + x] = (1 - (Math.acos(Math.min(1, best)) / R0) ** 2) ** 1.5;
    }
  }
  for (let y = 0; y < h; y++) { const cl = Math.max(.08, Math.cos(((y + .5) / h - .5) * PI)); for (let x = 0; x < w; x++) { const k = y * w + x, dx = (H[y * w + (x + 1) % w] - H[y * w + (x + w - 1) % w]) / (4 * PI / w * cl), dy = (H[Math.min(h - 1, y + 1) * w + x] - H[Math.max(0, y - 1) * w + x]) / (2 * PI / h), s = .03, l = Math.hypot(dx * s, dy * s, 1); o.set([(dx * s / l * .5 + .5) * 255, (dy * s / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255, 255], k * 4); } }
  // The exposed ridges polish more than the recessed dimple floors.
  const finish = new Uint8Array(o.length).fill(255);
  for (let i = 0; i < H.length; ++i) finish[4*i+1] = 158 + 97 * H[i];
  const texture = data => {
    const t = new THREE.DataTexture(data, w, h);
    t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.anisotropy = 4; t.needsUpdate = true; return t;
  };
  const normalMap = texture(o), roughnessMap = texture(finish);
  return { normalMap, roughnessMap, clearcoatNormalMap: normalMap, clearcoatNormalScale: v2(.7, .7), clearcoatRoughnessMap: roughnessMap };
}
const MACRO = 'vec3 macroAt(vec2 p, float k){ vec4 a = texture2D(noiseT, p / 384.), b = texture2D(noiseT, p / 2300. + .37), c = texture2D(noiseT, p / 11500. + .71); float hue = clamp(.5 + (a.r - .5) * .32 + (b.g - .5) * .8 + (c.b - .5) * .8, 0., 1.), val = 1. + ((a.g - .5) * .16 + (b.r - .5) * .26 + (c.g - .5) * .20) * k; return mix(vec3(1.14, 1.06, .75), vec3(.80, .94, 1.18), hue) * val; }';
const MOW = `
  #ifdef COURSE
    vec2 mowAt(vec2 uv){ float a = (texture2D(tint, uv).a - .5) * 6.2831853; return vec2(mow.x * cos(a) - mow.y * sin(a), mow.x * sin(a) + mow.y * cos(a)); }
  #else
    vec2 mowAt(vec2 uv){ return vec2(0., 1.); }
  #endif`;
// Use the sun's angular radius and the gap to the shadow caster to widen
// the penumbra on the ground. Keep Three's sub-texel PCF at contact.
const groundShadows = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', `#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
    vec2 center = shadowCoord.xy;
    float separation = 0., count = 0.;
    for (int j = 0; j < 4; ++j) {
      vec2 corner = vec2(j < 2 ? -1. : 1., j == 0 || j == 2 ? -1. : 1.);
      float z = unpackRGBAToDepth(texture2D(shadowMap, center + corner * 1.7 / shadowMapSize));
      float gap = shadowCoord.z - z;
      separation += max(0., gap);
      count += step(.00001, gap);
    }
    float radius = min(4.5, shadowRadius * separation / max(1., count));
    if (radius > 1.65) {
      vec2 ray = vec2(.924, .383);
      shadow = 0.;
      for (int j = 0; j < 16; ++j) {
        vec2 stepUV = ray * sqrt((float(j) + .5) / 16.) * radius / shadowMapSize;
        shadow += texture2DCompare(shadowMap, center + stepUV, shadowCoord.z);
        ray = mat2(-.73737, .67549, -.67549, -.73737) * ray;
      }
      return mix(1., shadow / 16., shadowIntensity);
    }`);
const shaded = sheen => ['#include <lights_fragment_end>', `#include <lights_fragment_end>
  {
    float k = mix(1. - .9 * shadeK, 1., shV);
    float shine = ${sheen};
    reflectedLight.directDiffuse *= k;
    reflectedLight.directSpecular *= k * shine;
    reflectedLight.indirectSpecular *= shine;
    reflectedLight.indirectDiffuse *= mix(1. - .3 * shadeK, 1., shV);
  }`];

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
  static pass = pass; // js/trees.js puts its pictures together with it
  constructor(renderer, quality, site = Range) {
    const C = this.course = !!site.course; this.r = renderer; this.q = quality; this.site = site; this.scene = new THREE.Scene(); this.gone = []; this.pins = []; this.sprites = []; this.waits = [];
    this.uni = { dew: { value: 0 }, splash: { value: v4(0,0,-10,0) }, time: { value: 0 }, wind: { value: v2(1, 0) }, sunDir: { value: V(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 1, 1) }, focus: { value: V(0, 0, 0) }, ext: { value: v4(site.X0, site.Z0, 1 / site.W, 1 / site.D) }, shadeK: { value: 1 }, wet: { value: 0 }, coast: { value: site.region === 'piedmont' ? 0 : 1 }, near: { value: v4(0, 1, ...(C ? [-2, -1] : [9, 16])) }, noiseT: { value: null }, cloud: { value: 0 }, ball: { value: V(0, -1e4, 0) }, mow: { value: v2(0, 1) } }; // ball: where the ball is, for the dark spot it makes in the turf // near: where the painted shade hands over to the real shadow map
    this.HEIGHT = HEIGHT; this.tinted = []; Object.assign(this.uni, { sea: { value: Array.from({ length: 7 }, () => v4(0, 0, 0, 0)) }, seaPatch: { value: 0 }, litA: { value: v4(0, 0, 0, 0) }, litB: { value: v4(0, 0, 0, 0) }, litM: { value: V(0, 0, 0) }, leafK: { value: 1 }, flowers: { value: 0 } }); this.wear(Season.current); this.t = shared.t ??= this.loadTextures(); if (C) World.courseTextures().catch(() => { }); this.uni.noiseT.value = this.t.noise;
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.setScalar(quality.shadow); s.bias = -.00025; s.normalBias = .022; s.radius = 2.2; this.scene.add(this.sun, this.sun.target); this.fill = new THREE.PointLight(0xfff3e6, 0, 12, 1.2); this.scene.add(this.fill);
    this.ballMat = shared.ballMat ??= new THREE.MeshPhysicalMaterial({ color: 0xf8f8f4, roughness: .43, clearcoat: .8, clearcoatRoughness: .25, ...dimples() }); this.ballGeo = shared.ballGeo ??= new THREE.SphereGeometry(.02135, 20, 14); this.ballGeo.userData.keep = true;
    this.grove = new Grove(this, site.region || (C ? 'coast' : 'range')); this.waits.push(this.grove.ready); // js/trees.js
    this.grounds = new Grounds(this);
    if (C) this.wearLayer = new CourseWear(this);
    this.uni.cutCup = { value: V(0, 0, 0) };
    this.sky(); this.heights(); if (C) this.courseMaps(); else this.maps(); this.terrain(); this.grass();
    if (C) { this.sea_ = site.sea !== false; if (this.sea_) this.ocean(); if (site.ponds?.length) this.ponds(); this.farLand(); this.courseTrees(); this.buildings(); this.bridges(); this.courseMarks(); } else { this.trees(); this.palms(); this.water(); this.targets(); this.teeArea(); this.looseBalls(); this.picker(); }
    this.grounds.landscape();
    if (C) {
      const build = { 'pebble-7': window.PebbleSeven, 'sawgrass-17': window.SawgrassIsland, 'augusta-12': window.GoldenBell }[site.id];
      this.signature = build?.(this);
    }
    this.wildlife = new CourseWildlife(this);
    if (C) this.life = new CourseLife(this);
    this.leftBalls(); this.limitTextures(); this.rustle(); // the rain is the game's (js/game.js), one for every place
  }
  /* ---- seasons (js/season.js): numbers go into uniforms and material tints; only the sprites and the painted maps have to be made again */
  wear(key) {
    const L = this.season = Season.look(key, this.site.region || (this.course ? 'coast' : 'range')), U = this.uni; L.turf.surf.forEach((c, i) => U.sea.value[i].set(...c)); U.seaPatch.value = L.turf.patch; U.litA.value.set(...L.litter.a, L.litter.amount); U.litB.value.set(...L.litter.b, L.litter.open); U.litM.value.set(...L.litter.m); U.leafK.value = L.trees; U.flowers.value = L.flowers;
    for (const [m, k] of this.tinted) m.color.setRGB(...L[k]);
    if (this.azaleaFlowers) this.azaleaFlowers.visible = key === 'spring';
    this.signature?.season?.();
  }
  /** fall only, live: share of leaves left on the trees and how thickly they lie on the ground, both 0..1. Only numbers change; the shade map is repainted with the next frame */
  setLeaves() { if (this.season.key !== 'fall') return; const L = this.season = Season.look('fall', this.season.region); if (this.uni.leafK.value !== L.trees) this.reshade = true; this.uni.leafK.value = L.trees; this.uni.litA.value.w = L.litter.amount; }
  /** a material whose colour the season multiplies: k is woods, floor or hills in Season.look */
  dye(m, k) { this.tinted.push([m, k]); m.color.setRGB(...this.season[k]); return m; }
  /** change season here and now */
  async setSeason(key) { this.pendingSeason = key; await this.grove.load(key); if (this.dead || this.pendingSeason !== key) return; this.wear(key); if (this.course) this.courseMaps(); else this.rangeMaps(); this.limitTextures(); this.replant(); this.rustle(); }
  /** leaves on the ground round the camera and in the air */
  rustle() { const L = this.season; this.leaves?.dispose(); this.leaves = L.key === 'fall' || L.litter.amount || L.drift ? new Season.Leaves(this, L) : null; if (this.leaves && this.time) this.leaves.light(this.time); }
  /** leaves gather against the banks of ponds and creeks: a run of small drifts along every shore */
  banks() { if (this.bankGeo !== undefined) return this.bankGeo; const P = [], L = [], q = Flora.rng(3); for (const { p } of this.site.ponds || []) for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const l = hyp(p[i][0] - p[j][0], p[i][1] - p[j][1]), n = Math.max(1, Math.round(l / 1.6)); for (let k = 0; k < n; k++) { const t = (k + q()) / n; P.push(p[j][0] + (p[i][0] - p[j][0]) * t, 0, p[j][1] + (p[i][1] - p[j][1]) * t, 0); L.push(.25 + q() * .6, .2 + q() * .5, 1.2 + q() * 1.4, 0); } }
    const g = this.bankGeo = P.length ? inst(geo(QUAD, [0, 1, 2, 0, 2, 3], THREE.InstancedBufferGeometry), { iPos: new Float32Array(P), iLit: new Float32Array(L) }, P.length / 4) : null; if (g) this.gone.push(g); return g; }
  replant() { this.grove.grow(); if (this.sunDir) this.paintShade(this.sunDir); }
  /** empty textures the materials can use at once; the pictures arrive with textures.js (and textures-course.js) and fill them in */
  loadTextures() {
    const t = {}; for (const k of [...TEXKEYS.range, ...TEXKEYS.course]) { const s = t[k] = new THREE.Texture(); s.colorSpace = /N$/.test(k) ? THREE.NoColorSpace : THREE.SRGBColorSpace; s.anisotropy = /^turf/.test(k) ? 16 : 8; s.wrapS = s.wrapT = THREE.RepeatWrapping; s.ready = Promise.resolve(); }
    fillTex(t, TEXKEYS.range, 'js/data/textures.js', 'TEX');
    const r = Flora.rng(8), n = t.noise = new THREE.DataTexture(new Uint8Array(256 * 256 * 4).map(() => r() * 256), 256, 256); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.magFilter = THREE.LinearFilter; n.minFilter = THREE.LinearMipmapLinearFilter; n.generateMipmaps = true; n.needsUpdate = true; return t;
  }
  /** cliff rock: fetched when the course menu opens (or by the first hole at the latest) */
  static courseTextures() { if (!shared.t) return Promise.resolve(); return shared.courseT ??= fillTex(shared.t, TEXKEYS.course, 'js/data/textures-course.js', 'TEX_COURSE').catch(e => { shared.courseT = null; throw e; }); }
  limitTextures() { if (!this.q.aniso) return; for (const t of [...Object.values(this.t), this.tint, this.prop]) t.anisotropy = Math.min(t.anisotropy, this.q.aniso); }
  ready() { return Promise.all([...Object.values(this.t).map(t => t.ready), ...this.waits]); }
  /** frees this hole's geometry and maps; everything in `shared` stays */
  dispose() { this.dead = true; this.wildlife.dispose(); this.life?.dispose(); this.signature?.dispose?.(); this.scene.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); for (const o of this.gone) o.dispose(); this.sun.dispose(); }
  /** the surface you would see there: ground, or water where there is any */
  surface(x, z) { const s = this.site; return s.POND && s.type(x, z) === 'water' ? s.POND.y : s.ground(x, z).h; }
  bind(s, names) { for (const n of names.split(' ')) s.uniforms[n] = this.uni[n]; }

  /* ---- height raster for the shaders, nodes on whole steps so it matches the mesh */
  heights() {
    const s = this.site, st = s.hres || 1, w = Math.round(s.W / st) + 1, h = Math.round(s.D / st) + 1; let d = s.H; if (!d) { d = new Float32Array(w * h); for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++) d[k++] = s.height(s.X0 + i * st, s.Z0 + j * st); }
    const t = this.hMap = new THREE.DataTexture(this.hData = d, w, h, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; this.uni.hMap = { value: t }; this.uni.hx = { value: v4(s.X0, s.Z0, 1 / st, 1 / st) };
    const px = this.q.ultra ? 6 : this.q.msaa ? 4 : 2, cap = this.q.ultra ? 3072 : this.q.msaa ? 2048 : 1024;
    const rt = this.shadeRT = new THREE.WebGLRenderTarget(Math.min(cap, s.W * px | 0), Math.min(cap, s.D * px | 0), { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: this.q.aniso || 8 }); this.gone.push(t, rt); this.uni.shade = { value: rt.texture };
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
    const colors = ['haze', 'tint', 'sunC', 'skyline', 'lowSky', 'highSky', 'cloudShade', 'cloudLight', 'glow', 'belt'];
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
      uniforms: {
        ...Object.fromEntries(colors.map(k => [k, { value: new THREE.Color() }])),
        map: { value: null }, cumulus: { value: null }, skyNoise: this.uni.noiseT,
        off: { value: 0 }, rows: { value: .5 }, gain: { value: 1 }, thick: { value: 0 },
        sunShift: { value: 0 }, forecast: { value: 0 }, rose: { value: 0 }, cloudShift: { value: 0 },
        env: { value: 0 }, sun: { value: V(0, 1, 0) }, flow: { value: v2(0, 0) }
      },
      vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 d; uniform float env; ${SKY}
        void main(){
          vec3 n = normalize(d);
          if (env > .5) {
            // Keep the HDR highlights from the capture, but tint the broad
            // reflections with the same clouds and horizon as the visible sky.
            float mu = clamp(dot(n, sun), 0., 1.);
            vec3 light = panorama(atan(n.z,n.x) / TAU + .5 + off,
              asin(clamp(n.y,-1.,1.)) + sunShift * smoothstep(.62, .97, mu), false);
            light += .28 * (skyAt(n) - min(light, vec3(1.5)));
            gl_FragColor = vec4(mix(vec3(.085,.12,.045), min(light, vec3(9.)), smoothstep(-.04,.02,n.y)), 1.);
            return;
          }
          vec3 c = skyAt(n);
          float mu = clamp(dot(n, sun), 0., 1.);
          float halo = pow(mu, 26.) * .10 + pow(mu, 188.) * .35 + pow(mu, 1536.) * 1.35;
          float disk = 1. - smoothstep(.004, .0058, length(n - sun));
          c += sunC * (halo + 11. * disk);
          gl_FragColor = vec4(c, 1.);
        }`
    });
    // Draw the dome after opaque terrain so covered pixels skip the sky shader.
    this.dome = new THREE.Mesh(shared.domeGeo ??= new THREE.SphereGeometry(10, 48, 32), this.skyMat);
    this.dome.geometry.userData.keep = true;
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 100;
    this.scene.add(this.dome);
    this.scene.fog = new THREE.FogExp2(0xffffff, .0012);
  }
  /** skies are big, so each is fetched when first used: a light one to start, then (hd) a sharp one */
  skyFor(k, hd = '') {
    const key = k + hd;
    if (shared.sky[key]) return shared.sky[key];
    const request = shared.sky[key] = (async () => {
      await Boot.load(`js/data/sky-${key}.js`);
      const t = tex(SKIES[key].img, false);
      t.wrapS = THREE.RepeatWrapping;
      t.minFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      await t.ready;
      if (!t.image) throw new Error('Cannot decode sky ' + key);
      return t;
    })();
    request.catch(() => { if (shared.sky[key] === request) delete shared.sky[key]; });
    return request;
  }
  // Only the current HD sky needs a decoded bitmap and GPU texture. The
  // smaller sky stays ready for changing weather and for the inactive range.
  async sharpenSky() {
    const k = this.wanted;
    if (!k || this.dead || !this.q.msaa || this.r.capabilities.maxTextureSize < 8192) return;
    const key = k + '-hd', old = shared.hd;
    if (old && old !== key) {
      const retired = shared.sky[old];
      delete shared.sky[old];
      retired?.then(t => { t.dispose(); t.image?.close?.(); }, () => {});
    }
    shared.hd = key;
    const request = this.skyFor(k, '-hd');
    try {
      const t = await request;
      if (shared.sky[key] === request && !this.dead && this.wanted === k) this.pendingSky = t;
    } catch { /* Keep using the base panorama until the next successful load. */ }
  }
  useSky() {
    if (this.pendingSky && shared.hd === this.wanted + '-hd') {
      this.r.initTexture(this.pendingSky);
      this.skyMat.uniforms.map.value = this.pendingSky;
    }
    this.pendingSky = null;
  }
  releaseSky() {
    if (this.baseSky) this.skyMat.uniforms.map.value = this.baseSky;
    this.pendingSky = null;
  }
  setTime(k) { return this.setSky({ time: k, weather: 'partly', wet: 0 }); }
  async setSky({ time, weather, wet = 0 }) {
    const T = Weather.look(time, weather, wet, this.course), k = this.wanted = T.sky, air = this.season.air; for (const q of ['sat', 'power', 'env', 'fog']) T[q] *= air[q] || 1; T.con += air.con || 0; T.sun = T.sun.map((v, i) => v * (air.tint?.[i] || 1)); this.leaves?.light(T);
    // Morning, golden hour and sunset can share a panorama. Only the
    // latest time selection may update the lighting after image decoding.
    this.skyRequest = T;
    const [sky, clouds] = await Promise.all([
      this.skyFor(k),
      T.forecast === 0 ? this.skyFor('cumulus').catch(() => null) : null,
      this.grove.ready
    ]);
    if (this.skyRequest !== T || this.dead) return;
    this.time = T;
    const S = SKIES[k], a = T.az * rad - (this.course ? this.site.geo.rot : 0);
    const dir = V(Math.sin(a) * Math.cos(T.el * rad), Math.sin(T.el * rad), -Math.cos(a) * Math.cos(T.el * rad));
    const u = this.skyMat.uniforms, U = this.uni, colors = T.atmosphere;
    const hz = T.forecast < 2 ? colors.horizon : S.horizon.map((v, i) => v * T.tint[i] * T.skyGain);
    this.pendingSky = null;
    this.baseSky = sky;
    u.map.value = sky;
    u.cumulus.value = clouds;
    u.rows.value = S.rows;
    u.off.value = S.sunU - (Math.atan2(dir.z, dir.x) / (2 * Math.PI) + .5);
    u.haze.value.setRGB(...hz);
    u.tint.value.setRGB(...T.tint);
    u.gain.value = T.skyGain;
    u.thick.value = S01(.0012, .0035, T.fog);
    u.sun.value.copy(dir);
    u.sunC.value.setRGB(...T.sun).multiplyScalar(ART.atmo ? Math.max(0, T.power - .8) / 3.5 * T.shade * T.skyGain : 0);
    u.sunShift.value = (S.sunEl - T.el) * rad;
    u.skyline.value.setRGB(...colors.horizon);
    u.lowSky.value.setRGB(...colors.low);
    u.highSky.value.setRGB(...colors.high);
    u.cloudLight.value.setRGB(...colors.light);
    u.cloudShade.value.setRGB(...colors.shadow);
    u.glow.value.setRGB(...colors.glow);
    u.belt.value.setRGB(...colors.belt);
    u.rose.value = colors.rose;
    u.cloudShift.value = colors.shift;
    u.forecast.value = T.forecast;
    // Hills reflect more of the cool overhead sky than the sunlit horizon.
    const fog = T.forecast < 2 ? hz.map((v, i) => v + (colors.low[i] - v) * (.15 + colors.rose * .4)) : hz;
    this.scene.fog.color.setRGB(...fog.map(v => Math.min(1, v))); this.scene.fog.density = T.fog * (T.rain ? 1 : .75); if (this.seaMat) this.seaMat.uniforms.fogD.value = T.fog; this.sunDir = dir; U.sunDir.value.copy(dir); U.sunCol.value.setRGB(...T.sun).multiplyScalar(T.power); this.sun.color.setRGB(...T.sun); this.sun.intensity = T.power; this.r.toneMappingExposure = T.exp; U.shadeK.value = T.shade; U.cloud.value = T.cloud; U.wet.value = T.wet; U.dew.value = T.dew || 0;
    const ek = k + T.tint + ':' + time;
    if (!shared.env[ek]) {
      const scene = new THREE.Scene(), m = this.skyMat.clone();
      m.uniforms.map.value = sky;
      m.uniforms.cumulus.value = clouds;
      m.uniforms.skyNoise = u.skyNoise;
      // The cached probe faces -X. Rotate it to the actual course bearing
      // below, so the sun in the capture lines up with the directional light.
      m.uniforms.sun.value.set(-Math.cos(T.el * rad), Math.sin(T.el * rad), 0);
      m.uniforms.flow.value.set(0, 0);
      m.uniforms.off.value = S.sunU;
      m.uniforms.env.value = 1;
      m.uniforms.gain.value = 1;
      m.depthWrite = true;
      scene.add(new THREE.Mesh(this.dome.geometry, m));
      const probe = new THREE.PMREMGenerator(this.r);
      shared.env[ek] = probe.fromScene(scene, .01, .1, 50).texture;
      probe.dispose();
    }
    this.scene.environment = shared.env[ek]; this.scene.environmentRotation.y = (u.off.value - S.sunU) * 2 * Math.PI; this.scene.environmentIntensity = T.env; // one light map per sky, turned to suit the hole
    if (this.seaMat) this.reflectSky();
    this.paintShade(dir); this.focus(U.focus.value); const G = World.grade; G.lift.value.setRGB(...T.lift); G.gain.value.setRGB(...T.gain); G.con.value = T.con; G.vig.value = T.vig;
  }
  // The water shader filters a small copy of the dome at different wave
  // roughnesses. Refresh after half a texel of drift, never on every frame.
  reflectSky() {
    const rt = shared.skyLo ??= new THREE.WebGLRenderTarget(512, 256, {
      type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping
    });
    const u = this.skyMat.uniforms;
    this.seaMat.uniforms.sky.value = rt.texture;
    this.reflectedFlow = u.flow.value.x;
    pass(this.r, 'skyLo', rt, OCEAN_SKY, u);
  }
  /** keep the crisp shadow map centred on what the camera is watching */
  focus(p, size = 13) {
    this.uni.focus.value.copy(p);
    const shadow = this.sun.shadow, c = shadow.camera;
    if (c.right !== size) {
      c.left = c.bottom = -size; c.right = c.top = size; c.near = 1; c.far = 160;
      c.updateProjectionMatrix();
      // Convert one unit of packed light depth to a solar radius in texels.
      if (Golf.refine) shadow.radius = .00465 * (c.far - c.near) * this.q.shadow / (2 * size);
    }
    const st = size * 2 / this.q.shadow * 8, q = V(Math.round(p.x / st) * st, p.y, Math.round(p.z / st) * st);
    this.sun.target.position.copy(q);
    this.sun.position.copy(q).addScaledVector(this.sunDir || V(0, 1, 0), 80);
    this.sun.target.updateMatrixWorld();
  }
  /** soft long shadows for everything too far away for the shadow map: hills and cliffs by walking towards the sun, trees by laying their outline on the ground */
  paintShade(dir) {
    const U = this.uni, rt = this.shadeRT, r = this.r, l = hyp(dir.x, dir.z);
    pass(r, 'hills', rt, `varying vec2 uv0; uniform vec4 ext; uniform vec3 sunDir; ${HEIGHT}
      void main(){ vec2 p = ext.xy + uv0 / ext.zw, d = normalize(sunDir.xz); float h = hAt(p) + .25, k = sunDir.y / length(sunDir.xz), lit = 1., t = 2.; for (int i = 0; i < 28; i++) { vec2 q = p + d * t, e = (q - ext.xy) * ext.zw; if (any(lessThan(e, vec2(0.))) || any(greaterThan(e, vec2(1.)))) break; lit = min(lit, 1. - smoothstep(-.02, .06, (hAt(q) - h) / t - k)); t *= 1.16; } gl_FragColor = vec4(lit, 1., 1., 1.); }`, { ext: U.ext, sunDir: U.sunDir, hMap: U.hMap, hx: U.hx });
    const m = shared.treeShade ??= new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { map: { value: null }, grid: { value: v2(4, 2) }, ext: { value: null }, dir: { value: V() }, leafK: { value: 1 } },
      vertexShader: `attribute vec4 iPos, iCell, iA, iB; uniform vec4 ext; uniform vec3 dir; uniform vec2 grid; uniform float leafK; varying vec2 u0; varying float up, box, lev; void main(){ lev = ${Grove.LEV}; box = iCell.x < 0. ? 1. : 0.; vec2 p = iPos.xz + vec2(-dir.y, dir.x) * position.x * iPos.w * iCell.z + dir.xy * position.y * iPos.w * dir.z; gl_Position = vec4((p - ext.xy) * ext.zw * 2. - 1., 0., 1.); up = uv.y;
        float k = mod(floor((atan(-dir.x, -dir.y) - iCell.w) / .7853982 + .5), 8.), m = step(3.5, k), x = m > .5 ? uv.x : 1. - uv.x; u0 = box > .5 ? uv : vec2((iCell.x + k - 4. * m + mix(.004, .996, x)) / grid.x, 1. - (iCell.y + 1. - uv.y) / grid.y); }`, // the shadow falls away from the sun, so the picture is seen from behind
      fragmentShader: 'varying vec2 u0; varying float up, box, lev; uniform sampler2D map; void main(){ vec4 t = texture2D(map, u0, -.4 + .95 * up); float a = box > .5 ? smoothstep(0., .18, u0.x) * smoothstep(1., .82, u0.x) * smoothstep(1., .75, u0.y) : max(t.g * lev, t.a); /* leaves still on, or the bare tree */ gl_FragColor = vec4(1. - smoothstep(.06, .95, a) * .91, 1., 1., 1.); }' });
    const lm = shared.litter ??= new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { ext: { value: null } }, // a soft round of fallen leaves under each tree, blown a little to one side
      // Red stores cast shadows. Green and blue are windblown leaf litter.
      // Use alpha for contact at the actual trunk, independent of sun and season.
      vertexShader: `attribute vec4 iPos, iLit; uniform vec4 ext;
        varying vec2 q, l, root;
        void main(){
          q = vec2(position.x * 2., position.y * 2. - 1.);
          l = iLit.xy;
          vec2 off = (q + vec2(.12, .08)) * iLit.z;
          root = iPos.w > 0. ? off : vec2(100.);
          gl_Position = vec4((iPos.xz + off - ext.xy) * ext.zw * 2. - 1., 0., 1.);
        }`,
      fragmentShader: `varying vec2 q, l, root;
        void main(){
          float d = l.x * (1. - smoothstep(.25, 1., length(q)));
          float canopy = 1. - smoothstep(.05, .84, length(q + vec2(.12, .08)));
          float occlusion = canopy * (.34 * step(length(root), 90.) + .60 * exp(-dot(root, root) * .73));
          gl_FragColor = vec4(1., 1. - d, 1. - d * l.y, 1. - occlusion);
        }` });
    m.uniforms.ext.value = U.ext.value; m.uniforms.dir.value.set(-dir.x / l, -dir.z / l, Math.min(6.5, l / dir.y)); const old = r.getRenderTarget(), ac = r.autoClear, sc = shared.shadeScene ??= new THREE.Scene(), cam = shared.pass.cam; r.autoClear = false; r.setRenderTarget(rt);
    for (const s of [...this.sprites, ...this.grove.shades || []]) { m.uniforms.map.value = s.tex?.value || s.map; m.uniforms.leafK.value = U.leafK.value; m.uniforms.grid.value.set(s.cols, s.rows); const me = new THREE.Mesh(s.geo, m); me.frustumCulled = false; sc.add(me); r.render(sc, cam); if (s.geo.attributes.iLit) { lm.uniforms.ext.value = U.ext.value; me.material = lm; r.render(sc, cam); } sc.remove(me); }
    if (this.season.litter.amount) { const g = this.banks(); if (g) { lm.uniforms.ext.value = U.ext.value; const me = new THREE.Mesh(g, lm); me.frustumCulled = false; sc.add(me); r.render(sc, cam); sc.remove(me); } } r.setRenderTarget(old); r.autoClear = ac;
  }

  /* ---- ground */
  terrain() {
    const s = this.site, m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0, envMapIntensity: .75 }), t = this.t; if (this.course) m.defines = { ...m.defines, COURSE: 1 };
    if (!this.q.flat) m.roughnessMap = t.grain ??= surfaceGrain();
    m.onBeforeCompile = s => {
      if (Golf.refine) s.fragmentShader = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', groundShadows);
      this.bind(s, 'tint prop shade sunDir sunCol ext shadeK wet dew near noiseT coast time cloud ball cutCup mow litA litB litM flowers' + (this.course ? ' kind' : '')); const G = ART.grass; Object.assign(s.uniforms, { turf: { value: t.turf }, turfN: { value: t.turfN }, sandT: { value: t.sand }, sandN: { value: t.sandN }, pathT: { value: t.concrete }, rockT: { value: t.rock }, rockN: { value: t.rockN } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp, gn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = position; gn = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 wp, gn; uniform sampler2D tint, prop, kind, shade, turf, turfN, sandT, sandN, pathT, noiseT, rockT, rockN; uniform vec3 sunDir, sunCol; uniform vec4 ext, near; uniform float shadeK, wet, dew, coast, time, cloud; uniform vec3 ball, cutCup; vec4 gProp; float gD, shV, gRock, gBeach, gWet, gPud, gGrass, gFuzz; vec3 gTri, gEdge; vec2 gLay; uniform vec2 mow; ${CLOUD} ${MACRO} ${MOW}
${Season.GROUND}`)
        .replace('#include <map_fragment>', `vec2 delta = wp.xz - cutCup.xy;
          if (dot(delta, delta) < cutCup.z) discard;
          vec2 muv = (wp.xz - ext.xy) * ext.zw; gProp = texture2D(prop, muv); vec3 raw = texture2D(tint, muv).rgb, base = mix(vec3(dot(raw, vec3(.3, .59, .11))), raw, .91) * vec3(.84, .96, .90); gD = length(cameraPosition - wp); vec3 V0 = (cameraPosition - wp) / gD; gRock = gBeach = gPud = 0.; gFuzz = 1.; gEdge = vec3(0.); gWet = wet;
          vec2 r1 = mat2(.8, -.6, .6, .8) * wp.xz; float rough = smoothstep(.45, .9, gProp.r);
          vec3 d1 = texture2D(turf, wp.xz * mix(1.35, .62, rough)).rgb, d2 = texture2D(turf, r1 * .31).rgb, d3 = texture2D(turf, wp.xz * .063 + .3).rgb; vec3 mean = vec3(.1044, .1665, .019);
          float l1 = dot(d1, vec3(.4,.5,.1)) / .127, l2 = dot(d2, vec3(.4,.5,.1)) / .127, l3 = dot(d3, vec3(.4,.5,.1)) / .127; float nearK = exp(-gD * .045);
          vec3 grassC = base * mix(1., l1, mix(.35, .95, nearK)) * ${G ? 'mix(1., l2, mix(.50, .78, rough)) * mix(1., l3, .34)' : 'mix(1., l2, .42) * mix(1., l3, .22)'}; grassC *= mix(vec3(1.), d1 / max(l1, .2) / mean, .30 * nearK);
          float st = (gProp.a - .5) * 1.64; gLay = vec2(0.);
          ${G ? `gLay = mowAt(muv) * st; vec2 vh = normalize(V0.xz + 1e-5); float graze = smoothstep(.8, .05, V0.y), away = -dot(gLay, vh); // the mower lays the grass over: seen from behind it is light, into the tips it is dark, so the stripes swap as you turn round
          grassC *= macroAt(wp.xz, mix(.75, 1.5, rough)); grassC *= 1. + st * .03 + away * mix(.14, .22, graze); grassC = mix(grassC, grassC * vec3(1.09, 1.05, .80), clamp(away, 0., 1.) * .32);
          { vec2 so = normalize(sunDir.xz + 1e-4) * .45 * ext.zw, vo = vh * .40 * ext.zw; float rs = smoothstep(.45, .9, texture2D(prop, muv + so).r), rv = smoothstep(.45, .9, texture2D(prop, muv - vo).r); // rough stands above the cut: it shades the fairway on its sunny side, catches light on the other, and shows a dark face towards the eye
            grassC *= 1. - .32 * max(rs - rough, 0.) * shadeK + .14 * max(rough - rs, 0.) - .22 * max(rv - rough, 0.); }` : 'grassC *= 1. + st * mix(.05, .20, smoothstep(.5, .02, V0.y)) * mix(.5, 1., smoothstep(4., 30., gD)); grassC = mix(grassC, grassC * vec3(1.1, 1.06, .78), max(st, 0.) * .35);'}
          vec3 sandC = raw * mix(1., dot(texture2D(sandT, wp.xz * .45).rgb, vec3(.33)) / .20, .5); // Soft rake lines follow a curved sweep. Fade out before the grooves alias.
          float comb = wp.x * .81 + wp.z * .59 + .14 * sin(wp.z * .81);
          float rake = sin(comb * 112.) * (1. - smoothstep(.002, .031, fwidth(comb)));
          sandC *= 1. + rake * (.053 + .031 * cos(comb * 7.));
          vec3 pathC = raw * mix(1., dot(texture2D(pathT, wp.xz * .6).rgb, vec3(.33)) / .062, .5);
          vec4 nz = texture2D(noiseT, wp.xz / 700.), nf = texture2D(noiseT, wp.xz / 110.);
          // Individual mower tracks sit inside the larger pattern. Fade the
          // fine cut at grazing angles before it drops below the pixel grid.
          vec2 across = vec2(-gLay.y, gLay.x);
          float track = dot(wp.xz, across / max(length(across), .001)) * .62;
          float trackWeight = (1. - smoothstep(.14, .48, fwidth(track))) * (1. - rough) * min(1., abs(st) * 3.);
          grassC *= 1. + (.035 * cos(track * 6.28318) - .033 * smoothstep(.74, 1., cos(track * 12.566))) * trackWeight;
          grassC *= mix(vec3(.96, .96, 1.), vec3(1.05, 1.04, .95), .32 * nf.r + .68 * nz.g);
          #ifdef COURSE
            vec4 kd = texture2D(kind, muv); gFuzz = 1. - .88 * kd.a;
            float aa = clamp(fwidth(gProp.g) * .56 + .025, .025, .26), bunk = smoothstep(.5 - aa, .5 + aa, gProp.g + (nf.r - .5) * .24 + (nz.g - .5) * .12), lip = smoothstep(.10, .48, gProp.g) * (1. - bunk);
            // bunker faces: which way is into the sand, so the wall on the sun side shades the sand below it and the far wall catches the light
            if (gProp.g > .02 && gProp.g < .98) { vec2 sg = vec2(texture2D(prop, muv + vec2(.3 * ext.z, 0.)).g, texture2D(prop, muv + vec2(0., .3 * ext.w)).g) - gProp.g; float sl = length(sg), rim = smoothstep(.42, .62, gProp.g) * (1. - smoothstep(.72, .97, gProp.g)) * smoothstep(.01, .05, sl); vec2 into = sg / max(sl, 1e-4); float toSun = dot(into, normalize(sunDir.xz + 1e-4));
              gEdge = vec3(into, rim * bunk * (1. - kd.b)); sandC *= (1. - .30 * gEdge.z) * (1. + .22 * gEdge.z * toSun); lip *= 1. + .6 * smoothstep(.3, .5, gProp.g); }
            // cart paths: a crisp edge near the camera, a shaded kerb and worn grass along it
            float pa = clamp(fwidth(gProp.b) * .55 + .035, .035, .28), pth = smoothstep(.5 - pa, .5 + pa, gProp.b + (nf.g - .5) * .10), wear = smoothstep(.04, .45, gProp.b) * (1. - pth); grassC = mix(grassC, grassC * vec3(1.10, .97, .70) * .80, wear * .85); pathC *= 1. - .28 * pth * (1. - smoothstep(.5, .72, gProp.b)); gProp.b = pth; gBeach = smoothstep(.35, .65, kd.b + (nf.g - .5) * .5) * (1. - bunk); float inSand = smoothstep(.5, .92, gProp.g); gProp.g = max(bunk, gBeach);
            grassC = mix(grassC, base * mix(1., dot(texture2D(turf, wp.xz * 4.3).rgb, vec3(.4,.5,.1)) / .127, .40 * exp(-gD * .10)) * mix(1., l2, .16) * (1. + st * .155), kd.a); // shaved turf: fine grain, faint mowing lines
            grassC = mix(grassC, base * mix(.6, 1.4, l2 * .5) * mix(.72, 1.28, nf.b) * mix(.85, 1.15, nz.r), kd.g * .6) * (1. - .45 * lip); sandC *= mix(.82 + .18 * inSand, 1., gBeach);
            gRock = max(smoothstep(.35, .65, kd.r + (nz.b - .5) * .6 + (nf.r - .5) * .3), smoothstep(.80, .60, gn.y + (nz.r - .5) * .20)) * (1. - bunk) * coast; gTri = pow(abs(gn), vec3(4.)); gTri /= gTri.x + gTri.y + gTri.z;
            if (gRock > .004) { vec3 q = wp * .17; vec3 rk = texture2D(rockT, q.zy).rgb * gTri.x + texture2D(rockT, q.xz).rgb * gTri.y + texture2D(rockT, q.xy).rgb * gTri.z; float big = dot(texture2D(rockT, vec2(wp.x + wp.z, wp.y * 1.6 + wp.z * .3) * .023).rgb, vec3(.33)) / ROCKL; rk = rk / ROCKL * mix(vec3(.205, .165, .115), vec3(.15, .135, .115), nz.a) * mix(.6, 1.4, big * .5) * mix(.7, 1.1, smoothstep(.1, .8, gn.y)); grassC = mix(grassC, rk, gRock); sandC = mix(sandC, rk, gRock * gBeach); }
            gWet = max(wet, smoothstep(1.3 + nz.a * 1.1, .35, wp.y) * max(gRock, gBeach));
          #endif
          gGrass = (1. - gProp.g) * (1. - gProp.b) * (1. - gRock); ${G && this.q.grass ? 'grassC *= 1. - .34 * smoothstep(.12, .9, gProp.r) * smoothstep(17., 5., gD) - .14 * smoothstep(.02, .3, gProp.r) * smoothstep(4.5, 1.5, gD);' : ''} grassC *= vec3(.91, .974, 1.065); diffuseColor.rgb = mix(mix(grassC, sandC, gProp.g), pathC, gProp.b); vec4 shT = texture2D(shade, muv, -.45); shV = mix(1., shT.r, smoothstep(near.z, near.w, length(wp.xz - near.xy))) * (1. - cloudAt(wp.xz));
          float shelter = (1. - shT.a) * gGrass;
          float soil = smoothstep(.25, .55, shelter + (nf.r + nz.b - 1.) * .31) * smoothstep(.04, .35, shelter);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.108, .061, .027) * (.55 + nf.b + .42 * nz.r), soil * .82);
          diffuseColor.rgb *= 1. - shelter * .58;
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
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(mix(${G ? 'mix(roughness, .82, gGrass)' : 'roughness'}, mix(mix(.80, .6, gProp.g), .34, max(gProp.b, gRock)), gWet), .05, gPud);
          #ifdef USE_ROUGHNESSMAP
            // World coordinates keep the grain continuous across mesh tiles.
            vec4 grain = texture2D(roughnessMap, wp.xz * .88);
            float dry = (1. - gPud) * (1. - smoothstep(18., 78., gD));
            float polish = (grain.g - .5) * .32 + (nz.b + nf.a - 1.) * .13;
            roughnessFactor = clamp(roughnessFactor + dry * (polish - gWet * .14 * gGrass), .05, 1.);
            vec2 grainSlope = (grain.rb * 2. - 1.) * dry * (.09 + .12 * gProp.b + .06 * gProp.g);
            diffuseColor.rgb *= mix(1., grain.a, dry * .54);
          #endif
          if (dew > 0.) {
            float beads = smoothstep(.59, .89, texture2D(noiseT, wp.xz * .535).r);
            float morning = gGrass * (1. - smoothstep(5., 28., gD)) * dew;
            diffuseColor.rgb += vec3(.007,.012,.012) * morning * (.38 + beads);
            roughnessFactor = mix(roughnessFactor, .54, morning * (.18 + .75 * beads));
          }`)
        .replace('#include <normal_fragment_maps>', `{ vec3 t1 = texture2D(turfN, wp.xz * 1.35).xyz * 2. - 1., t2 = texture2D(sandN, wp.xz * .45).xyz * 2. - 1.; vec2 k = mix(t1.xy * .75 * exp(-gD * .05) * gFuzz, t2.xy * .8, max(gProp.g, gProp.b)) * (1. - gPud) * (1. - gRock);
          #ifdef USE_ROUGHNESSMAP
            k = k * (1. - .85 * gProp.b) + grainSlope;
          #endif
          ${G ? 'vec3 t3 = texture2D(turfN, wp.xz * .17 + .4).xyz * 2. - 1.; k += t3.xy * .55 * gFuzz * gGrass * (1. - exp(-gD * .05)); /* a 6 m copy of the turf normals carries on where the fine one fades, so the middle distance is never flat */' : ''} vec3 wn = normalize(inverseTransformDirection(normal, viewMatrix) + vec3(k.x, 0., -k.y) + vec3(gEdge.x, 0., gEdge.y) * 1.1 * gEdge.z);
          #ifdef COURSE
            // Bend a continuous 8 cm rake pattern. Varying a rotation per
            // texel amplifies tiny changes into squares far from the origin.
            float px = fwidth(wp.x) + fwidth(wp.z);
            float rake = gProp.g * (1. - gBeach) * (1. - smoothstep(.015, .06, px));
            if (rake > .01) {
              vec2 rd = vec2(.8, .6);
              float across = dot(wp.xz, vec2(-rd.y, rd.x));
              float bend = .46 * sin(across*.39) + .065 * sin(across*.88);
              float phase = (dot(wp.xz,rd)+bend)*78.;
              float grain = fract(52.982 * fract(dot(floor(wp.xz*810.),vec2(.06711056,.00583715))))-.5;
              float grit = (1.-smoothstep(.001,.004,px))*grain;
              diffuseColor.rgb *= 1. + rake*(.22*grit + .023*cos(phase));
              wn = normalize(wn + vec3(rd.x,0.,rd.y)*(.108*cos(phase)+.14*grit)*rake);
            }
            if (gRock > .004) { vec3 q = wp * .17, rx = texture2D(rockN, q.zy).xyz * 2. - 1., ry = texture2D(rockN, q.xz).xyz * 2. - 1., rz = texture2D(rockN, q.xy).xyz * 2. - 1.; wn = normalize(wn + (vec3(0., rx.y, rx.x) * gTri.x + vec3(ry.x, 0., -ry.y) * gTri.y + vec3(rz.x, rz.y, 0.) * gTri.z) * 1.6 * gRock); }
          #endif
          normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`).replace(...shaded('mix(1., .48, gGrass * (1. - max(gWet, dew)))'))
        .replace('#include <emissivemap_fragment>', `{ vec3 vd = normalize(wp - cameraPosition); float back = pow(max(dot(vd, sunDir), 0.), 4.) * gGrass * mix(1. - shadeK * .8, 1., shV); totalEmissiveRadiance += diffuseColor.rgb * sunCol * back * .085; ${G ? 'float sheen = pow(max(dot(reflect(vd, vec3(0., 1., 0.)), sunDir), 0.), 5.) * smoothstep(.5, .05, -vd.y); totalEmissiveRadiance += (diffuseColor.rgb * 2.2 + .02) * sunCol * sheen * .045 * gGrass * mix(1. - shadeK * .9, 1., shV);' : ''} }`);
    };
    this.ground = new THREE.Group(); this.scene.add(this.ground); if (this.course) return this.courseGround(m);
    const g = new THREE.PlaneGeometry(s.W, s.D, s.W, s.D); g.rotateX(-Math.PI / 2); g.translate(s.X0 + s.W / 2, 0, s.Z0 + s.D / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, this.hData[i]); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; this.ground.add(mesh);
    const skirt = new THREE.Mesh(new THREE.RingGeometry(120, 1400, 48), new THREE.MeshStandardMaterial({ color: 0x35461f, roughness: 1 })); skirt.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(fogColor, gl_FragColor.rgb, exp(-fogDensity * fogDensity * vFogDepth * vFogDepth * 2.));'); }; skirt.rotation.x = -Math.PI / 2; skirt.position.set(0, -.8, -150); this.scene.add(skirt);
  }
  /** square blocks at 0.5, 1 or 2 m spacing, fine where the ball is played; a block's edge follows its coarser neighbour so there are no cracks */
  courseGround(m) {
    this.wearLayer.material(m);
    const s = this.site, B = 16, nx = Math.ceil(s.W / B), nz = Math.ceil(s.D / B), lev = new Uint8Array(nx * nz), H = s.height, X1 = s.X0 + s.W, Z1 = s.Z0 + s.D;
    // bumps on the fairway sharper than a 1 m triangle can follow within a centimetre
    const bent = (x, z) => { const i = Math.max(1, Math.min(s.hw - 2, Math.round(x / s.hres))), j = Math.max(1, Math.min(s.hh - 2, Math.round(z / s.hres))), k = j * s.hw + i, h = s.H[k] * 2; return Math.abs(s.H[k - 1] + s.H[k + 1] - h) + Math.abs(s.H[k - s.hw] + s.H[k + s.hw] - h) > .05; };
    for (let j = 0; j < s.th; j++) for (let i = 0; i < s.tw; i++) { const c = s.codes[j * s.tw + i], k = (j * s.res / B | 0) * nx + (i * s.res / B | 0); if (lev[k] === 2 || c === 6) continue; lev[k] = c === 2 || c === 10 || c === 4 || c === 3 || c === 1 && bent(i * s.res, j * s.res) ? 2 : 1; }
    const step = (a, b) => [2, 1, .5][lev[b * nx + a]], C = 8;
    for (let cz = 0; cz < nz; cz += C) for (let cx = 0; cx < nx; cx += C) {
      const blocks = [];
      let nv = 0, ni = 0; for (let b = cz; b < Math.min(nz, cz + C); b++) for (let a = cx; a < Math.min(nx, cx + C); a++) { const n = B / step(a, b); nv += (n + 1) * (n + 1); ni += n * n * 6; } const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), idx = new Uint32Array(ni); let v = 0, q = 0;
      for (let b = cz; b < Math.min(nz, cz + C); b++) for (let a = cx; a < Math.min(nx, cx + C); a++) {
        const st = step(a, b), n = B / st, x0 = s.X0 + a * B, z0 = s.Z0 + b * B, o = v, nb = (i, j) => i < 0 || j < 0 || i >= nx || j >= nz ? st : step(i, j), W = nb(a - 1, b), E = nb(a + 1, b), N = nb(a, b - 1), S = nb(a, b + 1);
        blocks.push({ x0, z0, st, n, start: q });
        for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
          const x = Math.min(X1, x0 + i * st), z = Math.min(Z1, z0 + j * st), ex = i === 0 ? W : i === n ? E : st, ez = j === 0 ? N : j === n ? S : st; let h = H(x, z);
          if (ex > st) { const t = (j * st) % ex; if (t) h = H(x, z - t) + (H(x, z - t + ex) - H(x, z - t)) * t / ex; } if (ez > st) { const t = (i * st) % ez; if (t) h = H(x - t, z) + (H(x - t + ez, z) - H(x - t, z)) * t / ez; }
          const hx = (H(x + .7, z) - H(x - .7, z)) / 1.4, hz = (H(x, z + .7) - H(x, z - .7)) / 1.4, l = 127 / Math.sqrt(hx * hx + hz * hz + 1); pos[v * 3] = x; pos[v * 3 + 1] = h; pos[v * 3 + 2] = z; nor[v * 4] = -hx * l; nor[v * 4 + 1] = l; nor[v * 4 + 2] = -hz * l; v++;
          if (i < n && j < n) { const k = o + j * (n + 1) + i; idx[q++] = k; idx[q++] = k + n + 1; idx[q++] = k + 1; idx[q++] = k + 1; idx[q++] = k + n + 1; idx[q++] = k + n + 2; }
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); const me = new THREE.Mesh(g, m); me.receiveShadow = true; this.ground.add(me);
      this.wearLayer.register(blocks, g, B);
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
uniform vec4 litA, litB, cuts[4]; uniform vec3 litM; ${Season.LIE}`)
          .replace('#include <begin_vertex>', `float sz = layer.x, wide = 1.; vec2 c2 = mod(inst.xy - cen.xz + sz * .5, sz) - sz * .5 + cen.xz; vec2 uv2 = (c2 - ext.xy) * ext.zw; vec4 pr = textureLod(prop, uv2, 0.);
            float gh = pr.r * 1.275, fade = smoothstep(sz * .5, sz * layer.z, length(c2 - cen.xz));
            #ifdef COURSE
              float nat = textureLod(kind, uv2, 0.).g; gh *= 1. + nat * 2.4; wide += nat * .4; if (any(lessThan(uv2, vec2(0.))) || any(greaterThan(uv2, vec2(1.)))) gh = 0.;
            #endif
            float H = layer.y * gh * inst.w * fade * step(${G ? 'sz > 50. ? .5 : .07' : '.07'}, gh); ${G ? 'float rgh = smoothstep(.5, .85, gh); H *= mix(1., 1.45, rgh) * mix(1., .7, smoothstep(1.15, 2., gh)); { vec2 bd = c2 - ball.xz; H *= mix(.4, 1., smoothstep(.04, .22, length(bd))); } /* rough stands well clear of the cut; it parts round the ball so the ball still shows */' : ''} if (litA.a > 0.) { float lt = litterAt(c2, textureLod(shade, uv2, 0.).gb, pr, 0., litA.a); H *= 1. - .85 * smoothstep(.15, .9, lt); } float ca = cos(inst.z), sa = sin(inst.z);
            // A fine, world-anchored layer around a ball coming to rest.
            // Flatten the blades directly underneath and part the tips.
            if (sz < 1.) H = layer.y * fade * inst.w * smoothstep(.012, .036, length(c2 - ball.xz));
            #ifdef COURSE
              if (sz < 10. && dot(cuts[0].zw,cuts[0].zw) > 0.) {
                for (int i=0;i<4;i++) {
                  vec2 d = c2-cuts[i].xy, v=cuts[i].zw;
                  float len2 = dot(v,v);
                  if (len2>0. && dot(d,d)<.016) {
                    vec2 axis=vec2(dot(d,v)/len2, dot(d,vec2(v.y,-v.x))*24. / sqrt(len2));
                    H *= smoothstep(.7,1.35,dot(axis,axis));
                  }
                }
              }
            #endif
            vec3 q = position; q.xz = mat2(ca, sa, -sa, ca) * q.xz * mix(.8, 1.25, smoothstep(.3, 1., gh)) * wide; float lay = (pr.a - .5) * .9; vec3 transformed = vec3(q.x, position.y * H, q.z); float gust = sin(time * 2.1 + c2.x * .7 + c2.y * .5) * .5 + sin(time * 5.3 + c2.x * 2.1) * .25 + .55; transformed.xz += (wind * gust * .055 + ${G ? 'mowAt(uv2)' : 'vec2(0., 1.)'} * lay * .35) * tip.x * tip.x * H * 6.; transformed.xz = mix(vec2(0.), transformed.xz, step(.0005, H));
            if (sz < 1.) transformed.xz += (c2 - ball.xz) * .29 * tip.x * (1. - smoothstep(.023,.064,length(c2 - ball.xz))) * step(.0005,H);
            transformed += vec3(c2.x, hAt(c2) - .004, c2.y); wp = transformed; vec3 base = textureLod(tint, uv2, 0.).rgb; base = mix(vec3(dot(base, vec3(.3, .59, .11))), base, .91) * vec3(.84, .96, .90); vec4 treeShade = textureLod(shade, uv2, 0.); base *= .22 + .78 * treeShade.a; sh0 = mix(1., treeShade.r, smoothstep(near.z, near.w, length(c2 - near.xy))) * (1. - cloudAt(c2)); vec2 fc = c2 - ball.xz; float bh = ball.y - .0254 - wp.y + position.y * H; gCol = base * (1. - .55 * exp(-dot(fc, fc) / .004) * exp(-max(bh, 0.) * 30.) * step(-.03, bh)) * mix(.39, 1.22, tip.x) * mix(.72, 1.28, tip.y) * mix(vec3(1.), vec3(1.14, 1.05, .82), tip.x * tip.y * .7) * (1. + (pr.a - .5) * .25); ${G ? 'float cl = fract(inst.z * 7.13), cv = fract(inst.z * 3.71); gCol *= macroAt(c2, mix(.75, 1.5, rgh)) * mix(vec3(1.12, 1.02, .80), vec3(.90, 1., 1.10), cl) * mix(.84, 1.16, cv); gCol = mix(gCol, dot(gCol, vec3(.35, .55, .1)) * vec3(1.9, 1.55, .85), rgh * step(.91, tip.y) * tip.x * .51); /* each clump its own green, and a few straw tips in the rough */' : ''}`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 gCol, wp; varying float sh0; float shV; uniform vec3 sunDir, sunCol; uniform float shadeK, wet;').replace('#include <color_fragment>', 'shV = clamp(sh0, 0., 1.); diffuseColor.rgb = max(gCol, 0.) * mix(vec3(1.), vec3(.72, .78, .70), wet);').replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(${G ? '.84' : 'roughness'}, .71, wet);`).replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace(...shaded('mix(.19, .73, wet)'))
          .replace('#include <emissivemap_fragment>', '{ float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 3.) * mix(1. - shadeK * .8, 1., shV); totalEmissiveRadiance += gCol * sunCol * back * .075; }');
      };
      if (this.course) {
        const compile = m.onBeforeCompile;
        m.onBeforeCompile = s => { compile(s); s.uniforms.cuts = this.wearLayer.cuts; };
      }
      const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; me.userData.cen = cen; this.scene.add(me);
      if (size < 1) {
        this.tuft = me; me.userData.height = lay; me.visible = false;
      } else this.blades.push(me);
    };
    if (this.q.grass) { layer(this.q.grass, 9, 9, ART.grass ? .0026 : .0019, .046, .30); layer(this.q.grass, 34, 9, ART.grass ? .0075 : .0055, .062, .26); if (ART.grass && ART.grass3 !== 0 && this.q.grass >= 24000) layer(this.q.grass, 96, 9, .016, .058, .22); /* third layer: rough only, out to 48 m */
      if (this.q.ultra) layer(18000, 4, 6, .0017, .037, .25); }
    layer(this.q.grass ? 420 : 180, .32, 5, .00125, .013, .24);
  }
  settleGrass(cam) {
    const b = this.uni.ball.value, m = this.tuft;
    m.visible = false;
    if (b.distanceToSquared(cam.position) > 100) return;
    const g = this.site.ground(b.x, b.z), lift = b.y - g.h - Phys.R;
    if (lift > .06 || (g.type !== 'rough' && g.type !== 'heavy')) return;
    const depth = Phys.roughDepth(b.x, b.z, g.type);
    m.userData.cen.value.copy(b);
    m.userData.height.value.y = (.013 + depth * .030) * (1 - S01(.0, .06, lift));
    m.visible = true;
  }

  /** things without a sprite that still throw a painted shadow: {x, z, h, w} */
  boxShade(list) { if (!list.length) return; const g = inst(geo(QUAD, [0, 1, 2, 0, 2, 3], THREE.InstancedBufferGeometry), { iPos: new Float32Array(list.flatMap(o => [o.x, 0, o.z, o.h])), iCell: new Float32Array(list.flatMap(o => [-1, 0, o.w / o.h, 0])) }, list.length); this.gone.push(g); this.sprites.push({ geo: g, map: this.t.noise, cols: 1, rows: 1 }); }
  trees() {
    const r = Flora.rng(21), list = [], add = (kind, x, z, h) => list.push({ kind, x, z, h, t: .85 + r() * .3 }); // kinds: 0 live oak, 1 slash pine, 2 bushes, 3 maple or oak, 4 palm, 5 palmetto
    const pick = () => { const a = r(); return a < .32 ? [1, 13 + r() * 9] : a < .62 ? [0, 8 + r() * 6] : a < .86 ? [3, 8 + r() * 6] : [2, 3 + r() * 3]; };
    const belt = (n, f, under = .8) => { for (let i = 0; i < n; i++) { const [x, z] = f(r(), r()), [k, h] = pick(); add(k, x, z, h); if (r() < under) { const k2 = r() < .6 ? 5 : 2; add(k2, x + (r() - .5) * 5, z + (r() - .5) * 5, k2 === 5 ? 1.4 + r() : 2 + r() * 2.2); } } };
    const N = this.q.trees;
    for (const s of [-1, 1]) { belt(120 * N, (a, b) => [s * (76 + b * b * 34), -12 - a * 300]); belt(40 * N, (a, b) => [s * (25 + b * 45), 24 + a * 22]); belt(38 * N, (a, b) => [s * (62 + b * 34), -14 + a * 42]); for (let i = 0; i < 60 * N; i++) add(r() < .6 ? 5 : 2, s * (73 + r() * 5), -18 - r() * 285, 1.3 + r() * 1.4); }
    belt(190 * N, (a, b) => [-125 + a * 250, -306 - b * 28]); belt(50 * N, (a, b) => [-40 + a * 80, 26 + b * 20]); for (let i = 0; i < 90 * N; i++) add(r() < .6 ? 5 : 2, -118 + r() * 236, -303 + r() * 4, 1.4 + r() * 1.6);
    for (const [k, x, z, h] of [[0, -67, -70, 11], [0, 66, -52, 12], [1, -64, -120, 19], [1, 69, -112, 21], [0, -66, -200, 12], [1, 64, -232, 20], [4, -60, -36, 10], [4, 61, -84, 11], [4, -62, -158, 11], [4, 30, -190, 9], [4, 66, -140, 10], [5, 33, -142, 1.8], [5, 30, -172, 2], [2, 62, -176, 4]]) add(k, x, z, h);
    this.grove.add(list);
    // dark wall behind the belts so no horizon shows through the trunks
    const back = new THREE.MeshStandardMaterial({ color: 0x2a3a1c, roughness: 1 }); for (const [x, z, w, ry] of [[0, -334, 300, 0], [-114, -150, 380, Math.PI / 2], [114, -150, 380, -Math.PI / 2], [0, 47, 240, Math.PI]]) { const gq = new THREE.PlaneGeometry(w, 7, w * 1.6 | 0, 1), p = gq.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, 2.6 + Math.sin(p.getX(i) * .31) * .8 + Math.sin(p.getX(i) * .83 + 2) * .6 + r() * 1.5); const q = new THREE.Mesh(gq, back); q.position.set(x, 1, z); q.rotation.y = ry; this.scene.add(q); }
  }

  palms() {
    const R = this.site; let mulch; const list = [[-11.5, -3.5, 0, 1], [-16.5, 1.5, 1, 1.05], [-13.2, 6.2, 2, .95], [-23, -6, 2, 1.1], [14.5, -2.5, 1, 1], [19.5, 3.5, 0, 1.1], [26, -7, 2, 1.05], [-7.5, 15.2, 1, .95], [7, 15.4, 2, 1], [15, 15.6, 0, 1.05], [-16, 15.5, 2, 1.1], [-31, -22, 1, 1.15], [34, -24, 0, 1.1]].map(([x, z, k, s], i) => {
      const ring = new THREE.Mesh(new THREE.CircleGeometry(.85, 28), mulch ??= new THREE.MeshStandardMaterial({ map: this.t.sand, color: 0x8a6a4c, roughness: 1 })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, R.height(x, z) + .03, z); ring.receiveShadow = true; this.scene.add(ring); return { kind: 4, x, z, h: (8.8 + k * 1.1) * s, t: 1, yaw: i * 1.9 };
    }); this.grove.add(list);
  }

  /* ---- still water: the range pond, and the ponds of an inland course (each {p: outline, y: surface}) */
  water() { const P = this.site.POND, w = this.waterMesh = new THREE.Mesh(new THREE.CircleGeometry(1.35, 64).rotateX(-Math.PI / 2), this.pondMat()); w.position.set(P.x, P.y, P.z); w.scale.set(P.rx, 1, P.rz); this.scene.add(w); }
  ponds() { const p = [], ix = []; for (const { p: o, y } of this.site.ponds || []) { const k = p.length / 3, c = o.map(q => v2(...q)); if (THREE.ShapeUtils.isClockWise(c)) c.reverse(); for (const q of c) p.push(q.x, y, q.y); for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(c, [])) ix.push(k + a, k + d, k + b); } if (p.length) this.scene.add(this.waterMesh = new THREE.Mesh(geo({ position: [p, 3], normal: [p.map((_, i) => +(i % 3 === 1)), 3] }, ix), this.pondMat())); }
  /** Low stone parapets and a tapered arch. All masonry in one draw per span. */
  stoneBridge(bridge) {
    const { a, b, w } = bridge, dx = b[0] - a[0], dz = b[1] - a[1], length = hyp(dx, dz);
    const steps = Math.ceil(length / .48), step = length / steps, rng = Flora.rng(89);
    const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ roughness: .93 }), 5 * steps);
    const stone = new THREE.Object3D(), color = new THREE.Color();
    let i = 0;
    function block(x, y, z, width, height, depth, tint) {
      stone.position.set(x, y, z);
      stone.scale.set(width, height, depth);
      stone.updateMatrix();
      blocks.setMatrixAt(i, stone.matrix);
      blocks.setColorAt(i++, color.set(tint).multiplyScalar(.82 + .32 * rng()));
    }
    for (let j = 0; j < steps; j++) {
      const t = (j + .5) / steps, z = length * t, y = Course.deckHeight(bridge, t);
      const depth = .36 + 3 * Math.pow(Math.abs(2 * t - 1), 4);
      stone.rotation.x = -Math.atan((Course.deckHeight(bridge, (j + 1) / steps) - Course.deckHeight(bridge, j / steps)) / step);
      block(0, y - depth / 2, z, w, depth, step + .035, 0xaaa390);
      for (const side of [-1, 1]) {
        const x = side * (w / 2 - .12);
        block(x, y + .11, z, .25, .27, step + .01, 0x918c7f);
        block(x, y + .28, z, .31, .10, step + .006, 0xd0c7b3);
      }
    }
    blocks.position.set(a[0], 0, a[1]);
    blocks.rotation.y = Math.atan2(dx, dz);
    blocks.castShadow = blocks.receiveShadow = true;
    this.scene.add(blocks);
  }
  bridges() {
    if (this.site.id === 'augusta-12' && window.GoldenBell) return;
    const wood = new THREE.MeshStandardMaterial({ map: this.t.planks, normalMap: this.t.planksN, roughness: .85 });
    for (const bridge of this.site.bridges || []) {
      if (bridge.rise) { this.stoneBridge(bridge); continue; }
      const { a, b, ya, yb, w } = bridge;
      const g = new THREE.Group(), l = hyp(b[0] - a[0], yb - ya, b[1] - a[1]), box = (x, y, z, sx, sy, sz) => { const me = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), wood); me.position.set(x, y, z); me.castShadow = me.receiveShadow = true; g.add(me); }; box(0, -.12, 0, w, .24, l); for (const s of [-1, 1]) { box(s * (w / 2 - .06), .42, 0, .10, .08, l); box(s * (w / 2 - .06), .08, 0, .14, .14, l); const n = Math.max(2, Math.round(l / 1.8)); for (let i = 0; i <= n; i++) box(s * (w / 2 - .06), .2, (i / n - .5) * (l - .15), .10, .5, .10); }
      g.position.set((a[0] + b[0]) / 2, (ya + yb) / 2, (a[1] + b[1]) / 2); g.lookAt(b[0], yb, b[1]); this.scene.add(g);
    }
  }
  pondMat() {
    const m = new THREE.MeshPhysicalMaterial({ color: 0x1d2d2a, roughness: .06, metalness: 0, envMapIntensity: 1.25 }), U = this.uni;
    this.grounds.water();
    const mirror = this.q.reflect;
    m.onBeforeCompile = s => {
      this.bind(s, 'time wind splash hMap hx' + (mirror ? ' mirrorMap mirrorVP waterHeight' : ''));
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `
        #include <common>
        varying vec3 wp; uniform float time; uniform vec2 wind; uniform vec4 splash;
        ${HEIGHT}
        ${mirror ? 'uniform sampler2D mirrorMap; uniform mat4 mirrorVP; uniform float waterHeight;' : ''}`)
        .replace('#include <normal_fragment_maps>', `
        vec2 flow = vec2(.13 + .06 * sin(wp.z * .21), .06 * cos(wp.x * .25)) + .18 * wind;
        vec2 p = wp.xz - flow * time;
        vec2 n = vec2(0.); float f = 1.1, a = .008 + .003 * length(wind), th = .4;
        for (int i = 0; i < 7; i++) {
          vec2 d = vec2(cos(th), sin(th));
          n += d * cos(dot(p, d) * f + time * (.7 + f * .35) + float(i) * 1.7 + sin(dot(p, d.yx) * f * .37 + float(i))) * a;
          f *= 1.63; a *= .86; th += 2.1;
        }
        vec2 ray = wp.xz - splash.xy;
        float age = time - splash.z, r = length(ray), ring = r - age * 1.16;
        if (age >= 0. && age < 4.) n += ray / max(.001, r) * sin(33. * ring) *
          exp(-ring * ring * 6. - age * 1.15) * .32 * splash.w;
        n *= mix(1., .28, smoothstep(40., 160., distance(wp, cameraPosition)));
        float depthM = max(.0, wp.y - hAt(wp.xz));
        float shoal = exp(-2.5 * depthM);
        float caustic = .5 + .5 * sin(n.x * 51. + sin(wp.x * 2. + n.y * 96.) + n.y * 67.);
        diffuseColor.rgb = mix(vec3(.009, .048, .049), vec3(.112, .136, .077) * (.9 + .19 * caustic), shoal);
        normal = normalize((viewMatrix * vec4(normalize(vec3(n.x, 1., n.y)), 0.)).xyz);
      `).replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        vec3 rd = reflect(normalize(wp - cameraPosition), inverseTransformDirection(normal, viewMatrix));
        reflectedLight.indirectSpecular *= mix(vec3(.16, .22, .12), vec3(1.), smoothstep(.05, .34, rd.y));
        ${mirror ? `if (abs(wp.y - waterHeight) < .18) {
          vec4 pt = mirrorVP * vec4(wp, 1.);
          vec2 tc = .5 + .5 * pt.xy / max(.001, pt.w) + n * vec2(.13, .25);
          float edge = min(min(tc.x, 1. - tc.x), min(tc.y, 1. - tc.y));
          // Wind and the ball's wake break up reflections. Select the
          // footprint explicitly so fine ripples don't flicker as we pan.
          float chop = min(1., length(wind) * .11 + length(n) * 5.);
          float lod = .08 + 1.45 * chop + .55 * smoothstep(60., 175., distance(wp, cameraPosition));
          vec3 reflected = textureLod(mirrorMap, tc, lod).rgb;
          float fresnel = .078 + .63 * pow(1. - clamp(rd.y, 0., 1.), 3.6);
          reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular,
            min(reflected, vec3(2.5)) * fresnel, .92 * smoothstep(0., .045, edge) * (1. - .42 * shoal));
        }` : ''}
      `);
    };
    m.customProgramCacheKey = () => 'ripples-v2-' + mirror;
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
    // All holes sharing a coastal mesh use its local origin, even after
    // switching between courses in different map projections.
    const g = s.geo, key = Course.farKey(s.id.replace(/-\d+$/, ''));
    const O = shared.origins[key] ??= [Math.round(g.e), Math.round(g.n)];
    this.oceanOrigin = O;
    const none = shared.noShore ??= shoreMap(() => false, 2, 2, 2, 90), u = { time: U.time, sunDir: U.sunDir, sunCol: U.sunCol, ext: U.ext, hMap: U.hMap, hx: U.hx, shade: U.shade, shadeK: U.shadeK, noiseT: U.noiseT, wind: U.wind, shoreN: { value: near }, shoreF: { value: none }, farBox: { value: v4(0, 0, 1, 1) }, place: { value: v4(g.e - O[0], g.n - O[1], Math.cos(g.rot), Math.sin(g.rot)) }, sky: { value: null }, waveT: { value: shared.waves.texture }, foamT: { value: shared.foam.texture }, fogC: { value: this.scene.fog.color }, fogD: { value: 0 } };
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
          float F = .02 + .98 * pow(1. - nv, 5. * exp(-2.69 * sg)) / (1. + 22.7 * pow(sg, 1.5)); vec3 rd = reflect(-v, n); rd.y = abs(rd.y) + sg * .55; vec3 refl = min(skyL(normalize(rd), 1.5 + sg * 9.), vec3(2.4)) * vec3(.70, .84, .96);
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
          float x = fogD * D * mix(.68, 1., smoothstep(.00095, .0021, fogD)); col = mix(col, fogC, 1. - exp(-min(x * x, x * (.28 + 8. * smoothstep(.0009, .003, fogD))))); float al = mix(smoothstep(0., 2., sF), smoothstep(.0, .28, deep), step(.001, inS)); if (al < .004) discard; gl_FragColor = vec4(col, max(al, foam * smoothstep(0., .04, deep))); }` });
    const me = this.sea = new THREE.Mesh(shared.seaGeo, m); me.frustumCulled = false; this.scene.add(me);
  }

  /* ---- land beyond the hole: surveyed coast or mountain skyline. One mesh in east/north metres, turned to suit each hole */
  farLand() {
    const id = this.site.id.replace(/-\d+$/, ''), s = this.site, g = s.geo; this.waits.push((async () => {
      const key = Course.farKey(id);
      if (!key) return this.woods();
      const F = await (shared.far[key] ??= Course.far(id).then(d => this.buildFar(d, key === 'banff')));
      if (this.dead) return;
      const grp = new THREE.Group(), c = Math.cos(g.rot), sn = Math.sin(g.rot), e = g.e - F.origin[0], n = g.n - F.origin[1], M = new THREE.Matrix4().set(c, 0, sn, -(e * c - n * sn), 0, 1, 0, 0, -sn, 0, c, e * sn + n * c, 0, 0, 0, 1); // x east, z south
      for (const o of F.parts) { const me = new THREE.Mesh(o.geo, this.farMat(F, o)); grp.add(me); } grp.matrixAutoUpdate = false; grp.matrix.copy(M); this.scene.add(grp);
      const p = V(), r = Flora.rng(6), list = [], far = (this.q.trees > .6 ? 900 : 500), X1 = s.X0 + s.W, Z1 = s.Z0 + s.D, pied = s.region === 'piedmont'; for (const [x, y, z, h] of F.woods) { p.set(x, y, z).applyMatrix4(M); const d = hyp(Math.max(s.X0 - p.x, p.x - X1, 0), Math.max(s.Z0 - p.z, p.z - Z1, 0)), q = r(), w = r(); if (d < 4 || d > far || q > this.q.trees) continue; list.push({ kind: F.alpine ? 1 : pied ? w < .5 ? 3 : 1 : w < .4 ? 0 : 1, x: p.x, y: p.y, z: p.z, h: h * (pied ? 1.3 : 1), t: .8 + w * .35 }); } this.grove.add(list, false);
      if (this.seaMat) {
        this.seaMat.uniforms.shoreF.value = F.shore;
        this.seaMat.uniforms.farBox.value.copy(F.box);
      }
    })().catch(e => console.warn('no surroundings', e)));
  }
  /** inland there is nothing to see past the trees: the ground runs on from the hole's edge under a belt of woodland */
  woods() {
    const s = this.site, H = s.height, X1 = s.X0 + s.W, Z1 = s.Z0 + s.D, P = [], N = [], C = [], I = [], r = Flora.rng(13), at = (x, z) => H(Math.max(s.X0, Math.min(X1, x)), Math.max(s.Z0, Math.min(Z1, z))), rim = []; for (let x = s.X0; x < X1; x += 8) rim.push([x, s.Z0, 0, -1]); for (let z = s.Z0; z < Z1; z += 8) rim.push([X1, z, 1, 0]); for (let x = X1; x > s.X0; x -= 8) rim.push([x, Z1, 0, 1]); for (let z = Z1; z > s.Z0; z -= 8) rim.push([s.X0, z, -1, 0]);
    const cx = s.X0 + s.W / 2, cz = s.Z0 + s.D / 2, mean = rim.reduce((a, [x, z]) => a + H(x, z), 0) / rim.length, out = [0, 30, 120, 500, 4000], n = rim.length; for (const d of out) for (const [x, z] of rim) { const l = hyp(x - cx, z - cz), k = 1 + d / l, h = H(x, z); P.push(cx + (x - cx) * k, h + (mean - h) * S01(10, 400, d) - (d ? 0 : .3), cz + (z - cz) * k); N.push(0, 1, 0); C.push(...(d < 60 ? [.055, .085, .028] : [.030, .050, .018])); }
    for (let j = 0; j < out.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; I.push(a, b, a + n, b, b + n, a + n); } const g = geo({ position: [P, 3], normal: [N, 3], color: [C, 3] }, I), me = new THREE.Mesh(g, this.dye(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), 'floor')); me.receiveShadow = true; this.scene.add(me);
    const wall = (d, top) => { const p = [], c = [], ix = []; for (let i = 0; i <= n * 4; i++) { const u = i / 4, k = Math.floor(u) % n, f = u % 1, a = rim[k], b = rim[(k + 1) % n], x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f, l = hyp(x - cx, z - cz), q = 1 + d / l, h = at(x, z), g = h + (mean - h) * S01(10, 400, d), t = top * (.8 + .22 * Math.sin(u * .9) * Math.sin(u * .37 + 1) + r() * .16); p.push(cx + (x - cx) * q, g - 2, cz + (z - cz) * q, cx + (x - cx) * q, g + t, cz + (z - cz) * q); c.push(.012, .018, .008, .034, .056, .020); if (i) { const o = i * 2; ix.push(o - 2, o, o - 1, o, o + 1, o - 1); } } const me = new THREE.Mesh(geo({ position: [p, 3], normal: [p.map((_, i) => +(i % 3 === 1)), 3], color: [c, 3] }, ix), this.dye(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), 'woods')); this.scene.add(me); }; wall(120, 16); wall(420, 24); wall(1300, 42); // solid tree lines behind the sprites
    const list = [], per = 2 * (s.W + s.D), add = (d0, d1, gap) => { for (let i = 0; i < per / gap * this.q.trees; i++) { const [x, z] = rim[r() * n | 0], d = d0 + r() * (d1 - d0), l = hyp(x - cx, z - cz), px = cx + (x - cx) * (1 + d / l) + (r() - .5) * 9, pz = cz + (z - cz) * (1 + d / l) + (r() - .5) * 9, w = r(), kind = w < .66 ? 3 : 1; if (px > s.X0 && px < X1 && pz > s.Z0 && pz < Z1) continue; list.push({ kind, x: px, z: pz, y: at(px, pz) + (mean - at(px, pz)) * S01(10, 400, d), h: kind === 1 ? 19 + r() * 9 : 14 + r() * 10, t: .75 + r() * .33 }); } }; add(2, 14, 3.2); add(14, 45, 2.6); add(45, 110, 3); for (let i = 0; i < per / 2.4 * this.q.trees; i++) { const [x, z] = rim[r() * n | 0], d = 3 + r() * r() * 34, l = hyp(x - cx, z - cz), px = cx + (x - cx) * (1 + d / l) + (r() - .5) * 9, pz = cz + (z - cz) * (1 + d / l) + (r() - .5) * 9; if (px > s.X0 && px < X1 && pz > s.Z0 && pz < Z1) continue; const y = at(px, pz), big = r() < .3; list.push({ kind: big ? 3 : 2, x: px, z: pz, y: y + (mean - y) * S01(10, 400, d), h: big ? 5 + r() * 5 : 1.6 + r() * 2.6, t: .8 + r() * .3 }); } this.grove.add(list, false);
  }
  farMat(F, o) {
    const m = this.dye(new THREE.MeshStandardMaterial({ roughness: .95, envMapIntensity: .7, vertexColors: true }), 'hills'), hole = { value: o.outer || this.uni.ext.value }, g = this.site.geo, place = { value: o.outer ? v4(0, 0, 1, 0) : v4(g.e - F.origin[0], g.n - F.origin[1], Math.cos(g.rot), Math.sin(g.rot)) };
    if (F.alpine) m.defines = { ...m.defines, ROCKIES: 1 };
    m.onBeforeCompile = s => { s.uniforms.hole = hole; s.uniforms.place = place; s.uniforms.noiseT = this.uni.noiseT; s.uniforms.sunDir = this.uni.sunDir; // sink below whatever more detailed land lies inside `hole`
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 hole, place; varying vec2 q; varying float inn, altitude;').replace('#include <begin_vertex>', `#include <begin_vertex>
        altitude = position.y; q = position.xz; vec2 d = vec2(position.x - place.x, -position.z - place.y), l = vec2(d.x * place.z - d.y * place.w, -d.x * place.w - d.y * place.z), m = (l - hole.xy) * hole.zw, e = min(m, 1. - m) / abs(hole.zw); inn = min(e.x, e.y); transformed.y -= smoothstep(-2., 14., inn) * 5.;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 q; varying float inn, altitude; uniform sampler2D noiseT; uniform vec3 sunDir;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (inn > 16.) discard;
          // Large ridges, smaller tree belts and exposed faces on the far side of the bay.
          vec2 uvHill = q / 24600.;
          vec3 ridge = texture2D(noiseT, uvHill).rgb;
          vec3 wood = texture2D(noiseT, q / 5700.).rgb;
          float valley = ridge.r * .56 + wood.g * .30 + texture2D(noiseT, q / 1450.).r * .14;
          float slope = 1. - abs(inverseTransformDirection(normalize(vNormal), viewMatrix).y);
          float bluff = smoothstep(.035, .19, slope + (ridge.g - .5) * .15);
          float hill = smoothstep(600., 2400., vFogDepth);
          float dir = dot(vec2(dFdx(ridge.b), dFdy(ridge.b)), normalize((viewMatrix * vec4(sunDir, 0.)).xy + .001));
          #ifdef ROCKIES
            // Height is relative to the Bow valley. Keep the snow on
            // high shelves and expose the steeper limestone faces.
            vec2 strata = vec2(dot(q, vec2(.8,.6)), altitude + dot(q, vec2(.18,-.12)));
            vec3 grain = texture2D(noiseT, strata / vec2(950., 330.)).rgb;
            float ledges = grain.r * .46 + grain.b * .26 + wood.b * .28;
            float height = altitude + (valley - .5) * 325. + (ledges - .5) * 220.;
            float rock = max(smoothstep(580., 870., height), smoothstep(.065, .32, slope + (ledges - .5) * .14));
            float snow = smoothstep(1090., 1320., height) * (1. - smoothstep(.18, .43, slope));
            vec3 stone = mix(vec3(.058,.063,.073), vec3(.31,.32,.32), smoothstep(.13,.92,ledges));
            vec3 forest = mix(vec3(.018,.042,.035), vec3(.065,.115,.075), wood.g);
            diffuseColor.rgb = mix(mix(forest, stone, rock), vec3(.81,.87,.91), snow);
            diffuseColor.rgb *= mix(.58, 1.32, valley) * (1. + clamp(dir * 5., -.23, .23));
          #else
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .129, .078), bluff * hill * .68);
          diffuseColor.rgb *= mix(.48, 1.48, valley) * (1. + hill * clamp(dir * 6., -.33, .33));
          diffuseColor.rgb *= mix(vec3(.64, .86, .88), vec3(1.08, 1.06, .89), smoothstep(.31, .69, valley));
          #endif
        `)
        .replace('#include <fog_fragment>', `
          // Preserve relief through clear coastal air. Keep weather visibility
          // in sync with the foreground in fog, storms and early morning.
          float haze = fogDensity * vFogDepth;
          float storm = smoothstep(.00083, .0026, fogDensity);
          #ifdef ROCKIES
            haze *= mix(.40, 1., storm);
          #endif
          float aerial = 1. - exp(-min(haze * haze, haze * (.146 + 8. * storm)));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * mix(vec3(.77,.86,.997), vec3(1.), storm), aerial);`);
    };
    this.gone.push(m);
    return m;
  }
  buildFar(data, alpine = false) {
    // Keep coordinates small on the GPU. The coast shares an origin with the
    // ocean shader. Inland courses have their own origin and height datum.
    const sea = this.sea_, { e, n } = this.site.geo;
    const origin = sea ? this.oceanOrigin : [Math.round(e), Math.round(n)];
    const parts = [], L = data.levels.map(l => ({ ...l, e0: l.e0 - origin[0], n0: l.n0 - origin[1] }));
    L.forEach((f, li) => {
      const { w, h, res, H, rgb } = f, C = 60, land = k => !sea || H[k] > .02; let outer = null; if (li) { const p = L[li - 1]; outer = v4(p.e0, -p.n0, 1 / (p.w * p.res), 1 / (p.h * p.res)); }
      for (let cy = 0; cy < h - 1; cy += C) for (let cx = 0; cx < w - 1; cx += C) {
        const nx = Math.min(C, w - 1 - cx), ny = Math.min(C, h - 1 - cy), P = [], N = [], Q = [], I = []; let any = false;
        for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
          const x = cx + i, y = cy + j, k = y * w + x, dx = (H[k + (x < w - 1 ? 1 : 0)] - H[k - (x ? 1 : 0)]) / (2 * res), dy = (H[k + (y < h - 1 ? w : 0)] - H[k - (y ? w : 0)]) / (2 * res), l = 1 / hyp(dx, dy, 1), z = H[k]; P.push(f.e0 + (x + .5) * res, !sea || z > 0 ? z : Math.min(z, -1.5), -f.n0 + (y + .5) * res); N.push(-dx * l, l, -dy * l);
          if (rgb) { const c = [0, 1, 2].map(q => Math.pow(rgb[k * 3 + q] / 255, 2.2)), m = c[0] * .3 + c[1] * .6 + c[2] * .1; Q.push((m + (c[0] - m) * 1.5) * .84, (m + (c[1] - m) * 1.5) * .72, (m + (c[2] - m) * 1.5) * .50); } /* the aerial picture is hazy blue */ else Q.push(.06, .07, .035);
          if (li && !rgb) { const n = S01(.35, .7, .5 + .25 * Math.sin(x * .7 + y * 1.3) * Math.sin(x * .31 - y * .47) + dy * .9), o = Q.length; Q[o - 3] = .035 + .085 * n; Q[o - 2] = .055 + .045 * n; Q[o - 1] = .022 + .020 * n; } // no survey colour that far out: pine woods, dry grass on the sunny slopes
          if (i < nx && j < ny && (land(k) || land(k + 1) || land(k + w) || land(k + w + 1))) { any = true; const o = j * (nx + 1) + i; I.push(o, o + nx + 1, o + 1, o + 1, o + nx + 1, o + nx + 2); }
        }
        if (any) { const g = geo({ position: [P, 3], normal: [N, 3], color: [Q, 3] }, I); g.userData.keep = true; parts.push({ geo: g, outer }); }
      }
    });
    // Approximate woodland beyond the hole: wherever the aerial picture is dark or green. [east, height, south, size]
    const f = L[0], r = Flora.rng(17), woods = []; if (f.rgb && !this.site.id.startsWith('lofoten-')) for (let y = 1; y < f.h - 1; y++) for (let x = 1; x < f.w - 1; x++) { const k = y * f.w + x, [R, G, B] = f.rgb.subarray(k * 3, k * 3 + 3), l = (R + G + B) / 3, p = S01(125, 78, l) * .55 + S01(0, 10, G - R) * .35 - (f.H[k] < 4 ? 1 : 0); for (let q = 0; q < 2; q++) if (r() < p * .62) { const a = r() - .5, b = r() - .5; woods.push([f.e0 + (x + .5 + a) * f.res, f.H[k] + (a * (f.H[k + 1] - f.H[k - 1]) + b * (f.H[k + f.w] - f.H[k - f.w])) * .5, -f.n0 + (y + .5 + b) * f.res, 8 + r() * 10]); } }
    if (!sea) return { parts, woods, origin, alpine };
    return { parts, woods, origin, shore: shoreMap(i => f.H[i] > .02, f.w, f.h, f.res, 2000), box: v4(f.e0, f.n0, 1 / (f.w * f.res), 1 / (f.h * f.res)) };
  }

  courseTrees() {
    const r = Flora.rng(5); this.grove.add(this.site.trees.map(([x, z, h, kind, cr]) => ({ kind, x, z, h, w: cr ? cr * 2 : 0, t: .88 + r() * .24 })));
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
      const rise = Math.max(.25, inset * .46), top = lo + Math.max(2.6, b.h - rise), wc = b.clubhouse ? hex(this.site.id.startsWith('augusta') ? 0xfffaef : 0xa76d54) : WALL[r() * WALL.length | 0], rc = b.clubhouse ? hex(0x394345) : ROOF[r() * ROOF.length | 0], eave = off(-.55), at = (q, y) => V(q.x, y, q.y); let u = 0;
      if (b.clubhouse) this.grounds.veranda(p, lo, top);
      for (let i = 0; i < n; i++) { const a = p[i], c = p[(i + 1) % n], l = a.distanceTo(c); if (l < .05) continue; const nn = V(c.y - a.y, 0, a.x - c.x).normalize(), k = Math.round(l / 3.4) * 3.4 / l || 0, y0 = lo - 1.5; face([at(a, y0), at(a, top), at(c, top), at(c, y0)], nn, wc, [[0, -1.5], [0, top - lo], [l * k, top - lo], [l * k, -1.5]]); // whole windows per wall
        const e0 = at(eave[i], top - .18), e1 = at(eave[(i + 1) % n], top - .18), r0 = at(ridge[i], top + rise), r1 = at(ridge[(i + 1) % n], top + rise), rn = r0.clone().sub(e0).cross(e1.clone().sub(e0)).normalize(); if (rn.y < 0) rn.negate(); face([e0, r0, r1, e1], rn, rc, [[0, -9], [0, -9], [0, -9], [0, -9]]); face([at(a, top - .02), e0, e1, at(c, top - .02)], V(0, -1, 0), wc.map(v => v * .7), [[0, -9], [0, -9], [0, -9], [0, -9]]); }
      const o = P.length / 3; ridge.forEach(q => { P.push(q.x, top + rise, q.y); N.push(0, 1, 0); C.push(...rc); T.push(0, -9); }); for (const t of THREE.ShapeUtils.triangulateShape(ridge, [])) { const [a, b, c] = t.map(k => ridge[k]); (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) < 0 ? I.push(o + t[0], o + t[2], o + t[1]) : I.push(o + t[0], o + t[1], o + t[2]); }
      sh.push({ x: cx, z: cz, h: top + rise - lo, w: Math.sqrt(area) * 1.1 });
    }
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 wall; varying vec2 wv; varying vec3 facade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwv = wall; facade = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 wv; varying vec3 facade; float glass;').replace('#include <color_fragment>', `#include <color_fragment>
        vec2 c = vec2(fract(wv.x / 3.4) * 3.4, mod(wv.y, 2.9)), a = fwidth(wv) + .01; float on = step(0., wv.y), id = fract(sin(dot(floor(vec2(wv.x / 3.4, wv.y / 2.9)), vec2(12.99, 78.2))) * 43758.5); vec2 hf = vec2(id > .7 ? 1.25 : .62, .68), q = abs(c - vec2(1.7, 1.55)); float fr = on * step(id, .86) * (1. - smoothstep(hf.x + .1 - a.x, hf.x + .1 + a.x, q.x)) * (1. - smoothstep(hf.y + .1 - a.y, hf.y + .1 + a.y, q.y)); glass = fr * (1. - smoothstep(hf.x - a.x, hf.x + a.x, q.x)) * (1. - smoothstep(hf.y - a.y, hf.y + a.y, q.y)) * smoothstep(.0, .05 + a.x, q.x); // Filter the small details out before their spacing aliases.
        float heightPx = fwidth(facade.y), siding = fract(wv.y * 5.5);
        float lap = mix(.80, 1., smoothstep(.02, .28, siding));
        diffuseColor.rgb *= mix(lap, .95, smoothstep(.038, .15, heightPx));
        float base = smoothstep(-.32, .65, wv.y);
        diffuseColor.rgb *= .49 + .51 * base;
        float mullion = smoothstep(.0, .047 + a.y, q.y);
        glass *= .26 + .74 * mullion;
        vec3 pane = mix(vec3(.017, .025, .028), vec3(.066, .109, .145), smoothstep(.92, 2.25, c.y));
        float shade = (1. - smoothstep(.03, .37, q.x - hf.x)) * (1. - smoothstep(.11, .28, q.y - hf.y));
        float shutter = step(.26, id) * step(id, .68) * shade * on * smoothstep(.065, .16, q.x - hf.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.04,.067,.058), shutter);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(.76,.74,.67), fr), pane * (.58 + id * .75), glass);
        // Staggered slate rows fade into the roof color at distance.
        float row = facade.y * 6.;
        vec2 tile = vec2(floor(dot(facade.xz, vec2(2.3, 2.1)) + mod(floor(row), 2.) * .5), floor(row));
        float patina = fract(sin(dot(tile, vec2(32.03, 8.16))) * 11221.);
        float shingle = .65 + .28 * patina + .21 * smoothstep(.08, .35, fract(row));
        if (wv.y < -6.) diffuseColor.rgb *= mix(shingle, .86, smoothstep(.04, .17, heightPx));`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .12, glass);'); };
    const g = geo({ position: [P, 3], normal: [N, 3], color: [C, 3], wall: [T, 2] }, I), me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; this.scene.add(me); this.gone.push(m); this.boxShade(sh);
  }

  // Plant drifts along the wooded banks behind Golden Bell and Azalea.
  // Keep the foliage year-round and draw the flowers only in spring.
  azaleas() {
    const s = this.site, r = Flora.rng(124), { n, green } = s.hole;
    const banks = n === 12 ? [[-42, -10, -14, -14], [-14, -14, 7, -23]]
      : [[-39, -10, -30, 11], [-30, 11, -8, 39], [-36, -16, 3, -32]];
    const bushes = [], blooms = [], colors = [0xfa6da2, 0xc53261, 0xffe4e8, 0xe04976, 0xfb818f];
    for (const [ax, az, bx, bz] of banks) {
      let tint;
      for (let i = 0; i < 84; i++) {
        if (i % 12 === 0) tint = colors[Math.floor(r() * colors.length)];
        const t = i / 84, x = ax + (bx - ax) * t + r() * 5 - 2.5;
        const z = green.cz + az + (bz - az) * t + r() * 5 - 2.5;
        if (s.type(x, z) !== 'heavy') continue;
        const size = .55 + r() * .9, y = s.height(x, z) + size * .35;
        bushes.push([x, y, z, size, r() < .45 ? 0x405324 : 0x49672c]);
        for (let j = 0; j < (this.q.shadow >= 4096 ? 26 : 15); j++) {
          const a = r() * Math.PI * 2, h = r(), d = size * Math.sqrt(1 - h * h);
          const u = d * Math.cos(a), v = d * Math.sin(a);
          if (j % 6 === 0) {
            // Smaller overlapping shoots break up the silhouette of the bank.
            bushes.push([x + u * .86, y + size * .62 * h, z + v * .86, size * (.27 + .16 * r()), 0x557128]);
          }
          blooms.push([x + u, y + size * .79 * h, z + v, .085 + r() * .145, tint]);
        }
      }
    }
    this.azaleaFlowers = this.grounds.azaleas(bushes, blooms, r);
    this.azaleaFlowers.visible = this.season.key === 'spring';
  }
  /* ---- tee markers, flag and cup */
  courseMarks() {
    const s = this.site, h = s.hole, [a, b] = h.line;
    const yaw = Math.atan2(a[0] - b[0], a[1] - b[1]);
    if (!s.putting) this.teeMarkers(h, yaw);
    this.coursePin(s, h);
  }
  teeMarkers(h, yaw) {
    const s = this.site;
    // Low enamel tee markers, with a chamfered face and a numbered medallion.
    // Their silhouette and scale distinguish them from a second player's ball.
    const body = new THREE.LatheGeometry([[0,-.09],[.072,-.09],[.081,-.078],[.081,.078],[.073,.09],[0,.09]].map(q => v2(...q)), 32);
    body.rotateX(Math.PI / 2);
    const disk = new THREE.CircleGeometry(.054, 32);
    const border = new THREE.TorusGeometry(.057, .0035, 6, 32);
    const brass = new THREE.MeshStandardMaterial({ color: 0xe6bd74, metalness: .7, roughness: .26 });
    const number = new THREE.MeshStandardMaterial({ map: this.textPlane([[String(h.n), .7, .54]], 1, 1, '#102e24', '#fff8dd') });
    this.gone.push(brass, number);
    // Combo scorecards can share a physical tee. Draw one pair per pad.
    const seen = new Set();
    for (const k in h.tees) {
      const [x, z] = h.tees[k], key = x + ',' + z;
      if (seen.has(key)) continue;
      seen.add(key);
      const m = new THREE.MeshPhysicalMaterial({ color: TEE[k], roughness: .36, clearcoat: .58 });
      this.gone.push(m);
      for (const q of [-2.9, 2.9]) {
        const px = x - Math.sin(yaw) * .35 + Math.cos(yaw) * q, pz = z - Math.cos(yaw) * .35 - Math.sin(yaw) * q;
        const me = new THREE.Mesh(body, m), face = new THREE.Mesh(disk, number), trim = new THREE.Mesh(border, brass);
        face.position.z = trim.position.z = .091;
        me.add(face, trim);
        me.position.set(px, s.height(px, pz) + .064, pz);
        me.rotation.set(-.095, yaw, 0, 'YXZ');
        me.castShadow = me.receiveShadow = true;
        this.scene.add(me);
      }
    }
  }
  coursePin(s, h) {
    const augusta = s.id.startsWith('augusta-');
    if (augusta && (h.n === 12 || h.n === 13)) this.azaleas();
    const G = h.green, onGreen = (x, z) => { const t = s.type(x, z); return t === 'green'; }; this.addPin(augusta ? 0xffd62a : 0xe0231c, s.pin(0), a => { let q = 1; while (q < 45 && onGreen(G.cx + Math.cos(a) * q, G.cz + Math.sin(a) * q)) q += .25; return q + .3; }, G);
  }

  /* ---- flags, cups and the glowing ring round a green; outline(angle) is the green's radius that way */
  addPin(color, pos, outline, G) {
    const U = this.uni, H = this.site.height, i = this.pins.length, g = new THREE.Group(), stick = new THREE.Group(), pole = new THREE.Mesh(shared.poleGeo ??= new THREE.CylinderGeometry(.011, .013, 2.15, 10), new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: .5 })); pole.position.y = 1.07; pole.castShadow = true; pole.geometry.userData.keep = true;
    const fg = new THREE.PlaneGeometry(.62, .42, 20, 8);
    fg.translate(.31, 0, 0);
    const fm = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: .81 });
    if (this.course) {
      fm.map = this.textPlane([[String(this.site.hole.n), .62, .54]], .62, .42,
        '#' + new THREE.Color(color).getHexString(), color === 0xffd62a ? '#172922' : '#fff');
      fm.color.set(0xffffff);
    }
    fm.onBeforeCompile = s => {
      s.uniforms.time = U.time;
      s.uniforms.wind = U.wind;
      // Pin the whole leading edge. A slack flag droops, a gust pulls the cloth taut.
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        uniform float time; uniform vec2 wind;`)
        .replace('#include <beginnormal_vertex>', `
          float u = position.x / .62, gust = smoothstep(.0, 1.8, length(wind));
          float wave = u * 6.7 - time * (3.6 + gust * 5.3) + position.y * 2.;
          float fold = u * 12.3 + time * 2.8 - position.y;
          float bend = sin(wave) * .065 + cos(fold) * .019;
          float slope = bend + u * (.4355 * cos(wave) - .234 * sin(fold));
          vec3 objectNormal = normalize(vec3(-slope / .62, -u * .13 * cos(wave), 1.));`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed.x *= .78 + .22 * gust;
          transformed.y += u * ((.16 * gust - .18) * u + .026 * sin(wave));
          transformed.z += bend * u;`);
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec2 faceUV = gl_FrontFacing ? vMapUv : vec2(1. - vMapUv.x, vMapUv.y);
          diffuseColor *= texture2D(map, faceUV);
        #endif
        totalEmissiveRadiance += diffuseColor.rgb * .34;`);
    };
    this.gone.push(pole.material, fm);
    const flag = new THREE.Mesh(fg, fm); flag.position.y = 1.92; flag.castShadow = true; const cap = new THREE.Mesh(shared.capGeo ??= new THREE.CylinderGeometry(.015, .015, .045, 10), shared.capMat ??= new THREE.MeshStandardMaterial({ color: 0xcfa640, metalness: .85, roughness: .3 })); cap.geometry.userData.keep = true; cap.position.y = 2.16; stick.add(pole, flag, cap);
    // Inside six metres the terrain has an actual opening. A rolled turf
    // edge, painted soil, recessed liner and dark ferrule all write depth.
    const R = Phys.HOLE;
    const section = [[0, -.113], [.011, -.113], [.011, -.101], [.044, -.101],
      [.052, -.096], [.052, -.027], [R, -.025], [R, .001], [.056, .001], [.058, -.003]];
    const wall = shared.liner ??= new THREE.LatheGeometry(section.map(([r, y]) => v2(r, y)), 64);
    wall.userData.keep = true;
    const liner = new THREE.Mesh(wall, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { sunCol: U.sunCol, sunDir: U.sunDir },
      vertexShader: `varying vec3 local;
        void main(){ local = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec3 local; uniform vec3 sunCol, sunDir;
        void main(){
          float d = -local.y, r = length(local.xz);
          float light = max(0., dot(-local.xz / max(.001, r), sunDir.xz));
          vec3 clay = vec3(.136,.075,.034) * (.9 + .1*sin(935.*local.x+350.*local.y));
          vec3 wall = mix(clay, vec3(.90,.89,.81), 1.-smoothstep(.009,.011,d));
          wall = mix(wall, vec3(.78,.81,.79), smoothstep(.024,.026,d));
          wall *= .19 + sunCol * (.15 + .48*light) * max(.15, sunDir.y);
          wall *= exp(-max(0., d)*56.) * mix(.32,1.,smoothstep(-.7,.8,dot(local.xz, sunDir.xz)/max(.001,r)));
          wall *= mix(.09, 1., smoothstep(.011,.015,r));
          gl_FragColor = vec4(wall,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }));
    g.add(liner);
    // At distance keep the flag target readable even at subpixel sizes.
    const cup = new THREE.Mesh(shared.cupGeo ??= new THREE.PlaneGeometry(.15, .15).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, uniforms: { sunCol: U.sunCol, sunDir: U.sunDir },
      vertexShader: 'varying vec3 p, v; varying float k; void main(){ vec3 c = (modelMatrix * vec4(0., 0., 0., 1.)).xyz, t = cameraPosition - c; k = clamp(.52 + length(t) * .08, 1., 2.2); p = position * k; vec4 w = modelMatrix * vec4(p, 1.); v = transpose(mat3(modelMatrix)) * (cameraPosition - w.xyz); w.xyz += normalize(t) * .012; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 p, v; varying float k; uniform vec3 sunCol, sunDir; void main(){ float R = .054 * k, r = length(p.xz), a = fwidth(r); vec3 d = -normalize(v); float b = dot(p.xz, d.xz), A = max(dot(d.xz, d.xz), 1e-5), t = (-b + sqrt(max(b * b - A * (r * r - R * R), 0.))) / A, dep = -d.y * t / k; // where the line of sight meets the wall of the hole
        vec3 L = sunCol * .22 * max(sunDir.y, .15) + .20; vec3 c = mix(vec3(.16, .15, .14), vec3(.004), smoothstep(.004, .045, dep)); c = mix(c, vec3(1.05), smoothstep(R - a, R, r)); float al = 1. - smoothstep(R * 1.14, R * 1.14 + a, r); if (al < .01) discard; gl_FragColor = vec4(c * L, al); }` })); cup.geometry.userData.keep = true; cup.renderOrder = 2;
    this.gone.push(liner.material, cup.material);
    g.add(stick, cup); this.scene.add(g); const pts = []; for (let k = 0; k <= 96; k++) { const a = k / 96 * 6.2832, r = outline(a), x = G.cx + Math.cos(a) * r, z = G.cz + Math.sin(a) * r; pts.push(V(x, H(x, z) + .05, z)); }
    const ring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, .055, 6, true), new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0, toneMapped: false })); ring.visible = false; this.scene.add(ring); this.pins.push({ g, pole, flag, stick, cup, liner, ring }); this.setPin(i, pos);
  }
  setPin(i, p) { const P = this.pins[i], e = .15, H = this.site.height; P.g.position.set(p.x, p.h, p.z); P.pos = p; P.cup.quaternion.setFromUnitVectors(V(0, 1, 0), V(H(p.x - e, p.z) - H(p.x + e, p.z), 2 * e, H(p.x, p.z - e) - H(p.x, p.z + e)).normalize()); P.liner.quaternion.copy(P.cup.quaternion); P.cup.position.y = .004; }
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
    this.grounds.update(dt, cam);
    this.wearLayer?.update(cam);
    this.leaves?.update(cam); if (this.reshade) { this.reshade = false; this.paintShade(this.sunDir); }
    this.grove.update(cam, dt);
    if (!this.ballObj?.parent) this.scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.geometry === this.ballGeo) this.ballObj = o; }); const bo = this.ballObj; if (bo?.visible && bo.parent?.visible !== false) bo.getWorldPosition(this.uni.ball.value); else this.uni.ball.value.set(0, -1e4, 0);
    if (this.course && cam.far < 30000) { cam.far = 30000; cam.updateProjectionMatrix(); } // the bay and the mountains
    const t = this.uni.time.value += dt, s = hyp(wind.x, wind.z);
    this.uni.wind.value.set(wind.x, wind.z).multiplyScalar(.22);
    this.settleGrass(cam);
    this.wildlife.update(dt, cam, wind);
    this.life?.update(dt, cam, wind);
    this.signature?.update?.(dt, t);
    const flow = this.skyMat.uniforms.flow.value;
    // Integrate movement so gusts change the speed, never the cloud position.
    flow.x = (flow.x - dt * (wind.x * .000058 + .000014)) % 1;
    flow.y = (flow.y + dt * (wind.z * .000026 + .000042)) % 1;
    if (this.seaMat && Math.abs(flow.x - this.reflectedFlow) >= 1 / 1024) this.reflectSky();
    const pixelAngle = 2 * Math.tan(cam.fov * Math.PI / 360) / innerHeight;
    this.uni.cutCup.value.z = 0;
    this.openCup = null;
    for (const p of this.pins) {
      const near = cam.position.distanceToSquared(p.g.position) < 36;
      p.liner.visible = near;
      p.cup.visible = !near;
      if (near) {
        this.uni.cutCup.value.set(p.pos.x, p.pos.z, Phys.HOLE ** 2);
        this.openCup = p.g.position;
      }
      // When a 24 mm pin falls below a pixel, retain its outline against the trees.
      const pixel = pixelAngle * cam.position.distanceTo(p.g.position);
      p.pole.scale.x = p.pole.scale.z = THREE.MathUtils.clamp(pixel / .020, 1, 8);
      const size = 1 + 1.3 * THREE.MathUtils.smoothstep(pixel, .027, .21);
      p.flag.scale.set(size, size, 1);
      p.flag.position.y = 2.13 - .21 * size;
      p.flag.rotation.y = (s < .2 ? -.24 : Math.atan2(-wind.z, wind.x)) + Math.sin(t * 1.4 + p.pos.x) * .18;
      if (p.ring.visible) p.ring.material.opacity = (this.ringDim ? .18 : .55) + (this.ringDim ? .05 : .3) * Math.sin(t * 3);
    }
    this.dome.position.copy(cam.position); const f = V(0, 0, -1).applyQuaternion(cam.quaternion); f.y = 0; f.normalize(); const alt = cam.position.y - this.site.height(cam.position.x, cam.position.z); this.bladesOn = alt < (this.bladesOn === false ? 14 : 18); this.blades.forEach((b, i) => { b.userData.cen.value.copy(cam.position).addScaledVector(f, [3.2, 13, 40, 1.2][i]); b.visible = this.bladesOn; }); // blades can't be seen from the air
    if (this.pick) this.movePicker(dt); if (this.sea) this.sea.position.set(cam.position.x, 0, cam.position.z);
  }
}
/** the final grade, shared by every hole: shadow and highlight tints, S-curve, vignette (the pass lives in js/game.js) */
World.grade = { lift: { value: new THREE.Color(1, 1, 1) }, gain: { value: new THREE.Color(1, 1, 1) }, con: { value: .2 }, vig: { value: .2 } };
window.World = World; window.TIMES = { afternoon: { name: 'Afternoon' }, golden: { name: 'Golden hour' }, sunset: { name: 'Sunset' } };
})();
