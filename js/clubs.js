/* Golf clubs modelled in code, including cavity-back irons, wedges, woods, hybrids, blades and mallets.
   Every club is one mesh and all of them share one material: colour, and height / roughness / metalness, come from a small drawn atlas. */
(() => {
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rad = Math.PI / 180, { clamp, lerp, smoothstep: smooth } = THREE.MathUtils, R = 21.4;

/* lie: the shaft angle Matt really holds each club at, so the sole sits flat. Head sizes in mm: heel = shaft line to sweet spot,
   top / low = blade height at toe and heel, tt = topline, sw = sole width, off = offset; w, d, h = half width, depth and face height of a wood. */
const CLUBS = [
  { id: 'D', name: 'Driver', type: 'driver', len: 1.12, loft: 10.5, lie: 43.5, m: { heel: 38, w: 59, d: 113, h: 56, back: 17 } },
  { id: '5W', name: '5 wood', type: 'wood', len: 1.045, loft: 18, lie: 48.6, m: { heel: 36, w: 50, d: 80, h: 36, back: 13 } },
  { id: '21H', name: '21° hybrid', type: 'hybrid', len: 1.01, loft: 21, lie: 49.6, m: { heel: 35, w: 49, d: 58, h: 37, back: 8 } },
  { id: '24H', name: '24° hybrid', type: 'hybrid', len: .995, loft: 24, lie: 50.6, m: { heel: 35, w: 48, d: 55, h: 37, back: 8 } },
  { id: '5i', name: '5 iron', type: 'iron', len: .965, loft: 25, lie: 52.4, m: { heel: 36, top: 48.5, low: 28, toe: 41.5, tt: 5.8, sw: 19, off: 3.5 } },
  { id: '6i', name: '6 iron', type: 'iron', len: .952, loft: 28, lie: 53.2, m: { heel: 36, top: 49.2, low: 28.2, toe: 41.5, tt: 5.7, sw: 19.2, off: 3.1 } },
  { id: '7i', name: '7 iron', type: 'iron', len: .94, loft: 32, lie: 54, m: { heel: 36, top: 50, low: 28.5, toe: 41.5, tt: 5.6, sw: 19.4, off: 2.8 } },
  { id: '8i', name: '8 iron', type: 'iron', len: .927, loft: 36, lie: 54.8, m: { heel: 36, top: 51, low: 29, toe: 41.5, tt: 5.5, sw: 19.7, off: 2.5 } },
  { id: '9i', name: '9 iron', type: 'iron', len: .915, loft: 41, lie: 55.5, m: { heel: 36, top: 52, low: 29.5, toe: 41.5, tt: 5.4, sw: 20, off: 2.1 } },
  { id: 'PW', name: 'Pitching wedge', type: 'iron', len: .905, loft: 46, lie: 56.1, m: { heel: 36, top: 53.5, low: 30, toe: 41.5, tt: 5.3, sw: 20.4, off: 1.8 } },
  { id: '50', name: '50° wedge', type: 'wedge', len: .9, loft: 50, lie: 55.6, m: { heel: 36, top: 57, low: 30, toe: 42, tt: 5.2, sw: 21.5, off: 1.2 } },
  { id: '54', name: '54° wedge', type: 'wedge', len: .895, loft: 54, lie: 56, m: { heel: 36, top: 59, low: 30, toe: 42.5, tt: 5.2, sw: 23, off: .8 } },
  { id: 'PT', name: 'Newport putter', type: 'putter', len: .87, loft: 3, lie: 70, m: { heel: 25, tip: 20 } }];
// Club ids are stable across rounds and stats. Different heads on a shared
// id (driver and putter) get their own model cache key, not a second score.
const standard = id => CLUBS.find(c => c.id === id);
function variant(base, id, name, loft, len, lie, dimensions) {
  const c = standard(base);
  return { ...c, id, name, loft, len, lie, m: { ...c.m, ...dimensions } };
}
const extras = [
  variant('5W', '3W', '3 wood', 15, 1.08, 47, { w: 53, d: 89, h: 39 }),
  variant('5W', '7W', '7 wood', 21, 1.025, 49.5, { w: 49, d: 77 }),
  variant('24H', '5H', '5 hybrid', 25, .986, 51, { d: 54 }),
  variant('5i', '4i', '4 iron', 22, .978, 51.6, { top: 47.8, tt: 5.9, sw: 18.8, off: 3.9 }),
  variant('50', '52', '52° wedge', 52, .898, 55.8, { top: 58, sw: 22 }),
  variant('54', '56', '56° wedge', 56, .892, 56, { sw: 24 }),
  variant('54', '60', '60° wedge', 60, .888, 56, { sw: 22, off: .6 })
];
const ALL_CLUBS = CLUBS.concat(extras);
const eddieBag = ['D', '3W', '7W', '5H', '6i', '7i', '8i', '9i', 'PW', '52', '56', '60', 'PT']
  .map(id => ALL_CLUBS.find(c => c.id === id));
const EDDIE_CLUBS = eddieBag.map(c => c.id === 'D' ? { ...c, model: 'sim2' } :
  c.id === 'PT' ? { ...c, model: '7s', name: 'Odyssey Ai-ONE 7S putter' } : c);
const davidBag = ['D', '21H', '4i', '5i', '6i', '7i', '8i', '9i', 'PW', '56', 'PT']
  .map(id => ALL_CLUBS.find(c => c.id === id));
const DAVID_CLUBS = davidBag.map(c => {
  if (c.id === 'D') return { ...c, model: 'mavrik' };
  if (c.id === 'PT') return { ...c, model: 'ping', name: 'PING mallet putter' };
  if (c.type !== 'iron') return c;
  // Oversized cavity, thick topline, offset hosel and wide sole. Each iron
  // needs its own cache key because the length, lie and loft vary through PW.
  const m = c.m;
  return { ...c, model: 'bertha-' + c.id, m: { ...m, toe: 45, top: m.top + 3.8,
    low: m.low + 1.4, tt: m.tt + 2, sw: m.sw + 4.8, off: m.off + 2.1 } };
});
// Fit the same range of numbered irons to each player's own bag. Keep stable
// identities for the character and the two bag meshes, including after a replay.
const ironShapes = {
  mizuno: m => ({ ...m, toe: 39.5, top: m.top - 1, tt: m.tt - 1.1, sw: m.sw - 2.4, off: m.off - .8 }),
  wilson: m => ({ ...m, toe: 40.8, top: m.top + .6, tt: m.tt - .5, sw: m.sw - .7, off: m.off - .5 }),
  ping: m => ({ ...m, toe: 44, top: m.top + 2.9, low: m.low + 1, tt: m.tt + 1.7, sw: m.sw + 4, off: m.off + 1.7 }),
  cobra: m => ({ ...m, toe: 41, top: m.top + 1, tt: m.tt + .2, sw: m.sw + 1, off: m.off - .2 })
};
const fittedSets = new Map();
function clubsFor(player, gear = player?.equipment) {
  const key = gear?.clubs, preset = player?.preset;
  if (preset === 'david' && key === 'bigBertha') return DAVID_CLUBS;
  if (preset === 'eddie' && key === 'hayes') return EDDIE_CLUBS;
  const base = preset === 'david' ? davidBag : preset === 'eddie' ? eddieBag : CLUBS;
  if (!Object.hasOwn(ironShapes, key)) return base;
  if (!fittedSets.has(key)) {
    const irons = new Map(ALL_CLUBS.filter(c => c.type === 'iron').map(c =>
      [c.id, fit({ ...c, model: key + '-' + c.id, style: key, m: ironShapes[key](c.m) })]));
    fittedSets.set(key, new Map([CLUBS, davidBag, eddieBag].map(bag =>
      [bag, bag.map(c => irons.get(c.id) || c)])));
  }
  return fittedSets.get(key).get(base);
}
/* fit: where the end of the shaft line goes relative to the middle of the ball at address and impact (metres): back from it, in towards Matt,
   and lower when the ball is teed. The face then meets the ball in the middle with the leading edge a few millimetres behind it. */
function fit(c) {
  c.m.tip ??= 25.4; const l = c.loft * rad, m = c.m, wood = 'h' in m, mid = wood ? m.h * .5 : 0, y = c.type === 'driver' ? 33.4 : wood ? 25 : R; m.z = wood ? -m.back : c.type === 'putter' ? 0 : m.off - 6.3;
  c.fit = c.type === 'putter' ? { heel: m.heel / 1000, back: R / 1000 } : { heel: m.heel / 1000, back: ((R - (y - mid) * Math.sin(l)) / Math.cos(l) + (wood ? 2.5 : .8) - m.z) / 1000, drop: c.type === 'driver' ? .012 : 0 };
  return c;
}
for (const c of new Set([...ALL_CLUBS, ...EDDIE_CLUBS, ...DAVID_CLUBS])) fit(c);

/* ------------------------------------------------------------------ atlas */
// Shared hand lettering for the wardrobe, bag and swatch. Paint in the current
// fill colour so the same strokes can also emboss the material's height map.
function titleistMark(g, x, y, w, h, angle = 0) {
  g.save();
  g.translate(x, y); g.rotate(angle); g.scale(w / 300, h / 100);
  g.translate(-158, -52); g.transform(1, 0, -.10, 1, 6, 0);
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = g.fillStyle;
  g.lineWidth = 9;
  g.stroke(new Path2D(
    'M15 21 C36 2 49 22 90 10 Q110 6 128 12 M74 14 C67 47 56 96 36 95 Q24 95 24 83 ' +
    'M73 75 L89 52 C84 72 75 96 87 94 C102 92 116 51 126 22 ' +
    'M126 22 C118 51 98 96 113 94 C129 92 173 12 156 12 C142 12 123 94 140 94 ' +
    'C152 94 187 52 173 52 C159 52 146 94 169 94 Q187 94 202 53 ' +
    'C198 69 187 95 201 94 Q215 94 232 52 C230 65 249 90 232 94 Q222 96 218 87 ' +
    'C239 102 261 76 282 20 M282 20 C274 47 244 115 289 86 M104 47 L141 43 M259 44 L300 39'
  ));
  g.lineWidth = 13;
  g.stroke(new Path2D('M72 19 Q63 60 55 76 M87 59 L82 82 M123 32 L110 78 M145 36 Q137 57 135 81 M164 61 Q156 73 159 85 M200 60 L195 82 M234 66 L238 83 M278 32 L263 80'));
  for (const dx of [93, 207]) {
    g.beginPath(); g.ellipse(dx, 36, 6.6, 5.6, 0, 0, 2 * Math.PI); g.fill();
  }
  g.restore();
}

/** Two canvases drawn together: colour, and height (red), roughness (green), metalness (blue). flats: { name: [colour, roughness, metalness] } small plain patches. */
class Atlas {
  constructor(size, cells, flats, draw, bump = 1) {
    this.size = size; this.cells = { ...cells }; const make = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c.getContext('2d', { willReadFrequently: true }); }, A = this.A = make(), B = this.B = make();
    this.pen('#808488', .4, 1); this.fill(0, 0, size, size); Object.entries(flats).forEach(([n, f], i) => { this.cells[n] = [i * 32, 0, 32, 32]; this.pen(...f); this.fill(i * 32, 0, 32, 32); }); draw(this);
    const T = (g, srgb) => { const t = new THREE.CanvasTexture(g.canvas); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }, map = T(A, true), orm = T(B);
    this.mat = new THREE.MeshStandardMaterial({ map, bumpMap: orm, bumpScale: bump, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, vertexColors: true });
  }
  pen(color, rough = .5, metal = 0, high = .5) { this.A.fillStyle = this.A.strokeStyle = color; this.B.fillStyle = this.B.strokeStyle = `rgb(${high * 255 | 0},${rough * 255 | 0},${metal * 255 | 0})`; return this; }
  both(f) { f(this.A); f(this.B); return this; }
  fill(x, y, w, h) { return this.both(g => g.fillRect(x, y, w, h)); }
  line(w, ...pts) { return this.both(g => { g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }); }
  /** plain lettering, centred, squeezed to fit width w */
  text(s, x, y, px, w = 1e3, turn = 0, font = '700') { return this.both(g => { g.save(); g.translate(x, y); g.rotate(turn); g.font = `${font} ${px}px Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 0, px * .04, w); g.restore(); }); }
  /** speckle: blasted steel, terry, rubber. k = height, r = roughness, c = colour, each 0..1; streak smears it sideways like brushing */
  grain([x, y, w, h], k, r = 0, c = 0, streak = 1) {
    const a = this.A.getImageData(x, y, w, h), b = this.B.getImageData(x, y, w, h); const p = a.data, q = b.data, n = p.length; let s = 9 + x * 31 + y, v = 0, left = 0; k *= 255; r *= 255;
    for (let i = 0; i < n; i += 4) { if (--left < 0) { s ^= s << 13; s ^= s >> 17; s ^= s << 5; v = s / 4294967296; left = streak - 1; } q[i] += v * k; q[i + 1] += v * r; const m = 1 + v * c; p[i] *= m; p[i + 1] *= m; p[i + 2] *= m; }
    this.A.putImageData(a, x, y); this.B.putImageData(b, x, y); return this;
  }
  uv(name, u = .5, v = .5) { const [x, y, w, h] = this.cells[name]; return [(x + u * w) / this.size, 1 - (y + v * h) / this.size]; }
}

/* ------------------------------------------------------------------ surfaces */
/** Collects patches into one geometry. Normals are smooth inside a patch and break at its border, so machined edges stay crisp. */
class Forge {
  constructor(atlas) { this.at = atlas; this.P = []; this.N = []; this.U = []; this.C = []; this.I = []; this.m = this.warp = null; }
  /** m: matrix, or warp: a function bending each point, applied to what follows. Rows of points [x, y, z, shade, u, v] (shade 0..1 darkens hollows; u, v 0..1 in the cell, left out for a plain one). ref: a point inside the solid, which settles what is outside, or the sign when that is known */
  patch(rows, cell, ref) {
    const p = [], w = rows[0].length, o = this.P.length / 3, v = V(), idx = []; for (const r of rows) for (const q of r) { v.set(q[0], q[1], q[2]); if (this.m) v.applyMatrix4(this.m); this.warp?.(v); p.push(v.x, v.y, v.z); const s = q[3] ?? 1; this.C.push(s, s, s); this.U.push(...this.at.uv(cell, q[4], q[5])); }
    const n = new Float64Array(p.length), c = V(); if (ref.length) { c.set(...ref); if (this.m) c.applyMatrix4(this.m); this.warp?.(c); } let vol = 0;
    const tri = (a, b, d) => { a *= 3; b *= 3; d *= 3; const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (x * x + y * y + z * z < 1e-22) return; vol += x * (p[a] - c.x) + y * (p[a + 1] - c.y) + z * (p[a + 2] - c.z); for (const i of [a, b, d]) { n[i] += x; n[i + 1] += y; n[i + 2] += z; } idx.push(a / 3, b / 3, d / 3); };
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j; tri(a, a + 1, a + w + 1); tri(a, a + w + 1, a + w); }
    const s = ref.length ? (vol < 0 ? -1 : 1) : ref, at = new Map(); // points in the same place (seams, poles) share a normal
    for (let i = 0; i < p.length; i += 3) { const k = Math.round(p[i] * 5e4) + Math.round(p[i + 1] * 5e4) * 131072 + Math.round(p[i + 2] * 5e4) * 17179869184, f = at.get(k); if (f === undefined) at.set(k, i); else { n[f] += n[i]; n[f + 1] += n[i + 1]; n[f + 2] += n[i + 2]; n[i] = f; n[i + 1] = NaN; } }
    for (let i = 0; i < p.length; i += 3) { const f = Number.isNaN(n[i + 1]) ? n[i] : i, l = s / (Math.hypot(n[f], n[f + 1], n[f + 2]) || 1); this.N.push(n[f] * l, n[f + 1] * l, n[f + 2] * l); }
    for (let i = 0; i < idx.length; i += 3) this.I.push(o + idx[i], o + idx[i + (s < 0 ? 2 : 1)], o + idx[i + (s < 0 ? 1 : 2)]); for (const x of p) this.P.push(x); return this;
  }
  /** a turned shape: from A along unit direction D, with [distance, radius, shade] stations; uv runs along (u) and round (v). cut: flattens the front like a putter grip */
  turn(A, D, st, cell, n = 16, front = null, cut = 1) {
    const a = V(...A), d = V(...D).normalize(), e = front ? V(...front) : Math.abs(d.y) < .9 ? V(0, 1) : V(1); e.addScaledVector(d, -e.dot(d)).normalize(); const f = d.clone().cross(e), L0 = st[0][0], L = st.at(-1)[0] - L0 || 1;
    return this.patch(st.map(([t, r, s = 1]) => Array.from({ length: n + 1 }, (_, i) => { const q = i / n * 2 * Math.PI, c = Math.min(Math.cos(q), cut), w = Math.sin(q); return [a.x + d.x * t + (e.x * c + f.x * w) * r, a.y + d.y * t + (e.y * c + f.y * w) * r, a.z + d.z * t + (e.z * c + f.z * w) * r, s, (t - L0) / L, i / n]; })), cell, a.clone().addScaledVector(d, L0 + L / 2).toArray());
  }
  /** lettering or a badge laid on a surface: at(u, v) gives the point, v down the text */
  decal(cell, at, ref, nu = 1, nv = 1) { return this.patch(Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => [...at(i / nu, j / nv).concat(1).slice(0, 4), .012 + i / nu * .976, .04 + j / nv * .92])), cell, ref); }
  geometry() { const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); F('position', this.P, 3); F('normal', this.N, 3); F('uv', this.U, 2); F('color', this.C, 3); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.I), 1)); return g; }
}

/* the clubs' own atlas. Face cells: irons and wedges 100 x 62.5 mm, woods 120 x 60, putter 120 x 30 */
const NUM = Object.fromEntries(ALL_CLUBS.filter(c => c.type !== 'putter').map(c =>
  [c.id, c.type === 'iron' ? c.id[0] : String(c.loft)]));
// A full-width back plate occupies the standard badge's atlas space when
// one of the alternate iron heads is in use. All dimensions are game artwork.
function ironPlate(a, set) {
  const [x, y, w, h] = a.cells.plate;
  const { mizuno, wilson, ping } = Players.clubSets;
  const bright = set === mizuno || set === wilson;
  const letters = bright ? '#121c2c' : '#fcfcff', face = bright ? '#e0e4e8' : '#1b2026';
  a.pen(face, bright ? .34 : .43, bright ? .63 : .38).fill(x, y, w, h);
  a.grain(a.cells.plate, .025, .06, .035, 16);
  const type = (text, u, v, px, width, color = letters, font = '900') =>
    a.pen(color, .44, .1, .32).text(text, x + u, y + v, px, width, 0, font);
  const accent = () => a.pen(set.accent, .44, .12, .65);
  if (set === mizuno) {
    type('MIZUNO', 94, 38, 39, 152, '#122950', 'italic 900');
    accent().line(4, [x+19,y+61], [x+165,y+61], [x+171,y+55]);
    type('241', 212, 38, 33, 62);
  } else if (set === wilson) {
    accent().both(g => g.fill(new Path2D(`M${x+11} ${y+8}h58v35q0 14 -29 26q-29 -12 -29 -26Z`)));
    type('W', 40, 36, 40, 46, '#fff', 'italic 900');
    type('STAFF', 138, 38, 39, 104, letters, 'italic 900');
    type('CB', 223, 39, 31, 40, '#a30f1e');
  } else if (set === ping) {
    for (const u of [0, 216])
      accent().line(7, [x+u+8,y+56], [x+u+26,y+18], [x+u+34,y+18]);
    type('PING', 85, 38, 41, 89);
    type('G430', 179, 39, 35, 78, set.accent, 'italic 900');
  } else {
    type('KING', 83, 37, 48, 123, '#fff', 'italic 900');
    type('TOUR', 200, 37, 34, 84);
    accent().line(5, [x+21,y+62], [x+196,y+62], [x+232,y+53]);
  }
}
let kit = null; const atlas = () => kit ??= new Atlas(1024, {
  plate: [768, 672, 256, 76],
  mavrik: [0, 864, 304, 56], ping: [0, 928, 224, 64],
  iron: [0, 32, 512, 320], wedge: [512, 32, 512, 320], wood: [0, 352, 512, 256], mill: [512, 352, 512, 128], grip: [512, 480, 512, 96], pgrip: [512, 576, 512, 96], brush: [0, 608, 256, 256], raw: [256, 608, 256, 256],
  title: [512, 672, 256, 40], ap2: [768, 672, 144, 64], newport: [512, 712, 256, 40], titleB: [512, 752, 256, 48], titleR: [512, 800, 256, 40], sim2: [768, 752, 256, 48], odyssey: [768, 800, 256, 48], ...Object.fromEntries(Object.keys(NUM).map((k, i) => ['n' + k, [384 + i % 10 * 64, 864 + Math.floor(i / 10) * 64, 64, 64]])) },
{ chrome: ['#dfe2e4', .10, 1], satin: ['#b4b9bd', .30, 1], steel: ['#d3d7da', .16, 1], insert: ['#33373c', .42, .3], gloss: ['#08090b', .09, 0], black: ['#0b0c0d', .42, 0], sole: ['#25282c', .3, .85], rubber: ['#141517', .86, 0], white: ['#e8e8e4', .45, 0], red: ['#b5121b', .4, 0], graphite: ['#1b1f24', .2, .35], rawflat: ['#a5a3a0', .36, 1], paint: ['#0d0e10', .6, 0], navy: ['#132338', .34, .65], dark: ['#4d5256', .4, 1] },
a => {
  const S = 5.12, face = ([x, y, w, h], base, rough, top, x0, x1, n, step, cut) => { // straight scoring lines on a blasted face, polished toe and heel
    a.pen('#c3c7ca', .24, 1).fill(x, y, w, h); a.pen(base, rough, 1).fill(x + (50 + x0 - 1.5) * S, y, (x1 - x0 + 3) * S, h); a.grain([x + (50 + x0 - 1.5) * S | 0, y, (x1 - x0 + 3) * S | 0, h], .15, .2, .10);
    for (let i = 0; i < n; i++) { const b = 5 + i * step, l = Math.max(x0, cut(b)), Y = y + h - (b + 3) * S; a.pen('#26292c', .7, .6, .12); a.line(3.4, [x + (50 + l) * S, Y], [x + (50 + x1) * S, Y]); } };
  face(a.cells.iron, '#a9aeb2', .5, 0, -26, 25, 12, 3.45, b => (b - 27) / .42 - 22); face(a.cells.wedge, '#9b9a97', .54, 0, -28, 40, 15, 3.3, b => (b - 27) / .42 - 22);
  { const [x, y, w, h] = a.cells.wood, k = w / 120, X = m => x + w / 2 + m * k, Y = m => y + h / 2 - m * k; a.pen('#8f959a', .36, 1).fill(x, y, w, h); a.grain([x, y, w, h], .012, .08, .05, 9); for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) { a.pen('#e9ebec', .5, 0, .3); a.line(2.2, [X(s * 19), Y(i * 4.2)], [X(s * (41 - Math.abs(i) * 1.6)), Y(i * 4.2)]); } }
  { const [x, y, w, h] = a.cells.mill; a.pen('#b9bdc0', .3, 1).fill(x, y, w, h); a.both(g => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); }); for (let i = -40; i < 560; i += 4.6) { a.pen('#a3a8ab', .42, 1, .30); a.both(g => { g.lineWidth = 1.5; g.beginPath(); g.arc(x + i - 90, y + h / 2, 130, -1, 1); g.stroke(); }); a.pen('#c9cdd0', .26, 1, .66); a.both(g => { g.lineWidth = 1; g.beginPath(); g.arc(x + i + 93, y + h / 2, 130, 2.14, 4.14); g.stroke(); }); } a.both(g => g.restore()); }
  { const [x, y, w, h] = a.cells.grip; a.pen('#17191b', .85).fill(x, y, w, h); a.grain([x, y, w, h], .3, .1, .15); for (let i = 0; i < 60; i++) for (let j = 0; j < 12; j++) { a.pen('#0c0d0e', .95, 0, .2).fill(x + 14 + i * 8 + (j % 2) * 4, y + j * 8 + 2, 3.4, 3.4); } a.pen('#e6e6e2', .6).fill(x + 501, y, 3, h); }
  { const [x, y, w, h] = a.cells.pgrip; a.pen('#1a1c1e', .8).fill(x, y, w, h); a.grain([x, y, w, h], .22, .1, .12); for (let i = 0; i < 84; i++) a.pen('#0d0e0f', .92, 0, .25).line(1.6, [x + 20 + i * 5.6, y + 18], [x + 20 + i * 5.6 + 6, y + 78]); }
  a.pen('#c0c4c8', .24, 1).fill(...a.cells.brush); a.grain(a.cells.brush, .035, .10, .05, 14); a.pen('#a8a6a2', .4, 1).fill(...a.cells.raw); a.grain(a.cells.raw, .05, .14, .07, 11);
  const on = (n, bg, fg, s, px, w) => { const [x, y, cw, h] = a.cells[n]; a.pen(...bg).fill(x, y, cw, h); a.pen(...fg).text(s, x + cw / 2, y + h / 2, px, w); }, cut = ['#1b1d1f', .6, .3, .15], sat = ['#c0c4c8', .24, 1], rawP = ['#a8a6a2', .4, 1], dark = ['#25282c', .3, .85], pale = ['#eceeee', .45, 0, .6];
  // The heads, grips and clubs in the bag share one atlas. Only redraw the
  // nameplates and trim when changing brands.
  a.brand = set => {
    if (a.set === set) return;
    a.set = set;
    const brand = set.name.toUpperCase();
    a.pen(set.accent, .4).fill(...a.cells.red);
    const [x, y] = a.cells.grip;
    a.pen('#17191b', .8).fill(x + 60, y + 34, 150, 28);
    a.pen('#e6e6e2', .6).text(brand, x + 135, y + 48, 20, 130);
    a.pen(set.accent, .6).fill(x + 494, y, 5, 96);
    const [px, py] = a.cells.pgrip;
    a.pen(set.accent, .55).fill(px, py, 12, 96).fill(px + 500, py, 6, 96);
    const black = set === Players.clubSets.cobra;
    on('title', black ? dark : ['#dfe2e4', .10, 1], black ? pale : cut, brand, 31, 230);
    a.pen(set === Players.clubSets.wilson ? '#939ba2' : set === Players.clubSets.ping || black ? '#15191c' : '#33373c', .42, .3).fill(...a.cells.insert);
    if (set.short) ironPlate(a, set);
    else on('ap2', ['#33373c', .42, .3], ['#e9ebec', .3, .9, .7], set.iron.toUpperCase(), 46, 130);
    on('newport', ['#b4b9bd', .30, 1], cut, set.stamp.toUpperCase(), 31, 230);
    on('titleB', dark, pale, brand, 38, 236);
    on('titleR', rawP, cut, brand, 31, 230);
    if (a.mat) a.mat.map.needsUpdate = a.mat.bumpMap.needsUpdate = true;
  };
  a.brand(Players.clubSets.titleist);
  on('sim2', dark, pale, 'SIM2 MAX', 38, 230);
  on('mavrik', dark, ['#ff843b', .45, .2, .6], 'MAVRIK', 46, 280);
  on('ping', ['#25282c', .3, .85], pale, 'PING', 52, 194);
  on('odyssey', ['#132338', .34, .65], pale, 'ODYSSEY', 36, 224);
  for (const { id: k, type, m } of ALL_CLUBS) {
    if (type === 'putter') continue;
    const w = 'h' in m, z = type === 'wedge';
    on('n' + k, w ? dark : z ? rawP : sat, w ? pale : cut, NUM[k] + (w || z ? '°' : ''), NUM[k].length > 3 ? 22 : NUM[k].length > 1 ? 32 : 46, 60);
  }
}, 2.2);

/* ------------------------------------------------------------------ heads. Millimetres: x towards the heel, y up from the ground, z out of the face; the sweet spot is over x = 0 */
/** where the shaft line runs in head space: t mm up from its end */
const axis = c => { const l = c.lie * rad, { heel, z, tip } = c.m; return { at: t => [heel + Math.cos(l) * t, tip + Math.sin(l) * t, z], dir: [Math.cos(l), Math.sin(l), 0], inn: [-Math.sin(l), Math.cos(l), 0] }; };

/** Iron or wedge: cross-sections run from the toe to the heel, then each point of the last one sweeps up into the round hosel. */
function iron(f, c) {
  const blade = c.style === 'mizuno', black = c.style === 'cobra';
  const { m } = c, wedge = c.type === 'wedge', l = c.loft * rad, sl = Math.sin(l), cl = Math.cos(l), aH = -25, aT = m.toe, bt = m.top * (wedge ? .56 : .52), p = wedge ? 2.15 : 2.35, skin = wedge ? 'raw' : black ? 'sole' : 'brush', ax = axis(c);
  const up = a => lerp(m.low, m.top + 3.2, (a - aH) / (26 - aH)) + (wedge ? 2.2 * Math.sin(clamp((a - aH) / 50, 0, 1) * Math.PI) : 0), round = (u, q) => Math.pow(Math.max(0, 1 - Math.pow(clamp(u, 0, 1), q)), 1 / q);
  const T = a => bt + (up(a) - bt) * round((a - (wedge ? 6 : 13)) / (aT - (wedge ? 6 : 13)), p), rock = a => .0021 * (a + 2) ** 2, B = a => { const r = rock(a); return bt - (bt - r) * round((a - 4) / (aT - 4), 2.5); };
  /** profile at a mm towards the toe, as [cell, points [depth behind the face, height up it, shade]] */
  const cut = a => {
    const t = T(a), b0 = B(a), H = t - b0, e = clamp(H / 20, 0, 1), tip = 1 - smooth(aT - a, 0, 12), k = tip * tip, tt = lerp(m.tt, 7.6, k), L = l * (1 - smooth((b0 - rock(a)) / (bt - rock(a)), .12, .9)), sw = lerp(m.sw * lerp(.80, 1, smooth(a, aH, 4)), 7.6 / Math.cos(L), Math.max(k, 1 - smooth(aT - a, 0, 22))), S = (h, y) => [-y * Math.sin(L) + h * Math.cos(L), b0 + y * Math.cos(L) * (1 - k) + h * Math.sin(L)];
    const te = S(sw, 2.2), tb = [tt, t - .9 * e], Y = H * e; // trailing edge, back of the topline
    // cavity: how open it is here (it ends in round corners), its floor, and the bar under it
    const s = clamp(Math.min((a + 21) / 6, (aT - 6.5 - a) / 8), 0, 1), K = wedge ? 0 : smooth(Math.min(a + 21, aT - 6.5 - a), 0, 1.6), cr = (1 - Math.sqrt(1 - (1 - s) ** 2)) * 5.5, dB = lerp(9.6, 7.6, k), ct = t - 4.1 * e - cr, low = Math.max(b0 + .235 * Y, te[1] + 1.4 * e), cb = Math.min(ct - .2, Math.max(b0 + .40 * Y, low + 6.2 * e) + cr * .7), g = smooth(s, 0, .8), lo = lerp(cb - .5 * e, low, g), back = b => lerp(tb[0], dB, clamp((tb[1] - b) / Math.max(.01, tb[1] - cb), 0, 1)), fl = b => lerp(back(b), 3.4, K);
    const o = [['face', [[.35, b0 + 1.6 * e], [0, b0 + 2.2 * e], [0, b0 + H * .5], [0, t - 1.1 * e], [.25, t - .6 * e]].map(q => [...q, 1])],
      [skin, [[.25, t - .6 * e], [.9, t - .15 * e], [tt * .35, t], [tt * .72, t - .1 * e], tb]]];
    if (wedge) { const y1 = b0 + .52 * Y, y2 = b0 + .44 * Y, d1 = lerp(6.6, 7.6, k), d2 = lerp(10.2, 7.6, k); o.push([skin, [tb, [lerp(tb[0], d1, .5), (tb[1] + y1) / 2], [d1, y1]]], [skin, [[d1, y1], [lerp(d1, d2, .35), lerp(y1, y2, .75)], [d2, y2, .95]]], [skin, [[d2, y2], [lerp(d2, te[0], .45) + 1.1 * (1 - k), lerp(y2, te[1], .5)], [te[0] - .1, te[1] + .7 * e]]]); }
    else if (blade) {
      // A single satin plane meets a polished ridge above the heavier sole.
      const high = [lerp(6.3, 7.6, k), b0 + .49 * Y], ridge = [lerp(10.8, 7.6, k), b0 + .38 * Y];
      o.push([skin, [tb, high]], ['chrome', [high, ridge]],
        [skin, [ridge, [lerp(ridge[0], te[0], .5) + .7 * e, lerp(ridge[1], te[1], .5)], [te[0] - .1, te[1] + .7 * e]]]);
    }
    else o.push([skin, [tb, [back(ct), ct]]], [skin, [[back(ct), ct, .9], [lerp(back(ct), fl(ct), .9), ct - .5 * e, .55], [fl(ct), ct - .8 * e, .45]]], ['insert', [[fl(ct), ct - .8 * e, .55], [fl((ct + cb) / 2), (ct + cb) / 2, 1], [fl(cb), cb + .8 * e, .6]]], [skin, [[fl(cb), cb + .8 * e, .45], [lerp(back(cb), fl(cb), .9), cb + .4 * e, .55], [dB - .5 * g, cb, 1], [dB, cb - .4 * e, 1]]],
      [black ? 'dark' : 'chrome', [[dB, cb - .4 * e], [dB + .9 * g, lerp(cb, lo, .5)], [dB + 1.2 * g, lo]]], [skin, [[dB + 1.2 * g, lo], [dB + .5 * g, lo - .5 * e, 1 - .3 * g], [lerp(dB, te[0], .55) + 1.0 * (1 - k), lerp(lo, te[1], .5)], [te[0] - .1, te[1] + .7 * e]]]);
    o.push([skin, [[te[0] - .1, te[1] + .7 * e], S(sw - .2, 1.5), S(sw * .82, .55), S(sw * .62, .08), S(sw * .4, 0), S(sw * .2, .35), S(sw * .07, 1), [.35, b0 + 1.6 * e]]]); return o;
  };
  const put = (a, [d, b, s = 1]) => [-a, b * cl - d * sl, -(b * sl + d * cl), s], ref = [0, 18, -14];
  const A = [...Array(11)].map((_, i) => aT - (aT - 30) * (1 - Math.cos(i / 10 * Math.PI / 2)) * 1).concat(28, 24, 18, 11, 4, -4, -11, -15, -17, -18.2, -19, -19.6, -20.2, -21, -23, aH); if (!wedge) A.splice(8, 0, aT - 6.6, aT - 7.1, aT - 7.7, aT - 8.2); A.sort((x, y) => y - x);
  const secs = A.map(cut), n = secs[0].length, uv = cell => cell === 'face' ? [wedge ? 'wedge' : 'iron', (q, a) => [...put(a, q), .5 + a / 100, 1 - (q[1] + 3) / 62.5]] : cell === 'brush' || cell === 'raw' ? [cell, (q, a) => [...put(a, q), .5 + a / 110, .5 - (q[1] + q[0] * 1.3 - 34) / 110]] : [cell, (q, a) => put(a, q)];
  for (let s = 0; s < n; s++) { const [cell, fn] = uv(secs[0][s][0]); f.patch(secs.map((o, i) => o[s][1].map(q => fn(q, A[i]))), cell, -1); }
  // heel into hosel: a circle round the shaft line, its angles handed out along the same profile
  const last = secs.at(-1), F = c.m.z, r = 6.3, up0 = 21, C = ax.at(up0), ang = { face: [145, 35], top: [35, -35], back: [-35, -145], sole: [-145, -215] }, back = last.slice(2, -1).flatMap(s => s[1]), run = [0]; for (let i = 1; i < back.length; i++) run.push(run[i - 1] + Math.hypot(back[i][0] - back[i - 1][0], back[i][1] - back[i - 1][1]));
  const circ = (q, t) => { const [x, y, z] = ax.at(t), k = Math.cos(q * rad) * r, w = Math.sin(q * rad) * r; return [x + ax.inn[0] * k, y + ax.inn[1] * k, z + w]; }; let bi = 0;
  for (let s = 0; s < n; s++) {
    const pts = last[s][1], g = s === 0 ? 'face' : s === 1 ? 'top' : s === n - 1 ? 'sole' : 'back', q = pts.map((_, i) => lerp(...ang[g], g === 'back' ? run[bi + i] / run.at(-1) : i / (pts.length - 1))); if (g === 'back') bi += pts.length;
    const rows = [], N = 9; for (let j = 0; j <= N; j++) { const u = j / N, u2 = u * u, u3 = u2 * u; rows.push(pts.map((pt, i) => { const P = put(aH, pt), Q = circ(q[i], up0), M = Math.hypot(P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]) * 1.15, h = [2 * u3 - 3 * u2 + 1, (u3 - 2 * u2 + u) * M, 3 * u2 - 2 * u3, (u3 - u2) * M]; return [0, 1, 2].map(x => P[x] * h[0] + (x === 0 ? h[1] : 0) + Q[x] * h[2] + ax.dir[x] * h[3]).concat(1, .27 - u * .22, .62 - u * .4); })); }
    rows.push(q.map(a => [...circ(a, up0 + 24), 1, .04, .1])); f.patch(rows, skin, -1);
  }
  const E = up0 + 24; f.turn(ax.at(0), ax.dir, [[E, 6.3], [E + .5, 6.1], [E + .5, 5]], 'chrome', 20);
  // lettering
  const lay = (cell, a0, a1, b1, b0, d) => f.decal(cell, (u, v) => put(lerp(a0, a1, u), [d(lerp(b1, b0, v)), lerp(b1, b0, v)]), -1), a0 = 12, o = cut(a0);
  if (wedge) { const q = o[2][1], g = cut(-12)[2][1], y = g[1][1] + 3; f.decal('titleR', (u, v) => { const a = lerp(-14, 16, u), s = cut(a)[2][1], b = lerp(y + 2.6, y - 2.6, v) + u * 3, i = b > s[1][1] ? 0 : 1; return put(a, [lerp(s[i][0], s[i + 1][0], (s[i][1] - b) / (s[i][1] - s[i + 1][1])) + .15, b]); }, ref, 6, 2); }
  else if (blade) {
    f.decal('plate', (u, v) => {
      const a = lerp(-14, 28, u), [upper, lower] = cut(a)[2][1], t = lerp(.22, .84, v);
      return put(a, [lerp(upper[0], lower[0], t) + .24, lerp(upper[1], lower[1], t)]);
    }, -1, 14, 3);
  }
  else {
    const y = (o[4][1][0][1] + o[4][1][2][1]) / 2;
    // The larger cavity slopes up toward the toe. Center its longer badge
    // clear of the topline when looking down the back of the club.
    if (c.style) {
      // Follow the sloping cavity through the entire set, including the PW.
      f.decal('plate', (u, v) => {
        const a = lerp(-13, aT - 11, u), cavity = cut(a)[4][1];
        return put(a, [3.65, lerp(cavity[0][1], cavity[2][1], lerp(.23, .91, v))]);
      }, -1, 14, 3);
    }
    else if (c.model) lay('ap2', 0, 31, y + 1, y - 5.5, () => 3.6);
    else lay('ap2', 5, 19, y + 3, y - 3, () => 3.52);
    f.decal('title', (u, v) => { const a = lerp(-1, 25, u), m = cut(a)[6][1], b = lerp(m[0][1] - .5, m[2][1] + .5, v), i = b > m[1][1] ? 0 : 1; return put(a, [lerp(m[i][0], m[i + 1][0], (m[i][1] - b) / (m[i][1] - m[i + 1][1])) + .14, b]); }, -1, 5, 4);
  }
  const under = (a, w) => { const s = cut(a).at(-1)[1], x = lerp(1, 6, w), i = Math.min(5, x | 0), q = x - i; return [lerp(s[i][0], s[i + 1][0], q) + sl * .12, lerp(s[i][1], s[i + 1][1], q) - .12 * cl]; }; f.decal('n' + c.id, (u, v) => put(lerp(17, 28, u), under(lerp(17, 28, u), lerp(.08, .78, v))), ref, 5, 6);
}

/** Wood or hybrid: cross-sections run back from the face, wide and full at the toe, closing in a round tail. */
function wood(f, c) {
  const { w, d, h, z } = c.m, l = c.loft * rad, big = c.type === 'driver', hy = c.type === 'hybrid', mid = h * .5, ax = axis(c), ref = [0, h * .45, -d * .4], tail = big ? 27 : h * .5, wide = hy ? .22 : .36;
  const body = (q, u) => { // q round the section (0 heel, 90 crown, 180 toe, 270 sole), u 0 at the face .. 1 at the tail
    const cs = Math.cos(q * rad), sn = Math.sin(q * rad), end = v => Math.pow(Math.max(0, 1 - Math.pow(clamp((v - wide) / (1 - wide), 0, 1), hy ? 2.6 : 2.15)), 1 / 2.1), hw = w * (u < wide ? lerp(hy ? .90 : .80, 1, Math.sin(u / wide * Math.PI / 2) ** .8) : end(u)), roundup = Math.pow(Math.max(0, 1 - Math.pow(u, 3.4)), 1 / 2.2), ym = lerp(mid * .92, tail, smooth(u, .1, 1));
    const crown = h * (1 + (big ? .10 : .07) * Math.sin(clamp(u / .5, 0, 1) * Math.PI)) - (h - tail) * .72 * smooth(u, .25, 1), floor = lerp(1.6, 0, smooth(u, 0, .12)) + tail * .72 * smooth(u, .45, 1) ** 1.5, top = sn > 0, y = ym + (top ? (crown - ym) * Math.pow(sn, .86) : -(ym - floor) * Math.pow(-sn, .62)) * roundup, x = -Math.sign(-cs) * hw * Math.pow(Math.abs(cs), top ? .92 : .74);
    const X = x - (big ? 3 : 1) * Math.sin(u * Math.PI) - (u < .3 ? 2 : 2) * (1 - u), Y = y - X * .045 * smooth(y, ym, crown), f0 = Math.max(0, 1 - u * d / 34) ** 2; return [X, Y, -u * d + f0 * plane(X, Y)];
  };
  const plane = (x, y) => -(y - mid) * Math.tan(l) - x * x / (big ? 520 : 480) - (y - mid) ** 2 / 560;
  const U = [0, .012, .035, .08, .15, .23, .32, .42, .52, .62, .71, .79, .86, .915, .955, .98, .994, 1], up = [...Array(23)].map((_, i) => i / 22 * 180), dn = [...Array(21)].map((_, i) => 180 + i / 20 * 180);
  f.patch(U.map(u => up.map(q => body(q, u))), 'gloss', ref); f.patch(U.map(u => dn.map(q => body(q, u))), 'sole', ref);
  if (c.model === 'sim2' || c.model === 'mavrik') {
    // The shared accent cell follows the active set.
    const band = (from, to, start, end, cell) => {
      const rings = Array.from({ length: 6 }, (_, i) => Array.from({ length: 41 }, (_, j) => {
        const q = lerp(from, to, j / 40);
        const [x, y, z] = body(q, lerp(start, end, i / 5));
        return [x + .55 * Math.cos(q * rad), y + .55 * Math.sin(q * rad), z];
      }));
      f.patch(rings, cell, ref);
    };
    if (c.model === 'mavrik') {
      band(180, 225, .17, .78, 'red');
      band(315, 360, .17, .78, 'red');
      band(162, 378, .77, .82, 'red');
      band(174, 366, .84, .87, 'satin');
    } else {
      band(8, 172, .004, .088, 'white');
      band(-34, 20, .10, .82, 'red');
      band(160, 214, .10, .82, 'red');
      band(0, 360, .82, .93, 'red');
    }
  }
  // the face: rings shrinking to the middle, bulged both ways, with a bright rim
  const ring = up.concat(dn.slice(1)), fc = [-2, mid], cell = ([x, y]) => [.5 - x / 120, .5 - (y - mid) / 60], face = k => ring.map(q => { const [x, y] = body(q, 0), X = lerp(fc[0], x, k), Y = lerp(fc[1], y, k); return [X, Y, plane(X, Y) + (k < 1 ? .5 : 0)]; });
  f.patch([face(1), face(.965)], 'steel', ref); f.patch([.965, .8, .55, .3, 0].map(k => face(k).map(p => [...p, 1, ...cell(p)])), 'wood', ref);
  // hosel, ferrule side adapter, sole lettering and a weight
  const t0 = big ? 8 : hy ? 4 : 6; f.turn(ax.at(0), ax.dir, [[t0 - 6, 10.5], [t0 + 4, 9.4], [t0 + 9, 8], [t0 + 14, 7.1], [t0 + 20, 6.7], [t0 + 30, 6.5]], 'gloss', 22); f.turn(ax.at(0), ax.dir, [[t0 + 30, 6.55], [t0 + 38, 6.45], [t0 + 38.5, 6.2], [t0 + 38.5, 5]], 'satin', 22);
  const under = (x, s) => { const u = s / d; let q0 = 200, q1 = 340; for (let i = 0; i < 16; i++) { const q = (q0 + q1) / 2; if (body(q, u)[0] < x) q0 = q; else q1 = q; } const p = body(q0, u); p[1] -= .2; return p; };
  const lay = (cell, x0, x1, s0, s1) => f.decal(cell, (u, v) => under(lerp(x0, x1, u), lerp(s0, s1, v)), ref, 8, 4), k = big ? 1 : hy ? .62 : .75; lay(c.model || 'titleB', 24 * k, -28 * k, d * .30 + 10 * k, d * .30); lay('n' + c.id, 8 * k, -8 * k, d * .30 + 28 * k, d * .30 + 13 * k);
  const g = under(big ? 0 : 1, d * (big ? .80 : .74)), g2 = under(big ? 0 : 1, d * (big ? .72 : .66)), n = V(0, g[2] - g2[2], -(g[1] - g2[1])).normalize(); if (n.y > 0) n.negate(); f.turn(g, n.toArray(), [[-1, big ? 7 : 5], [.5, big ? 7 : 5], [.9, big ? 6.5 : 4.5], [.9, 3], [-.1, 2.4, .5], [-.1, 0, .4]], 'satin', 20);
}

// A short slant neck, white insert, open center and twin trailing rails.
// Keep the face at z=0 so the strike point is shared with the blade.
function mallet(f, c) {
  const ax = axis(c);
  function body(x, width, front, back, h, cell) {
    const ref = [x, h / 2, -(front + back) / 2];
    const section = (y, bevel) => Array.from({ length: 49 }, (_, i) => {
      const q = i * Math.PI / 24;
      const rounded = t => Math.sign(t) * Math.abs(t) ** .31;
      return [x + (width / 2 - bevel) * rounded(Math.cos(q)), y,
        ref[2] + ((back - front) / 2 - bevel) * rounded(Math.sin(q))];
    });
    const cap = y => Array.from({ length: 49 }, () => [x, y, ref[2]]);
    f.patch([cap(1), section(1, 2), section(1.6, .7), section(3, 0), section(h - 1.5, 0),
      section(h - .45, .55), section(h, 1.8), cap(h)], cell, ref);
  }
  body(0, 108, .5, 29, 25, 'navy');
  for (const side of [-1, 1]) {
    body(40 * side, 27, 11, 86, 18.5, 'navy');
    body(41 * side, 24, 59, 85, 19, 'navy');
    for (const s of [13, 74]) {
      f.turn([41 * side, 1.5, -s], [0, -1, 0], [[0, 8], [1, 8], [1.5, 7], [1.5, 3], [1, 3], [1, 0]], 'steel', 24);
    }
    f.decal('white', (u, v) => [side * 31 + 1.5 * u, 18.7, -28 - v * 45], [0, 0, -40]);
  }
  body(0, 68, 20, 47, 11, 'navy');
  f.decal('odyssey', (u, v) => [20 - u * 40, 11.15, -31 - 8 * v], [0, 0, -35]);
  f.decal('white', (u, v) => [1.6 * u - .8, 25.15, -3 - 23 * v], [0, 0, -14]);
  f.decal('white', (u, v) => [39 - 78 * u, 22 - 18 * v, 0], [0, 10, -10]);
  f.turn([27, 20, -14], [.26, .89, .43], [[0, 7.8], [5, 7.1], [29, 5.8], [34, 5.8]], 'navy', 24);
  f.turn(ax.at(0), ax.dir, [[26, 5.8], [50, 6.4], [52.6, 6.1], [52.6, 4]], 'navy', 24);
  f.turn(ax.at(0), ax.dir, [[47, 6.5], [49, 6.5]], 'white', 24);
}

// David's rounded PING mallet. The flat face meets the ball at z=0. A beveled
// steel rim wraps a deep graphite flange with twin weights and a sight line.
function pingMallet(f, c) {
  const ax = axis(c), ref = [0, 9, -28];
  const rim = (y, inset) => {
    const w = 54 - inset, front = -.5 - inset;
    const arc = Array.from({length: 41}, (_, i) => {
      const a = Math.PI * i / 40;
      return [w * Math.cos(a), y, -19 - (60 - inset) * Math.sin(a)];
    });
    return [[-w+2,y,front], [w-2,y,front], [w,y,front-2], ...arc, [-w,y,front-2], [-w+2,y,front]];
  };
  const cap = y => rim(y, 0).map(() => [0, y, -28]);
  f.patch([cap(1), rim(1, 4), rim(2, 1), rim(4, 0)], 'satin', ref);
  f.patch([rim(4, 0), rim(19, 0)], 'sole', ref);
  f.patch([rim(19, 0), rim(21, 1), rim(22, 3), rim(22, 5)], 'steel', ref);
  f.patch([rim(22, 5), cap(22)], 'sole', ref);
  f.decal('mill', (u,v) => [48 - 96*u, 19 - 15*v, 0], ref);
  for (const side of [-1, 1]) {
    const weight = [side * 33, 22, -43];
    f.turn(weight, [0,1,0], [[-.5,8], [.5,8], [1,7], [1,3], [0,2], [0,0]], 'satin', 32);
    f.turn(weight, [0,1,0], [[.15,2.3], [.15,0]], 'black', 6);
    f.decal('white', (u,v) => [side * 19 + u, 22.1, -7 - 12*v], ref);
  }
  f.decal('white', (u,v) => [2*u-1, 22.1, -5 - 42*v], ref);
  f.decal('ping', (u,v) => [17 - 34*u, 22.15, -54 - 10*v], ref);
  f.turn([26, 18, -13], [.28,.88,.39], [[0,7], [5,6.6], [34,5.5]], 'satin', 24);
  f.turn(ax.at(0), ax.dir, [[26,5.8], [48,6.2], [52.6,5.4], [52.6,4]], 'satin', 24);
}

/** Blade putter: stepped bumpers at heel and toe round a shallow cavity, one sight line on the flange, plumber's neck set forward half a shaft. */
function putter(f, c) {
  const W = 56.5, D = 26, ax = axis(c), ref = [0, 12, -8], mix = (a, b, t) => a + (b - a) * smooth(t, 0, 1);
  const top = (x, s) => { // height of the upper surface, s mm back from the face
    const a = Math.abs(x), line = 25.4 - 1.6 * (x > 0 ? x / W : 0) - .0009 * a * a, r = clamp((a - (W - 9)) / 9, 0, 1), edge = line - (1 - Math.sqrt(1 - r * r)) * 8.5, cav = mix(edge, 8.2 - (s - 8) * .05, (s - 6) / 1.7);
    const bump = mix(mix(edge, 19.2 - r * 3.5, (s - 6.4) / 1.6), 12.8 - r * 2, (s - 14.6) / 1.8), in0 = (x > 0 ? 15 : 27) + Math.max(0, s - 7) * .42, B = smooth(a, in0, in0 + 2.6); return lerp(cav, Math.min(bump, edge), B) - Math.max(0, s - (D - 1.5)) ** 2 * .5;
  };
  const half = s => { const q = clamp((s - (D - 11)) / 11, 0, 1), g = clamp((2 - s) / 2, 0, 1); return W - (1 - Math.sqrt(1 - q * q)) * 9 - (1 - Math.sqrt(1 - g * g)) * .9; }, low = (x, s) => .0011 * x * x + .9 * clamp((3 - s) / 3, 0, 1) ** 2 + 2.4 * smooth(s, D - 8, D) ** 2;
  const S = [0, .5, 1.3, 2.4, 4.2, 5.9, 6.3, 6.7, 7.1, 7.5, 7.9, 8.5, 11, 13.8, 14.6, 15.1, 15.6, 16.1, 16.6, 19, 22, 24, 25, 25.6, D], X = []; for (const a of [0, 9, 14, 15.4, 16.4, 17.4, 18.6, 20, 22.5, 24, 25, 26, 27, 28, 29.2, 30.4, 31.6, 33, 34.4, 36, 38, 42, 46, 48.4, 50.6, 52.4, 54, 55.2, 56, W]) X.push(a / W); const Xs = X.slice(1).map(x => -x).reverse().concat(X);
  const shade = (x, s) => { const a = Math.abs(x), i = smooth((x > 0 ? 18 : 30) + Math.max(0, s - 7) * .42 - a, 0, 5); return 1 - .45 * i * smooth(s, 6.4, 7.6) * (1 - smooth(s, 8, 13)); };
  const P = (k, s, y) => { const x = k * half(s); return [x, y(x, s), -s, shade(x, s)]; };
  f.patch(S.map(s => Xs.map(k => P(k, s, top))), 'satin', ref); f.patch([0, 1, 3, 8, 14, 18, 22, 24.5, D].map(s => Xs.map(k => { const p = P(k, s, low); p[3] = 1; return p; })), 'satin', ref);
  const wall = (pts, cell, uv) => f.patch([0, .06, .5, .94, 1].map(v => pts.map(([k, s, ox, oz]) => { const x = k * half(s), a = low(x, s), b = top(x, s), y = lerp(a, b, v), o = v === 0 || v === 1 ? 0 : 1; return [x + ox * o * .35, y, -s + oz * o * .35, 1, ...(uv ? [.5 - x / 120, 1 - (y + 2) / 30] : [])]; })), cell, ref);
  wall(Xs.map(k => [k, 0, 0, 1]), 'mill', true); wall(Xs.map(k => [k, D, 0, -1]), 'satin'); for (const k of [-1, 1]) wall(S.map(s => [k, s, k, 0]), 'satin');
  // paint: sight line, dots, name on the flange floor
  f.decal('paint', (u, v) => { const s = lerp(9.4, 24.2, u); return [lerp(-.65, .65, v), top(0, s) + .12, -s]; }, -1, 4, 1); f.decal('newport', (u, v) => { const x = lerp(9, -17, u), y = lerp(20.6, 15.4, v); let a = 5.9, b = 7.8; for (let i = 0; i < 12; i++) { const s = (a + b) / 2; if (top(x, s) > y) a = s; else b = s; } return [x, y + .03, -a - .09, shade(x, a)]; }, -1, 6, 6);
  for (const [x, s] of [[-41, 11], [41, 11], [-41, 20.4], [41, 20.4]]) f.turn([x, top(x, s) - .3, -s], [0, 1, 0], [[0, 1.7], [.42, 1.7], [.42, 0]], 'red', 16);
  // neck: a post up from the heel, a square elbow, and the bore the shaft drops into, half a shaft ahead of the face
  const [ix, iy] = ax.inn, E = 47, back = -8.6, sec = (t, hx, hz, zc, n = 3.2) => Array.from({ length: 29 }, (_, i) => { const q = i / 28 * 2 * Math.PI, k = Math.sign(Math.cos(q)) * Math.abs(Math.cos(q)) ** (2 / n) * hx, w = Math.sign(Math.sin(q)) * Math.abs(Math.sin(q)) ** (2 / n) * hz, [x, y] = ax.at(t); return [x + ix * k, y + iy * k, zc + w]; });
  f.patch([sec(-9, 5.6, 4.4, back), sec(-1, 5.4, 4.3, back), sec(8, 5.4, 4.3, back), sec(E - 15, 5.4, 4.3, back)], 'satin', ax.at(20));
  f.patch([sec(E - 15, 5.4, 4.3, back), sec(E - 14.4, 5.8, 4.8, back), sec(E - 13.5, 6, 9.7, back / 2 + .2), sec(E - 13, 6.3, 10.4, back / 2), sec(E - 2, 6.3, 10.4, back / 2), sec(E - .8, 6.1, 10.1, back / 2), sec(E - .4, 5.6, 9.6, back / 2), sec(E - .4, 0, 0, back / 2)], 'satin', ax.at(E - 7));
  f.turn(ax.at(0), ax.dir, [[E - 1, 6.1], [E + 5, 6], [E + 5.6, 5.7], [E + 5.6, 4]], 'satin', 24); f.turn(ax.at(0), ax.dir, [[E + 1.6, 6.12], [E + 2.6, 6.1]], 'red', 24);
}

/* ------------------------------------------------------------------ shafts and grips, in the club's own frame (metres along x) */
const TOPS = { driver: 46.5, wood: 44.5, hybrid: 42.5, iron: 45.5, wedge: 45.5, putter: 52.6 }; // mm of shaft line inside the head
function shaft(f, c, from = 0) { // from: leave out what is buried in the bag
  const L = c.len, steel = !('h' in c.m), pt = c.type === 'putter', e = L - TOPS[c.type] / 1000, X = [1, 0, 0], O = [0, 0, 0], tip = pt ? .0047 : .0048, r = x => lerp(.0076, tip, clamp((x - .27) / (e - .09 - .27), 0, 1));
  if (steel) { const st = [], n = pt ? 5 : 11, a = .34, w = (e - .16 - a) / n; for (let i = 0, x0 = Math.max(.262, from); i <= n; i++) { const x1 = i === n ? e + .002 : a + i * w, q = r(a + (i - .5) * w); if (x1 > x0) { st.push([x0, q], [x1 - .0012, q]); x0 = x1; } } f.turn(O, X, st, 'chrome', from ? 8 : 14); }
  else { const g = from ? 8 : 16; f.turn(O, X, [[Math.max(.262, from), r(Math.max(.262, from))], [e + .002, tip]], 'graphite', g); for (const [x, w, m] of [[.33, .004, 'red'], [.337, .012, 'white'], [e - .10, .003, 'white'], [e - .094, .003, 'red']]) if (x > from) f.turn(O, X, [[x, r(x) + .00012], [x + w, r(x + w) + .00012]], m, g); }
  if (!pt) { f.turn(O, X, [[e - .026, tip + .0001], [e - .0255, .0053], [e - .003, .0063], [e, .0063]], 'black', from ? 12 : 20); if (steel) f.turn(O, X, [[e - .010, .00606], [e - .0085, .00614]], 'white', from ? 12 : 20); }
  if (from) return;
  if (pt) { f.turn(O, X, [[-.003, .0040], [-.003, .0125], [0, .0156], [.012, .0160], [.10, .0156], [.20, .0144], [.262, .0133], [.270, .0125], [.270, .007]], 'pgrip', 28, [0, 0, 1], .72); }
  else f.turn(O, X, [[-.003, .0020], [-.003, .0120], [-.0012, .0143], [.004, .0146], [.03, .0141], [.12, .0126], [.20, .0115], [.264, .0106], [.270, .0100], [.270, .006]], 'grip', 22);
}

const heads = {}, turnTo = c => { // head space to the club's frame
  const l = c.lie * rad, s = .001, m = new THREE.Matrix4().makeBasis(V(-Math.cos(l), 0, -Math.sin(l)), V(-Math.sin(l), 0, Math.cos(l)), V(0, 1)).scale(V(s, s, s)), o = V(c.m.heel, c.m.tip, c.m.z).applyMatrix4(m); return m.setPosition(c.len - o.x, -o.y, -o.z);
};
/** head alone, in the club's frame; kept, the bag uses it too */
function head(c) {
  const key = c.model || c.id;
  if (heads[key]) return heads[key];
  const f = new Forge(atlas());
  f.m = turnTo(c);
  const draw = c.model === '7s' ? mallet : c.model === 'ping' ? pingMallet :
    'h' in c.m ? wood : c.type === 'putter' ? putter : iron;
  draw(f, c);
  return heads[key] = f.geometry();
}
/** Club: grip butt at the origin, shaft along +x, face normal along +y, toe side along +z. */
function buildClub(c = CLUBS[6]) {
  const f = new Forge(atlas()); shaft(f, c); const g = new THREE.Group(), geo = THREE.BufferGeometryUtils.mergeGeometries([head(c), f.geometry()]), m = new THREE.Mesh(geo, atlas().mat); m.castShadow = m.receiveShadow = true; g.add(m); g.userData = { club: c, lie: c.lie * rad }; return g;
}
window.Golf = Object.assign(window.Golf || {}, { CLUBS, EDDIE_CLUBS, DAVID_CLUBS, ALL_CLUBS, clubsFor, buildClub, Forge, Atlas, head, shaft, clubAtlas: atlas, titleistMark });
})();
