/* Matt: skinned character, golf clubs, and the swing.
   Local frame: he faces +z, the target is +x (his left), the ball sits on the ground in front of him. */
(() => {
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const rad = Math.PI / 180, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const X = V(1), Y = V(0, 1), Z = V(0, 0, 1);

function decode(s, T) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new T(a.buffer); }
/** [scale, base64 int16] -> float attribute */
function f16([k, s]) { const a = decode(s, Int16Array), f = new Float32Array(a.length); for (let i = 0; i < f.length; i++) f[i] = a[i] / 32767 * k; return new THREE.BufferAttribute(f, 3); }
function tex(uri, srgb = true, repeat = false) {
  const t = new THREE.Texture(), im = new Image();
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.ready = new Promise(r => { im.onload = () => { t.image = im; t.needsUpdate = true; r(); }; im.onerror = r; });
  im.src = uri; return t;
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
  { id: '3W', name: '3 wood', type: 'wood', len: 1.07, loft: 15 },
  { id: '5W', name: '5 wood', type: 'wood', len: 1.045, loft: 18 },
  { id: '4H', name: '4 hybrid', type: 'hybrid', len: 1.0, loft: 22 },
  { id: '5i', name: '5 iron', type: 'iron', len: .965, loft: 25 },
  { id: '6i', name: '6 iron', type: 'iron', len: .952, loft: 28 },
  { id: '7i', name: '7 iron', type: 'iron', len: .94, loft: 32 },
  { id: '8i', name: '8 iron', type: 'iron', len: .927, loft: 36 },
  { id: '9i', name: '9 iron', type: 'iron', len: .915, loft: 41 },
  { id: 'PW', name: 'Pitching wedge', type: 'iron', len: .905, loft: 46 },
  { id: 'GW', name: 'Gap wedge', type: 'wedge', len: .9, loft: 50 },
  { id: 'SW', name: 'Sand wedge', type: 'wedge', len: .895, loft: 56 },
  { id: 'LW', name: 'Lob wedge', type: 'wedge', len: .885, loft: 60 }];

/** Club: grip butt at origin, shaft along +x, face normal along +y, toe side along +z. */
function buildClub(c) {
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
    for (const k in D.tex) this.textures[k] = tex(D.tex[k], !/N$/.test(k), k === 'clothN');
    const t = this.textures, n2 = v => new THREE.Vector2(v, v), P = o => new THREE.MeshPhysicalMaterial(o), C = (...c) => new THREE.Color(...c), D2 = THREE.DoubleSide;
    this.mats = {
      skin: P({ map: t.skin, normalMap: t.skinN, normalScale: n2(.9), roughness: .56, sheen: .35, sheenColor: C(.9, .35, .2), sheenRoughness: .5, specularIntensity: .6 }),
      glove: P({ color: 0xf1f1ee, roughness: .72 }),
      shirt: P({ map: t.shirt, normalMap: t.clothN, normalScale: n2(1), roughness: .86, sheen: .25, sheenRoughness: .6, side: D2 }),
      shorts: P({ map: t.shorts, normalMap: t.clothN, normalScale: n2(.75), roughness: .8, sheen: .3, sheenColor: C(.35, .45, .65), sheenRoughness: .5, side: D2 }),
      shoes: P({ map: t.shoes, roughness: .62, side: D2 }),
      hair: P({ map: t.hair, roughness: .62, alphaTest: .3, side: D2, specularIntensity: .7 }),
      eyes: P({ map: t.eyes, roughness: .1, clearcoat: 1, clearcoatRoughness: .03, alphaTest: .5 }),
      brows: P({ map: t.brows, transparent: true, depthWrite: false, roughness: .9 }),
      lashes: P({ map: t.lashes, transparent: true, depthWrite: false, roughness: .9, side: D2 }),
      teeth: P({ map: t.teeth, roughness: .3 }) };
    for (const k in D.geo) {
      const d = D.geo[k], g = new THREE.BufferGeometry(), A = (n, T, s, norm) => g.setAttribute(n[0], new THREE.BufferAttribute(decode(d[n[1]], T), s, norm));
      g.setAttribute('position', f16(d.p)); A(['normal', 'n'], Int16Array, 3, true); A(['uv', 'uv'], Uint16Array, 2, true); A(['skinIndex', 'j'], Uint8Array, 4); A(['skinWeight', 'w'], Uint8Array, 4, true);
      g.setIndex(new THREE.BufferAttribute(decode(d.i, Uint16Array), 1));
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
    this.smile = .35; this.blinkT = 2; this.time = 0; this.accessories(); this.setClub(CLUBS[6]);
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

  setClub(c) {
    if (this.club) this.group.remove(this.club); this.clubs ??= {}; this.club = this.clubs[c.id] ??= buildClub(c); this.group.add(this.club); this.spec = c;
    const w = this.w = { driver: 1, wood: .75, hybrid: .5, iron: lerp(.35, .12, (c.loft - 25) / 25), wedge: 0 }[c.type];
    this.stance = lerp(.40, .56, w); this.tee = { driver: .042, wood: .008, hybrid: .006 }[c.type] || 0;
    this.lean = lerp(43, 37, w); const bx = lerp(-.01, .17, w), H = V(lerp(.035, .07, w), lerp(.765, .83, w), lerp(.50, .56, w));
    const hy = H.y - (this.tee + .03); this.ball = V(bx, this.tee + .0214, H.z + Math.sqrt(c.len ** 2 - hy * hy - (bx - H.x) ** 2));
    this.headAt = this.ball.clone().add(V(-.024, .004, 0)); this.address = H; this.keys = K.map(k => this.resolve(k));
    // how far the raw keys miss the ball at address and impact; blended in around those moments so the head sweeps through it at speed
    this.miss = { a: V(), h: V() }; for (const [n, t] of [['a', 0], ['h', HIT]]) { this.pose(this.sample(t)); this.miss[n] = this.headAt.clone().sub(this.headTip); }
  }
  /** Turn a key with symbolic positions into plain numbers for the current club. */
  resolve(k) {
    const o = { t: k.t, p: V(...k.p) }, lean = this.lean - 40; NUM.forEach(n => o[n] = k[n]); if (k.t < 1.3) { o.cl += lean; o.pl += lean * .4; }
    o.h = k.h === 'ball' ? this.address.clone() : k.h === 'hit' ? this.address.clone().add(V(lerp(.10, .05, this.w), .025, .01)) : V(...k.h);
    const s = typeof k.s === 'string' ? this.headAt.clone().sub(o.h).normalize() : V(...k.s).normalize(); o.q = basis(s, V(...k.f)); return o;
  }
  /** Pose parameters at time t on the swing timeline (cubic Hermite through the keys). */
  sample(t) {
    const k = this.keys; t = clamp(t, 0, END); let i = 0; while (i < k.length - 2 && t > k[i + 1].t) i++;
    const a = k[Math.max(0, i - 1)], b = k[i], c = k[i + 1], d = k[Math.min(k.length - 1, i + 2)], dt = c.t - b.t, u = (t - b.t) / dt, u2 = u * u, u3 = u2 * u;
    const still = k => k.t === 0 || k.t === TOP || k.t === END;
    const H = (A, B, C, D) => { const m0 = still(b) ? 0 : (C - A) / (c.t - a.t) * dt, m1 = still(c) ? 0 : (D - B) / (d.t - b.t) * dt; return (2 * u3 - 3 * u2 + 1) * B + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * C + (u3 - u2) * m1; };
    const o = { p: V(), h: V(), q: Q() }; NUM.forEach(n => o[n] = H(a[n], b[n], c[n], d[n]));
    for (const n of ['p', 'h']) for (const x of 'xyz') o[n][x] = H(a[n][x], b[n][x], c[n][x], d[n][x]);
    const near = (q, r) => q.dot(r) < 0 ? new THREE.Quaternion(-q.x, -q.y, -q.z, -q.w) : q, qb = b.q, qa = near(a.q, qb), qc = near(c.q, qb), qd = near(d.q, qc);
    for (const x of 'xyzw') o.q[x] = H(qa[x], qb[x], qc[x], qd[x]); o.q.normalize();
    const w = THREE.MathUtils.smoothstep; o.near = 1 - w(Math.min(t, Math.abs(t - HIT)), .03, .16); o.fix = this.miss.a.clone().multiplyScalar(1 - w(t, 0, .25)).addScaledVector(this.miss.h, 1 - w(Math.abs(t - HIT), 0, .16)); return o;
  }
  static mix(a, b, u) { const o = { p: a.p.clone().lerp(b.p, u), h: a.h.clone().lerp(b.h, u), q: a.q.clone().slerp(b.q, u), fix: a.fix.clone().lerp(b.fix, u), near: lerp(a.near || 0, b.near || 0, u) }; NUM.forEach(n => o[n] = lerp(a[n], b[n], u)); return o; }

  place(name) { const i = this.idx[name], p = this.rest[i].parent, a = this.rest[p].head, b = this.rest[i].head; return this.pos[i].set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).applyQuaternion(this.world[p]).add(this.pos[p]); }
  /** live: {lookAt, lookW} lets the game steer his head */
  pose(o, live = {}) {
    const { idx, world, pos, rest } = this, W = (n, q) => world[idx[n]].copy(q), E = (l, s, y) => Q().setFromAxisAngle(X, l * rad).multiply(Q().setFromAxisAngle(Z, s * rad)).multiply(Q().setFromAxisAngle(Y, y * rad));
    const Qp = E(o.pl, o.ps, o.py), Qc = E(o.cl + Math.sin(this.time * 1.5) * .3, o.cs, o.cy), root = this.R('root');
    pos[0].set(o.p.x, root.y - .055 + o.p.y, root.z - .22 * Math.sin(o.pl * rad) + o.p.z + .02); W('root', Qp);
    ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'].forEach((n, i) => { this.place(n); W(n, Qp.clone().slerp(Qc, [.12, .34, .58, .82, 1][i])); });

    // head: watches the ball, then follows the shot
    const hp = this.place('neck01').clone().add(V(0, .16, .02).applyQuaternion(Qc)), lw = live.lookW || 0;
    const look = this.ball.clone().sub(hp).normalize().lerp(V(1, .10, .12 - .1 * o.lk), o.lk).normalize(); if (live.lookAt) look.lerp(live.lookAt.clone().sub(hp).normalize(), lw).normalize();
    const hz = look.clone(); hz.y += lerp(.24, 0, o.lk) * (1 - lw); hz.normalize(); // the eyes do the last part of looking down
    const hx = V(.10 * (1 - o.lk), 1, -.15 * (1 - lw)).cross(hz).normalize(); let Qh = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(hx, hz.clone().cross(hx), hz));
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
    let q = o.q;
    const S = V(1).applyQuaternion(q), F = V(0, 1).applyQuaternion(q), grips = {};
    for (const s of 'LR') { // each hand is rigid with the club: wrist offset from the butt plus hand orientation
      const lead = s === 'L', k = lead ? 1 : -1, n = F.clone().multiplyScalar(-k).applyAxisAngle(S, (lead ? -24 : -14) * rad), phi = (lead ? 30 : 36) * rad, side = S.clone().cross(n).multiplyScalar(k);
      const f = side.clone().multiplyScalar(Math.cos(phi)).addScaledVector(S, Math.sin(phi)), c = S.clone().multiplyScalar(Math.cos(phi)).addScaledVector(side, -Math.sin(phi));
      grips[s] = { q: this.handQ(s, f, c), off: S.clone().multiplyScalar(lead ? .062 : .142).addScaledVector(n, -.030).addScaledVector(f, -.082), max: (this.armLen[s][0] + this.armLen[s][1]) * .992 };
    }
    // keep the club within reach of both arms
    for (let i = 0; i < 12; i++) for (const s of 'RL') { const d = H.clone().add(grips[s].off).sub(sh[s]), over = d.length() - grips[s].max; if (over > 0) H.addScaledVector(d.normalize(), -over); }
    if (o.fix.lengthSq() > 1e-8) { const tip = H.clone().addScaledVector(S, this.spec.len).add(o.fix), d = tip.clone().sub(H).normalize(); H.copy(tip).addScaledVector(d, -this.spec.len); q = basis(d, F); S.copy(d); }
    this.club.position.copy(H); this.club.quaternion.copy(q); this.headTip = H.clone().addScaledVector(S, this.spec.len);
    if (o.stand) this.standArms(sh, Qc); else for (const s of 'LR') {
      const pole = s === 'L' ? V(lerp(-.25, .5, o.lk), -1, lerp(.1, -.35, o.lk)) : V(lerp(-.45, .55, o.lk), -1, lerp(-.28, .25, o.lk));
      this.arm(s, sh[s], H.clone().add(grips[s].off), pole, grips[s].q, Qc); this.grip(s, grips[s].q);
    }

    // legs: lead foot planted, trail foot rolls up onto the toe
    for (const s of 'LR') {
      const lead = s === 'L', n = x => x + '.' + s; this.place(n('pelvis')); W(n('pelvis'), Qp); const hip = this.place(n('upperleg01')), heel = lead ? o.lh : o.heel, flare = lead ? 20 : -8;
      const yaw = (lead ? 20 : lerp(-8, 58, clamp(o.heel / .185, 0, 1))) * rad, bx = (lead ? 1 : -1) * ((o.stand ? .20 : this.stance) / 2 + .04) + Math.sin(flare * rad) * .15, bz = Math.cos(flare * rad) * .15 - .01;
      const toe = this.R(n('toe1-1')), fr = toe.clone().sub(this.R(n('foot'))), Qy = Q().setFromAxisAngle(Y, yaw - Math.atan2(fr.x, fr.z)), Qf = Q().setFromAxisAngle(V(1).applyAxisAngle(Y, yaw), heel / .185 * 60 * rad).multiply(Qy);
      const ankle = V(bx, toe.y, bz).sub(fr.applyQuaternion(Qf)); this.leg(s, hip, ankle, Qp, yaw, Qf, Qy);
    }
    for (let i = 0; i < this.bones.length; i++) { const b = this.bones[i], p = rest[i].parent; if (p < 0) { b.position.copy(pos[0]); b.quaternion.copy(world[0]); } else b.quaternion.copy(world[p]).invert().multiply(world[i]); }
    for (const k in this.mesh) { const m = this.mesh[k]; m.morphNames.forEach((n, i) => { m.morphTargetInfluences[i] = n === 'smile' ? this.smile : this.blinkV || 0; }); }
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
  stand() { return { p: V(0, .045, .02), h: V(0, .8, .3), q: Q(), fix: V(), stand: 1, py: -6, pl: 2, ps: 0, cy: 4, cl: 2, cs: 0, r: 1, heel: 0, lk: 1, lh: 0 }; }
  grip(s, Qw, k = 1) {
    const h = this.hand[s], ax = h.f.clone().cross(h.n).normalize(), C = { 2: [52, 62, 34], 3: [64, 66, 38], 4: [68, 68, 38], 5: [66, 66, 38] };
    for (let i = 2; i <= 5; i++) { let sum = 0; for (let j = 1; j <= 3; j++) { const n = `finger${i}-${j}.${s}`; this.place(n); sum += C[i][j - 1] * k; this.world[this.idx[n]].copy(Qw).multiply(Q().setFromAxisAngle(ax, sum * rad)); } }
    const t0 = this.R('finger1-3.' + s).sub(this.R('finger1-1.' + s)).normalize(), t1 = h.c.clone().multiplyScalar(.80).addScaledVector(h.n, .40).addScaledVector(h.f, .56).normalize(), qt = Q().setFromUnitVectors(t0, t1);
    for (let j = 1; j <= 3; j++) { const n = `finger1-${j}.${s}`; this.place(n); this.world[this.idx[n]].copy(Qw).multiply(Q().slerp(qt, [.55, .95, 1][j - 1] * (k < 1 ? .5 : 1))); }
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
