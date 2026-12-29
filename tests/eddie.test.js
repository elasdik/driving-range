const test = require('node:test');
const assert = require('node:assert/strict');
const Players = require('../js/players.js');
const Scores = require('../js/scores.js');
const Phys = require('../js/physics.js');

function localPlayers(initial = []) {
  let saved = JSON.stringify(initial);
  const storage = { getItem: () => saved, setItem: (_, json) => { saved = json; } };
  return () => Players.roster(() => storage, Scores, { reach: 1.1 });
}

test('Eddie is available immediately with his own appearance, FSU kit and TP5x', () => {
  const load = localPlayers(), roster = load();
  assert.deepEqual(roster.list.map(p => p.name), [Scores.MATT, 'Eddie Hayes', 'David Lojko', 'John Lojko']);
  const p = roster.find('EDDIE HAYES');
  assert.equal(p.appearance.face, 'eddie');
  assert.equal(p.appearance.hair, 'sweptback');
  assert.equal(p.appearance.eyewear, 'mirror');
  assert.deepEqual(p.equipment, { clubs: 'hayes', ball: 'tp5x', covers: 'fsu', bag: 'fsu' });
  assert.equal(p.outfit.hat.l, 'fsu');
  assert.equal(p.outfit.shirt.l, 'fsu');
  assert.equal(p.outfit.legs.k, 'shorts');
  assert.equal(p.controls.reach, 1);
  assert.equal(Players.recovery(p), '60');
  assert.equal(Players.recovery(roster.matt), '54');
  assert.equal(roster.matt.equipment.ball, 'prov1');
  assert.equal(roster.matt.controls.reach, 1.1);
});

test('all built-in golfers stay in view above an existing roster', () => {
  const saved = Array.from({length: 12}, (_, i) => ({name: 'Guest ' + (i+1)}));
  const list = localPlayers(saved)().list;
  assert.deepEqual(list.map(p => p.name), [Scores.MATT, 'Eddie Hayes', 'David Lojko', 'John Lojko', ...saved.map(p => p.name)]);
});

test('John has his own face, short silver sides, white polo and standard bag', () => {
  const roster = localPlayers()(), p = roster.byPreset('john');
  assert.equal(p, roster.find('JOHN LOJKO'));
  assert.deepEqual(p.appearance, { body:'male', build:'broad', face:'john',
    hair:'temples', color:'silver', eyewear:'none' });
  assert.equal(p.outfit.hat.k, 'none');
  assert.equal(p.outfit.shirt.c, '#ffffff');
  assert.equal(p.outfit.legs.k, 'pants');
  assert.equal(Players.recovery(p), '54');
  assert.deepEqual(p.equipment, Players.equipment());
  assert.notEqual(p.equipment, roster.matt.equipment);
  assert.equal(Players.appearance({body:'female',face:'john'}).face, 'classic');
});

test('a saved John keeps his history, equipment and later changes without a duplicate', () => {
  const load = localPlayers([{ name:'john lojko', stats:{ shots:18 }, controls:{ units:'m' },
    equipment:{ ball:'chrome' }, practice:{ best:37 }, omit:['5i'] }]);
  const roster = load(), p = roster.byPreset('john');
  assert.equal(p.name, 'John Lojko');
  assert.equal(p.appearance.face, 'john');
  p.appearance.hair = 'none';
  p.outfit.shirt.c = '#3d7390';
  assert.ok(roster.persist());
  const next = load(), restored = next.add('JOHN LOJKO');
  assert.equal(next.list.length, 4);
  assert.equal(restored, next.byPreset('john'));
  assert.equal(restored.stats.shots, 18);
  assert.equal(restored.controls.units, 'm');
  assert.equal(restored.equipment.ball, 'chrome');
  assert.equal(restored.practice.best, 37);
  assert.deepEqual(restored.omit, ['5i']);
  assert.equal(restored.appearance.hair, 'none');
  assert.equal(restored.outfit.shirt.c, '#3d7390');
});

