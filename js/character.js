/* Matt: skinned character, golf clubs, and the swing.
   Local frame: he faces +z, the target is +x (his left), the ball sits on the ground in front of him. */
(() => {
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const rad = Math.PI / 180, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const X = V(1), Y = V(0, 1), Z = V(0, 0, 1);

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
      'reflectedLight.directDiffuse += ( irradiance + ( saturate( ( dot( geometryNormal, directLight.direction ) + 0.45 ) / 1.45 ) - dotNL ) * vec3( 0.36, 0.12, 0.07 ) * directLight.color ) * BRDF_Lambert( material.diffuseColor );'));
  };
  m.customProgramCacheKey = () => 'mattSkin1'; return m;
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
  m.customProgramCacheKey = () => 'mattHair2'; return m;
}
/** Orthonormal basis (as quaternion) with +x along a and +y as close to b as possible. */
function basis(a, b) {
  const x = a.clone().normalize(), z = x.clone().cross(b).normalize(), y = z.clone().cross(x);
  return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
const angle = q => 2 * Math.acos(Math.min(1, Math.abs(q.w)));

/* ------------------------------------------------------------------ clubs */
const CLUBS = [
  { id: 'D', name: 'Driver', type: 'driver', len: 1.12, loft: 10.5 },
  { id: '5W', name: '5 wood', type: 'wood', len: 1.045, loft: 18 },
  { id: '21H', name: '21° hybrid', type: 'hybrid', len: 1.01, loft: 21 },
  { id: '24H', name: '24° hybrid', type: 'hybrid', len: .995, loft: 24 },
  { id: '5i', name: '5 iron', type: 'iron', len: .965, loft: 25 },
  { id: '6i', name: '6 iron', type: 'iron', len: .952, loft: 28 },
  { id: '7i', name: '7 iron', type: 'iron', len: .94, loft: 32 },
  { id: '8i', name: '8 iron', type: 'iron', len: .927, loft: 36 },
  { id: '9i', name: '9 iron', type: 'iron', len: .915, loft: 41 },
  { id: 'PW', name: 'Pitching wedge', type: 'iron', len: .905, loft: 46 },
  { id: '50', name: '50° wedge', type: 'wedge', len: .9, loft: 50 },
  { id: '54', name: '54° wedge', type: 'wedge', len: .895, loft: 54 },
  { id: 'PT', name: 'Putter', type: 'putter', len: .87, loft: 3 }];

/** Club: grip butt at origin, shaft along +x, face normal along +y, toe side along +z. */
function buildClub(c = CLUBS[6]) {
  if (c.type === 'putter') return buildPutter(c);
  const g = new THREE.Group(), L = c.len;
  const cyl = (r0, r1, a, b, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, b - a, 20, 1), mat); m.rotation.z = -Math.PI / 2; m.position.x = (a + b) / 2; m.castShadow = true; g.add(m); };
  const S = (color, metalness, roughness) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const rubber = S(0x17191b, 0, .88), chrome = S(0xc9ced2, 1, .2), satin = S(0xa9afb4, 1, .36), black = S(0x0c0d0e, 0, .5);
  const graphite = new THREE.MeshPhysicalMaterial({ color: 0x15181c, roughness: .35, clearcoat: 1, clearcoatRoughness: .15 });
  const woody = c.type === 'driver' || c.type === 'wood' || c.type === 'hybrid';
  cyl(.0142, .0108, 0, .27, rubber); cyl(.0146, .0146, -.004, .002, rubber);
  cyl(.0077, woody ? .0046 : .005, .27, L - .06, woody ? graphite : chrome);
  if (!woody) for (let i = 0; i < 6; i++) { const r = lerp(.0074, .0054, i / 6); cyl(r, r, .42 + i * .075, .423 + i * .075, satin); }
  cyl(.0068, .0062, L - .085, L - .055, black); cyl(.0064, .0068, L - .058, L - .008, woody ? graphite : satin);
  // Head is modelled with x = heel, y = up, z = face normal, then turned to the lie angle.
  const head = new THREE.Group(); g.add(head);
  const lie = { driver: 52, wood: 54, hybrid: 56, iron: 58, wedge: 60 }[c.type] * rad, loft = c.loft * rad; let half, drop;
  if (woody) {
    const [kx, ky, kz] = { driver: [.061, .031, .112], wood: [.050, .019, .078], hybrid: [.047, .018, .054] }[c.type];
    const geo = new THREE.SphereGeometry(1, 56, 40), p = geo.attributes.position, v = V();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const y = Math.sign(v.y) * Math.pow(Math.abs(v.y), v.y > 0 ? 1.05 : .62) * (v.y > 0 ? 1 : .86), z = v.z > 0 ? Math.min(v.z * 1.5, .34) : v.z, back = Math.max(0, -z);
      p.setXYZ(i, v.x * kx * (1 - .22 * back * back), y * ky * (1 - .3 * back), (z - .34) * kz - (z > .2 ? Math.max(0, y) * Math.tan(loft) * ky : 0));
    }
    geo.computeVertexNormals();
    const b = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0x101418, roughness: .28, metalness: .2, clearcoat: 1, clearcoatRoughness: .06 })); b.castShadow = true; head.add(b);
    const face = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), satin); face.scale.set(kx * .84, ky * .8, .0022); face.rotation.x = -loft * .9; head.add(face);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .02, 8, 60), S(0xe9eef2, 0, .3)); ring.scale.set(kx * .86, ky * .82, .06); ring.rotation.x = -loft * .9; ring.position.z = .001; head.add(ring);
    half = kx * .82; drop = ky * .45;
  } else {
    const s = new THREE.Shape(); s.moveTo(.036, -.002); s.quadraticCurveTo(.037, .022, .030, .026); s.lineTo(-.030, .048); s.quadraticCurveTo(-.041, .046, -.042, .026); s.quadraticCurveTo(-.043, .004, -.034, -.003); s.quadraticCurveTo(0, -.010, .036, -.002);
    const geo = new THREE.ExtrudeGeometry(s, { depth: .006, bevelEnabled: true, bevelThickness: .002, bevelSize: .0018, bevelSegments: 4, curveSegments: 18 }), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getZ(i) < .003) p.setZ(i, p.getZ(i) - Math.max(0, .022 - p.getY(i)) * .45); // thicker sole
    geo.translate(0, 0, -.008); geo.computeVertexNormals();
    const tip = new THREE.Group(), b = new THREE.Mesh(geo, c.type === 'wedge' ? satin : chrome); b.castShadow = true; tip.add(b);
    for (let i = 0; i < 9; i++) { const gr = new THREE.Mesh(new THREE.BoxGeometry(.044, .0007, .0005), black); gr.position.set(-.005, .001 + i * .0038, .0001); tip.add(gr); }
    tip.rotation.x = -loft; head.add(tip); half = .036; drop = .012;
  }
  const toe = V(Math.cos(lie), 0, Math.sin(lie)), up = V(-Math.sin(lie), 0, Math.cos(lie)), heel = toe.clone().negate();
  head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(heel, up, heel.clone().cross(up)));
  head.position.set(L, 0, 0).addScaledVector(toe, half * .9).addScaledVector(up, woody ? -drop * .3 : -.004);
  g.userData = { club: c, lie }; return g;
}
/** Putter: small mallet with a flow neck and one white line. The shaft axis runs to a point just behind the sweet spot, at ball height. */
const PUTT = { lie: 70 * rad, heel: .010, face: .004, sole: .0184 }; // sweet spot is this far to the toe side and in front of the shaft axis; sole below it
function buildPutter(c) {
  const g = new THREE.Group(), L = c.len, M = (color, metalness, roughness) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const add = (parent, geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); return m; };
  const grip = M(0x17191b, 0, .85), steel = M(0xc9ced2, 1, .2), satin = M(0xb4b9bd, 1, .34), body = new THREE.MeshPhysicalMaterial({ color: 0x1a1e23, metalness: .55, roughness: .42, clearcoat: .35, clearcoatRoughness: .35 }), white = M(0xf3f5f4, 0, .5), red = M(0xb3202a, 0, .5);
  const cyl = (r0, r1, a, b, mat) => { const m = add(g, new THREE.CylinderGeometry(r1, r0, b - a, 24, 1), mat); m.rotation.z = -Math.PI / 2; m.position.x = (a + b) / 2; return m; };
  cyl(.0150, .0122, 0, .27, grip).scale.x = .92; cyl(.0150, .0150, -.004, .001, grip); cyl(.0126, .0126, .266, .271, red);
  cyl(.0075, .0062, .27, L - .10, steel); for (let i = 0; i < 4; i++) cyl(.0073 - i * .0002, .0073 - i * .0002, .40 + i * .09, .403 + i * .09, satin);
  // head: x = heel, y = up, z = face normal; origin on the sole under the sweet spot
  const head = new THREE.Group(); g.add(head); const w = .049, d = .060, h = .025, s = new THREE.Shape();
  s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, .014); s.quadraticCurveTo(w, .022, w - .005, .030); s.lineTo(w - .010, d - .006); s.quadraticCurveTo(w - .012, d, w - .018, d); // plan view, going back from the face
  s.lineTo(.021, d); s.quadraticCurveTo(.016, d, .016, d - .006); s.lineTo(.016, .032); s.quadraticCurveTo(.016, .027, .011, .027); s.lineTo(-.011, .027); s.quadraticCurveTo(-.016, .027, -.016, .032); s.lineTo(-.016, d - .006); s.quadraticCurveTo(-.016, d, -.021, d);
  s.lineTo(-w + .018, d); s.quadraticCurveTo(-w + .012, d, -w + .010, d - .006); s.lineTo(-w + .005, .030); s.quadraticCurveTo(-w, .022, -w, .014); s.lineTo(-w, 0);
  const bev = .0016, geo = new THREE.ExtrudeGeometry(s, { depth: h - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 3, curveSegments: 10 }); geo.rotateX(-Math.PI / 2); geo.translate(0, bev, 0);
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); p.setY(i, y * lerp(1, .62, clamp((-z - .027) / (d - .027), 0, 1)) + (y < h / 2 ? Math.max(0, -z - .03) * .12 : 0)); } // crown falls away to the back
  geo.computeVertexNormals(); add(head, geo, body);
  const box = (x, y, z, mat, px, py, pz, rx = 0) => { const m = add(head, new THREE.BoxGeometry(x, y, z), mat); m.position.set(px, py, pz); m.rotation.x = rx; return m; };
  box(.074, .0185, .0010, satin, 0, .0125, .0002); for (let i = 0; i < 7; i++) box(.070, .0005, .0003, body, 0, .0055 + i * .0023, .0008); // milled face insert
  box(.0022, .0006, .0235, white, 0, h + .0001, -.0137, 0).castShadow = false; // sight line
  const toe = V(Math.cos(PUTT.lie), 0, Math.sin(PUTT.lie)), up = V(-Math.sin(PUTT.lie), 0, Math.cos(PUTT.lie)), hl = toe.clone().negate(), face = V(0, 1);
  head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(hl, up, hl.clone().cross(up))); head.position.set(L, 0, 0).addScaledVector(toe, PUTT.heel).addScaledVector(up, -PUTT.sole).addScaledVector(face, PUTT.face);
  const at = (x, y, z) => V(x, y, z).applyQuaternion(head.quaternion).add(head.position), j = at(.030, h - .002, -.014);
  add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(L - .104), V(L - .085), V(L - .066), at(.027, h + .020, -.011), at(.0295, h + .008, -.0135), j]), 40, .0058, 16), satin); cyl(.0072, .0070, L - .122, L - .098, M(0x0c0d0e, 0, .5));
  const collar = add(g, new THREE.CylinderGeometry(.0078, .0088, .006, 24), satin); collar.position.copy(at(.0300, h + .0008, -.014)); collar.quaternion.setFromUnitVectors(Y, up);
  g.userData = { club: c, lie: PUTT.lie }; return g;
}

