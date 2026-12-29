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

test('David has a distinct model, glasses and his own Big Bertha set', () => {
  const roster = localPlayers()(), p = roster.byPreset('david');
  assert.equal(p, roster.find('David Lojko'));
  assert.deepEqual(p.appearance, { body: 'male', build: 'regular', face: 'david',
    eyewear: 'frames', hair: 'crew', color: 'black' });
  assert.equal(p.outfit.hat.k, 'none');
  assert.equal(p.outfit.shirt.c, '#98bbe3');
  assert.equal(Players.recovery(p), '56');
  assert.equal(p.controls.reach, 1);
  assert.deepEqual(p.equipment, { clubs:'bigBertha', bag:'tour', covers:'match', ball:'prov1' });
  assert.equal(Players.clubSets[p.equipment.clubs].driver, 'MAVRIK');
  assert.equal(Players.clubSets[p.equipment.clubs].putter, 'PING mallet');
  assert.notEqual(p.equipment, roster.matt.equipment);
  assert.equal(Players.appearance({body:'female',face:'david'}).face, 'classic');
  assert.equal(roster.byPreset('guest'), undefined);
  assert.equal(roster.byPreset('matt'), roster.matt);
  assert.equal(roster.byPreset('eddie'), roster.find('Eddie Hayes'));
});

test('a saved David gets all 11 clubs once and keeps his existing records and later edits', () => {
  const load = localPlayers([{ name:'david lojko', preset:'david', appearance:{ face:'david', eyewear:'frames' },
    outfit:Players.davidOutfit(), stats:{ shots:42, clubs:{ D:{ n:1, carry:230 } } }, controls:{ units:'m', reach:1.1 },
    equipment:{ clubs:'titleist', ball:'chrome', bag:'pine', covers:'penguin' }, practice:{ best:65 }, omit:['5i'] }]);
  const roster = load(), p = roster.byPreset('david');
  assert.equal(p.name, 'David Lojko');
  assert.equal(p.appearance.face, 'david');
  assert.deepEqual(p.equipment,{ clubs:'bigBertha', ball:'chrome', bag:'pine', covers:'penguin' });
  assert.equal(p.controls.reach, 1);
  assert.deepEqual(p.omit, []);
  p.equipment.clubs = 'callaway';
  p.controls.reach = .9;
  p.omit = ['5i','56','PT'];
  p.appearance.eyewear = 'none';
  p.outfit.shirt.c = '#123456';
  assert.ok(roster.persist());
  const next = load(), restored = next.add('DAVID LOJKO');
  assert.equal(next.list.length, 4);
  assert.equal(restored, next.byPreset('david'));
  assert.equal(restored.stats.shots, 42);
  assert.deepEqual(restored.stats.clubs.D,{ n:1, carry:230 });
  assert.equal(restored.controls.units, 'm');
  assert.equal(restored.controls.reach, .9);
  assert.equal(restored.equipment.clubs, 'callaway');
  assert.equal(restored.equipment.ball, 'chrome');
  assert.equal(restored.practice.best, 65);
  assert.deepEqual(restored.omit, ['5i']);
  assert.equal(restored.appearance.eyewear, 'none');
  assert.equal(restored.outfit.shirt.c, '#123456');
});

test("David's normal full swings carry his yardages before roll, independently of the other golfers", () => {
  const roster = localPlayers()(), p = roster.byPreset('david');
  const gear = Players.tuning(p.equipment,p);
  const want = { D:240, '21H':200, '4i':190, '5i':180, '6i':170, '7i':160, '8i':150, '9i':140, PW:120, 56:70 };
  assert.deepEqual(Phys.DAVID_CARRY,want);
  assert.deepEqual(Object.keys(Phys.DAVID_DELIVERY),Object.keys(want));
  for (const [id,yards] of Object.entries(want)) {
    assert.equal(Phys.carryFor(id,p),yards);
    const hit = Phys.simulate(Phys.launch(id,{ gear, pace:p.controls.reach }));
    assert.ok(Math.abs(hit.carry-yards)<.01, id+' carried '+hit.carry);
    assert.ok(hit.total>hit.carry);
    const power = Phys.powerFor(id,yards*.8,{ gear });
    assert.ok(power>0 && power<1);
    assert.ok(Math.abs(Phys.simulate(Phys.launch(id,{gear,power})).total-yards*.8)<.2);
  }
  assert.equal(Phys.carryFor('5W',p),undefined);
  assert.equal(Phys.carryFor('56',roster.byPreset('eddie')),85);
  assert.equal(Phys.carryFor('7i',roster.byPreset('john')),140);
  assert.equal(Phys.carryFor('D',roster.matt),230);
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
