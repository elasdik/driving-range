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
  { id: 'oaks', name: 'Forest Oaks Country Club', short: 'Forest Oaks', place: 'Greensboro, North Carolina', note: '18 holes by Ellis Maples, 1962, reworked by Davis Love III, home of the PGA Tour in Greensboro from 1977 to 2007', credit: 'Course map © OpenStreetMap contributors. Elevation: NC Emergency Management / NC CGIA lidar via NOAA. Imagery and property line: NC OneMap, USDA NAIP.', tees: ['black', 'blue', 'white', 'yellow', 'red'],
    card: [[4, 5, 429, 397, 366, 318, 262], [4, 9, 436, 385, 346, 318, 306], [3, 13, 184, 172, 162, 144, 132], [5, 17, 523, 503, 451, 409, 373], [4, 1, 434, 406, 377, 347, 269], [5, 7, 554, 544, 514, 469, 404], [4, 11, 412, 412, 375, 342, 219], [3, 15, 219, 182, 154, 131, 109], [4, 3, 436, 436, 405, 373, 322],
      [4, 14, 369, 369, 356, 315, 289], [5, 8, 551, 551, 504, 453, 393], [4, 2, 444, 416, 386, 334, 280], [3, 10, 204, 187, 156, 145, 97], [4, 16, 356, 356, 340, 307, 270], [4, 4, 463, 434, 395, 356, 308], [4, 18, 376, 355, 322, 301, 269], [3, 6, 222, 211, 178, 160, 146], [5, 12, 586, 543, 521, 495, 409]] },
  { id: 'crooked', name: 'Crooked Tree Golf Course', short: 'Crooked Tree', place: 'Browns Summit, North Carolina', note: '18 holes grown out of the nine-hole Monticello club of 1955', credit: 'Course map © OpenStreetMap contributors. Elevation: NC Emergency Management / NC CGIA lidar via NOAA. Imagery and property line: NC OneMap, USDA NAIP.', tees: ['blue', 'white', 'gold', 'red'],
    card: [[4, 18, 340, 298, 281, 254], [4, 2, 426, 404, 371, 316], [4, 4, 422, 377, 345, 327], [4, 14, 356, 316, 287, 279], [4, 12, 370, 316, 302, 288], [4, 6, 303, 287, 273, 259], [3, 8, 194, 174, 157, 145], [4, 16, 289, 243, 225, 176], [5, 10, 460, 408, 374, 353],
      [4, 3, 414, 348, 307, 264], [3, 13, 182, 160, 141, 127], [4, 17, 401, 357, 342, 333], [3, 15, 170, 146, 130, 125], [5, 11, 501, 477, 439, 333], [4, 7, 383, 357, 234, 215], [4, 5, 355, 343, 317, 281], [5, 9, 570, 521, 484, 429], [4, 1, 420, 376, 329, 312]] },
  { id: 'pine', name: 'Pine Knolls Golf Club', short: 'Pine Knolls', place: 'Kernersville, North Carolina', note: '18 holes by the Poindexter brothers, 1969; greens 6 and 16, rebuilt since 2025, are estimates', credit: 'Course map © OpenStreetMap contributors. Elevation: USGS 3DEP. Imagery: NC OneMap, USDA NAIP.', tees: ['blue', 'white', 'gold', 'red'],
    card: [[4, 10, 381, 334, 280, 273], [5, 4, 462, 448, 402, 332], [3, 16, 177, 149, 115, 96], [4, 14, 297, 282, 231, 225], [4, 12, 375, 353, 314, 246], [4, 6, 394, 376, 312, 305], [4, 8, 361, 344, 295, 286], [5, 18, 461, 439, 384, 333], [3, 2, 197, 184, 94, 85],
      [5, 7, 508, 467, 385, 379], [3, 15, 180, 178, 165, 103], [4, 9, 376, 349, 309, 217], [4, 3, 352, 338, 309, 235], [4, 11, 386, 357, 323, 269], [4, 1, 361, 349, 280, 242], [4, 13, 335, 322, 256, 241], [5, 5, 518, 505, 450, 379], [3, 17, 194, 141, 119, 107]] },
  { id: 'meadowlands', name: 'Meadowlands Golf Club', short: 'Meadowlands', place: 'Wallburg, North Carolina', note: '18 holes through the Piedmont, with an estimate of the rebuilt eighth green', credit: 'Course map © OpenStreetMap contributors. Elevation and imagery: USGS 3DEP, NC OneMap, NAIP.', tees: ['black', 'blue', 'white', 'yellow', 'red'],
    card: [[4, 3, 433, 412, 352, 307, 301], [5, 11, 486, 449, 433, 404, 392], [3, 17, 151, 140, 129, 118, 98], [4, 9, 363, 348, 333, 295, 265], [4, 13, 361, 344, 329, 234, 229], [3, 15, 188, 175, 168, 148, 118], [4, 1, 412, 397, 389, 356, 277], [5, 5, 524, 500, 467, 431, 405], [4, 7, 389, 373, 339, 283, 250], [4, 2, 465, 441, 423, 303, 281], [3, 10, 192, 176, 160, 135, 131], [4, 6, 382, 367, 326, 281, 274], [4, 14, 412, 396, 387, 325, 291], [5, 12, 498, 470, 458, 435, 374], [4, 16, 378, 353, 297, 267, 214], [5, 8, 513, 499, 469, 438, 396], [3, 18, 175, 162, 141, 122, 114], [4, 4, 456, 437, 408, 350, 344]] },
  { id: 'augusta', name: 'Augusta National Golf Club', short: 'Augusta National', place: 'Augusta, Georgia', namesForSearch: 'Masters Amen Corner', note: 'Augusta National features Amen Corner on holes 11–13.', credit: '2026 Masters and member yardages. Course map © OpenStreetMap contributors (ODbL), USGS 3DEP and USDA NAIP. Unofficial recreation with estimated tee edges, trees and green contours.', tees: ['blue', 'white'], teeNames: { blue: 'Masters', white: 'Members' },
    names: ['Tea Olive', 'Pink Dogwood', 'Flowering Peach', 'Flowering Crab Apple', 'Magnolia', 'Juniper', 'Pampas', 'Yellow Jasmine', 'Carolina Cherry',
      'Camellia', 'White Dogwood', 'Golden Bell', 'Azalea', 'Chinese Fir', 'Firethorn', 'Redbud', 'Nandina', 'Holly'],
    card: [[4, 9, 445, 365], [5, 1, 585, 515], [4, 13, 350, 340], [3, 15, 240, 170], [4, 5, 495, 400], [3, 17, 180, 165], [4, 11, 450, 330], [5, 3, 570, 480], [4, 7, 460, 395],
      [4, 6, 495, 450], [4, 8, 520, 400], [3, 16, 155, 145], [5, 4, 545, 455], [4, 12, 440, 380], [5, 2, 550, 475], [3, 18, 170, 145], [4, 14, 450, 370], [4, 10, 465, 385]] },
  { id: 'beachwood', name: 'Beachwood Golf Club', short: 'Beachwood', place: 'North Myrtle Beach, South Carolina', note: '18 holes through Carolina pines, with a double dogleg on 14 and a long par 3 to finish', credit: 'Beachwood Golf Club scorecard. Course map © OpenStreetMap contributors (ODbL). USGS 3DEP and USDA NAIP. Some tees and fairway edges are estimated.', tees: ['blue', 'white', 'gold', 'black', 'red'],
    card: [[5, 15, 527, 504, 475, 469, 443], [4, 11, 366, 344, 326, 275, 270], [4, 5, 396, 374, 352, 273, 267], [3, 9, 172, 147, 129, 111, 88], [4, 3, 391, 371, 333, 292, 247], [4, 1, 402, 387, 369, 295, 287], [4, 17, 343, 324, 304, 276, 264], [3, 7, 187, 169, 152, 130, 125], [5, 13, 546, 510, 494, 474, 404], [4, 18, 328, 305, 294, 245, 237], [4, 2, 404, 352, 335, 321, 297], [4, 16, 360, 341, 319, 304, 251], [4, 14, 397, 377, 357, 339, 272], [5, 4, 575, 549, 523, 465, 455], [3, 8, 199, 180, 159, 152, 147], [4, 12, 386, 361, 339, 317, 286], [5, 10, 488, 463, 438, 406, 395], [3, 6, 224, 193, 180, 107, 101]] }];
