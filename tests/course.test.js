// node --test tests/    real holes: data decodes, matches the card, and plays sensibly
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..');
globalThis.loadScript = async f => { require(path.join(root, f)); };
const C = require('../js/course.js'), P = require('../js/physics.js'), YD = .9144;
const has = (id, n) => fs.existsSync(path.join(root, `js/data/course-${C.dataKey(id, n)}.js`)), each = async f => { for (const c of C.list) for (const h of c.holes) if (has(c.id, h.n)) await f(await C.load(c.id, h.n), h, c, `${c.id} ${h.n}`); };
/** index of the next bend ahead of p (the green if none) */
const ahead = (p, L) => { let j = 1; while (j < L.length - 1 && (L[j][0] - p[0]) * (L[j + 1][0] - L[j][0]) + (L[j][1] - p[1]) * (L[j + 1][1] - L[j][1]) < 12 * Math.hypot(L[j + 1][0] - L[j][0], L[j + 1][1] - L[j][1])) j++; return j; };
/** metres along the centreline from a tee to the green centre, skipping bends already behind the tee */
const length = (p, L) => { let j = ahead(p, L), s = 0; for (let a = p; j < L.length; a = L[j++]) s += Math.hypot(L[j][0] - a[0], L[j][1] - a[1]); return s; };
const onGreen = s => { const { cx, cz } = s.hole.green, out = []; for (let x = -25; x <= 25; x += .5) for (let z = -25; z <= 25; z += .5) if (s.type(cx + x, cz + z) === 'green') out.push([cx + x, cz + z]); return out; };

test('cards: 18 holes at Pebble Beach and Gillespie', () => { const [p, g] = C.list; assert.deepEqual(p.holes.map(h => h.par), [4, 5, 4, 4, 3, 5, 3, 4, 4, 4, 4, 3, 4, 5, 4, 4, 3, 5]); assert.deepEqual(p.tees.map(t => t.total), [6801, 6465, 6083, 5547, 5125]); assert.equal(C.forTee(p, "white", 9).holes.length, 9); assert.equal(g.holes.length, 18); assert.deepEqual(g.tees.map(t => t.total), [6445, 6212, 5100, 5017]); for (const c of C.list) { assert.ok(c.credit.includes('OpenStreetMap')); assert.equal(new Set(c.holes.map(h => h.hcp)).size, c.holes.length); } });
test('two laps use separate hole numbers, handicaps and pins without changing a nine-hole course', async () => {
  for (const id of ['cradle','tunnel']) {
    const c = C.list.find(c => c.id === id);
    const full = C.forTee(c, 'white', 18);
    assert.equal(full.holes.length, 18);
    assert.equal(new Set(full.holes.map(h => h.hcp)).size, 18);
    for (let i=0; i<9; i++) {
      const first = await C.load(id, i+1), repeat = await C.load(id, i+10);
      assert.equal(first.hole.n, i+1);
      assert.equal(repeat.hole.n, i+10);
      assert.equal(repeat.hole.hcp, full.holes[i+9].hcp);
      assert.deepEqual(full.holes[i+9].yards, full.holes[i].yards);
      assert.strictEqual(repeat.H, first.H);
      for (let day=0; day<4; day++) assert.notDeepEqual(first.pin(day+i+1), repeat.pin(day+i+10));
    }
    assert.deepEqual(C.forTee(c, 'white').holes, c.holes);
    assert.equal(c.holes.length, 9);
  }
});
test('Stadium and Lofoten have complete scorecards, playable tees and four distinct cups per hole', async () => {
  for (const [id, par, totals] of [
    ['sawgrass', 72, [7352, 6670, 6396, 6086, 5509, 5019]],
    ['lofoten', 71, [6662, 6014, 5253, 4610]]
  ]) {
    const c = C.list.find(c => c.id === id);
    assert.equal(c.holes.length, 18);
    assert.equal(c.holes.reduce((sum, h) => sum + h.par, 0), par);
    assert.deepEqual(c.tees.map(t => t.total), totals);
    for (const h of c.holes) {
      const s = await C.load(id, h.n);
      assert.deepEqual(s.hole.yards, h.yards, s.id);
      for (const t of c.tees) assert.equal(s.type(...s.hole.tees[t.key]), 'tee', s.id);
      assert.equal(new Set(s.hole.pins.map(String)).size, 4, s.id);
      for (const pin of s.hole.pins) assert.equal(s.type(...pin), 'green', s.id);
    }
  }
});