/* ------------------------------------------------------------------ swing keys
   t seconds; p pelvis shift (m); py/pl/ps pelvis yaw/lean/side, cy/cl/cs chest yaw/lean/side (deg)
   h hands, r lead-arm extension, s shaft direction, f clubface direction, heel/lh trail/lead heel lift, lk 0=look at ball 1=look at shot */
const TOP = .86, HIT = 1.13, END = 2.05;
const K = [
  { t: 0, p: [0, 0, 0], py: 0, pl: 22, ps: 0, cy: 0, cl: 40, cs: 4, h: 'ball', r: .985, s: 'ball', f: [1, 0, 0], heel: 0, lk: 0, lh: 0 },
  { t: .30, p: [-.012, 0, 0], py: -14, pl: 22, ps: 0, cy: -36, cl: 40, cs: 0, h: [-.36, .90, .40], r: .985, s: [-.985, -.10, .14], f: [.12, -.35, .93], heel: 0, lk: 0, lh: 0 },
  { t: .56, p: [-.022, 0, 0], py: -32, pl: 21, ps: 0, cy: -70, cl: 39, cs: -2, h: [-.62, 1.24, .22], r: .985, s: [-.20, .90, -.39], f: [.66, .42, .62], heel: 0, lk: 0, lh: .01 },
  { t: TOP, p: [-.014, .004, 0], py: -46, pl: 20, ps: 2, cy: -95, cl: 37, cs: -4, h: [-.40, 1.66, -.06], r: .97, s: [.93, .20, .30], f: [-.22, .88, .42], heel: 0, lk: 0, lh: .025 },
  { t: .985, p: [.045, -.022, 0], py: -14, pl: 22, ps: -2, cy: -58, cl: 39, cs: 4, h: [-.60, 1.20, .16], r: .985, s: [-.12, .74, -.66], f: [.62, .58, .53], heel: 0, lk: 0, lh: 0 },
  { t: 1.075, p: [.085, -.012, .01], py: 18, pl: 20, ps: -4, cy: -14, cl: 39, cs: 11, h: [-.26, .84, .36], r: .99, s: [-.93, .02, -.10], f: [.12, -.12, .98], heel: .03, lk: 0, lh: 0 },
  { t: HIT, p: [.105, .012, .02], py: 40, pl: 17, ps: -5, cy: 16, cl: 38, cs: 15, h: 'hit', r: .995, s: 'hit', f: [1, 0, 0], heel: .055, lk: 0, lh: 0 },
  { t: 1.19, p: [.115, .014, .02], py: 55, pl: 14, ps: -4, cy: 44, cl: 36, cs: 18, h: [.50, .92, .36], r: .99, s: [.94, -.04, .24], f: [.10, .45, -.88], heel: .085, lk: .12, lh: 0 },
  { t: 1.28, p: [.125, .014, .015], py: 68, pl: 10, ps: -2, cy: 72, cl: 29, cs: 16, h: [.64, 1.26, .12], r: .97, s: [.20, .90, -.39], f: [.66, -.42, -.62], heel: .12, lk: .5, lh: 0 },
  { t: 1.48, p: [.14, .012, 0], py: 82, pl: 4, ps: 0, cy: 100, cl: 13, cs: 8, h: [.44, 1.66, -.22], r: .80, s: [-.63, .72, .28], f: [.39, .61, -.69], heel: .165, lk: .92, lh: 0 },
  { t: 1.75, p: [.145, .010, -.01], py: 90, pl: 2, ps: 0, cy: 112, cl: 5, cs: 3, h: [.26, 1.64, -.30], r: .60, s: [-.72, -.30, .62], f: [-.67, .73, .08], heel: .185, lk: 1, lh: 0 },
  { t: END, p: [.145, .010, -.01], py: 90, pl: 2, ps: 0, cy: 110, cl: 4, cs: 2, h: [.27, 1.60, -.29], r: .60, s: [-.70, -.36, .62], f: [-.67, .73, .08], heel: .185, lk: 1, lh: 0 }];