const list = COURSES.map(({ card, tees, teeNames, names, ...c }) => ({ ...c, tees: tees.map((key, i) => ({ key, name: teeNames?.[key] || key[0].toUpperCase() + key.slice(1), total: card.reduce((s, r) => s + r[i + 2], 0) })), holes: card.map(([par, hcp, ...y], i) => ({ n: i + 1, par, hcp, ...(names && { name: names[i] }), yards: Object.fromEntries(tees.map((k, j) => [k, y[j]])) })) }));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** base64 zlib -> bytes */
async function unpack(s) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return new Uint8Array(await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); }
/** heights: low bytes then high bytes of the second difference (each cell predicted from its left, upper and upper-left neighbours) */
function heights(b, w, h, q, base) { const n = w * h, v = new Int32Array(n), H = new Float32Array(n); for (let j = 0, i = 0; j < h; j++) for (let x = 0; x < w; x++, i++) { v[i] = ((b[i] | b[i + n] << 8) << 16 >> 16) + (x ? v[i - 1] : 0) + (j ? v[i - w] : 0) - (x && j ? v[i - w - 1] : 0); H[i] = base + v[i] * q; } return H; }
const undiff = (b, w, h) => { for (let j = 0; j < h; j++) for (let i = 3; i < w * 3; i++) b[j * w * 3 + i] += b[j * w * 3 + i - 3]; return b; };

