'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/physics.js');
const Players = require('../js/players.js');
const Scores = require('../js/scores.js');

test('Matt gets his 195-yard hybrid back once, without overriding other golfers or later choices', () => {
  let data = JSON.stringify([{ name: Scores.MATT, omit: ['5W', '21H'] }, { name: 'Pat', omit: ['21H'] }]);
  const storage = () => ({ getItem: () => data, setItem: (_, value) => { data = value; } });
  const bag = Players.roster(storage, Scores, {});
  assert.deepEqual(bag.matt.omit, ['5W']);
  assert.deepEqual(bag.find('Pat').omit, ['21H']);
  assert.equal(P.CARRY['21H'], 195);
  assert.equal(Math.round(P.simulate(P.launch('21H', {})).carry), 195);
  bag.matt.omit.push('21H');
  assert.ok(bag.persist());
  assert.deepEqual(Players.roster(storage, Scores, {}).matt.omit, ['5W', '21H']);
});

test('aim resolves slopes into sidehill and uphill components and tee shots stay level', () => {
  const site = { height: x => x * .12 }, at = { x: 0, z: 0 };
  const hit = (aim, lie = 'fairway') => P.launch('7i', { lie, stance: P.stance(site, at, aim, lie) });
  assert.ok(hit(0).dir < 0 && hit(0).axis < 0);
  assert.ok(hit(180).dir > 0 && hit(180).axis > 0);
  assert.ok(hit(90).launch > hit(-90).launch);
  assert.equal(hit(0, 'tee').dir, 0);
  assert.equal(hit(0, 'tee').axis, 0);
});

test('a deeper lie reduces speed and spin in the rough', () => {
  const hit = depth => P.launch('21H', { lie: 'rough', stance: { depth } });
  assert.ok(hit(.9).ballSpeed < hit(.1).ballSpeed);
  assert.ok(hit(.9).spin < hit(.1).spin);
});

test('aim changes the grain facing the club, not the grass or depth at the ball', () => {
  const site = { height: () => 0 }, at = { x: 6, z: -81 };
  for (const lie of ['rough', 'heavy']) {
    const a = P.stance(site, at, 12, lie), b = P.stance(site, at, 192, lie);
    assert.ok(Math.abs(a.grass.grain + b.grass.grain) < 1e-10);
    assert.equal(a.grass.growth, b.grass.growth);
    assert.equal(a.grass.thickness, b.grass.thickness);
    assert.equal(a.depth, b.depth);
    assert.deepEqual(P.stance(site, { ...at }, 12, lie), a);
    for (const key of ['grain', 'growth', 'thickness']) {
      const hit = v => P.launch('7i', { lie, stance: { ...a, grass: { ...a.grass, [key]: v } } });
      assert.ok(hit(1).ballSpeed < hit(-1).ballSpeed, key);
      assert.ok(hit(1).spin < hit(-1).spin, key);
    }
  }
});

test('ground conditions affect rough, bunker resistance and recommended power consistently', t => {
  t.after(() => P.setConditions());
  const site = { height: () => 0, ground: () => ({ h: 0, nx: 0, ny: 1, nz: 0, type: 'fairway' }) };
  const at = { x: 0, z: 0 };
  function read(lie, wet, buried = 0) {
    P.setConditions({ wet });
    const stance = P.stance(site, at, 0, lie, buried);
    const power = P.need('54', site, at, 0, 25, { lie, buried });
    assert.ok(power > 0);
    const hit = P.launch('54', { power, lie, stance });
    assert.ok(Math.abs(P.simulate(hit, { ground: site }).total * P.YD - 25) < .55);
    return { power, speed: P.launch('54', { lie, stance }).ballSpeed };
  }
  for (const lie of ['rough', 'sand']) {
    const firm = read(lie, -1), soft = read(lie, 1);
    assert.ok(soft.speed < firm.speed && soft.power > firm.power);
  }
  assert.ok(read('sand', 0, .8).power > read('sand', 0).power);
  P.setConditions({ rain: true });
  assert.equal(P.stance(site, at, 0, 'sand').sand.wet, true);
});

