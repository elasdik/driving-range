const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const reads = new Set();
globalThis.loadScript = async file => {
  assert.ok(!reads.has(file), 'shared terrain fetched twice: ' + file);
  reads.add(file);
  require(path.join(root, file));
};
const Course = require('../js/course.js');

const cards = {
  blowingrock: [72, 6321, 5721, 5323, 4720],
  countryhills: [71, 5873, 5511, 5097, 4525],
  oldehomeplace: [72, 6470, 6041, 5239, 4430],
  tanglewood: [70, 7101, 6637, 6014, 5333, 5023],
  raleigh: [71, 7394, 6848, 6411, 5685, 5037],
  reynolds: [72, 6567, 6086, 5694, 4611],
  astorcreek: [72, 6903, 6238, 5529, 4699, 3653],
  keithorange: [72, 6717, 6096, 5530, 5066],
  keithblack: [71, 6506, 5872, 5269, 4890],
  keithwhite: [71, 6471, 5816, 5265, 4912]
};

test('NC and Florida scorecards, assets and routing agree for every hole', async () => {
  const files = new Set(), greens = new Set();
  for (const [id, expected] of Object.entries(cards)) {
    const course = Course.list.find(c => c.id === id);
    assert.equal(course.holes.length, 18);
    assert.deepEqual([course.holes.reduce((n, h) => n + h.par, 0), ...course.tees.map(t => t.total)], expected);
    assert.deepEqual(course.holes.map(h => h.hcp).sort((a, b) => a - b), Array.from({ length: 18 }, (_, i) => i + 1));
    for (const h of course.holes) {
      const key = Course.dataKey(id, h.n), file = path.join(root, 'js/data/course-' + key + '.js');
      assert.ok(fs.statSync(file).size < 350000, key);
      files.add(key);
      const s = await Course.load(id, h.n);
      assert.equal(s.id, id + '-' + h.n);
      assert.deepEqual([s.hole.n, s.hole.par, s.hole.hcp, s.hole.yards], [h.n, h.par, h.hcp, h.yards]);
      const { e, n, rot } = s.geo, z = s.hole.green.cz;
      greens.add([Math.round(e - z * Math.sin(rot)), Math.round(n - z * Math.cos(rot))].join(','));
      const line = s.hole.line;
      for (let i = 1; i < line.length; i++) {
        const [x, z] = line[i - 1], dx = line[i][0] - x, dz = line[i][1] - z;
        for (let f = 0; f < 1; f += .01) assert.notEqual(s.type(x + dx * f, z + dz * f), 'ob', key);
      }
    }
  }
  assert.equal(files.size, 153);
  assert.equal(greens.size, 153);
});

test('the two Tanglewood courses load separate terrain and scorecards', async () => {
  const [championship, reynolds] = await Promise.all(['tanglewood', 'reynolds'].map(id => Course.load(id, 1)));
  assert.notEqual(championship.H, reynolds.H);
  assert.notDeepEqual(championship.hole.yards, reynolds.hole.yards);
  assert.notDeepEqual(championship.geo, reynolds.geo);
});

test('Astor Creek uses named holes and palms with high crowns', async () => {
  const course = Course.list.find(c => c.id === 'astorcreek');
  assert.equal(new Set(course.holes.map(h => h.name).filter(Boolean)).size, 18);
  assert.equal(course.holes[17].name, 'The Waldorf');
  const s = await Course.load(course.id, 11);
  assert.equal(s.region, 'range');
  assert.ok(s.trees.filter(t => t[3] === 4).length >= 2);
  const { crown } = require('../js/obstacles.js');
  assert.equal(crown(4, 12, 6), 0);
  assert.ok(crown(4, 12, 10) > 0);
});

test('Raleigh uses the selected tees for the handicap row on each nine', () => {
  const course = Course.list.find(c => c.id === 'raleigh');
  const { html } = require('../js/scorecard.js');
  for (const [tee, second, sixteenth] of [['ross', 1, 6], ['burgundy', 1, 4], ['blue', 7, 2], ['white', 1, 2], ['black', 3, 12]]) {
    const card = html({ course, tee });
    const ranks = [...card.matchAll(/<tr class="sc-hcp">(.*?)<\/tr>/g)]
      .flatMap(m => [...m[1].matchAll(/<td[^>]*>(\d+)<\/td>/g)].map(v => +v[1]));
    assert.deepEqual([ranks[1], ranks[15]], [second, sixteenth], tee);
    assert.deepEqual(ranks.sort((a, b) => a - b), Array.from({ length: 18 }, (_, i) => i + 1));
  }
});

test('the turn at Keith Hills reuses terrain without overwriting the other round', async () => {
  const routes = ['keithorange', 'keithblack', 'keithwhite'];
  for (const [i, id] of routes.entries()) {
    const other = routes[(i + 1) % routes.length];
    for (let n = 1; n <= 9; n++) {
      const [back, front] = await Promise.all([Course.load(id, n + 9), Course.load(other, n)]);
      assert.equal(back.H, front.H);
      assert.equal(back.hole.n, n + 9);
      assert.equal(front.hole.n, n);
      assert.equal(back.hole.name, front.hole.name);
      assert.equal(back.hole.name.toLowerCase(), other.slice(5) + ' ' + n);
    }
  }
});

test('Blowing Rock keeps the Blue Ridge skyline, uphill 14th and downhill par threes', async () => {
  const far = await Course.far('blowingrock');
  assert.equal(far.levels.length, 2);
  const heights = far.levels[1].H;
  assert.ok(heights.some(v => v < -400) && heights.some(v => v > 300));
  for (const n of [14, 15, 16]) {
    const s = await Course.load('blowingrock', n);
    const rise = s.height(0, s.hole.green.cz) - s.height(0, 0);
    assert.ok(n === 14 ? rise > 25 : rise < -10);
  }
});

test('signature water carries appear along the playing line', async () => {
  for (const [id, n, metres] of [['blowingrock', 9, 40], ['countryhills', 18, 45],
    ['oldehomeplace', 16, 80], ['oldehomeplace', 17, 50], ['tanglewood', 5, 60],
    ['raleigh', 6, 25], ['raleigh', 9, 35], ['reynolds', 8, 30], ['reynolds', 18, 60],
    ['astorcreek', 18, 90], ['keithorange', 9, 20], ['keithblack', 9, 65], ['keithwhite', 7, 50]]) {
    const s = await Course.load(id, n), line = s.hole.line;
    let carry = 0;
    for (let j = 1; j < line.length; j++) {
      const [x, z] = line[j - 1], dx = line[j][0] - x, dz = line[j][1] - z, len = Math.hypot(dx, dz);
      for (let m = .5; m < len; m++) if (s.type(x + dx * m / len, z + dz * m / len) === 'water') carry++;
    }
    assert.ok(carry > metres, id + ' ' + n);
  }
});
