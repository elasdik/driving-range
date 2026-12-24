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
  keithorange: [72, 6717, 6096, 5530, 5066],
  keithblack: [71, 6506, 5872, 5269, 4890],
  keithwhite: [71, 6471, 5816, 5265, 4912]
};

test('NC scorecards, assets and routing agree for every hole on all seven layouts', async () => {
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
  assert.equal(files.size, 99);
  assert.equal(greens.size, 99);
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
    ['keithorange', 9, 20], ['keithblack', 9, 65], ['keithwhite', 7, 50]]) {
    const s = await Course.load(id, n), line = s.hole.line;
    let carry = 0;
    for (let j = 1; j < line.length; j++) {
      const [x, z] = line[j - 1], dx = line[j][0] - x, dz = line[j][1] - z, len = Math.hypot(dx, dz);
      for (let m = .5; m < len; m++) if (s.type(x + dx * m / len, z + dz * m / len) === 'water') carry++;
    }
    assert.ok(carry > metres, id + ' ' + n);
  }
});
