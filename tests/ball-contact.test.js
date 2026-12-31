'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/physics.js');

const flat = (type, h = 0) => () => ({ h, nx: 0, ny: 1, nz: 0, type });
const rates = [30, 60, 144];
function play(ball, fps, watch) {
  for (let frame = 0; frame < 12 * fps; frame++) {
    ball.step(1 / fps);
    watch?.(ball);
    if (ball.state !== 'air' && ball.state !== 'roll') return ball;
  }
  assert.fail(`Ball still moving after 12 seconds at ${fps} fps`);
}

function wedge(fps, spin) {
  const shot = P.launch('50', { lie: 'fairway' });
  const { v, w } = P.vectors({ ...shot, spin: shot.spin * spin });
  const ball = new P.Ball(P.v3(0, P.R, 0), v, w, flat('green'));
  let height = 0, first, second;
  play(ball, fps, b => {
    if (b.bounces === 1) {
      first ??= { forward: -b.v.z, backspin: b.w.x };
      height = Math.max(height, b.p.y - P.R);
    }
    if (b.bounces === 2) second ??= { forward: -b.v.z };
  });
  assert.equal(ball.state, 'rest');
  const hits = ball.events.filter(e => e.type === 'bounce');
  assert.ok(hits.length >= 2 && first && second, 'separate first and second contacts');
  return { first, second, height, hop: hits[0].p.z - hits[1].p.z, run: hits[0].p.z - ball.p.z };
}

test('a stock 50° wedge hops forward with backspin and checks on the next contact', () => {
  for (const fps of rates) {
    const { first, second, height, hop, run } = wedge(fps, 1);
    assert.ok(first.forward > 0 && first.backspin > 0, 'retains backspin on the forward hop');
    assert.ok(height > .05 && hop > .1, 'clears the turf before landing again');
    assert.ok(second.forward < 0 && run > 0 && run < hop - .02, 'backs up part of the hop');
    const low = wedge(fps, .75);
    assert.ok(low.second.forward > 0 && low.run > low.hop && low.run > run + 1, 'less spin lets the same shot run on');
  }
});

// A ball rolling without slip along -Z. Distances and speeds here are SI.
function rolling(type, x, z, speed, h = 0) {
  const ball = new P.Ball(P.v3(x, h + P.R, z), P.v3(0, 0, -speed), P.v3(-speed / P.R, 0, 0), flat(type, h));
  ball.state = 'roll';
  return ball;
}

test('the same patches that deepen the lie shorten roll in rough and heavy grass across frame rates', () => {
  const site = { height: () => 0 };
  for (const type of ['rough', 'heavy']) {
    const runs = [2, 8].map(x => {
      const depth = P.stance(site, { x, z: 0 }, 0, type).depth;
      assert.equal(depth, P.roughDepth(x, 0, type));
      const distances = rates.map(fps => -play(rolling(type, x, 0, 3), fps).p.z);
      assert.ok(Math.max(...distances) - Math.min(...distances) < .01, `${type} at x=${x} ran ${distances} m`);
      return { depth, distance: distances[0] };
    });
    const [deep, thin] = runs;
    assert.ok(deep.depth > thin.depth && deep.distance < thin.distance - .03, type);
  }
});

const pin = { x: 3, z: -5, h: 2 };
function putt(fps, offset, speed, flagIn = false) {
  const ball = rolling('green', pin.x + offset, pin.z + .3, speed, pin.h);
  ball.pin = pin;
  ball.flagIn = flagIn;
  const path = [];
  play(ball, fps, b => {
    if (!b.sink) return;
    assert.equal(b.state, 'roll');
    assert.ok(!b.events.some(e => e.type === 'holed'), 'still falling');
    const x = b.p.x - pin.x, y = b.p.y - pin.h, z = b.p.z - pin.z, r = Math.hypot(x, z);
    assert.ok(r <= P.HOLE && (y > 0 || r + P.R <= P.HOLE), 'clears the liner');
    if (flagIn) assert.ok(r >= P.R + .008, 'clears the flagstick');
    path.push({ x, y, z, t: b.t });
  });
  const end = { ...ball.p };
  ball.step(.5);
  assert.deepEqual(ball.p, end);
  return { ball, path, events: ball.events.map(e => e.type) };
}