test('David has a distinct model, glasses and an independent standard bag', () => {
  const roster = localPlayers()(), p = roster.byPreset('david');
  assert.equal(p, roster.find('David Lojko'));
  assert.deepEqual(p.appearance, { body: 'male', build: 'regular', face: 'david',
    eyewear: 'frames', hair: 'crew', color: 'black' });
  assert.equal(p.outfit.hat.k, 'none');
  assert.equal(p.outfit.shirt.c, '#98bbe3');
  assert.equal(Players.recovery(p), '54');
  assert.deepEqual(p.equipment, Players.equipment());
  assert.notEqual(p.equipment, roster.matt.equipment);
  assert.equal(Players.appearance({body:'female',face:'david'}).face, 'classic');
  assert.equal(roster.byPreset('guest'), undefined);
  assert.equal(roster.byPreset('matt'), roster.matt);
  assert.equal(roster.byPreset('eddie'), roster.find('Eddie Hayes'));
});

test('an existing David keeps his history and later customization across reloads', () => {
  const load = localPlayers([{ name:'david lojko', stats:{ shots:42 }, controls:{ units:'m' },
    equipment:{ ball:'chrome' }, practice:{ best:65 }, omit:['5i'] }]);
  const roster = load(), p = roster.byPreset('david');
  assert.equal(p.name, 'David Lojko');
  assert.equal(p.appearance.face, 'david');
  p.appearance.eyewear = 'none';
  p.outfit.shirt.c = '#123456';
  assert.ok(roster.persist());
  const next = load(), restored = next.add('DAVID LOJKO');
  assert.equal(next.list.length, 4);
  assert.equal(restored, next.byPreset('david'));
  assert.equal(restored.stats.shots, 42);
  assert.equal(restored.controls.units, 'm');
  assert.equal(restored.equipment.ball, 'chrome');
  assert.equal(restored.practice.best, 65);
  assert.deepEqual(restored.omit, ['5i']);
  assert.equal(restored.appearance.eyewear, 'none');
  assert.equal(restored.outfit.shirt.c, '#123456');
});

test('upgrading an existing Eddie preserves records, then respects saved edits', () => {
  const load = localPlayers([{ name: 'eddie hayes', stats: { shots: 86 },
    controls: { meterSpeed: 70 }, omit: ['PT','60','7i'] }]);
  const roster = load(), p = roster.find('Eddie Hayes');
  assert.equal(p.stats.shots, 86);
  assert.equal(p.controls.meterSpeed, 70);
  assert.deepEqual(p.omit, []);
  assert.equal(p.equipment.ball, 'tp5x');
  p.equipment.ball = 'prov1';
  p.outfit.shirt.c = '#ffffff';
  p.omit = ['PT','60','7i'];
  assert.ok(roster.persist());
  const next = load(), restored = next.add('Eddie Hayes');
  assert.equal(next.list.length, 4);
  assert.equal(restored.equipment.ball, 'prov1');
  assert.equal(restored.outfit.shirt.c, '#ffffff');
  assert.deepEqual(restored.omit, ['7i']);
  assert.equal(restored.preset, 'eddie');
});

test('a full shot with the default TP5x carries the requested yardage and leaves Matt unchanged', () => {
  const roster = localPlayers()(), p = roster.find('Eddie Hayes');
  const expected = { D: 230, '3W': 225, '7W': 215, '5H': 200, '6i': 180, '7i': 165,
    '8i': 145, '9i': 135, PW: 120, 52: 100, 56: 85, 60: 75 };
  const gear = Players.tuning(p.equipment, p);
  assert.deepEqual(Phys.EDDIE_CARRY, expected);
  for (const [id, yards] of Object.entries(expected)) {
    const actual = Phys.simulate(Phys.launch(id, { gear })).carry;
    assert.equal(Phys.carryFor(id, p), yards);
    assert.ok(Math.abs(actual - yards) < .01, `${id} carried ${actual}, expected ${yards}`);
  }
  const matt = Players.tuning(roster.matt.equipment, roster.matt);
  for (const id of ['6i','21H']) {
    const carry = Phys.simulate(Phys.launch(id, { gear: matt })).carry;
    assert.equal(Math.round(carry), id === '6i' ? 150 : 195);
  }
});