test('plays like is level on flat ground, longer uphill and shorter downhill', t => {
  t.after(() => P.setConditions());
  assert.equal(P.playsLike(150, 0), 150);
  assert.equal(P.playsLike(150, 8), 158);
  assert.equal(P.playsLike(150, -8), 142);
  assert.equal(P.playsLike(10, 0, true), 10);
  const uphill = P.playsLike(10, .1, true);
  assert.ok(uphill > 11 && P.playsLike(10, -.1, true) < 9);
  P.setConditions({ greenSpeed: 12 });
  assert.ok(P.playsLike(10, .1, true) > uphill);
  assert.ok(P.playsLike(2, -1, true) >= 0);
});

test('a steep bunker landing plugs and a glancing one skips', () => {
  const sand = () => ({ h: 0, nx: 0, ny: 1, nz: 0, type: 'sand' });
  function land(vy, vz) {
    const b = new P.Ball(P.v3(0, .025, 0), P.v3(0, vy, vz), P.v3(0, 0, 0), sand);
    b.step(.01);
    assert.equal(b.bounces, 1);
    return b;
  }
  const plug = land(-20, -2), skip = land(-4, -22);
  assert.equal(plug.state, 'rest');
  assert.ok(plug.buried > .5 && !skip.buried);
  const hit = buried => P.launch('54', { lie: 'sand', stance: { buried } });
  assert.ok(hit(plug.buried).launch < hit(0).launch);
  assert.ok(hit(plug.buried).spin < hit(0).spin);
  assert.ok(hit(plug.buried).ballSpeed < hit(0).ballSpeed);
});

test('a chosen plugged bunker lie survives the scramble handoff and a reload', () => {
  const M = require('../js/multiplayer.js');
  const group = M.create({ n: 1, count: 9 }, ['A', 'B', 'C', 'D'], 'scramble');
  const wind = P.windField({ trees: [] }, P.v3(2, 0, 1));
  const lie = { x: 7, z: -55, lie: 'sand', buried: .62 };
  M.settle(group, 1, 0, { stroke: 1, putts: 0, next: lie, wind }, null);
  M.settle(group, 1, 1, { stroke: 1, putts: 0, next: { ...lie, buried: 0 }, wind }, null);
  assert.ok(M.choose(group, 1, 0));
  assert.deepEqual(group.progress[1].wind, P.v3(2, 0, 1));
  const saved = JSON.parse(JSON.stringify(group)).progress[1];
  assert.deepEqual(saved.balls[0].next, lie);
  assert.deepEqual(saved.balls[1].next, lie);
});

test('tree shelter weakens above the canopy and gusts are reproducible', () => {
  const wind = { x: 4, y: 0, z: 0 };
  const field = P.windField({ trees: [[0, 0, 18, 0, 4]] }, wind);
  const open = P.windField({}, wind);
  assert.ok(field.factor(6, 1, 0, 0) < field.factor(6, 1, 20, 0));
  assert.equal(field.factor(6, 1, 20, 0), open.factor(6, 1, 20, 0));
  assert.notEqual(field.factor(6, 1, 20, 0), field.factor(6, 1, 20, 2));
  const repeat = P.windField({ trees: [[0, 0, 18, 0, 4]] }, wind);
  assert.equal(field.factor(6, 1, 0, 2), repeat.factor(6, 1, 0, 2));
});

test('course defaults, manual speed and soft ground change green roll', t => {
  t.after(() => P.setConditions());
  P.setConditions({ course: 'augusta' });
  const fast = P.TURF.green.roll;
  P.setConditions({ course: 'beachwood' });
  assert.ok(P.TURF.green.roll > fast);
  P.setConditions({ course: 'augusta', greenSpeed: 9 });
  assert.equal(P.stimp(), 9);
  P.setConditions({ course: 'augusta', greenSpeed: 9, wet: 1 });
  assert.ok(P.stimp() < 9);
});
