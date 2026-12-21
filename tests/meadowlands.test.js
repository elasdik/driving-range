const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
globalThis.loadScript = async f => require(path.join(__dirname, '..', f));
const Course = require('../js/course'), card = Course.list.find(c => c.id === 'meadowlands');
const each = async fn => {
  for (const h of card.holes) fn(await Course.load(card.id, h.n), h);
};

// Measure along the dogleg, omitting bends already passed by the shorter tees.
function distance(tee, line) {
  let i = 1, dist = 0, p = tee;
  for (; i < line.length - 1; i++) {
    const [x, z] = line[i], dx = line[i + 1][0] - x, dz = line[i + 1][1] - z;
    if ((x - p[0]) * dx + (z - p[1]) * dz >= 12 * Math.hypot(dx, dz)) break;
  }
  for (const q of line.slice(i)) {
    dist += Math.hypot(q[0] - p[0], q[1] - p[1]);
    p = q;
  }
  return dist / .9144;
}

test('Meadowlands matches the card from all five tees on all 18 holes', async () => {
  assert.deepEqual(card.holes.map(h => h.par), [4, 5, 3, 4, 4, 3, 4, 5, 4, 4, 3, 4, 4, 5, 4, 5, 3, 4]);
  assert.deepEqual(card.holes.map(h => h.hcp), [3, 11, 17, 9, 13, 15, 1, 5, 7, 2, 10, 6, 14, 12, 16, 8, 18, 4]);
  assert.deepEqual(Object.fromEntries(card.tees.map(t => [t.key, t.total])), { black: 6778, blue: 6439, white: 6008, yellow: 5232, red: 4754 });
  await each((s, h) => {
    assert.equal(s.region, 'piedmont');
    assert.equal(s.hole.par, h.par);
    assert.equal(s.hole.hcp, h.hcp);
    assert.deepEqual(s.hole.yards, h.yards);
    for (const { key } of card.tees) {
      const tee = s.hole.tees[key], g = s.ground(...tee);
      assert.equal(g.type, 'tee');
      assert.ok(g.ny > .9992);
      assert.ok(Math.abs(distance(tee, s.hole.line) - h.yards[key]) < 4.1, h.n + ' ' + key);
    }
    assert.ok(fs.statSync(path.join(__dirname, '../js/data/course-meadowlands-' + h.n + '.js')).size < 250000);
  });
});

test('Meadowlands has 72 playable pins with at least three metres of green around each', async () => {
  await each((s, h) => {
    const { cx, cz } = s.hole.green;
    assert.equal(s.type(cx, cz), 'green');
    assert.equal(s.hole.pins.length, 4);
    for (const [x, z] of s.hole.pins) {
      const g = s.ground(x, z);
      assert.ok(Math.hypot(g.nx, g.nz) / g.ny < .04, 'slope at ' + h.n);
      for (let a = 0; a < 6.28; a += .2) assert.equal(s.type(x + 3 * Math.cos(a), z + 3 * Math.sin(a)), 'green', 'pin on ' + h.n);
    }
  });
});

test('Meadowlands keeps the pond carries, bridge decks and a route in bounds', async () => {
  const carries = [];
  let bridges = 0;
  await each((s, h) => {
    const line = s.hole.line;
    let wet = 0;
    for (let i = 1; i < line.length; ++i) {
      const [x, z] = line[i - 1], dx = line[i][0] - x, dz = line[i][1] - z, d = Math.hypot(dx, dz);
      for (let j = 0; j < d; j++) {
        const u = x + dx * j / d, v = z + dz * j / d, g = s.ground(u, v);
        assert.notEqual(g.type, 'ob', 'hole ' + h.n);
        if (g.type === 'water') {
          ++wet;
          const depth = g.h - s.height(u, v);
          assert.ok(depth > -.12 && depth < 1.7);
        }
      }
    }
    if (wet > 30) carries.push(h.n);
    for (const { a, b } of s.bridges) {
      ++bridges;
      assert.equal(s.ground((a[0] + b[0]) / 2, (a[1] + b[1]) / 2).type, 'path');
    }
  });
  assert.deepEqual(carries, [3, 8, 10]);
  assert.ok(bridges >= 5);
});
