/* Matt: skinned character, golf clubs, and the swing.
   Local frame: he faces +z, the target is +x (his left), the ball sits on the ground in front of him. */
(() => {
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const rad = Math.PI / 180, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const X = V(1), Y = V(0, 1), Z = V(0, 0, 1), { CLUBS, buildClub } = Golf; // js/clubs.js

function decode(s, T) { if (Uint8Array.fromBase64) return new T(Uint8Array.fromBase64(s).buffer); const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new T(a.buffer); }
/** [scale, base64 int16] -> float attribute */
function f16([k, s]) { const a = decode(s, Int16Array), f = new Float32Array(a.length); for (let i = 0; i < f.length; i++) f[i] = a[i] / 32767 * k; return new THREE.BufferAttribute(f, 3); }
/* Image decode for every baked texture (Matt, world surfaces, trees, skies): createImageBitmap from a Blob decodes off
   the main thread. Three ignores flipY for bitmaps, so they are flipped at decode. max caps the width (Matt and the
   surfaces pass Golf.texMax on small tiers; skies keep full size). Safari < 17 and Firefox < 98 have createImageBitmap
   bugs (three's GLTFLoader avoids them too): <img> there. */
const UA = navigator.userAgent, SAFARI = /^((?!chrome|android).)*safari/i.test(UA) ? +(UA.match(/Version\/(\d+)/) || [0, 0])[1] : 0, FIREFOX = +(UA.match(/Firefox\/(\d+)/) || [0, 0])[1];
const BITMAP = typeof createImageBitmap === 'function' && !(SAFARI && SAFARI < 17) && !(FIREFOX && FIREFOX < 98);
function tex(uri, srgb = true, repeat = false, max = Infinity) {
  const t = new THREE.Texture();
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const img = () => new Promise(r => { const im = new Image(); im.onload = () => { t.image = im; t.needsUpdate = true; r(); }; im.onerror = r; im.src = uri; });
  t.ready = !BITMAP ? img() : (async () => {
    const c = uri.indexOf(','), o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
    let b = await createImageBitmap(new Blob([decode(uri.slice(c + 1), Uint8Array)], { type: uri.slice(5, uri.indexOf(';')) }), { ...o, imageOrientation: 'flipY' });
    if (b.width > max) { const r = await createImageBitmap(b, { ...o, resizeWidth: max, resizeHeight: Math.max(1, Math.round(b.height * max / b.width)), resizeQuality: 'high' }); b.close(); b = r; }
    t.flipY = false; t.image = b; t.needsUpdate = true;
  })().catch(img);
  return t;
}
/** Index buffer from 'high-water mark' codes: 0 is the next new vertex, k is k below it. */
function unmark(c) { for (let i = 0, m = 0; i < c.length; i++) { const x = m - c[i]; if (!c[i]) m++; c[i] = x; } return c; }
/** Skin: wrap lighting with a warm tint in the light-to-shadow band, a cheap stand-in for light scattering under the skin. */
function skin(m) {
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
      'reflectedLight.directDiffuse += ( irradiance + ( saturate( ( dot( geometryNormal, directLight.direction ) + 0.45 ) / 1.45 ) - dotNL ) * vec3( 0.25, 0.12, 0.08 ) * directLight.color ) * BRDF_Lambert( material.diffuseColor );'));
  };
  m.customProgramCacheKey = () => 'mattSkin2'; return m;
}
/** His face: two skins, relaxed and smiling, each with its own creases, mixed by how much he smiles. */
function face(m, map, normal) {
  skin(m); const base = m.onBeforeCompile; m.smile = { value: 0 };
  m.onBeforeCompile = s => {
    base(s); Object.assign(s.uniforms, { smileK: m.smile, mapS: { value: map }, normalS: { value: normal } });
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D mapS, normalS; uniform float smileK;').replace('#include <map_fragment>', 'diffuseColor *= mix(texture2D(map, vMapUv), texture2D(mapS, vMapUv), smileK);')
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz', 'mix( texture2D( normalMap, vNormalMapUv ).xyz, texture2D( normalS, vNormalMapUv ).xyz, smileK )'));
  };
  m.customProgramCacheKey = () => 'mattFace1'; return m;
}
/** Hair cards: n strands of seg segments, two vertices per row, roots first, drawn strand by strand. Per strand: texture column (one of 8 tufts) and skin weights. */
function strands(d, A, g) {
  const [n, seg] = d.strands, K = (seg + 1) * 2, col = decode(d.col, Uint8Array), j = decode(d.j, Uint8Array), w = decode(d.w, Uint8Array);
  const uv = new Float32Array(n * K * 2), J = new Uint8Array(n * K * 4), W = new Uint8Array(n * K * 4), I = new (n * K > 65535 ? Uint32Array : Uint16Array)(n * seg * 6);
  for (let s = 0, v = 0; s < n; s++) for (let k = 0; k <= seg; k++) for (let e = -1; e <= 1; e += 2, v++) {
    uv[v * 2] = (col[s] + .5 + .48 * e) / 8; uv[v * 2 + 1] = 1 - k / seg * .98;
    for (let c = 0; c < 4; c++) { J[v * 4 + c] = j[s * 4 + c]; W[v * 4 + c] = w[s * 4 + c]; }
  }
  for (let s = 0, t = 0; s < n; s++) for (let k = 0; k < seg; k++) for (const [a, b, c] of [[0, 1, 2], [1, 3, 2]]) { const i0 = s * K + 2 * k; I[t++] = i0 + a; I[t++] = i0 + b; I[t++] = i0 + c; }
  A('uv', uv, 2); A('skinIndex', J, 4); A('skinWeight', W, 4, true); g.setIndex(new THREE.BufferAttribute(I, 1));
  // strands are in random order, so the first ones are an even thinning: low and bare tiers draw three quarters
  if ((window.Golf?.texMax || Infinity) < 2048) g.setDrawRange(0, Math.round(n * .75) * seg * 6);
}
/** Hair cards: keep the card normal on back faces too (flipping it pointed them into the head and lit them green from
   the ground). Highlight: anisotropy along the strands. (Darkening the roots made rows at the short nape; left out.) */