function scored({ ball, path, events }, ...before) {
  assert.equal(ball.state, 'holed');
  assert.deepEqual(events, [...before, 'holed']);
  assert.ok(path.length > 1 && path.some(p => p.y < 0), 'the ball sinks visibly before scoring');
  assert.ok(ball.p.y < pin.h - P.R && ball.t - path[0].t > .09);
}

test('a ball falling straight down the open cup stays centred during the drop', () => {
  for (const fps of rates) {
    const ball = new P.Ball(P.v3(pin.x, pin.h + .22, pin.z), P.v3(0, -.7, 0), P.v3(0, 0, 0), flat('green', pin.h));
    ball.pin = pin;
    ball.flagIn = false;
    let falling = false;
    play(ball, fps, b => {
      if (!b.sink) return;
      falling = true;
      assert.ok(Math.hypot(b.p.x - pin.x, b.p.z - pin.z) < .001, 'no sideways kick from the liner');
      assert.equal(b.events.length, 0);
    });
    assert.ok(falling);
    assert.equal(ball.state, 'holed');
    assert.deepEqual(ball.events.map(e => e.type), ['holed']);
  }
});

test('a straight putt drops over time and scores once, with the flagstick saving a firmer putt', () => {
  for (const fps of rates) {
    scored(putt(fps, 0, .9));
    scored(putt(fps, 0, 2.3, true), 'pin');
    const fast = putt(fps, 0, 2.3);
    assert.equal(fast.ball.state, 'rest');
    assert.deepEqual(fast.events, ['lip']);
  }
});

test('both sides catch a slow putt around the rim, deflect a fast one and leave a wide miss alone', () => {
  for (const fps of rates) for (const side of [-1, 1]) {
    const catchSide = putt(fps, side * .04, .75);
    scored(catchSide, 'rim');
    assert.ok(catchSide.path.some(p => side * p.x > .02 && p.z < -.01 && p.y > 0), 'rounds the far edge before falling');
    const fast = putt(fps, side * .04, 1.5);
    assert.deepEqual(fast.events, ['lip']);
    assert.equal(fast.ball.state, 'rest');
    assert.ok((fast.ball.p.x - pin.x) * side < -.1, 'deflects across the cup');
    const offset = side * (P.HOLE + .003), miss = putt(fps, offset, .75);
    assert.deepEqual(miss.events, []);
    assert.equal(miss.ball.state, 'rest');
    assert.equal(miss.ball.p.x, pin.x + offset);
    assert.ok(miss.ball.p.z < pin.z);
  }
});

test('marginal putts follow the same rim path at different frame rates', () => {
  for (const stick of [false, true]) for (const offset of [.021, .029, .045, .052]) {
    for (const speed of [.75, .9, 1.19, 1.7, 2.2]) {
      const shots = rates.map(fps => putt(fps, offset, speed, stick));
      for (const other of shots.slice(1)) {
        assert.deepEqual(other.events, shots[0].events);
        assert.deepEqual(other.ball.p, shots[0].ball.p);
      }
    }
  }
});

test('a fast runner dips into the opening, rides out and stops on the green', () => {
  const b = rolling('green', 0, .3, 2.1);
  b.pin = { x: 0, z: 0, h: 0 };
  b.flagIn = false;
  let lowest = P.R;
  play(b, 144, b => { lowest = Math.min(lowest, b.p.y); });
  assert.ok(lowest > 0 && lowest < P.R - .003);
  assert.equal(b.p.y, P.R);
  assert.equal(b.state, 'rest');
  assert.ok(b.p.z < -P.HOLE);
});
