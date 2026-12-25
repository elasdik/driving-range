const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../js/course.js');
const Scores = require('../js/scores.js');
const Phys = require('../js/physics.js');
const root = path.resolve(__dirname, '..');
globalThis.loadScript = async f => { require(path.join(root, f)); };
const course = id => C.list.find(c => c.id === id);
const par = c => c.holes.reduce((sum, h) => sum + h.par, 0);

// Base par and total yardage of every set of tees, in card order.
const cards = {
  pinehurst1: [70, 6089, 5806, 5466, 5167, 4197],
  pinehurst2: [70, 7588, 6961, 6627, 6307, 5949, 5771, 5302],
  pinehurst3: [68, 5155, 4823, 4347, 3642],
  pinehurst4: [72, 7227, 6961, 6658, 6428, 6099, 5864, 5260],
  pinehurst5: [72, 6823, 6617, 6174, 5685, 5223, 4357],
  pinehurst6: [72, 7053, 6609, 6180, 5907, 5683, 5355, 4992, 4200],
  pinehurst7: [72, 7216, 6824, 6585, 6347, 6103, 5709, 5373, 5183, 4453, 3833],
  pinehurst8: [72, 7099, 6694, 6311, 6012, 5805, 5153],
  pinehurst9: [72, 7106, 6607, 6147, 5831, 5538, 4879, 4302, 3767],
  pinehurst10: [70, 7020, 6709, 6439, 6111, 5785, 5233, 5233, 4985],
  cradle: [27, 789],
  banff: [71, 6938, 6573, 6335, 6019, 5607, 4886, 4627],
  tunnel: [36, 3287, 3152, 3063, 2963, 2806, 2563, 2252],
  thistle: [36, 333],
};

test('all 234 resort holes ship with the correct card and four cup positions', async () => {
  const keys = new Set();
  for (const [id, [expectedPar, ...lengths]] of Object.entries(cards)) {
    const c = course(id);
    assert.equal(c.holes.length, id === 'cradle' || id === 'tunnel' ? 9 : 18, id);
    assert.equal(par(c), expectedPar, id);
    assert.deepEqual(c.tees.map(t => t.total), lengths, id);
    for (const t of c.tees) {
      const ranks = C.forTee(c, t.key).holes.map(h => h.hcp).sort((a,b) => a-b);
      // Tunnel Mountain uses odd stroke indexes on the printed nine.
      assert.deepEqual(ranks, c.holes.map(h => id === 'tunnel' ? 2 * h.n - 1 : h.n), id + ' ' + t.key);
    }
    for (const h of c.holes) {
      const key = C.dataKey(id, h.n);
      keys.add(key);
      assert.ok(fs.statSync(path.join(root, 'js/data/course-' + key + '.js')).size < 300000, key);
      const site = await C.load(id, h.n);
      assert.equal(site.id, key);
      assert.deepEqual(site.hole.yards, h.yards, key);
      assert.equal(site.hole.hcp, h.hcp, key);
      assert.equal(new Set(site.hole.pins.map(String)).size, 4, key);
    }
  }
  assert.equal(keys.size, 234);
});

test('tee-specific par survives saving a scorecard and switching to a different nine', () => {
  const c = course('pinehurst2');
  const resort = C.forTee(c, 'white');
  assert.equal(par(resort), 72);
  assert.equal(par(C.forTee(c, 'white', 9)), 36);
  assert.equal(par(C.forTee(c, 'usopen', 9)), 35);
  assert.equal(par(C.forTee(c, 'usopen')), 70);
  const scores = resort.holes.map(h => h.par);
  const card = Scores.card(resort, { id: c.id, tee: 'white', at: 1, scores, putts: scores.map(() => 2) });
  assert.equal(Scores.score(card), '72, E');
  assert.deepEqual([card.holes[7][1], card.holes[15][1]], [5, 5]);
  assert.deepEqual([c.holes[7].par, c.holes[15].par], [4, 4]);
  assert.equal(par(C.forTee(course('pinehurst1'), 'red')), 72);
  assert.equal(par(C.forTee(course('pinehurst1'), 'blue')), 70);
});

test('both Banff layouts share the Rocky Mountains, with a carry over water on Thompson 4', async () => {
  const thompson = await C.far('banff');
  assert.equal(thompson, await C.far('tunnel'));
  assert.ok(thompson.levels[1].H.some(y => y > 1400));
  const s = await C.load('banff', 4);
  assert.equal(s.type(0, s.hole.green.cz / 2), 'water');
  assert.ok(s.height(0, 0) - s.pin(0).h > 5);
  const eye = s.height(0, 0) + 1.65, water = s.ground(0, -120).h;
  assert.equal(s.type(0, -120), 'water');
  assert.ok(s.height(...s.hole.tees.red) > water);
  for (let d = 1; d < 120; d++) {
    assert.ok(s.height(0, -d) < eye + (water - eye) * d / 120, 'back tee can see the pond');
  }
  assert.equal(course('banff').holes[3].name, 'Devil’s Cauldron');
  assert.equal(await C.far('pinehurst2'), null);
});

test('each Thistle Dhu route starts on the shared green and supports a real putt', async () => {
  for (const h of course('thistle').holes) {
    const site = await C.load('thistle', h.n);
    assert.ok(site.putting);
    assert.equal(h.par, 2);
    const p = site.pin(0);
    for (let i = 0; i <= 20; i++) assert.equal(site.type(i*p.x/20, i*p.z/20), 'green');
    const { v, w } = Phys.putt(6, 0);
    const b = new Phys.Ball({ x: 0, y: site.height(0, 0) + Phys.R, z: 0 }, v, w, site);
    b.state = 'roll';
    for (let i = 0; i < 1500 && b.state === 'roll'; i++) b.step(1 / 60);
    assert.ok(b.p.z < -1, h.n);
    assert.notEqual(b.state, 'roll');
  }
});