test('Sawgrass 17 carries open water while Lofoten 2 crosses the beach between two inlets', async () => {
  const island = await C.load('sawgrass', 17), links = await C.load('lofoten', 2);
  assert.equal(island.type(0, -60), 'water');
  assert.equal(links.type(0, -90), 'beach');
  for (const x of [-20, 20]) {
    assert.equal(links.type(x, -90), 'water');
    assert.equal(island.type(x, -140), 'water');
  }
  assert.equal((await C.far('lofoten')).levels.length, 3);
});

test('Augusta National has both cards and four playable pin positions per named hole', async () => {
  const c = C.list.find(c => c.id === 'augusta');
  assert.equal(c.holes.length, 18);
  assert.equal(new Set(c.holes.map(h => h.name)).size, 18);
  assert.deepEqual(c.tees.map(t => [t.name, t.total]), [['Masters', 7565], ['Members', 6365]]);
  assert.deepEqual(c.holes.map(h => h.par), [4, 5, 4, 3, 4, 3, 4, 5, 4, 4, 4, 3, 5, 4, 5, 3, 4, 4]);
  for (const h of c.holes) {
    assert.ok(fs.statSync(path.join(root, `js/data/course-augusta-${h.n}.js`)).size < 300e3);
    const { hole } = await C.load(c.id, h.n);
    assert.deepEqual(hole.yards, h.yards);
    assert.equal(hole.hcp, h.hcp);
    assert.equal(hole.pins.length, 4);
    for (const [k, tee] of Object.entries(hole.tees))
      assert.ok(Math.abs(length(tee, hole.line) / YD - h.yards[k]) < 1, `hole ${h.n}, ${k}`);
  }
});
test('Augusta elevation changes, Rae’s Creek crossings, and water carries', async () => {
  const tenth = await C.load('augusta', 10);
  assert.ok(tenth.height(0, 0) - tenth.pin(0).h > 28);
  const s = await C.load('augusta', 12);
  assert.equal(s.bridges.length, 2);
  for (const { a, b, ya, yb, rise } of s.bridges) {
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    assert.equal(s.ground(x, z).type, 'path');
    assert.ok(rise > 0 && Math.abs(s.ground(x, z).h - (ya + yb) / 2 - rise) < .01);
    assert.ok(!s.buildings.some(({ p }) => p.some(q => Math.hypot(q[0] - x, q[1] - z) < 15)), 'no roof over the span');
  }
  for (const [n, z] of [[12, -115], [15, -475], [16, -85]])
    assert.equal((await C.load('augusta', n)).ground(0, z).type, 'water', 'hole ' + n);
});
test('Beachwood has a complete par 72 course and all five scorecard tees', () => {
  const c = C.list.find(c => c.id === 'beachwood');
  assert.equal(c.holes.length, 18);
  assert.equal(c.holes.reduce((s, h) => s + h.par, 0), 72);
  assert.deepEqual(c.tees.map(t => [t.key, t.total]), [['blue', 6691], ['white', 6251], ['gold', 5878], ['black', 5251], ['red', 4836]]);
  for (const h of c.holes) assert.ok(fs.statSync(path.join(root, `js/data/course-beachwood-${h.n}.js`)).size < 450e3);
});
test('all 18 Pebble holes are there and small', () => { for (let n = 1; n <= 18; n++) assert.ok(fs.statSync(path.join(root, `js/data/course-pebble-${n}.js`)).size < 450e3); });
test('holes decode quickly', async () => { await each(async (s, h, c, id) => { require(path.join(root, `js/data/course-${C.dataKey(c.id, h.n)}.js`)); assert.equal(s.H.length, s.hw * s.hh, id); assert.equal(s.codes.length, s.tw * s.th, id); assert.ok(s.codes.every(v => v < 12), id); assert.ok(s.H.every(v => v > -20 && v < 160), id); assert.equal(s.hw, s.W / s.hres + 1); }); const t = performance.now(); delete require.cache[require.resolve(path.join(root, 'js/data/course-pebble-2.js'))]; delete require.cache[require.resolve('../js/course.js')]; await require('../js/course.js').load('pebble', 2); assert.ok(performance.now() - t < 500); });
// tees that measure further from the card than the rest: oaks 17 falls between two real pads, crooked 5 has a pad that ends at the fence, pine 6 has a green moved back in 2025; crooked 13 red is simply 6 yards long
const PADS = { 'oaks 17 yellow': .046, 'crooked 5 blue': .064, 'crooked 13 red': .05, 'pine 6 red': .044 };
test('pars and tees match the card; every tee measures within 4 % and sits on a flat tee', async () => { await each((s, h, c, id) => { assert.equal(s.hole.par, h.par, id); for (const { key } of c.tees) { const t = s.hole.tees[key], m = length(t, s.hole.line) / YD; assert.ok(Math.abs(m - h.yards[key]) / h.yards[key] < (PADS[`${id} ${key}`] || .04), `${id} ${key} card ${h.yards[key]} measured ${m.toFixed(0)}`); const g = s.ground(...t); assert.equal(g.type, c.putting ? 'green' : 'tee', `${id} ${key}`); assert.ok(g.ny > .9992, `${id} ${key} slopes`); } }); });
test('frame: blue tee (or the longest) at the origin, green centre on -z', async () => { await each((s, h, c, id) => { assert.ok([s.hole.tees.blue, s.hole.tees[c.tees[0].key]].some(t => t && Math.hypot(...t) < .05), id); const g = s.hole.green; assert.ok(Math.abs(g.cx) < .05 && g.cz < -Math.min(60, h.yards[c.tees[0].key] * YD * .94), id); assert.deepEqual(s.hole.line.at(-1).map(Math.round), [Math.round(g.cx), Math.round(g.cz)]); assert.equal(s.type(g.cx, g.cz), 'green', id); }); });
test('pins: four, on the green, clear of the edge, gentle', async () => { await each((s, h, c, id) => { assert.equal(s.hole.pins.length, 4); s.hole.pins.forEach((p, k) => { const g = s.ground(...p), slope = Math.hypot(g.nx, g.nz) / g.ny; assert.ok(slope < .042, `${id} pin ${k} slope ${slope.toFixed(3)}`); for (let a = 0; a < 6.28; a += .4) assert.equal(s.type(p[0] + Math.cos(a) * 2.3, p[1] + Math.sin(a) * 2.3), 'green', `${id} pin ${k}`); assert.ok(Math.abs(s.pin(k).h - g.h) < 1e-9); }); }); });
test('greens: above water, no cliffs or steps, slope a putt can hold', async () => { await each((s, h, c, id) => { const pts = onGreen(s); let steep = 0; assert.ok(pts.length > 400, id); for (const [x, z] of pts) { const g = s.ground(x, z), sl = Math.hypot(g.nx, g.nz) / g.ny; assert.ok(g.h > 1, id); steep += sl > .085; assert.ok(sl < .11, `${id} slope ${sl.toFixed(3)} at ${x.toFixed(1)},${z.toFixed(1)}`); } assert.ok(steep / pts.length < .004, `${id} ${steep} of ${pts.length} spots are steep`); }); }); // a few spots on one edge of Crooked Tree's 14th fall away faster, far from every pin
test('heights are smooth: normals match the surface and do not jump', async () => { const s = await C.load('pebble', 7); for (let i = 0; i < 400; i++) { const x = -60 + i * .31, z = -5 - i * .23, e = .01, g = s.ground(x, z), a = s.ground(x + 1e-4, z); if (g.type === 'water') continue; assert.ok(Math.abs(-g.nx / g.ny - (s.height(x + e, z) - s.height(x - e, z)) / (2 * e)) < .03); if (a.type !== 'water') assert.ok(Math.abs(a.nx - g.nx) < .002); } });
test('outside the window is clamped, never undefined', async () => { await each((s, h, c, id) => { for (const [x, z] of [[s.X0 - 50, 0], [s.X0 + s.W + 50, -50], [0, s.Z0 - 90], [0, s.Z0 + s.D + 40], [s.X0 + s.W, s.Z0 + s.D]]) { const g = s.ground(x, z); assert.ok(Number.isFinite(g.h) && (g.type === 'ob' || g.type === 'water' || x === s.X0 + s.W), id); } }); });
test('water: splash at the surface, bed below it', async () => {
  await each((s, h, c, id) => {
    for (let i = 0; i < 4000; i++) {
      const x = s.X0 + s.W * ((i * .7548) % 1), z = s.Z0 + s.D * ((i * .5698) % 1);
      if (s.type(x, z) !== 'water') continue;
      const g = s.ground(x, z);
      assert.ok(g.h >= s.height(x, z) - .35, `${id} ${g.h} ${s.height(x, z)}`);
      if (g.type === 'water') assert.equal(g.h, s.waterY(x, z), id);
      if (s.sea) {
        // A tidal inlet, a raised pond and a bridge can share one hole.
        const level = s.waterY(x, z);
        assert.ok(level === 0 || s.ponds.some(q => q.y === level), id);
        if (g.type === 'path') assert.ok(s.bridges.length && g.h > level, id);
      }
    }
  });
});
test('the Lofoten third distinguishes the bridge, raised pond and sea', async () => {
  const s = await C.load('lofoten', 3);
  assert.equal(s.waterY(-103.248, -427.49), .89);
  assert.equal(s.ground(-103.248, -427.49).type, 'path');
  assert.equal(s.ground(-103.248, -427.49).h > .89, true);
  assert.equal(s.waterY(0, 0), 0);
});
test('ponds and bridges of an inland course', async () => { // pebble 7's data dressed up as an inland hole
  await C.load('pebble', 7); delete require.cache[require.resolve('../js/course.js')]; delete require.cache[require.resolve('../js/data/course-pebble-7.js')]; require('../js/data/course-pebble-7.js'); const D = require('../js/course.js'), far = [0, -200];
  Object.assign(COURSE_DATA['pebble-7'], { sea: false, ponds: [{ p: [[-20, -220], [20, -220], [20, -190], [-20, -190]], y: 3 }, { p: [[60, -220], [90, -220], [90, -190], [60, -190]], y: 5 }], bridges: [{ a: [-10, -205], b: [10, -205], ya: 4, yb: 6, w: 3 }] });
  const s = await D.load('pebble', 7); assert.equal(s.ground(...far).h, 3); assert.equal(s.ground(75, -200).h, 5); assert.equal(s.ground(95, -200).h, 5); const b = s.ground(0, -204); assert.equal(b.type, 'path'); assert.ok(Math.abs(b.h - 5) < 1e-9); assert.equal(s.ground(0, -202).type, 'water'); });