function hair(m) {
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  };
  // Fine fibres scatter light along the silhouette.
  const shader = m.onBeforeCompile;
  m.onBeforeCompile = s => {
    shader(s);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight += diffuseColor.rgb * .15 * pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'mattHair3'; return m;
}
/** Orthonormal basis (as quaternion) with +x along a and +y as close to b as possible. */
function basis(a, b) {
  const x = a.clone().normalize(), z = x.clone().cross(b).normalize(), y = z.clone().cross(x);
  return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
const angle = q => 2 * Math.acos(Math.min(1, Math.abs(q.w)));

/* ------------------------------------------------------------------ swing keys
   t seconds; p pelvis shift (m); py/pl/ps pelvis yaw/lean/side, cy/cl/cs chest yaw/lean/side (deg)
   h hands, r lead-arm extension, s shaft direction, f clubface direction, heel/lh trail/lead heel lift, lk 0=look at ball 1=look at shot */
const TOP = .86, HIT = 1.13, END = 2.05;
const K = [
  { t: 0, p: [0, 0, 0], py: 0, pl: 22, ps: 0, cy: 0, cl: 40, cs: 10, h: 'ball', r: .985, s: 'ball', f: [1, 0, 0], heel: 0, lk: 0, lh: 0 },
  { t: .30, p: [-.012, 0, 0], py: -14, pl: 22, ps: 0, cy: -36, cl: 40, cs: 0, h: [-.36, .90, .40], r: .985, s: [-.985, -.10, .14], f: [.12, -.35, .93], heel: 0, lk: 0, lh: 0 },
  { t: .56, p: [-.022, 0, 0], py: -32, pl: 21, ps: 0, cy: -70, cl: 39, cs: -2, h: [-.62, 1.24, .22], r: .985, s: [-.20, .90, -.39], f: [.66, .42, .62], heel: 0, lk: 0, lh: .01 },
  { t: TOP, p: [-.014, .004, 0], py: -46, pl: 20, ps: 2, cy: -95, cl: 37, cs: -4, h: [-.40, 1.66, -.06], r: .97, s: [.93, .20, .30], f: [-.22, .88, .42], heel: 0, lk: 0, lh: .025 },
  { t: .985, p: [.045, -.022, 0], py: -14, pl: 22, ps: -2, cy: -58, cl: 39, cs: 4, h: [-.60, 1.20, .16], r: .985, s: [-.12, .74, -.66], f: [.62, .58, .53], heel: 0, lk: 0, lh: 0 },
  { t: 1.075, p: [.085, -.012, .01], py: 18, pl: 20, ps: -4, cy: -14, cl: 39, cs: 11, h: [-.26, .84, .36], r: .99, s: [-.93, .02, -.10], f: [.12, -.12, .98], heel: .03, lk: 0, lh: 0 },
  { t: HIT, p: [.105, .012, .02], py: 40, pl: 17, ps: -5, cy: 15, cl: 42, cs: 10, h: 'hit', r: .995, s: 'hit', f: [1, 0, 0], heel: .055, lk: 0, lh: 0 },
  { t: 1.19, p: [.115, .014, .02], py: 55, pl: 14, ps: -4, cy: 44, cl: 36, cs: 18, h: [.50, .92, .36], r: .99, s: [.94, -.04, .24], f: [.10, .45, -.88], heel: .085, lk: .12, lh: 0 },
  { t: 1.28, p: [.125, .014, .015], py: 68, pl: 10, ps: -2, cy: 72, cl: 29, cs: 16, h: [.64, 1.26, .12], r: .97, s: [.20, .90, -.39], f: [.66, -.42, -.62], heel: .12, lk: .5, lh: 0 },
  { t: 1.48, p: [.14, .012, 0], py: 82, pl: 4, ps: 0, cy: 100, cl: 13, cs: 8, h: [.44, 1.66, -.22], r: .80, s: [-.63, .72, .28], f: [.39, .61, -.69], heel: .165, lk: .92, lh: 0 },
  { t: 1.75, p: [.145, .010, -.01], py: 90, pl: 2, ps: 0, cy: 112, cl: 5, cs: 3, h: [.26, 1.64, -.30], r: .60, s: [-.72, -.30, .62], f: [-.67, .73, .08], heel: .185, lk: 1, lh: 0 },
  { t: END, p: [.145, .010, -.01], py: 90, pl: 2, ps: 0, cy: 110, cl: 4, cs: 2, h: [.27, 1.60, -.29], r: .60, s: [-.70, -.36, .62], f: [-.67, .73, .08], heel: .185, lk: 1, lh: 0 }];
function captured(track, t) {
  const u = clamp(t * 100, 0, track.length - 1), i = Math.floor(u), next = track[i + 1] || track[i];
  return track[i].map((v, j) => lerp(v, next[j], u - i));
}
const flat = { L: 0, R: 0, sx: 0, sz: 0, on: false };
const NUM = ['py', 'pl', 'ps', 'cy', 'cl', 'cs', 'r', 'heel', 'lk', 'lh'];

/** Unpack a fitted mesh in the rest space shared by all golfers. */
function modelPart(k, d, material, sk) {
  const g = new THREE.BufferGeometry(), A = (n, a, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, s, norm));
  g.setAttribute('position', f16(d.p)); A('normal', decode(d.n, Int8Array), 3, true);
  if (d.strands) strands(d, A, g); // hair: uv, index and skin weights are the same for every strand
  else { A('uv', decode(d.uv, Uint16Array), 2, true); A('skinIndex', decode(d.j, Uint8Array), 4); A('skinWeight', decode(d.w, Uint8Array), 4, true); g.setIndex(new THREE.BufferAttribute(unmark(decode(d.i, Uint16Array)), 1)); }
  const mo = ['smile', 'blink'].filter(m => d[m]);
  if (mo.length) { g.morphTargetsRelative = true; g.morphAttributes.position = mo.map(m => f16(d[m])); g.morphAttributes.normal = mo.map(m => f16(d[m + 'N'])); }
  const m = new THREE.SkinnedMesh(g, material); m.name = k; m.morphNames = mo; m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false;
  m.castShadow = !/lash|brow|eyes|teeth/.test(k); m.receiveShadow = true;
  return m;
}

