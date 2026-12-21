// node --test tests/mouse.test.js
const test = require('node:test'), assert = require('node:assert/strict'), P = require('../js/physics.js');
const finish = (points, gain, top = 0) => P.mouseFinish(points.map(([x, y], i) => [i * 10, x, y]), top, 240, gain);
const diagonal = (angle, gain) => finish([[0, 240], [0, 90], [90 * Math.tan(angle * Math.PI / 180), 0]], gain);

test('the finish wins over earlier drift, even with equal start and end positions', () => {
  const left = finish([[0, 240], [65, 100], [0, 0]]);
  const right = finish([[0, 240], [-65, 100], [0, 0]]);
  assert.ok(left.angle < -30 && right.angle > 30);
  assert.equal(left.path, -right.path);
  assert.equal(finish([[0, 240], [60, 100], [60, 0]]).angle, 0);
  assert.equal(finish([[0, 0], [100, 240], [100, 220]], 100, 1).angle, 0);
});

test('sampling, release duplicates and lifting the mouse back do not change the bend', () => {
  const few = finish([[0, 240], [120, 0]]);
  const many = finish([...Array.from({ length: 121 }, (_, i) => [i, 240 - 2 * i]), [120, 0], [93, 40]]);
  assert.ok(Math.abs(many.angle - few.angle) < 1e-8);
  assert.equal(finish([[0, 240], [0, 0], [1, 0]]).face, 0);
  assert.equal(diagonal(1.9).face, 0);
  assert.ok(finish([[0, 240], [0, 0], [40, 0]]).angle > 40);
  assert.ok(finish([[0, 240], [0, 0], [-40, 2]]).angle < -40);
});

test('sensitivity scales the face-to-path difference with an off switch and a limit', () => {
  const diff = (a, s) => { const b = diagonal(a, s); return b.face - b.path; };
  assert.equal(diff(30, 0), 0);
  assert.equal(diff(10), diff(10, 100));
  assert.equal(diff(10, 200), 2 * diff(10));
  assert.equal(diff(-10, 50), -.5 * diff(10));
  assert.equal(diff(85, 200), 15);
});

test('a bigger finish bends the actual flight farther on both sides of the launch line', () => {
  for (const id of ['D', '7i', 'PW']) for (const sign of [-1, 1]) {
    let previous = 0;
    for (const a of [10, 20, 30]) {
      const shot = P.launch(id, diagonal(a * sign)), flight = P.simulate(shot);
      const bend = sign * (flight.side - flight.carry * Math.tan(shot.dir * Math.PI / 180));
      assert.ok(bend > previous + 1 && sign * shot.axis > 0, id + ' ' + a);
      previous = bend;
    }
  }
});
