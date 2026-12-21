/* Real golf holes: unpacks js/data/course-*.js (built by tools/build_course.py) into the same kind of site object as the range.
   Each hole has its own frame: blue tee at the origin, green straight down -z, y = metres above the sea. */
(root => {
const TYPES = ['rough', 'fairway', 'green', 'tee', 'sand', 'path', 'water', 'heavy', 'beach', 'rock', 'fringe', 'ob'];
// card rows: par, stroke index, then yards from each tee in the order of `tees`
const COURSES = [
  { id: 'pebble', name: 'Pebble Beach, front nine', short: 'Pebble Beach', place: 'Pebble Beach, California', note: 'The front nine, along Carmel Bay', far: true, credit: 'Course map © OpenStreetMap contributors. Elevation and imagery: USGS.', tees: ['blue', 'gold', 'white', 'green', 'red'],
    card: [[4, 6, 378, 349, 337, 328, 310], [5, 10, 509, 491, 458, 428, 358], [4, 12, 397, 381, 340, 291, 285], [4, 16, 333, 308, 295, 251, 197], [3, 14, 189, 145, 134, 125, 111], [5, 2, 498, 490, 465, 457, 420], [3, 18, 107, 98, 94, 90, 87], [4, 4, 416, 388, 364, 354, 349], [4, 8, 483, 463, 436, 362, 350]] },
  { id: 'gillespie', name: 'Gillespie Golf Course', short: 'Gillespie', place: 'Greensboro, North Carolina', note: '18 holes on 9 greens: 10 to 18 replay 1 to 9 from other tees', credit: 'Course map © OpenStreetMap contributors. Elevation: NC Emergency Management / NC CGIA lidar via NOAA. Imagery: NC OneMap, USGS.', tees: ['blue', 'white', 'gold', 'red'],
    card: [[4, 17, 339, 315, 259, 254], [4, 5, 386, 372, 274, 270], [5, 3, 517, 506, 431, 423], [3, 15, 176, 164, 154, 149], [4, 11, 395, 383, 291, 282], [4, 13, 368, 360, 262, 260], [4, 7, 372, 359, 304, 301], [3, 9, 209, 192, 139, 135], [5, 1, 560, 542, 393, 389],
      [4, 14, 309, 301, 261, 257], [4, 12, 407, 375, 289, 285], [4, 4, 401, 390, 360, 355], [4, 18, 338, 320, 236, 231], [4, 8, 370, 362, 331, 326], [4, 10, 349, 342, 310, 305], [4, 6, 318, 311, 282, 278], [3, 16, 144, 138, 132, 129], [5, 2, 487, 480, 392, 388]] },
  { id: 'bryan', name: 'Bryan Park, Players Course', short: 'Bryan Park Players', place: 'Browns Summit, North Carolina', note: '18 holes by Lake Townsend, George Cobb 1974, reworked by Rees Jones', credit: 'Course map © OpenStreetMap contributors. Elevation: NC Emergency Management / NC CGIA lidar via NOAA. Imagery: NC OneMap, USGS.', tees: ['blue', 'white', 'gold', 'red'],
    card: [[4, 1, 451, 419, 387, 335], [5, 13, 488, 460, 418, 390], [3, 11, 206, 169, 138, 129], [5, 5, 533, 510, 466, 436], [3, 9, 201, 167, 134, 105], [4, 15, 386, 363, 340, 279], [4, 7, 389, 362, 331, 302], [4, 17, 381, 362, 347, 332], [4, 3, 439, 414, 369, 336],
      [4, 16, 415, 373, 335, 293], [3, 10, 188, 176, 155, 145], [5, 18, 540, 493, 455, 411], [4, 2, 424, 390, 357, 319], [5, 6, 550, 494, 461, 431], [4, 14, 410, 396, 362, 324], [4, 12, 392, 357, 323, 276], [3, 8, 185, 179, 162, 146], [4, 4, 440, 417, 388, 348]] },
  { id: 'champions', name: 'Bryan Park, Champions Course', short: 'Bryan Park Champions', place: 'Browns Summit, North Carolina', note: '18 holes by Rees Jones, 1990, seven of them on Lake Townsend', credit: 'Course map © OpenStreetMap contributors. Elevation: NC Emergency Management / NC CGIA lidar via NOAA. Imagery: NC OneMap, USDA NAIP.', tees: ['blue', 'white', 'gold', 'red'],
    card: [[4, 7, 410, 392, 358, 355], [4, 13, 463, 418, 386, 324], [5, 3, 519, 453, 424, 402], [3, 9, 206, 137, 112, 111], [4, 5, 442, 411, 390, 351], [5, 1, 536, 508, 447, 420], [3, 17, 175, 155, 120, 99], [4, 15, 410, 380, 352, 320], [4, 11, 436, 393, 354, 336],
      [4, 18, 390, 363, 305, 287], [5, 6, 543, 501, 477, 330], [3, 10, 205, 175, 155, 118], [4, 4, 472, 435, 326, 290], [3, 8, 233, 190, 178, 156], [5, 12, 492, 458, 413, 360], [4, 16, 416, 382, 352, 316], [4, 14, 435, 408, 376, 326], [4, 2, 472, 418, 379, 351]] },
  { id: 'national', name: 'Greensboro National Golf Club', short: 'Greensboro National', place: 'Summerfield, North Carolina', note: '18 holes by Don and Mark Charles, 1995, round two lakes and the marsh behind them', credit: 'Course map © OpenStreetMap contributors. Elevation: NC Emergency Management / NC CGIA lidar via NOAA. Imagery: NC OneMap, USDA NAIP.', tees: ['blue', 'white', 'gold', 'red'],
    card: [[4, 17, 373, 348, 328, 283], [4, 3, 402, 371, 308, 294], [5, 9, 582, 553, 524, 476], [3, 13, 171, 155, 138, 126], [4, 1, 420, 396, 368, 324], [5, 7, 497, 467, 436, 307], [4, 15, 381, 351, 317, 252], [3, 11, 168, 146, 121, 106], [4, 5, 428, 396, 365, 234],
      [4, 6, 384, 361, 330, 288], [3, 4, 197, 172, 137, 101], [4, 12, 420, 377, 311, 283], [4, 2, 433, 401, 366, 313], [4, 8, 380, 347, 312, 272], [5, 10, 548, 517, 488, 451], [3, 16, 185, 161, 140, 69], [4, 18, 379, 335, 258, 222], [5, 14, 554, 491, 467, 412]] },
  { id: 'meadowlands', name: 'Meadowlands Golf Club', short: 'Meadowlands', place: 'Wallburg, North Carolina', note: '18 holes through the Piedmont, with an estimate of the rebuilt eighth green', credit: 'Course map © OpenStreetMap contributors. Elevation and imagery: USGS 3DEP, NC OneMap, NAIP.', tees: ['black', 'blue', 'white', 'yellow', 'red'],
    card: [[4, 3, 433, 412, 352, 307, 301], [5, 11, 486, 449, 433, 404, 392], [3, 17, 151, 140, 129, 118, 98], [4, 9, 363, 348, 333, 295, 265], [4, 13, 361, 344, 329, 234, 229], [3, 15, 188, 175, 168, 148, 118], [4, 1, 412, 397, 389, 356, 277], [5, 5, 524, 500, 467, 431, 405], [4, 7, 389, 373, 339, 283, 250], [4, 2, 465, 441, 423, 303, 281], [3, 10, 192, 176, 160, 135, 131], [4, 6, 382, 367, 326, 281, 274], [4, 14, 412, 396, 387, 325, 291], [5, 12, 498, 470, 458, 435, 374], [4, 16, 378, 353, 297, 267, 214], [5, 8, 513, 499, 469, 438, 396], [3, 18, 175, 162, 141, 122, 114], [4, 4, 456, 437, 408, 350, 344]] }];
const list = COURSES.map(({ card, tees, ...c }) => ({ ...c, tees: tees.map((key, i) => ({ key, name: key[0].toUpperCase() + key.slice(1), total: card.reduce((s, r) => s + r[i + 2], 0) })), holes: card.map(([par, hcp, ...y], i) => ({ n: i + 1, par, hcp, yards: Object.fromEntries(tees.map((k, j) => [k, y[j]])) })) }));
const cache = {}, clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** base64 zlib -> bytes */
async function unpack(s) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return new Uint8Array(await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); }
/** heights: low bytes then high bytes of the second difference (each cell predicted from its left, upper and upper-left neighbours) */
function heights(b, w, h, q, base) { const n = w * h, v = new Int32Array(n), H = new Float32Array(n); for (let j = 0, i = 0; j < h; j++) for (let x = 0; x < w; x++, i++) { v[i] = ((b[i] | b[i + n] << 8) << 16 >> 16) + (x ? v[i - 1] : 0) + (j ? v[i - w] : 0) - (x && j ? v[i - w - 1] : 0); H[i] = base + v[i] * q; } return H; }
const undiff = (b, w, h) => { for (let j = 0; j < h; j++) for (let i = 3; i < w * 3; i++) b[j * w * 3 + i] += b[j * w * 3 + i - 3]; return b; };

async function fetchData(key) { if (!root.COURSE_DATA?.[key]) await root.loadScript('js/data/course-' + key + '.js'); const d = root.COURSE_DATA[key]; delete root.COURSE_DATA[key]; return d; }
async function build(key) {
  const d = await fetchData(key), [hb, codes, rgb] = await Promise.all([unpack(d.H), unpack(d.codes), d.macro ? unpack(d.macro.rgb) : null]), { X0, Z0, W, D, hw, hh, hres, tw, th, res } = d, H = heights(hb, hw, hh, d.q, d.base);
  for (let i = tw; i < codes.length; i++) codes[i] ^= codes[i - tw];
  const sea = d.sea !== false, ponds = (d.ponds || []).map(q => { const xs = q.p.map(a => a[0]), zs = q.p.map(a => a[1]); return { ...q, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; });
  const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  /** water level at a spot that is water: the sea, else the pond or creek piece it lies in (or the nearest one) */
  function waterY(x, z) { if (sea) return 0; let y = 0, m = 1e9; for (const q of ponds) { const g = Math.hypot(Math.max(q.x0 - x, 0, x - q.x1), Math.max(q.z0 - z, 0, z - q.z1)); if (!g && inside(q.p, x, z)) return q.y; const e = g + .01 * Math.hypot((q.x0 + q.x1) / 2 - x, (q.z0 + q.z1) / 2 - z); if (e < m) { m = e; y = q.y; } } return y; }
  // Catmull-Rom through the 1 m samples, so slopes are continuous and a putt never feels the grid. G holds d/dx, d/dz of the last call.
  const wx = new Float64Array(8), wz = new Float64Array(8), G = [0, 0];
  const weights = (t, w) => { const a = t * t, b = a * t; w[0] = (-b + 2 * a - t) / 2; w[1] = (3 * b - 5 * a + 2) / 2; w[2] = (-3 * b + 4 * a + t) / 2; w[3] = (b - a) / 2; w[4] = (-3 * a + 4 * t - 1) / 2; w[5] = (9 * a - 10 * t) / 2; w[6] = (-9 * a + 8 * t + 1) / 2; w[7] = (3 * a - 2 * t) / 2; };
  function height(x, z) {
    const u = clamp((x - X0) / hres, 0, hw - 1.0001), v = clamp((z - Z0) / hres, 0, hh - 1.0001), i = u | 0, j = v | 0; weights(u - i, wx); weights(v - j, wz); let h = 0, gx = 0, gz = 0;
    for (let b = 0; b < 4; b++) { const r = clamp(j + b - 1, 0, hh - 1) * hw; let s = 0, e = 0; for (let a = 0; a < 4; a++) { const k = H[r + clamp(i + a - 1, 0, hw - 1)]; s += wx[a] * k; e += wx[a + 4] * k; } h += wz[b] * s; gx += wz[b] * e; gz += wz[b + 4] * s; }
    G[0] = gx / hres; G[1] = gz / hres; return h;
  }
  function type(x, z) { const a = (x - X0) / res, b = (z - Z0) / res, c = codes[clamp(Math.floor(b), 0, th - 1) * tw + clamp(Math.floor(a), 0, tw - 1)]; return (a < 0 || b < 0 || a >= tw || b >= th) && c !== 6 ? 'ob' : TYPES[c]; }
  const bridges = d.bridges || [];
  function deck(x, z) { for (const { a, b, ya, yb, w } of bridges) { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), t = ((x - a[0]) * dx + (z - a[1]) * dz) / (l * l); if (t >= 0 && t <= 1 && Math.abs((x - a[0]) * dz - (z - a[1]) * dx) / l <= w / 2) return { h: ya + (yb - ya) * t, nx: 0, ny: 1, nz: 0, type: 'path' }; } return null; }
  /** what a ball meets: the turf, or the water surface (height() is the bed there) */
  function ground(x, z) { if (bridges.length) { const b = deck(x, z); if (b) return b; } const t = type(x, z); if (t === 'water') return { h: waterY(x, z), nx: 0, ny: 1, nz: 0, type: t }; const h = height(x, z), l = Math.hypot(G[0], 1, G[1]); return { h, nx: -G[0] / l, ny: 1 / l, nz: -G[1] / l, type: t }; }
  return { id: d.id, course: true, sea, ponds: d.ponds || [], bridges, region: d.region || 'coast', waterY, X0, Z0, W, D, height, type, ground, smooth, hole: d.hole, pin: k => { const p = d.hole.pins[(k || 0) % d.hole.pins.length]; return { x: p[0], z: p[1], h: height(p[0], p[1]) }; },
    codes, tw, th, res, H, hw, hh, hres, trees: d.trees, buildings: d.buildings, geo: d.geo, macro: rgb && { w: d.macro.w, h: d.macro.h, rgb: undiff(rgb, d.macro.w, d.macro.h) } };
}
/** surrounding country, geographic (row 0 north, samples at cell centres); colour is stored at half size, 6 bits */
async function buildFar(key) {
  const d = await fetchData(key); return { levels: await Promise.all(d.levels.map(async l => {
    const [hb, cb] = await Promise.all([unpack(l.H), unpack(l.rgb)]), { w, h, cw } = l, rgb = new Uint8Array(w * h * 3), m = cw * cw;
    for (let k = 0; k < 3; k++) for (let j = 0; j < cw; j++) for (let i = 1; i < cw; i++) cb[k * m + j * cw + i] += cb[k * m + j * cw + i - 1];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = clamp((i - .5) / 2, 0, cw - 1.001), v = clamp((j - .5) / 2, 0, cw - 1.001), a = u | 0, b = v | 0, s = u - a, t = v - b, o = b * cw + a; for (let k = 0; k < 3; k++) { const q = k * m + o; rgb[(j * w + i) * 3 + k] = 4 * ((cb[q] * (1 - s) + cb[q + 1] * s) * (1 - t) + (cb[q + cw] * (1 - s) + cb[q + cw + 1] * s) * t); } }
    return { e0: l.e0, n0: l.n0, res: l.res, w, h, H: heights(hb, w, h, l.q, 0), rgb }; })) };
}
const once = (key, f) => cache[key] ??= f(key).catch(e => { delete cache[key]; throw e; });
const api = { TYPES, list, credit: list[0].credit, load: (id, n) => once(id + '-' + n, build), far: id => list.find(c => c.id === id)?.far ? once(id + '-far', buildFar) : Promise.resolve(null) };
if (typeof module !== 'undefined') module.exports = api; else root.Course = api;
})(globalThis);