class Golfer {
  constructor() {
    const D = window.MATT_DATA; this.group = new THREE.Group(); this.rest = D.bones; this.idx = {};
    this.bones = D.bones.map((b, i) => { const o = new THREE.Bone(); o.name = b.name; this.idx[b.name] = i; return o; });
    D.bones.forEach((b, i) => {
      const p = b.parent < 0 ? [0, 0, 0] : D.bones[b.parent].head; this.bones[i].position.set(b.head[0] - p[0], b.head[1] - p[1], b.head[2] - p[2]);
      if (b.parent >= 0) this.bones[b.parent].add(this.bones[i]);
    });
    this.group.add(this.bones[0]); this.group.updateMatrixWorld(true);
    const sk = new THREE.Skeleton(this.bones); this.mesh = {}; this.textures = {};
    for (const k in D.tex) this.textures[k] = tex(D.tex[k], !/N$/.test(k), k === 'clothN', window.Golf?.texMax || Infinity);
    const box = D.geo.glove.box; if (box) { const g = this.textures.glove; g.repeat.set(1 / (box[2] - box[0]), 1 / (box[3] - box[1])); g.offset.set(-box[0] * g.repeat.x, -box[1] * g.repeat.y); } // only the hand's uv island is stored
    const small = (window.Golf?.texMax || Infinity) < 2048; // low and bare tiers: skip the costlier shading terms
    const t = this.textures, n2 = v => new THREE.Vector2(v, v), P = o => new THREE.MeshPhysicalMaterial(o), C = (...c) => new THREE.Color(...c), D2 = THREE.DoubleSide;
    this.mats = {
      skin: skin(P({ map: t.skin, normalMap: t.skinN, normalScale: n2(.9), roughness: .58, sheen: .25, sheenColor: C(.75, .55, .45), sheenRoughness: .5, specularIntensity: .55 })),
      face: face(P({ map: t.face, normalMap: t.faceN, normalScale: n2(.8), roughness: .56, sheen: .2, sheenColor: C(.75, .55, .45), sheenRoughness: .5, specularIntensity: .5 }), t.faceS, t.faceSN),
      glove: P({ map: t.glove, normalMap: t.skinN, normalScale: n2(.55), roughness: .55, sheen: .3, sheenColor: C(1, 1, 1), sheenRoughness: .6 }), // off-white leather, stitched, creased at the knuckles
      shirt: P({ color: 0xe7e6e3, map: t.shirt, normalMap: t.clothN, normalScale: n2(.78), roughness: .86, sheen: .25, sheenRoughness: .6, side: D2 }),
      shorts: P({ map: t.shorts, normalMap: t.clothN, normalScale: n2(.75), roughness: .8, sheen: .3, sheenColor: C(.35, .45, .65), sheenRoughness: .5, side: D2 }),
      shoes: P({ map: t.shoes, roughness: .62, side: D2 }),
      hair: hair(P({ map: t.hair, roughness: .55, alphaTest: .35, side: D2, specularIntensity: .35, anisotropy: small ? 0 : .6, anisotropyRotation: Math.PI / 2, alphaToCoverage: !!window.Golf?.msaa })),
      eyes: P({ map: t.eyes, roughness: .1, clearcoat: 1, clearcoatRoughness: .03, alphaTest: .5 }),
      lashes: P({ map: t.lashes, transparent: true, opacity: .54, depthWrite: false, roughness: .9, side: D2 }),
      teeth: P({ map: t.teeth, roughness: .3 }) };
    this.mats.bare = this.mats.skin;
    // Rest-space folds run diagonally from the seams. Increase their relief
    // as the shirt winds up with the shoulders, before skeletal deformation.
    this.twist = { value: 0 };
    this.fabric = m => {
      const base = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.customProgramCacheKey = () => key + '-folds';
      m.onBeforeCompile = s => {
        base.call(m, s);
        s.uniforms.fabricTwist = this.twist;
        s.vertexShader = 'uniform float fabricTwist;\n' + s.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float rib = sin(position.y*89. + position.x*23. + position.z*31.);
        float hem = smoothstep(.95, 1.08, position.y) * (1. - smoothstep(1.21, 1.38, position.y));
        transformed += normal * (.0011 + .0022 * fabricTwist) * hem * rib;
      `);
      };
    };
    this.fabric(this.mats.shirt);
    for (const [k, data] of Object.entries(D.geo)) {
      const mesh = modelPart(k, data, this.mats[k], sk);
      this.group.add(mesh);
      this.mesh[k] = mesh;
    }
    this.expressionMeshes = Object.values(this.mesh);
    const R = this.R = n => V(...D.bones[this.idx[n]].head);
    // The wrist-to-shoulder reach is short for this rig's height. Extend
    // both arm segments evenly, leaving hands and grip size unchanged.
    this.armLen = {};
    const reachScale = 1.085;
    for (const s of 'LR') {
      const elbow = R('lowerarm01.' + s);
      this.armLen[s] = [elbow.distanceTo(R('upperarm01.' + s)) * reachScale, elbow.distanceTo(R('wrist.' + s)) * reachScale];
      for (const part of ['upperarm02', 'lowerarm01', 'lowerarm02', 'wrist']) {
        this.bones[this.idx[part + '.' + s]].position.multiplyScalar(reachScale);
      }
    }
    this.legLen = [R('upperleg01.L').distanceTo(R('lowerleg01.L')), R('lowerleg01.L').distanceTo(R('foot.L'))];
    // rest-space hand frames: f = along the fingers, c = towards the index finger, n = out of the palm
    this.hand = {};
    for (const s of 'LR') {
      const f = R('finger3-1.' + s).sub(R('wrist.' + s)).normalize(), c = R('finger2-1.' + s).sub(R('finger5-1.' + s)); c.addScaledVector(f, -c.dot(f)).normalize();
      this.hand[s] = { f, c, n: s === 'L' ? f.clone().cross(c) : c.clone().cross(f) };
    }
    this.world = this.bones.map(Q); this.pos = this.bones.map(() => V());
    this.smile = .35; this.blinkT = 2; this.time = 0; this.upper = this.bones.map((b, i) => i).filter(i => { let p = D.bones[i].parent; while (p >= 0 && D.bones[p].name !== 'spine01') p = D.bones[p].parent; return p >= 0; }); this.accessories(); this.contactShadows(); this.setClub(CLUBS[6]);
  }
  /* soft dark patch under each shoe, so he stands on the ground when the sun is weak (overcast, rain); faded as a heel lifts */
  contactShadows() {
    const n = 64, a = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x + .5) / n * 2 - 1, v = (y + .5) / n * 2 - 1, r = Math.min(1, Math.hypot(u, v)); a[(y * n + x) * 4 + 3] = 255 * (1 - smooth(r, .2, 1)) ** 1.6; }
    const t = new THREE.DataTexture(a, n, n); t.needsUpdate = true;
    const m = new THREE.MeshBasicMaterial({ color: 0, map: t, transparent: true, opacity: .6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const g = new THREE.PlaneGeometry(.2, .4).rotateX(-Math.PI / 2);
    this.contact = {}; for (const s of 'LR') { const o = this.contact[s] = new THREE.Mesh(g, m.clone()); o.name = 'contact' + s; o.renderOrder = 1; this.group.add(o); }
  }
  ready() { return Promise.all(Object.values(this.textures).map(t => t.ready)); }

  /* dive watch on the left wrist, gold chain bracelet and signet ring on the right, as in the photo */
  accessories() {
    const M = (color, roughness = .22, metalness = 1) => new THREE.MeshStandardMaterial({ color, metalness, roughness }), steel = M(0xd2d5d8), gold = M(0xe0b04c), blk = M(0x07090a, .2, 0), lume = M(0xf4f6ee, .4, 0);
    const on = (bone, a, b, t, build) => {
      const A = this.R(a), B = this.R(b), g = new THREE.Group(), dir = B.clone().sub(A).normalize(); g.position.copy(A.clone().lerp(B, t).sub(this.R(bone)));
      build(g, dir); this.bones[this.idx[bone]].add(g); g.traverse(o => { o.castShadow = true; });
    };
    on('lowerarm02.L', 'lowerarm01.L', 'wrist.L', .84, (g, dir) => {
      const back = this.hand.L.n.clone().negate(); back.addScaledVector(dir, -back.dot(dir)).normalize();
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir.clone().cross(back), dir, back));
      for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, rx = .031, rz = .025, l = new THREE.Mesh(new THREE.BoxGeometry(.0072, .0175, .0032), steel); l.position.set(Math.sin(a) * rx, 0, Math.cos(a) * rz); l.rotation.y = Math.atan2(Math.sin(a) / rx, Math.cos(a) / rz); g.add(l); }
      const c = new THREE.Group(); c.position.z = .0275; c.rotation.x = Math.PI / 2; g.add(c);
      const cy = (r, h, y, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 36), m); o.position.y = y; c.add(o); };
      cy(.0195, .010, 0, steel); cy(.0188, .0022, .0058, blk); cy(.0150, .0012, .0068, steel); cy(.0142, .0008, .0074, blk);
      for (let i = 0; i < 12; i++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(.0011, .0011, .0004, 10), lume); d.position.set(Math.sin(i * Math.PI / 6) * .0115, .0079, Math.cos(i * Math.PI / 6) * .0115); c.add(d); }
      for (const [a, l] of [[1.1, .008], [-1.18, .012]]) {
        const h = new THREE.Mesh(new THREE.BoxGeometry(.0013, .0005, l), lume);
        h.position.set(Math.sin(a)*l*.4, .0084, Math.cos(a)*l*.4); h.rotation.y = a; c.add(h);
      }
    });
    on('lowerarm02.R', 'lowerarm01.R', 'wrist.R', .88, (g, dir) => {
      g.quaternion.setFromUnitVectors(Y, dir);
      for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, l = new THREE.Mesh(new THREE.TorusGeometry(.0040, .0009, 6, 12), gold); l.scale.set(1.15, .58, 1); l.position.set(Math.sin(a) * .031, Math.sin(a) * .003, Math.cos(a) * .026); l.rotation.set(i % 2 ? Math.PI / 2 : .35, a + Math.PI / 2, 0, 'YXZ'); g.add(l); }
    });
    on('finger4-1.R', 'finger4-1.R', 'finger4-2.R', .42, (g, dir) => {
      const back = this.hand.R.n.clone().negate(); back.addScaledVector(dir, -back.dot(dir)).normalize();
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir.clone().cross(back), dir, back));
      const r = new THREE.Mesh(new THREE.TorusGeometry(.0102, .0019, 10, 28), gold); r.rotation.x = Math.PI / 2; g.add(r);
      const seal = new THREE.Mesh(new THREE.CylinderGeometry(.007, .0078, .0035, 24), gold);
      seal.rotation.x = Math.PI / 2; seal.position.z = .0115; g.add(seal);
    });
  }

  /** onTee false: ball on the turf, no peg. Puts him back on flat ground: call setFooting after this. */
  setClub(c, onTee = true) {
    // Aiming rotates the group. Keep the solved swing and let setFooting
    // handle the new slope without solving the flat pose again.
    this.back = 1;
    this.resetFooting();
    if (this.spec === c && this.onTee === onTee) return;
    this.onTee = onTee;
    this.spec = c;
    if (this.club) this.group.remove(this.club);
    this.clubs ??= {};
    this.club = this.clubs[c.id] ??= buildClub(c);
    this.group.add(this.club);
    const w = this.w = { driver: 1, wood: .75, hybrid: .5, iron: lerp(.35, .12, (c.loft - 25) / 25), wedge: 0, putter: 0 }[c.type];
    this.T = { top: TOP, hit: HIT, end: END }; this.putting = c.type === 'putter'; if (this.putting) { this.setPutter(c); this.aimClub(); this.flatMiss = this.miss; return; }
    this.stance = lerp(.355, .46, w); this.tee = onTee && { driver: .042, wood: .008, hybrid: .006 }[c.type] || 0;
    // Set the grip first. The shaft length and tee height then determine how
    // far to stand from the ball, without curling the spine to find the grip.
    this.lean = lerp(34, 29, w);
    const bx = lerp(-.01, .17, w);
    const hands = this.address = V(lerp(-.02, -.036, w), lerp(.84, .862, w), lerp(.174, .213, w));
    const drop = hands.y - (this.tee + .03);
    const out = Math.sqrt(c.len ** 2 - drop ** 2 - (bx - hands.x) ** 2);
    this.ball = V(bx, this.tee + .0214, hands.z + out + c.fit.heel);
    this.headAt = this.ball.clone().add(V(-c.fit.back, .004 - (this.tee && c.fit.drop), -c.fit.heel));
    this.keys = K.map(k => this.resolve(k));
    this.aimClub();
    for (const k of this.keys) if (k.t > 1 && k.t < 1.2 && k.t !== HIT) { this.pose(this.key(k.t)); k.h.copy(this.club.position); } // either side of impact: where his arms really get to, so the hands run through evenly
    this.aimClub();
    this.flatMiss = this.miss;
    this.back = 1;
  }
  resetFooting() {
    this.foot = flat;
    this.bend = this.step = 0;
    this.miss = this.flatMiss;
    this.missP = null;
  }
  /** How far the hands are from reaching the grip at address or impact. */
  shortBy() { return Math.max(...[0, this.T.hit].map(t => { this.pose(this.sample(t, 1)); return this.short; })); }
  aimClub() {
    this.missP = null;
    // how far the raw keys miss the ball at address and impact; blended in around those moments so the head sweeps through it at speed
    this.miss = { a: V(), h: V() }; if (!this.putting) for (const [n, t] of [['a', 0], ['h', HIT]]) { this.pose(this.key(t)); this.miss[n] = this.headAt.clone().sub(this.foot.on ? this.wantTip : this.headTip); }
    // Rest the driver on the turf behind the tee. At impact it sweeps up to ball height.
    if (this.tee && this.spec.type === 'driver') this.miss.a.add(V(-.044, -.021, 0));
  }
  /** Middle of each foot, local [x, z]. */
  feet() { const x = this.stance / 2 + .04; return { L: [x + .017, .05], R: [-x - .007, .05] }; }
  /** Ground height under each foot relative to the ground at the ball. The ground is taken as the plane through the three points. */
  setFooting(l = 0, r = 0) {
    if (Math.abs(l) + Math.abs(r) <= 1e-4) return this.resetFooting();
    const { L, R } = this.feet(), { x, z } = this.ball, sx = (l - r) / (L[0] - R[0]);
    this.foot = { L: l, R: r, sx, sz: (l - sx * (L[0] - x)) / (L[1] - z), on: true };
    const short = k => { // k: steps in towards the ball, and from 1 on bends down too, until both hands get to the grip
      this.step = .26 * Math.min(k, 1); this.bend = 34 * Math.max(0, k - 1); this.aimClub(); return this.shortBy();
    };
    if (short(0) > 1e-4) { let a = 0, b = 2; for (let i = 0; i < 8; i++) { const c = (a + b) / 2; if (short(c) > 1e-4) a = c; else b = c; } short(b); } this.back = 1;
  }
  /** Turn a key with symbolic positions into plain numbers for the current club. */
  resolve(k) {
    const o = { t: k.t, p: V(...k.p) };
    for (const n of NUM) o[n] = k[n];
    if (k.t < 1.3) {
      // Hinge from the hips. The pelvis and chest turn independently but
      // keep the same forward tilt at address, with a small dip into impact.
      o.cl += this.lean - K[0].cl;
      o.pl += this.lean - K[0].pl + 1;
      o.p.y += .029 - lerp(.044, .009, this.w) * smooth(k.t, .96, 1.12);
    }
    if (k.h === 'ball') o.h = this.address.clone();
    else if (k.h === 'hit') o.h = this.address.clone().add(V(lerp(.112, .070, this.w), .055, .01));
    else o.h = V(...k.h);
    const s = typeof k.s === 'string' ? this.headAt.clone().sub(o.h).normalize() : V(...k.s).normalize(); o.q = basis(s, V(...k.f)); return o;
  }
  /** Pose parameters at time t on the club's timeline T. p = how far back this swing went (0..1); left out, it is what
      the last backswing sample was, so a game that scrubs sample(p * T.top) and then plays on gets a through swing to match. */
  sample(t, p) {
    const { top, hit, end } = this.T; t = clamp(t, 0, end); if (t < top) this.back = t / top; else if (this.back < .02) this.back = 1; p ??= this.back; // straight from address into the downswing: a full one
    return this.putting ? this.putt(t, p) : t < top || p > .93 ? this.key(t) : this.partial(t, p);
  }
  /** Move with the player's delivery. Coordinate the wrist release, shoulders and
   * recovery with the calculated spin axis, keeping the clubhead pinned at impact. */
  through(t, p, shot) {
    const o = this.sample(t, p);
    if (this.putting || !shot) return o;
    const dt = t - this.T.hit, lift = smooth(dt, 0, .34);
    const curve = clamp((shot.axis || 0) / 20, -1, 1);
    const miss = Math.min(1, Math.hypot(shot.o.toe || 0, shot.o.high || 0) * 1.7);
    const w = lift * smooth(p, .1, .72);
    o.cy += (curve * 9 - miss * 8) * w;
    o.py -= miss * w * 5;
    o.p.x -= miss * w * .023;
    o.h.y += (.10 * curve - .145 * miss) * w;
    o.h.z -= curve * .085 * w;
    o.q.premultiply(Q().setFromAxisAngle(Y, (-curve * .28 + miss * .22) * w));
    o.q.multiply(Q().setFromAxisAngle(X, (curve * .35 + Math.sin(32 * dt) * miss * .15 * Math.exp(-dt * 6)) * smooth(dt, 0, .09)));
    o.heel *= 1 - .20 * miss * lift;
    o.r = clamp(o.r - .06 * w * miss, .52, 1);
    o.smile = lerp(this.smile, miss > .55 ? 0 : shot.o.pure ? .4 : .14, lift * (1 - smooth(dt, .5, .85)));
    return o;
  }
  /** Latest timeline time to play to after a swing of this power: short swings already settle by themselves in sample(). */
  finish() { return this.T.end; }
  /** Chips and pitches: from where the club stopped down the last part of the downswing, quieter body, finish to match. */
  partial(t, p) {
    const g = smooth(p, .5, .93), [a, b, i] = p < .35 ? [HIT, 1.075, p / .35] : p < .65 ? [1.075, .985, (p - .35) / .3] : [.985, TOP, (p - .65) / .35], span = HIT - lerp(a, b, i), e = lerp(2, 1, g), u = (t - TOP) / (HIT - TOP);
    const L = lerp(.05, .5, smooth(p, .2, .9)), v = span * e / (HIT - TOP), tt = u <= 1 ? HIT - span * (1 - u ** e) : HIT + L * (1 - Math.exp((HIT - t) * v / L));
    const o = this.key(Math.min(END, lerp(tt, t, g))), k = this.keys[0], body = lerp(.3, 1, smooth(p, 0, .85)); o.p.multiplyScalar(body);
    for (const n of ['py', 'pl', 'ps', 'cy', 'cl', 'cs', 'heel', 'lh']) o[n] = lerp(k[n], o[n], body);
    const { miss, missP } = this; if (missP?.p !== p) { this.missP = { p, v: miss.h }; this.pose(this.partial(HIT, p)); this.missP.v = this.headAt.clone().sub(this.foot.on ? this.wantTip : this.headTip).add(miss.h); } // the quieter body moves the hands a little
    o.fix.addScaledVector(this.missP.v.clone().sub(miss.h), 1 - smooth(Math.abs((u <= 1 ? tt : t) - HIT), 0, .16));
    if (u > 1) o.lk = Math.max(o.lk, smooth(t, HIT + .2, HIT + .65) * .95); return u < .7 ? Golfer.mix(this.key(p * TOP), o, smooth(u, 0, .7)) : o;
  }
  setPutter(c) {
    this.T = { top: .55, hit: .95, end: 1.9 }; this.stance = .27; this.tee = 0; this.ball = V(.03, .0214, .459 + c.fit.heel);
    this.headAt = this.ball.clone().add(V(-c.fit.back, 0, -c.fit.heel)); const l = c.lie * rad, s = V(-.012, -Math.sin(l), Math.cos(l)).normalize();
    this.address = this.headAt.clone().addScaledVector(s, -c.len); this.keys = [];
  }
  /** Putting stroke, p = length. Shoulders, arms and putter rock as one about the base of the neck; the head path is given, the hands follow it. */
  putt(t, p) {
    const { top, hit, end } = this.T, A = .44 * Math.max(p, .03), w = 3.4, v = A * Math.PI / 2 / (hit - top), s = Math.max(0, t - hit) * w;
    const x = t <= top ? -A * Math.min(1, t / top / Math.max(p, .03)) : t <= hit ? -A * Math.cos((t - top) / (hit - top) * Math.PI / 2) : v / w * Math.sin(Math.min(s, Math.PI / 2));
    const up = smooth(t, 1.25, end), th = Math.asin(x / 1.31) / rad, gap = .007 * clamp((hit - t) / (hit - top), 0, 1);
    const tip = this.headAt.clone().add(V(x - gap, .0015 + x * x / 5.2, -x * x * .13)), h = this.address.clone().add(V(x * .39, 0, -x * x * .05)), d = tip.clone().sub(h).normalize();
    const [hip, turn, shift] = window.SwingCapture ? captured(SwingCapture.putt, t) : [0, 0, 0];
    const f = V(1, 0, -x * .26).applyAxisAngle(Z, Math.atan2(d.x, -d.y)); // square to a slightly curved path, lofted by the rock of the shoulders
    return { p: V(x * -.03 + shift * p * .45, 0, 0), h: tip.clone().addScaledVector(d, -this.spec.len), q: basis(d, f), tip, fix: V(), near: 1, py: th * .06 + hip * p * .18, pl: 35 - 2 * up, ps: 0, cy: th * 1.12 + turn * p * .26, cl: 38 - 2 * up, cs: 4, r: 1, heel: 0, lk: up * .95, lh: 0, bend: this.bend };
  }
  /** Pose of the full swing at time t (cubic Hermite through the keys). */
  key(t) {
    const k = this.keys; t = clamp(t, 0, END); let i = 0; while (i < k.length - 2 && t > k[i + 1].t) i++;
    const a = k[Math.max(0, i - 1)], b = k[i], c = k[i + 1], d = k[Math.min(k.length - 1, i + 2)], dt = c.t - b.t, u = (t - b.t) / dt, u2 = u * u, u3 = u2 * u;
    const still = k => k.t === 0 || k.t === TOP || k.t === END;
    const H = (A, B, C, D) => { const m0 = still(b) ? 0 : (C - A) / (c.t - a.t) * dt, m1 = still(c) ? 0 : (D - B) / (d.t - b.t) * dt; return (2 * u3 - 3 * u2 + 1) * B + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * C + (u3 - u2) * m1; };
    const o = { p: V(), h: V(), q: Q() }; NUM.forEach(n => o[n] = H(a[n], b[n], c[n], d[n]));
    for (const n of ['p', 'h']) for (const x of 'xyz') o[n][x] = H(a[n][x], b[n][x], c[n][x], d[n][x]);
    // Blend measured shifts and rotations with the calibrated club delivery.
    // Keep the wrist path fixed around contact so every club still meets the ball.
    if (window.SwingCapture) {
      const [hips, shoulders, shift, lift, lateral, height, heel] = captured(SwingCapture.full, t);
      const open = smooth(Math.abs(t - HIT), .01, .16);
      const k = smooth(t, 0, .21) * (.30 + .70 * open);
      // Scale the backswing to the hard 5-iron rotation means of the
      // professional group in Meister et al., Table 3. The hips unwind first.
      const transition = smooth(t, .93, 1.16);
      const pelvis = hips * lerp(46 / 51, 1, transition);
      const torso = shoulders * lerp(99 / 78, .89, transition);
      o.py = lerp(o.py, pelvis, .71 * k);
      o.cy = lerp(o.cy, torso, .68 * k);
      const hit = 1 - smooth(Math.abs(t - HIT), .002, .085);
      o.cy = lerp(o.cy, o.py - 33, hit);
      o.p.x = lerp(o.p.x, shift * (shift < 0 ? .32 : .76), .55 * k);
      o.p.y += clamp(lift, -.014, .012) * k;
      o.heel = lerp(o.heel, Math.max(0, heel * 1.21), .63 * k);
      const hand = k * open * .32;
      o.h.x = lerp(o.h.x, this.address.x + lateral * 1.27, hand);
      o.h.y = lerp(o.h.y, this.address.y + height * 1.12, hand);
    }
    const near = (q, r) => q.dot(r) < 0 ? new THREE.Quaternion(-q.x, -q.y, -q.z, -q.w) : q, qb = b.q, qa = near(a.q, qb), qc = near(c.q, qb), qd = near(d.q, qc);
    for (const x of 'xyzw') o.q[x] = H(qa[x], qb[x], qc[x], qd[x]); o.q.normalize();
    const w = smooth; o.near = 1 - w(Math.min(t, Math.abs(t - HIT)), .03, .16); o.fix = this.miss.a.clone().multiplyScalar(1 - w(t, 0, .25)).addScaledVector(this.miss.h, 1 - w(Math.abs(t - HIT), 0, .16)); o.bend = this.bend * (1 - w(t, 1.2, 1.6)); return o;
  }
  static mix(a, b, u) { const o = { p: a.p.clone().lerp(b.p, u), h: a.h.clone().lerp(b.h, u), q: a.q.clone().slerp(b.q, u), fix: a.fix.clone().lerp(b.fix, u), near: lerp(a.near || 0, b.near || 0, u), bend: lerp(a.bend || 0, b.bend || 0, u), tip: a.tip && b.tip && a.tip.clone().lerp(b.tip, u) }; NUM.forEach(n => o[n] = lerp(a[n], b[n], u)); return o; }

  place(name) { const i = this.idx[name], p = this.rest[i].parent, a = this.rest[p].head, b = this.rest[i].head; return this.pos[i].set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).applyQuaternion(this.world[p]).add(this.pos[p]); }
  /** live: {lookAt, lookW} lets the game steer his head */
  pose(o, live = {}) {
    this.twist.value = clamp(Math.abs(o.cy - o.py) / 45, 0, 1);
    if (this.mesh.bare) { this.mesh.bare.visible = !!o.stand; this.mesh.glove.visible = !o.stand; }
    this.club.visible = !o.stand;
    const U = this.foot.on && this.foot, m = U ? (U.L + U.R) / 2 : 0; this.last = o;
    if (U) { const a = Math.atan(U.sx) / rad, f = clamp(m * 38, -11, 15) + (o.bend || 0); o = { ...o, pl: o.pl + f * .6, cl: o.cl + f, ps: o.ps + a * .3, cs: o.cs + a * .5 }; } // lean with the slope, bend to a low ball
    const { idx, world, pos, rest } = this, W = (n, q) => world[idx[n]].copy(q), E = (l, s, y) => Q().setFromAxisAngle(X, l * rad).multiply(Q().setFromAxisAngle(Z, s * rad)).multiply(Q().setFromAxisAngle(Y, y * rad));
    const Qp = E(o.pl, o.ps, o.py), Qc = E(o.cl + Math.sin(this.time * 1.5) * .3, o.cs, o.cy), root = this.R('root'), putt = this.putting && !o.stand;
    const sink = o.stand ? .055 : putt ? .006 : .037;
    const hinge = o.stand ? .28 : putt ? .20 : .15;
    pos[0].set(o.p.x, root.y - sink + o.p.y, root.z - hinge * Math.sin(o.pl * rad) + o.p.z + .02);
    W('root', Qp);
    const y0 = pos[0].y, feet = { L: this.footAt(o, 'L'), R: this.footAt(o, 'R') };
    if (U) { // hips ride with the ground and sink until neither leg is stretched
      pos[0].y += m - Math.max(0, m) * .3 - (o.bend || 0) * .004; pos[0].z += this.step; const reach = (this.legLen[0] + this.legLen[1]) * .978;
      for (const s of 'LR') { const h = this.R('upperleg01.' + s).sub(root).applyQuaternion(Qp), a = feet[s].ankle; pos[0].y = Math.min(pos[0].y, a.y - h.y + Math.sqrt(Math.max(.1, reach ** 2 - (pos[0].x + h.x - a.x) ** 2 - (pos[0].z + h.z - a.z) ** 2))); }
    }
    ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'].forEach((n, i) => { this.place(n); W(n, Qp.clone().slerp(Qc, [.12, .34, .58, .82, 1][i])); });

    // head: watches the ball, then follows the shot
    const hp = this.place('neck01').clone().add(V(0, .16, .02).applyQuaternion(Qc)), lw = live.lookW || 0;
    const look = this.ball.clone().sub(hp).normalize().lerp(V(1, .10, .12 - .1 * o.lk), o.lk).normalize(); if (live.lookAt) look.lerp(live.lookAt.clone().sub(hp).normalize(), lw).normalize();
    // Let the eyes finish looking down. Keep the base of the neck in line
    // with the torso, then allow the neck to turn as the shot leaves.
    const hz = look.clone(), turn = Math.max(o.lk, lw);
    hz.z += (putt ? .45 : .365) * (1 - o.lk) * (1 - lw);
    hz.normalize();
    const hx = V(-.05 * (1 - turn), 1, 0).cross(hz).normalize();
    let Qh = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(hx, hz.clone().cross(hx), hz));
    if (o.stand) Qh.multiply(Q().setFromAxisAngle(Z, .084)).multiply(Q().setFromAxisAngle(Y, -.067)).multiply(Q().setFromAxisAngle(X, -.058));
    if (o.nod) Qh.multiply(Q().setFromAxisAngle(Y, o.shake * rad)).multiply(Q().setFromAxisAngle(X, o.nod * rad));
    const ang = angle(Qc.clone().invert().multiply(Qh)), mx = 78 * rad; if (ang > mx) Qh = Qc.clone().slerp(Qh, mx / ang);
    const neck = Qc.clone().multiply(Q().setFromAxisAngle(X, -6 * rad * (1 - turn)));
    const headTurn = lerp(.08, .25, turn);
    ['neck01', 'neck02', 'neck03'].forEach((n, i) => {
      this.place(n);
      W(n, neck.clone().slerp(Qh, (i + 1) * headTurn));
    });
    this.place('head'); W('head', Qh);
    this.place('jaw'); W('jaw', Qh);
    for (const e of ['eye.L', 'eye.R']) { this.place(e); const d = look.clone().applyQuaternion(Qh.clone().invert()); d.z = Math.max(d.z, .75); W(e, Qh.clone().multiply(Q().setFromUnitVectors(Z, d.normalize()))); }

    // shoulder girdle leans towards the hands
    const H = o.h.clone(), clav = s => {
      const n = 'clavicle.' + s; this.place(n); const a0 = this.R('lowerarm01.' + s).sub(this.R(n)).normalize(), want = H.clone().sub(pos[idx[n]]).normalize().applyQuaternion(Qc.clone().invert()), q = Q().setFromUnitVectors(a0, want), a = Math.max(angle(q), .01);
      W(n, Qc.clone().multiply(Q().slerp(q, Math.min(.2, 14 * rad / a)))); this.place('shoulder01.' + s); W('shoulder01.' + s, Qc.clone().multiply(Q().slerp(q, Math.min(.36, 30 * rad / a)))); return this.place('upperarm01.' + s);
    };
    const sh = { L: clav('L'), R: clav('R') };
    // the hands ride a sphere about the lead shoulder; at address and impact the clubhead is pinned to the ball
    const reach = this.armLen.L[0] + this.armLen.L[1] + .075; H.lerp(H.clone().sub(sh.L).setLength(reach * o.r).add(sh.L), 1 - (o.near || 0));
    if (U) H.z += this.step, H.y += (pos[0].y - y0) * lerp(1, .45, o.near || 0);
    let q = o.q;
    const S = V(1).applyQuaternion(q), F = V(0, 1).applyQuaternion(q), choke = clamp(-m * .25, 0, .07);
    const hold = s => { // each hand is rigid with the club: wrist offset from the butt plus hand orientation
      const lead = s === 'L', k = lead ? 1 : -1, n = F.clone().multiplyScalar(-k).applyAxisAngle(S, (putt ? lead ? -12 : -8 : lead ? -10 : -7) * rad), phi = (putt ? 56 : lead ? 35 : 59) * rad, side = S.clone().cross(n).multiplyScalar(k);
      const f = side.clone().multiplyScalar(Math.cos(phi)).addScaledVector(S, Math.sin(phi)), c = S.clone().multiplyScalar(Math.cos(phi)).addScaledVector(side, -Math.sin(phi));
      return { q: this.handQ(s, f, c), off: S.clone().multiplyScalar((lead ? .077 : .137) + choke).addScaledVector(n, -.030).addScaledVector(f, -.082), max: (this.armLen[s][0] + this.armLen[s][1]) * .992 };
    };
    let grips = { L: hold('L'), R: hold('R') };
    // keep the club within reach of both arms
    const within = n => { for (let i = 0; i < n; i++) for (const s of 'RL') { const d = H.clone().add(grips[s].off).sub(sh[s]), over = d.length() - grips[s].max; if (over > 0) H.addScaledVector(d.normalize(), -over); } };
    const L = this.spec.len; if (!U || !o.tip) within(12);
    this.short = 0;
    if (U || !o.tip && o.fix.lengthSq() > 1e-8) { // the club head follows the slope near the ground, then hands and shaft settle so that it is also within reach
      const tip = o.tip ? o.tip.clone() : H.clone().addScaledVector(S, L), G = this.foot, g = () => G.sx * (tip.x - this.ball.x) + G.sz * (tip.z - this.ball.z); tip.y += g() * (1 - smooth(tip.y, .1, 1)); const clear = () => { if (!o.tip) tip.y = Math.max(tip.y, g() + .022); }; clear(); tip.add(o.fix); clear(); this.wantTip = tip;
      for (let i = 0; i < 10; i++) { const d = tip.clone().sub(H).normalize(); H.copy(tip).addScaledVector(d, -L); q = basis(d, F); S.copy(d); grips = { L: hold('L'), R: hold('R') }; if (i < 9) within(2); }
      this.short = Math.max(...['L', 'R'].map(s => H.clone().add(grips[s].off).distanceTo(sh[s]) - grips[s].max));
      if (this.short > 1e-4) for (let i = 0; i < 4; i++) { within(4); const d = tip.clone().sub(H).normalize(); q = basis(d, F); S.copy(d); grips = { L: hold('L'), R: hold('R') }; } // too far: the head gives way, not the hands
    } else if (o.tip) H.copy(o.tip).addScaledVector(S, -L);
    this.club.position.copy(H); this.club.quaternion.copy(q); this.headTip = H.clone().addScaledVector(S, this.spec.len);
    if (o.stand && !window.Wardrobe?.open) this.crossedArms(sh, Qc); else if (o.stand) this.standArms(sh, Qc); else if (o.free) this.freeArms(o, sh, Qc); else for (const s of 'LR') {
      const pole = putt ? V(s === 'L' ? .32 : -.32, -.3, -1) : s === 'L' ? V(lerp(-.25, .5, o.lk), -1, lerp(.1 - .5 * (o.near || 0), -.35, o.lk)) : V(lerp(-.45, .55, o.lk), -1, lerp(-.28, .25, o.lk));
      if (!putt) pole.lerp(V(s === 'L' ? .28 : -.45, -.38, -.96), (o.near || 0) * (1 - o.lk));
      this.arm(s, sh[s], H.clone().add(grips[s].off), pole, grips[s].q, Qc); this.grip(s, grips[s].q, 1, putt ? .14 : .40, q);
    }

    // legs: lead foot planted, trail foot rolls up onto the toe
    for (const s of 'LR') { const n = x => x + '.' + s, { yaw, ankle, Qf, Qy } = feet[s]; this.place(n('pelvis')); W(n('pelvis'), Qp); this.leg(s, this.place(n('upperleg01')), ankle, Qp, yaw, Qf, Qy); }
    for (let i = 0; i < this.bones.length; i++) { const b = this.bones[i], p = rest[i].parent; if (p < 0) { b.position.copy(pos[0]); b.quaternion.copy(world[0]); } else b.quaternion.copy(world[p]).invert().multiply(world[i]); }
    if (o.ease < 1) { // arms and head come over from the pose he was in; the club stays in the left hand
      const now = this.inHand(), { q, held } = this.snap; for (const i of this.upper) this.bones[i].quaternion.copy(q[i].clone().slerp(this.bones[i].quaternion, o.ease));
      const w = this.wristL(); this.club.position.copy(held.p.clone().lerp(now.p, o.ease).applyQuaternion(w.q).add(w.p)); this.club.quaternion.copy(w.q).multiply(held.q.clone().slerp(now.q, o.ease));
    }
    for (const s of 'LR') { // contact shadows: under the middle of the shoe, at ground height, fading as the heel comes up
      const c = this.contact[s], { ankle, Qf } = feet[s], U = this.foot, f = this.R('toe1-1.' + s).sub(this.R('foot.' + s)).applyQuaternion(Qf), lift = s === 'L' ? o.lh : o.heel;
      c.position.set(ankle.x + f.x * .45, (U.on ? U[s] + U.sz * this.step : 0) + .004, ankle.z + f.z * .45); c.quaternion.setFromAxisAngle(Y, Math.atan2(f.x, f.z)); if (U.on) c.quaternion.premultiply(Q().setFromUnitVectors(Y, V(-U.sx, 1, -U.sz).normalize())); /* lies on the slope */ c.material.opacity = .6 * clamp(1 - (lift || 0) / .1, 0, 1); c.visible = c.material.opacity > .01;
    }
    const expression = clamp(lerp(this.smile, o.smile ?? this.smile, o.ease ?? 1) + .017 * Math.sin(this.time * 2.4), 0, 1);
    for (const m of this.expressionMeshes) {
      m.morphNames.forEach((n, i) => { m.morphTargetInfluences[i] = n === 'smile' ? expression : Math.max(this.blinkV || 0, .075 * (o.lk || 0) * (1 - expression)); });
    }
    this.mats.face.smile.value = clamp(this.mesh.face.morphTargetInfluences[0], 0, 1);
  }
  /** Where a foot goes for pose o: lead foot planted, trail foot up on the toe by o.heel, both flat on the slope. */
  footAt(o, s) {
    const lead = s === 'L', n = x => x + '.' + s, heel = lead ? o.lh : o.heel, flare = lead ? 20 : -8;
    const yaw = (lead ? 20 : lerp(-8, 58, clamp(o.heel / .185, 0, 1))) * rad, bx = (lead ? 1 : -1) * ((o.stand ? .20 : this.stance) / 2 + .04) + Math.sin(flare * rad) * .15, bz = Math.cos(flare * rad) * .15 - .01;
    const toe = this.R(n('toe1-1')), fr = toe.clone().sub(this.R(n('foot'))), Qy = Q().setFromAxisAngle(Y, yaw - Math.atan2(fr.x, fr.z)), Qf = Q().setFromAxisAngle(V(1).applyAxisAngle(Y, yaw), heel / .185 * 60 * rad).multiply(Qy);
    const ankle = V(bx, toe.y, bz).sub(fr.applyQuaternion(Qf)), U = this.foot;
    if (U.on) { const t = Q().setFromUnitVectors(Y, V(-U.sx, 1, -U.sz).normalize()), [x, z] = this.feet()[s], c = V(x, 0, z); ankle.sub(c).applyQuaternion(t).add(c); ankle.y += U[s] + U.sz * this.step; ankle.z += this.step; Qf.premultiply(t); Qy.premultiply(t); }
    return { yaw, ankle, Qf, Qy };
  }
  /** two-bone IK: returns [mid joint, clamped end] */
  solve(a, c, l0, l1, pole) {
    const d = c.clone().sub(a), D = clamp(d.length(), Math.abs(l0 - l1) + .01, (l0 + l1) * .9995); d.normalize();
    const x = (l0 * l0 - l1 * l1 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l0 * l0 - x * x)), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    return [a.clone().addScaledVector(d, x).addScaledVector(p, h), a.clone().addScaledVector(d, D)];
  }
  arm(s, sh, wrist, pole, Qw, Qc) {
    const { idx, world, pos } = this, n = x => x + '.' + s, [el, wr] = this.solve(sh, wrist, ...this.armLen[s], pole), perp = (a, d) => a.clone().addScaledVector(d, -a.dot(d)).normalize();
    const u0 = this.R(n('lowerarm01')).sub(this.R(n('upperarm01'))).normalize(), f0 = this.R(n('wrist')).sub(this.R(n('lowerarm01'))).normalize(), u = el.clone().sub(sh).normalize(), f = wr.clone().sub(el).normalize();
    const b0 = perp(f0, u0), b = perp(pole.clone().negate(), u), full = basis(u, b).multiply(basis(u0, b0).invert()), swing = Qc.clone().premultiply(Q().setFromUnitVectors(u0.clone().applyQuaternion(Qc), u));
    world[idx[n('upperarm01')]].copy(swing).slerp(full, .45); this.place(n('upperarm02')); world[idx[n('upperarm02')]].copy(swing).slerp(full, .85);
    const Qe = basis(f, perp(b, f)).multiply(basis(f0, perp(b0, f0)).invert()), c = this.hand[s].c, Qt = basis(f, perp(c.clone().applyQuaternion(Qw), f)).multiply(basis(f0, perp(c, f0)).invert()); // Qt: forearm rolled to match the wrist
    pos[idx[n('lowerarm01')]].copy(el); world[idx[n('lowerarm01')]].copy(Qe).slerp(Qt, .38); this.place(n('lowerarm02')); world[idx[n('lowerarm02')]].copy(Qe).slerp(Qt, .8);
    pos[idx[n('wrist')]].copy(wr); world[idx[n('wrist')]].copy(Qw);
  }
  handQ(s, f, c) { const h = this.hand[s], B = (x, y) => Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); return B(f, c).multiply(B(h.f, h.c).invert()); }
  /** One forearm rests above the other, with the upper hand on the opposite sleeve. */
  crossedArms(sh, Qc) {
    const center = sh.L.clone().lerp(sh.R, .5);
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const upper = s === 'L';
      const wrist = center.clone().add(V(-k * (upper ? .064 : .045), upper ? -.110 : -.194, upper ? .185 : .171).applyQuaternion(Qc));
      const f = V(-k, upper ? .23 : .30, upper ? -.47 : -.31).normalize().applyQuaternion(Qc);
      const c = V(.24 * k, 1, .10).applyQuaternion(Qc);
      c.addScaledVector(f, -c.dot(f)).normalize();
      const q = this.handQ(s, f, c);
      this.arm(s, sh[s], wrist, V(.54 * k, -1, .41).applyQuaternion(Qc), q, Qc);
      this.grip(s, q, upper ? .17 : .235);
    }
  }
  /** Both arms hanging easily at his sides, breathing a little. */
  standArms(sh, Qc) {
    const sway = .004 * Math.sin(this.time * 1.5);
    for (const [n, k, curl] of [['L', 1, .14], ['R', -1, .18]]) { const f = V(-.075 * k, -1, .17).normalize(), c = V(-.25 * k, .11, .97); c.addScaledVector(f, -c.dot(f)).normalize(); const q = this.handQ(n, f, c); this.arm(n, sh[n], sh[n].clone().add(V(.111 * k, -.506, .072 + sway * k)), V(.34 * k, -.2, -1), q, Qc); this.grip(n, q, curl); }
  }
  /** Left wrist by forward kinematics, and the club as held in it. */
  wristL() { const p = V(), q = Q(); for (let b = this.bones[this.idx['wrist.L']]; b.isBone; b = b.parent) { p.applyQuaternion(b.quaternion).add(b.position); q.premultiply(b.quaternion); } return { p, q }; }
  inHand() { const w = this.wristL(), i = w.q.clone().invert(); return { p: this.club.position.clone().sub(w.p).applyQuaternion(i), q: i.clone().multiply(this.club.quaternion) }; }
  /** Club hanging in the left hand; the right arm goes to o.free = { w: wrist from the shoulder, palm, curl }. */
  freeArms(o, sh, Qc) {
    const y = Math.min(.93, .70 / this.spec.len), S = V(.45, -y / Math.sqrt(1 - y * y) * .75, .6).normalize(), F = V(1, 0, -.35), f = V(), c = V(), n = V(-1, 0, .1);
    F.addScaledVector(S, -F.dot(S)).normalize(); n.copy(F).negate().applyAxisAngle(S, -24 * rad); const side = S.clone().cross(n); f.copy(side).multiplyScalar(Math.cos(.52)).addScaledVector(S, Math.sin(.52)); c.copy(S).multiplyScalar(Math.cos(.52)).addScaledVector(side, -Math.sin(.52));
    const w = sh.L.clone().add(V(.15, -.455, .13)); let q = this.handQ('L', f, c); this.arm('L', sh.L, w, V(.35, -.2, -1), q, Qc); this.grip('L', q);
    this.club.position.copy(w).addScaledVector(S, -.062).addScaledVector(n, .030).addScaledVector(f, .082); this.club.quaternion.copy(basis(S, F));
    const { palm, curl } = o.free, wr = sh.R.clone().add(o.free.w), pole = V(-.55, -.8, -.75), [el] = this.solve(sh.R, wr, ...this.armLen.R, pole); f.copy(wr).sub(el).normalize(); n.copy(palm).addScaledVector(f, -palm.dot(f)).normalize();
    q = this.handQ('R', f, f.clone().cross(n)); this.arm('R', sh.R, wr, pole, q, Qc); this.grip('R', q, curl);
  }
  /** Starts (or goes on with) a reaction from whatever pose he is in, feet where they are. */
  react(t, kind, o) {
    if (kind !== this.actK || !(t >= this.actT)) { this.snap = { o: this.last, q: this.bones.map(b => b.quaternion.clone()), held: this.inHand() }; this.actK = kind; } this.actT = t;
    const a = this.snap.o, e = smooth(t, 0, .5); for (const n of NUM) o[n] = lerp(a[n], o[n] ?? 0, e); o.p = a.p.clone().lerp(o.p, e); return { h: V(0, .8, .3), q: Q(), fix: V(), near: 1, ease: e, ...o };
  }
  /** Fist pump with the free hand, t 0..2.2 s; pass the result to pose(). */
  celebrate(t) {
    const K = [[0, -.10, -.46, .08, 0], [.46, .02, -.07, .33, 1], [.66, -.05, -.27, .25, 1], [.86, .01, -.15, .31, 1], [1.02, -.05, -.26, .25, 1], [1.6, -.04, -.24, .26, 1], [2.2, -.09, -.45, .10, 0]]; t = clamp(t, 0, 2.2);
    let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], u = smooth(t, a[0], b[0]), [, x, y, z, k] = a.map((v, j) => lerp(v, b[j], u)), dip = Math.exp(-(((t - .68) / .13) ** 2)) + .6 * Math.exp(-(((t - 1.04) / .13) ** 2));
    return this.react(t, 'celebrate', { p: V(.02, .035 - .03 * dip, 0), py: 16, pl: 5 + 3 * dip, cy: 30 + 4 * dip, cl: 6 + 8 * dip, cs: 2, lk: .95, smile: .95, free: { w: V(x, y, z), palm: V(1, .1 * k, -.75 * k), curl: lerp(.45, 1.15, k) } });
  }
  /** Missed it: the head drops, shoulders sag. t 0..2.2 s */
  wince(t) {
    const d = smooth(t, .15, .6) * (1 - .55 * smooth(t, 1.5, 2.2)); return this.react(t, 'wince', { p: V(.01, .025, 0), py: 14, pl: 6, cy: 24, cl: 8 + 9 * d, cs: 1, lk: .95, nod: 34 * d, shake: 7 * d * Math.sin(Math.max(0, t - .6) * 6.5) * (1 - smooth(t, 1.3, 1.9)), smile: 0, free: { w: V(-.09, -.46, .07), palm: V(1, 0, -.1), curl: .45 } });
  }
  stand() { return { p: V(0, .045, .02), h: V(0, .8, .3), q: Q(), fix: V(), stand: 1, py: -6, pl: 2, ps: 0, cy: -5, cl: 2, cs: 2.4, r: 1, heel: 0, lk: 1, lh: 0 }; }
  grip(s, Qw, k = 1, press = .40, shaft) {
    if (k < .5) {
      // Relax the spread of the open hand. The little finger curls most.
      const h = this.hand[s];
      for (let i = 1; i <= 5; i++) for (let j = 1; j <= 3; j++) {
        const n = 'finger' + i + '-' + j + '.' + s, id = this.idx[n];
        this.place(n);
        const bone = V(...this.rest[id].tail).sub(this.R(n)).normalize();
        const a = i === 1 ? .25 - .2 * (j - 1) : .001 * (3.5 - i);
        const bend = i === 1 ? .43 : k * (1.2 * j + .035 * (i - 3));
        const aim = h.f.clone().multiplyScalar(Math.cos(bend)).addScaledVector(h.n, Math.sin(bend)).addScaledVector(h.c, a).normalize();
        this.world[id].copy(Qw).multiply(Q().setFromUnitVectors(bone, aim));
      }
      return;
    }
    const h = this.hand[s], ax = h.f.clone().cross(h.n).normalize(), C = { 2: [52, 62, 34], 3: [64, 66, 38], 4: [68, 68, 38], 5: [66, 66, 38] }, fist = clamp((k - 1) / .15, 0, 1);
    for (let i = 2; i <= 5; i++) { let sum = 0; for (let j = 1; j <= 3; j++) { const n = `finger${i}-${j}.${s}`; this.place(n); sum += C[i][j - 1] * k * (shaft ? 1 + (press - .4) * .13 - (i === 2 && s === 'R' ? .07 : 0) : 1) + fist * [10, 24, 24][j - 1]; this.world[this.idx[n]].copy(Qw).multiply(Q().setFromAxisAngle(ax, sum * rad)); } }
    if (shaft) {
      // Lay each thumb down the grip with the pad on the shaft.
      const lead = s === 'L', tip = V(lead ? .142 : .215, lead ? .004 : .012, .019).applyQuaternion(shaft).add(this.club.position);
      for (let j = 1; j <= 3; j++) {
        const n = 'finger1-' + j + '.' + s, i = this.idx[n], p = this.place(n);
        const v = V(...this.rest[i].tail).sub(this.R(n)).normalize().applyQuaternion(Qw);
        this.world[i].copy(Qw).premultiply(Q().setFromUnitVectors(v, tip.clone().sub(p).normalize()));
      }
      return;
    }
    const t0 = this.R('finger1-3.' + s).sub(this.R('finger1-1.' + s)).normalize(), t1 = h.c.clone().multiplyScalar(.80).addScaledVector(h.n, press).addScaledVector(h.f, .56).normalize(), qt = Q().setFromUnitVectors(t0, t1);
    for (let j = 1; j <= 3; j++) { const n = `finger1-${j}.${s}`; this.place(n); this.world[this.idx[n]].copy(Qw).multiply(Q().slerp(qt, [.55, .95, 1][j - 1] * (k < 1 ? .5 : 1))); }
    if (fist) [[.5, .62, .62], [-.15, .62, .70], [-.85, .50, -.10]].forEach(([c, n, f], j) => { // thumb folds across the fingers
      const b = `finger1-${j + 1}.${s}`, t = h.c.clone().multiplyScalar(c).addScaledVector(h.n, n).addScaledVector(h.f, f).normalize(), i = this.idx[b]; this.place(b); this.world[i].slerp(Qw.clone().multiply(Q().setFromUnitVectors(t0, t)), fist);
    });
  }
  leg(s, hip, ankle, Qp, yaw, Qf, Qy) {
    const { idx, world, pos } = this, n = x => x + '.' + s, pf = V(0, 0, 1).applyQuaternion(Qp), ky = yaw * .75 + Math.atan2(pf.x, pf.z) * .25, pole = V(Math.sin(ky), .05, Math.cos(ky)), [kn, an] = this.solve(hip, ankle, ...this.legLen, pole);
    const u0 = this.R(n('lowerleg01')).sub(this.R(n('upperleg01'))).normalize(), f0 = this.R(n('foot')).sub(this.R(n('lowerleg01'))).normalize(), z0 = V(s === 'L' ? .12 : -.12, 0, 1), u = kn.clone().sub(hip).normalize(), f = an.clone().sub(kn).normalize();
    const full = basis(u, pole).multiply(basis(u0, z0).invert()), low = basis(f, pole).multiply(basis(f0, z0).invert()), sw = Qp.clone().premultiply(Q().setFromUnitVectors(u0.clone().applyQuaternion(Qp), u));
    world[idx[n('upperleg01')]].copy(sw).slerp(full, .5); this.place(n('upperleg02')); world[idx[n('upperleg02')]].copy(full);
    pos[idx[n('lowerleg01')]].copy(kn); world[idx[n('lowerleg01')]].copy(low); this.place(n('lowerleg02')); world[idx[n('lowerleg02')]].copy(low).slerp(Qf, .25);
    pos[idx[n('foot')]].copy(an); world[idx[n('foot')]].copy(Qf); this.place(n('toe1-1')); world[idx[n('toe1-1')]].copy(Qf).slerp(Qy, .85);
  }
  update(dt) { this.time += dt; this.blinkT -= dt; if (this.blinkT < 0) this.blinkT = 2 + Math.random() * 4; this.blinkV = this.blinkT < .14 ? 1 - Math.abs(this.blinkT - .07) / .07 : 0; }
}
window.Golf = Object.assign(window.Golf || {}, { Golfer, TOP, HIT, END, tex, decode, modelPart });
})();