async function fetchData(key) { if (!root.COURSE_DATA?.[key]) await root.loadScript('js/data/course-' + key + '.js', true); const d = root.COURSE_DATA[key]; delete root.COURSE_DATA[key]; return d; }
// The renderer and the ball use the same deck, including arched spans.
const deckHeight = ({ ya, yb, rise = 0 }, t) => ya + (yb - ya) * t + 4 * rise * t * (1 - t);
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
  // Building the terrain asks only for heights, five per vertex. At grid
  // crossings the cubic reduces to a single sample or one interpolated row.
  function row(r, i) {
    return wx[0] * H[r + Math.max(0, i - 1)] + wx[1] * H[r + i] +
      wx[2] * H[r + i + 1] + wx[3] * H[r + Math.min(hw - 1, i + 2)];
  }
  function height(x, z) {
    const u = clamp((x - X0) / hres, 0, hw - 1.0001), v = clamp((z - Z0) / hres, 0, hh - 1.0001);
    const i = u | 0, j = v | 0, r = j * hw;
    if (u === i && v === j) return H[r + i];
    if (u !== i) weights(u - i, wx);
    if (v === j) return row(r, i);
    weights(v - j, wz);
    const prev = Math.max(0, j - 1) * hw, last = Math.min(hh - 1, j + 2) * hw;
    if (u === i) return wz[0] * H[prev + i] + wz[1] * H[r + i] + wz[2] * H[r + hw + i] + wz[3] * H[last + i];
    return wz[0] * row(prev, i) + wz[1] * row(r, i) + wz[2] * row(r + hw, i) + wz[3] * row(last, i);
  }
  function heightAndSlope(x, z) {
    const u = clamp((x - X0) / hres, 0, hw - 1.0001), v = clamp((z - Z0) / hres, 0, hh - 1.0001), i = u | 0, j = v | 0; weights(u - i, wx); weights(v - j, wz); let h = 0, gx = 0, gz = 0;
    for (let b = 0; b < 4; b++) { const r = clamp(j + b - 1, 0, hh - 1) * hw; let s = 0, e = 0; for (let a = 0; a < 4; a++) { const k = H[r + clamp(i + a - 1, 0, hw - 1)]; s += wx[a] * k; e += wx[a + 4] * k; } h += wz[b] * s; gx += wz[b] * e; gz += wz[b + 4] * s; }
    G[0] = gx / hres; G[1] = gz / hres; return h;
  }
  function type(x, z) { const a = (x - X0) / res, b = (z - Z0) / res, c = codes[clamp(Math.floor(b), 0, th - 1) * tw + clamp(Math.floor(a), 0, tw - 1)]; return (a < 0 || b < 0 || a >= tw || b >= th) && c !== 6 ? 'ob' : TYPES[c]; }
  const bridges = d.bridges || [], hole = d.hole;
  function deck(x, z) {
    for (const bridge of bridges) {
      const { a, b, w, ya, yb, rise } = bridge, dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (len * len);
      if (t < 0 || t > 1 || Math.abs((x - a[0]) * dz - (z - a[1]) * dx) > len * w / 2) continue;
      const slope = rise ? (yb - ya + 4 * rise * (1 - 2 * t)) / len : 0, ny = 1 / Math.hypot(1, slope);
      return { h: deckHeight(bridge, t), nx: -slope * ny * dx / len, ny, nz: -slope * ny * dz / len, type: 'path' };
    }
    return null;
  }
  /** what a ball meets: the turf, or the water surface (height() is the bed there) */
  function ground(x, z) { if (bridges.length) { const b = deck(x, z); if (b) return b; } const t = type(x, z); if (t === 'water') return { h: waterY(x, z), nx: 0, ny: 1, nz: 0, type: t }; const h = heightAndSlope(x, z), l = Math.hypot(G[0], 1, G[1]); return { h, nx: -G[0] / l, ny: 1 / l, nz: -G[1] / l, type: t }; }
  // Locate clubhouse footprints in the local coordinates of each hole. Use the
  // same improved roof height for the renderer and for obstacle collisions.
  const hall = { 'augusta-1': [75, 8], 'augusta-9': [-110, -441], 'bryan-18': [-102, -425] }[d.id];
  const buildings = !hall ? d.buildings : d.buildings.map(b => {
    const x = b.p.reduce((a, p) => a + p[0], 0) / b.p.length;
    const z = b.p.reduce((a, p) => a + p[1], 0) / b.p.length;
    return Math.hypot(x - hall[0], z - hall[1]) < 4 ? { ...b, clubhouse: true, h: Math.max(8.2, b.h) } : b;
  });
  return { id: d.id, course: true, sea, ponds: d.ponds || [], bridges, region: d.region || 'coast', waterY, X0, Z0, W, D, height, type, ground, smooth, hole, pin: k => { const p = hole.pins[(k || 0) % hole.pins.length]; return { x: p[0], z: p[1], h: height(p[0], p[1]) }; },
    codes, tw, th, res, H, hw, hh, hres, trees: d.trees, buildings, geo: d.geo, macro: rgb && { w: d.macro.w, h: d.macro.h, rgb: undiff(rgb, d.macro.w, d.macro.h) } };
}
/** surrounding country, geographic (row 0 north, samples at cell centres); colour is stored at half size, 6 bits */
async function buildFar(key) {
  const d = await fetchData(key); return { levels: await Promise.all(d.levels.map(async l => {
    const [hb, cb] = await Promise.all([unpack(l.H), unpack(l.rgb)]), { w, h, cw } = l, rgb = new Uint8Array(w * h * 3), m = cw * cw;
    for (let k = 0; k < 3; k++) for (let j = 0; j < cw; j++) for (let i = 1; i < cw; i++) cb[k * m + j * cw + i] += cb[k * m + j * cw + i - 1];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = clamp((i - .5) / 2, 0, cw - 1.001), v = clamp((j - .5) / 2, 0, cw - 1.001), a = u | 0, b = v | 0, s = u - a, t = v - b, o = b * cw + a; for (let k = 0; k < 3; k++) { const q = k * m + o; rgb[(j * w + i) * 3 + k] = 4 * ((cb[q] * (1 - s) + cb[q + 1] * s) * (1 - t) + (cb[q + cw] * (1 - s) + cb[q + cw + 1] * s) * t); } }
    return { e0: l.e0, n0: l.n0, res: l.res, w, h, H: heights(hb, w, h, l.q, 0), rgb }; })) };
}
// Active scenes hold their own site. Keep just a few decoded holes for
// backtracking and next-hole prefetch. Pending requests must never be evicted.
// Node's offline tools load the data via require(), which only runs each file once.
const pending = new Map(), recent = new Map(), limit = typeof document === 'undefined' ? Infinity : 4;
function once(key, buildSite) {
  if (recent.has(key)) {
    const item = recent.get(key);
    recent.delete(key); recent.set(key, item);
    return item;
  }
  if (pending.has(key)) return pending.get(key);
  const promise = buildSite(key).then(site => {
    recent.set(key, promise);
    if (recent.size > limit) recent.delete(recent.keys().next().value);
    return site;
  }).finally(() => pending.delete(key));
  pending.set(key, promise);
  return promise;
}
const api = { TYPES, list, deckHeight, credit: list[0].credit, load: (id, n) => once(id + '-' + n, build), far: id => list.find(c => c.id === id)?.far ? once(id + '-far', buildFar) : Promise.resolve(null) };
if (typeof module !== 'undefined') module.exports = api; else root.Course = api;
})(globalThis);
