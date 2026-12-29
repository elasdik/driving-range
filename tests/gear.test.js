const { test } = require('node:test');
const assert = require('node:assert/strict');
const Players = require('../js/players.js');
const Scores = require('../js/scores.js');
const Phys = require('../js/physics.js');

const sets = ['mizuno','wilson','ping','cobra'];
const roster = () => {
  let saved = null;
  const storage = { getItem: () => saved, setItem: (_,json) => { saved = json; } };
  return () => Players.roster(() => storage, Scores, {});
};

test('club sets, team bags and independently chosen covers follow their owners', () => {
  const load = roster(), people = load();
  const defaults = people.list.map(p => ({ ...p.equipment }));
  assert.deepEqual(defaults.map(g => g.clubs),['titleist','hayes','bigBertha','titleist']);
  for (const [i,p] of people.list.entries()) {
    const clubs = sets[i];
    assert.equal(Players.clubSets[clubs].preset,undefined);
    p.equipment = { ...p.equipment, clubs, bag:i%2 ? 'packGolf' : 'panthers',
      covers:['match','panthers','packGolf','wolfpack'][i] };
    p.omit = ['8i'];
  }
  assert.ok(people.persist());
  const restored = load();
  for (const [i,p] of restored.list.entries()) {
    assert.deepEqual(p.equipment,people.list[i].equipment);
    assert.equal(p.equipment.ball,defaults[i].ball);
    assert.deepEqual(p.omit,['8i']);
  }
  assert.deepEqual(restored.add('Guest').equipment,defaults[0]);
});

test('new sets preserve centered flight with the same ball and have distinct off-center losses', () => {
  for (const p of roster()().list) {
    const strike = (clubs, toe) => Phys.launch('7i', {
      toe, gear:Players.tuning({ ...p.equipment, clubs },p)
    });
    const centered = strike('titleist',0), misses = new Set();
    for (const clubs of sets) {
      assert.deepEqual(strike(clubs,0),centered);
      const speed = strike(clubs,.7).ballSpeed;
      assert.ok(speed > 0 && speed < centered.ballSpeed);
      misses.add(speed);
    }
    assert.equal(misses.size,sets.length);
    assert.ok(strike('ping',.7).ballSpeed > strike('mizuno',.7).ballSpeed);
  }
});