const flat = { L: 0, R: 0, sx: 0, sz: 0, on: false };
const NUM = ['py', 'pl', 'ps', 'cy', 'cl', 'cs', 'r', 'heel', 'lk', 'lh'];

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
      skin: skin(P({ map: t.skin, normalMap: t.skinN, normalScale: n2(.9), roughness: .58, sheen: .25, sheenColor: C(.85, .45, .32), sheenRoughness: .5, specularIntensity: .55 })),
      glove: P({ map: t.glove, normalMap: t.skinN, normalScale: n2(.55), roughness: .55, sheen: .3, sheenColor: C(1, 1, 1), sheenRoughness: .6 }), // off-white leather, stitched, creased at the knuckles
      shirt: P({ color: 0xe8e8e8, map: t.shirt, normalMap: t.clothN, normalScale: n2(1), roughness: .86, sheen: .25, sheenRoughness: .6, side: D2 }),
      shorts: P({ map: t.shorts, normalMap: t.clothN, normalScale: n2(.75), roughness: .8, sheen: .3, sheenColor: C(.35, .45, .65), sheenRoughness: .5, side: D2 }),
      shoes: P({ map: t.shoes, roughness: .62, side: D2 }),
      hair: hair(P({ map: t.hair, roughness: .55, alphaTest: .35, side: D2, specularIntensity: .35, anisotropy: small ? 0 : .6, anisotropyRotation: Math.PI / 2, alphaToCoverage: !!window.Golf?.msaa })),
      eyes: P({ map: t.eyes, roughness: .1, clearcoat: 1, clearcoatRoughness: .03, alphaTest: .5 }),
      brows: P({ map: t.brows, transparent: true, depthWrite: false, roughness: .9 }),
      lashes: P({ map: t.lashes, transparent: true, depthWrite: false, roughness: .9, side: D2 }),
      teeth: P({ map: t.teeth, roughness: .3 }) };
    for (const k in D.geo) {
      const d = D.geo[k], g = new THREE.BufferGeometry(), A = (n, a, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, s, norm));
      g.setAttribute('position', f16(d.p)); A('normal', decode(d.n, Int8Array), 3, true);
      if (d.strands) strands(d, A, g); // hair: uv, index and skin weights are the same for every strand
      else { A('uv', decode(d.uv, Uint16Array), 2, true); A('skinIndex', decode(d.j, Uint8Array), 4); A('skinWeight', decode(d.w, Uint8Array), 4, true); g.setIndex(new THREE.BufferAttribute(unmark(decode(d.i, Uint16Array)), 1)); }
      const mo = ['smile', 'blink'].filter(m => d[m]);
      if (mo.length) { g.morphTargetsRelative = true; g.morphAttributes.position = mo.map(m => f16(d[m])); g.morphAttributes.normal = mo.map(m => f16(d[m + 'N'])); }
      const m = new THREE.SkinnedMesh(g, this.mats[k]); m.name = k; m.morphNames = mo; m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false;
      m.castShadow = !/lash|brow|eyes|teeth/.test(k); m.receiveShadow = true; this.group.add(m); this.mesh[k] = m;
    }
    const R = this.R = n => V(...D.bones[this.idx[n]].head);
    this.armLen = {}; for (const s of 'LR') this.armLen[s] = [R('upperarm01.' + s).distanceTo(R('lowerarm01.' + s)), R('lowerarm01.' + s).distanceTo(R('wrist.' + s))];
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
      for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, rx = .0345, rz = .0285, l = new THREE.Mesh(new THREE.BoxGeometry(.0086, .0165, .0032), steel); l.position.set(Math.sin(a) * rx, 0, Math.cos(a) * rz); l.rotation.y = Math.atan2(Math.sin(a) / rx, Math.cos(a) / rz); g.add(l); }
      const c = new THREE.Group(); c.position.z = .0315; c.rotation.x = Math.PI / 2; g.add(c);
      const cy = (r, h, y, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 36), m); o.position.y = y; c.add(o); };
      cy(.0195, .010, 0, steel); cy(.0188, .0022, .0058, blk); cy(.0150, .0012, .0068, steel); cy(.0142, .0008, .0074, blk);
      for (let i = 0; i < 12; i++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(.0011, .0011, .0004, 10), lume); d.position.set(Math.sin(i * Math.PI / 6) * .0115, .0079, Math.cos(i * Math.PI / 6) * .0115); c.add(d); }
    });
    on('lowerarm02.R', 'lowerarm01.R', 'wrist.R', .88, (g, dir) => {
      g.quaternion.setFromUnitVectors(Y, dir);
      for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, l = new THREE.Mesh(new THREE.TorusGeometry(.0056, .0011, 8, 14), gold); l.scale.set(1, .62, 1); l.position.set(Math.sin(a) * .0345, Math.sin(a) * .005, Math.cos(a) * .0305); l.rotation.set(i % 2 ? Math.PI / 2 : .35, a + Math.PI / 2, 0, 'YXZ'); g.add(l); }
    });
    on('finger4-1.R', 'finger4-1.R', 'finger4-2.R', .42, (g, dir) => { g.quaternion.setFromUnitVectors(Y, dir); const r = new THREE.Mesh(new THREE.TorusGeometry(.0102, .0019, 10, 28), gold); r.rotation.x = Math.PI / 2; g.add(r); });
  }

  /** onTee false: ball on the turf, no peg. Puts him back on flat ground: call setFooting after this. */
  setClub(c, onTee = true) {
    if (this.club) this.group.remove(this.club); this.clubs ??= {}; this.club = this.clubs[c.id] ??= buildClub(c); this.group.add(this.club); this.spec = c; this.back = 1; this.foot = flat; this.bend = this.step = 0;
    const w = this.w = { driver: 1, wood: .75, hybrid: .5, iron: lerp(.35, .12, (c.loft - 25) / 25), wedge: 0, putter: 0 }[c.type];
    this.T = { top: TOP, hit: HIT, end: END }; this.putting = c.type === 'putter'; if (this.putting) { this.setPutter(c); this.aimClub(); return; }
    this.stance = lerp(.40, .56, w); this.tee = onTee && { driver: .042, wood: .008, hybrid: .006 }[c.type] || 0;
    this.lean = lerp(43, 37, w); const bx = lerp(-.01, .17, w), H = V(lerp(.035, .07, w), lerp(.765, .83, w), lerp(.50, .56, w));
    const hy = H.y - (this.tee + .03), z = H.z, out = Math.sqrt(c.len ** 2 - hy * hy - (bx - H.x) ** 2);
    const short = k => { // k: ball this much closer and him bent down this much more at address and impact, until both hands reach the grip
      H.z = z - .155 * k; this.stoop = 5 * k; this.ball = V(bx, this.tee + .0214, H.z + out); this.headAt = this.ball.clone().add(V(-.024, .004, 0)); this.address = H; this.keys = K.map(k => this.resolve(k));
      this.aimClub(); return this.shortBy();
    };
    if (short(0) > 1e-4) { let a = 0, b = 2.4; for (let i = 0; i < 8; i++) { const c = (a + b) / 2; if (short(c) > 1e-4) a = c; else b = c; } short(b); }
    for (const k of this.keys) if (k.t > 1 && k.t < 1.2 && k.t !== HIT) { this.pose(this.key(k.t)); k.h.copy(this.club.position); } // either side of impact: where his arms really get to, so the hands run through evenly
    this.aimClub(); this.back = 1;
  }
  /** How far the hands are from reaching the grip at address or impact. */
  shortBy() { return Math.max(...[0, this.T.hit].map(t => { this.pose(this.sample(t, 1)); return this.short; })); }
  aimClub() {
    this.missP = null;
    // how far the raw keys miss the ball at address and impact; blended in around those moments so the head sweeps through it at speed
    this.miss = { a: V(), h: V() }; if (!this.putting) for (const [n, t] of [['a', 0], ['h', HIT]]) { this.pose(this.key(t)); this.miss[n] = this.headAt.clone().sub(this.foot.on ? this.wantTip : this.headTip); }
  }
  /** Middle of each foot, local [x, z]. */
  feet() { const x = this.stance / 2 + .04; return { L: [x + .017, .05], R: [-x - .007, .05] }; }
  /** Ground height under each foot relative to the ground at the ball. The ground is taken as the plane through the three points. */
  setFooting(l = 0, r = 0) {
    const { L, R } = this.feet(), { x, z } = this.ball, sx = (l - r) / (L[0] - R[0]); this.foot = { L: l, R: r, sx, sz: (l - sx * (L[0] - x)) / (L[1] - z), on: Math.abs(l) + Math.abs(r) > 1e-4 }; const short = k => { // k: steps in towards the ball, and from 1 on bends down too, until both hands get to the grip
      this.step = .26 * Math.min(k, 1); this.bend = 34 * Math.max(0, k - 1); this.aimClub(); return this.foot.on ? this.shortBy() : 0;
    };
    if (short(0) > 1e-4) { let a = 0, b = 2; for (let i = 0; i < 8; i++) { const c = (a + b) / 2; if (short(c) > 1e-4) a = c; else b = c; } short(b); } this.back = 1;
  }
  /** Turn a key with symbolic positions into plain numbers for the current club. */
  resolve(k) {
    const o = { t: k.t, p: V(...k.p) }, lean = this.lean - 40; NUM.forEach(n => o[n] = k[n]); if (k.t < 1.3) { o.cl += lean; o.pl += lean * .4; } const b = this.stoop * (k.t === 0 || k.t === HIT ? 1 : k.t > 1 && k.t < 1.2 ? .5 : 0); if (b) { o.cl += b; o.pl += b * .5; o.p.y -= b * .004; if (!k.t) o.cs += this.stoop * 1.2, o.cy += this.stoop; }
    o.h = k.h === 'ball' ? this.address.clone() : k.h === 'hit' ? this.address.clone().add(V(lerp(.10, .05, this.w), .025, .01)) : V(...k.h); if (b && Array.isArray(k.h)) o.h.z -= b * .012; // hands stay close on the way through impact
    const s = typeof k.s === 'string' ? this.headAt.clone().sub(o.h).normalize() : V(...k.s).normalize(); o.q = basis(s, V(...k.f)); return o;
  }
  /** Pose parameters at time t on the club's timeline T. p = how far back this swing went (0..1); left out, it is what
      the last backswing sample was, so a game that scrubs sample(p * T.top) and then plays on gets a through swing to match. */
  sample(t, p) {
    const { top, hit, end } = this.T; t = clamp(t, 0, end); if (t < top) this.back = t / top; else if (this.back < .02) this.back = 1; p ??= this.back; // straight from address into the downswing: a full one
    return this.putting ? this.putt(t, p) : t < top || p > .93 ? this.key(t) : this.partial(t, p);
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
    this.T = { top: .55, hit: .95, end: 1.9 }; this.stance = .27; this.tee = 0; this.lean = 40; this.ball = V(.03, .0214, .465);
    this.headAt = this.ball.clone().add(V(-.0214 - PUTT.face, 0, -PUTT.heel)); const s = V(-.012, -Math.sin(PUTT.lie), Math.cos(PUTT.lie)).normalize();
    this.address = this.headAt.clone().addScaledVector(s, -c.len); this.keys = [];
  }
  /** Putting stroke, p = length. Shoulders, arms and putter rock as one about the base of the neck; the head path is given, the hands follow it. */
  putt(t, p) {
    const { top, hit, end } = this.T, A = .44 * Math.max(p, .03), w = 3.4, v = A * Math.PI / 2 / (hit - top), s = Math.max(0, t - hit) * w;
    const x = t <= top ? -A * Math.min(1, t / top / Math.max(p, .03)) : t <= hit ? -A * Math.cos((t - top) / (hit - top) * Math.PI / 2) : v / w * Math.sin(Math.min(s, Math.PI / 2));
    const up = smooth(t, 1.25, end), th = Math.asin(x / 1.31) / rad, gap = .007 * clamp((hit - t) / (hit - top), 0, 1);
    const tip = this.headAt.clone().add(V(x - gap, .0015 + x * x / 5.2, -x * x * .13)), h = this.address.clone().add(V(x * .39, 0, -x * x * .05)), d = tip.clone().sub(h).normalize();
    const f = V(1, 0, -x * .26).applyAxisAngle(Z, Math.atan2(d.x, -d.y)); // square to a slightly curved path, lofted by the rock of the shoulders
    return { p: V(x * -.03, 0, 0), h: tip.clone().addScaledVector(d, -this.spec.len), q: basis(d, f), tip, fix: V(), near: 1, py: th * .08, pl: 29 - 2 * up, ps: 0, cy: th * 1.35, cl: 57 - 2 * up, cs: 2, r: 1, heel: 0, lk: up * .95, lh: 0, bend: this.bend };
  }
  /** Pose of the full swing at time t (cubic Hermite through the keys). */
  key(t) {
    const k = this.keys; t = clamp(t, 0, END); let i = 0; while (i < k.length - 2 && t > k[i + 1].t) i++;
    const a = k[Math.max(0, i - 1)], b = k[i], c = k[i + 1], d = k[Math.min(k.length - 1, i + 2)], dt = c.t - b.t, u = (t - b.t) / dt, u2 = u * u, u3 = u2 * u;
    const still = k => k.t === 0 || k.t === TOP || k.t === END;
    const H = (A, B, C, D) => { const m0 = still(b) ? 0 : (C - A) / (c.t - a.t) * dt, m1 = still(c) ? 0 : (D - B) / (d.t - b.t) * dt; return (2 * u3 - 3 * u2 + 1) * B + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * C + (u3 - u2) * m1; };
    const o = { p: V(), h: V(), q: Q() }; NUM.forEach(n => o[n] = H(a[n], b[n], c[n], d[n]));
    for (const n of ['p', 'h']) for (const x of 'xyz') o[n][x] = H(a[n][x], b[n][x], c[n][x], d[n][x]);
    const near = (q, r) => q.dot(r) < 0 ? new THREE.Quaternion(-q.x, -q.y, -q.z, -q.w) : q, qb = b.q, qa = near(a.q, qb), qc = near(c.q, qb), qd = near(d.q, qc);
    for (const x of 'xyzw') o.q[x] = H(qa[x], qb[x], qc[x], qd[x]); o.q.normalize();
    const w = smooth; o.near = 1 - w(Math.min(t, Math.abs(t - HIT)), .03, .16); o.fix = this.miss.a.clone().multiplyScalar(1 - w(t, 0, .25)).addScaledVector(this.miss.h, 1 - w(Math.abs(t - HIT), 0, .16)); o.bend = this.bend * (1 - w(t, 1.2, 1.6)); return o;
  }
  static mix(a, b, u) { const o = { p: a.p.clone().lerp(b.p, u), h: a.h.clone().lerp(b.h, u), q: a.q.clone().slerp(b.q, u), fix: a.fix.clone().lerp(b.fix, u), near: lerp(a.near || 0, b.near || 0, u), bend: lerp(a.bend || 0, b.bend || 0, u), tip: a.tip && b.tip && a.tip.clone().lerp(b.tip, u) }; NUM.forEach(n => o[n] = lerp(a[n], b[n], u)); return o; }

  place(name) { const i = this.idx[name], p = this.rest[i].parent, a = this.rest[p].head, b = this.rest[i].head; return this.pos[i].set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).applyQuaternion(this.world[p]).add(this.pos[p]); }
  /** live: {lookAt, lookW} lets the game steer his head */
  pose(o, live = {}) {
    const U = this.foot.on && this.foot, m = U ? (U.L + U.R) / 2 : 0; this.last = o;
    if (U) { const a = Math.atan(U.sx) / rad, f = clamp(m * 38, -11, 15) + (o.bend || 0); o = { ...o, pl: o.pl + f * .6, cl: o.cl + f, ps: o.ps + a * .3, cs: o.cs + a * .5 }; } // lean with the slope, bend to a low ball
    const { idx, world, pos, rest } = this, W = (n, q) => world[idx[n]].copy(q), E = (l, s, y) => Q().setFromAxisAngle(X, l * rad).multiply(Q().setFromAxisAngle(Z, s * rad)).multiply(Q().setFromAxisAngle(Y, y * rad));
    const Qp = E(o.pl, o.ps, o.py), Qc = E(o.cl + Math.sin(this.time * 1.5) * .3, o.cs, o.cy), root = this.R('root'), putt = this.putting && !o.stand;
    pos[0].set(o.p.x, root.y - .055 + o.p.y, root.z - .22 * Math.sin(o.pl * rad) + o.p.z + .02); W('root', Qp); const y0 = pos[0].y, feet = { L: this.footAt(o, 'L'), R: this.footAt(o, 'R') };
    if (U) { // hips ride with the ground and sink until neither leg is stretched
      pos[0].y += m - Math.max(0, m) * .3 - (o.bend || 0) * .004; pos[0].z += this.step; const reach = (this.legLen[0] + this.legLen[1]) * .978;
      for (const s of 'LR') { const h = this.R('upperleg01.' + s).sub(root).applyQuaternion(Qp), a = feet[s].ankle; pos[0].y = Math.min(pos[0].y, a.y - h.y + Math.sqrt(Math.max(.1, reach ** 2 - (pos[0].x + h.x - a.x) ** 2 - (pos[0].z + h.z - a.z) ** 2))); }
    }
    ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'].forEach((n, i) => { this.place(n); W(n, Qp.clone().slerp(Qc, [.12, .34, .58, .82, 1][i])); });

    // head: watches the ball, then follows the shot
    const hp = this.place('neck01').clone().add(V(0, .16, .02).applyQuaternion(Qc)), lw = live.lookW || 0;
    const look = this.ball.clone().sub(hp).normalize().lerp(V(1, .10, .12 - .1 * o.lk), o.lk).normalize(); if (live.lookAt) look.lerp(live.lookAt.clone().sub(hp).normalize(), lw).normalize();
    const hz = look.clone(); hz.y += lerp(putt ? 0 : .24, 0, o.lk) * (1 - lw); hz.normalize(); // the eyes do the last part of looking down
    const turn = Math.max(o.lk, lw), hx = (putt ? V(0, lerp(.25, 1, turn), lerp(1, .35, turn)) : V(.10 * (1 - o.lk), 1, -.15 * (1 - lw))).cross(hz).normalize(); let Qh = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(hx, hz.clone().cross(hx), hz));
    if (o.nod) Qh.multiply(Q().setFromAxisAngle(Y, o.shake * rad)).multiply(Q().setFromAxisAngle(X, o.nod * rad));
    const ang = angle(Qc.clone().invert().multiply(Qh)), mx = 78 * rad; if (ang > mx) Qh = Qc.clone().slerp(Qh, mx / ang);
    ['neck01', 'neck02', 'neck03', 'head'].forEach((n, i) => { this.place(n); W(n, Qc.clone().slerp(Qh, (i + 1) / 4)); });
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
      const lead = s === 'L', k = lead ? 1 : -1, n = F.clone().multiplyScalar(-k).applyAxisAngle(S, (putt ? lead ? -12 : -8 : lead ? -24 : -14) * rad), phi = (putt ? 46 : lead ? 30 : 36) * rad, side = S.clone().cross(n).multiplyScalar(k);
      const f = side.clone().multiplyScalar(Math.cos(phi)).addScaledVector(S, Math.sin(phi)), c = S.clone().multiplyScalar(Math.cos(phi)).addScaledVector(side, -Math.sin(phi));
      return { q: this.handQ(s, f, c), off: S.clone().multiplyScalar((lead ? .062 : .142) + choke).addScaledVector(n, -.030).addScaledVector(f, -.082), max: (this.armLen[s][0] + this.armLen[s][1]) * .992 };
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
    if (o.stand) this.standArms(sh, Qc); else if (o.free) this.freeArms(o, sh, Qc); else for (const s of 'LR') {
      const pole = putt ? V(s === 'L' ? .7 : -.7, -.25, -.7) : s === 'L' ? V(lerp(-.25, .5, o.lk), -1, lerp(.1 - .5 * (o.near || 0), -.35, o.lk)) : V(lerp(-.45, .55, o.lk), -1, lerp(-.28, .25, o.lk));
      this.arm(s, sh[s], H.clone().add(grips[s].off), pole, grips[s].q, Qc); this.grip(s, grips[s].q, 1, putt ? .14 : .40);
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
      c.position.set(ankle.x + f.x * .45, (U.on ? U[s] + U.sz * this.step : 0) + .004, ankle.z + f.z * .45); c.quaternion.setFromAxisAngle(Y, Math.atan2(f.x, f.z)); if (U.on) c.quaternion.premultiply(Q().setFromUnitVectors(Y, V(-U.sx, 1, -U.sz).normalize())); // lies on the slope c.material.opacity = .6 * clamp(1 - (lift || 0) / .1, 0, 1); c.visible = c.material.opacity > .01;
    }
    for (const k in this.mesh) { const m = this.mesh[k]; m.morphNames.forEach((n, i) => { m.morphTargetInfluences[i] = n === 'smile' ? lerp(this.smile, o.smile ?? this.smile, o.ease ?? 1) : this.blinkV || 0; }); }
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
  /** At ease: right hand resting on the butt of the club, left arm hanging. */
  standArms(sh, Qc) {
    const b = V(-.36, this.spec.len - .004, .17), S = V(-.05, -1, .05).normalize(); this.club.position.copy(b); this.club.quaternion.copy(basis(S, V(0, 0, 1)));
    const f = V(.25, -.16, 1).normalize(), c = V(1, 0, -.25); c.addScaledVector(f, -c.dot(f)).normalize(); let q = this.handQ('R', f, c);
    this.arm('R', sh.R, b.clone().addScaledVector(f, -.085).add(V(0, .035, 0)), V(-.7, -.6, -.6), q, Qc); this.grip('R', q, .8);
    const g = V(.05, -1, .12).normalize(), d = V(-.18, .1, 1); d.addScaledVector(g, -d.dot(g)).normalize(); q = this.handQ('L', g, d);
    this.arm('L', sh.L, sh.L.clone().add(V(.15, -.545, .06)), V(.35, -.2, -1), q, Qc); this.grip('L', q, .42);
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
  stand() { return { p: V(0, .045, .02), h: V(0, .8, .3), q: Q(), fix: V(), stand: 1, py: -6, pl: 2, ps: 0, cy: 4, cl: 2, cs: 0, r: 1, heel: 0, lk: 1, lh: 0 }; }
  grip(s, Qw, k = 1, press = .40) {
    const h = this.hand[s], ax = h.f.clone().cross(h.n).normalize(), C = { 2: [52, 62, 34], 3: [64, 66, 38], 4: [68, 68, 38], 5: [66, 66, 38] }, fist = clamp((k - 1) / .15, 0, 1);
    for (let i = 2; i <= 5; i++) { let sum = 0; for (let j = 1; j <= 3; j++) { const n = `finger${i}-${j}.${s}`; this.place(n); sum += C[i][j - 1] * k + fist * [10, 24, 24][j - 1]; this.world[this.idx[n]].copy(Qw).multiply(Q().setFromAxisAngle(ax, sum * rad)); } }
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
window.Golf = Object.assign(window.Golf || {}, { Golfer, CLUBS, buildClub, TOP, HIT, END, tex, decode });
})();