test('trees stand clear of the playing surfaces', async () => { await each((s, h, c, id) => { assert.ok(s.trees.length <= (s.sea ? 500 : 700), id); for (const t of s.trees) { assert.ok(!['fairway', 'green', 'tee', 'sand', 'fringe', 'water', 'path'].includes(s.type(t[0], t[1])), `${id} ${t}`); assert.ok(t[2] > 2 && t[2] < 45 && (s.region === 'range' ? [0, 1, 2, 4, 5] : [0, 1, 2, 3]).includes(t[3]) && t[4] > 0); } }); });
test('a putt on every green comes to rest', async () => { await each((s, h, c, id) => { const g = (x, z) => s.ground(x, z); s.hole.pins.forEach(([x, z], k) => { for (const a of [0, 1.57, 3.14, 4.71]) { const v = 1.6, b = new P.Ball({ x, y: s.height(x, z) + P.R, z }, { x: Math.cos(a) * v, y: 0, z: Math.sin(a) * v }, { x: 0, y: 0, z: 0 }, g); b.state = 'roll'; let n = 0; while (b.state === 'roll' && n++ < 1500) b.step(1 / 60); assert.notEqual(b.state, 'roll', `${id} pin ${k}`); assert.ok(b.t < 25, `${id} pin ${k} rolled ${b.t.toFixed(0)} s`); assert.ok(Math.hypot(b.p.x - x, b.p.z - z) < 14, `${id} pin ${k} ran ${Math.hypot(b.p.x - x, b.p.z - z).toFixed(1)} m`); } }); }); });
test('a full driver from each tee, slices and hooks included, stays well inside the window', async () => { await each((s, h, c, id) => { if (c.putting) return; for (const [key, t] of Object.entries(s.hole.tees)) { const L = s.hole.line, to = L[ahead(t, L)], dir = Math.atan2(to[0] - t[0], t[1] - to[1]) * 180 / Math.PI; const club = h.par === 3 && h.yards[key] < 120 ? 'PW' : h.par === 3 ? '5i' : 'D'; for (const face of [-3, 0, 3]) { const y = s.height(...t) + P.R + .03, r = P.simulate(P.launch(club, { pace: club === 'D' ? .8 : .9, aim: dir, face }), { ground: s.ground, start: P.v3(t[0], y, t[1]) }), p = r.ball.p; assert.ok(p.x > s.X0 + 12 && p.x < s.X0 + s.W - 12 && p.z > s.Z0 + 12 && p.z < s.Z0 + s.D - 12, `${id} ${club} face ${face} ended ${p.x.toFixed(0)},${p.z.toFixed(0)} in ${s.X0}..${s.X0 + s.W}, ${s.Z0}..${s.Z0 + s.D}`); } } }); });
test('surrounding land', async () => { if (!has('pebble', 'far')) return; const f = await C.far('pebble'); assert.equal(f.levels.length, 2); for (const l of f.levels) { assert.equal(l.H.length, l.w * l.h); if (l.rgb) assert.equal(l.rgb.length, l.w * l.h * 3); } assert.ok(Math.max(...f.levels[1].H) > 500); assert.ok(fs.statSync(path.join(root, 'js/data/course-pebble-far.js')).size < 400e3); assert.equal(await C.far('gillespie'), null); const s = await C.load('pebble', 2), l = f.levels[0], i = Math.floor((s.geo.e - l.e0) / l.res), j = Math.floor((l.n0 - s.geo.n) / l.res); assert.ok(Math.abs(l.H[j * l.w + i] - s.height(0, 0)) < 2.5); });
