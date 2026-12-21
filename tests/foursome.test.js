const test = require('node:test'), assert = require('node:assert/strict');
const M = require('../js/multiplayer.js'), Players = require('../js/players.js'), Scores = require('../js/scores.js');
const group = order => M.create({ n: 1, count: 9 }, ['Lee', 'Jo', 'Ari', 'Ali'], order);
const shot = (r, i, distance, stroke = 1, extra = {}) => M.settle(r, r.n, i, {
  stroke, pin: { x: 0, z: 0 }, next: { x: distance, z: 0, lie: 'fairway' }, putts: 0, ...extra
}, distance ? null : stroke);

test('honors carry ties back, then the away player may hit twice', () => {
  const r = group('traditional');
  assert.equal(M.first(r, 1), 0);
  r.players.forEach((p, i) => { p.scores[0] = [5, 3, 4, 5][i]; p.scores[1] = 4; });
  r.n = 3;
  assert.equal(M.first(r, 3), 1);
  for (const [i, dist, next] of [[1, 90, 2], [2, 110, 0], [0, 160, 3], [3, 140, 0], [0, 145, 0], [0, 0, 3]]) {
    shot(r, i, dist);
    assert.equal(r.progress[3].turn, next);
  }
});
test('scramble keeps both alternatives through reload and charges only the chosen stroke', () => {
  let r = group('scramble');
  shot(r, 0, 120, 2, { penalty: true });
  assert.equal(r.progress[1].turn, 1);
  assert.equal(M.choose(r, 1, 0), false);
  shot(r, 1, 140);
  r = JSON.parse(JSON.stringify(r));
  assert.equal(M.choose(r, 1, 1), true);
  assert.equal(M.choose(r, 1, 0), false);
  assert.equal(r.progress[1].turn, 2);
  shot(r, 2, 105, 2, { penalty: true }); shot(r, 3, 160);
  M.choose(r, 1, 0);
  assert.deepEqual(r.progress[1].balls.map(b => [b.next.x, b.stroke]), [[140, 1], [140, 1], [105, 2], [105, 2]]);
  shot(r, 0, 0, 2, { putts: 1 });
  assert.equal(r.progress[1].turn, 2);
  shot(r, 2, 10, 3); shot(r, 3, 2, 3); M.choose(r, 1, 1);
  assert.equal(r.progress[1].turn, 2);
  shot(r, 2, 1, 4); shot(r, 3, 0, 4, { putts: 1 });
  assert.equal(r.n, 2);
  assert.deepEqual(M.cards(r).map(p => [p.scores[0], p.putts[0]]), [[2, 1], [4, 1]]);
  assert.deepEqual(M.winners(r), ['Lee & Jo']);
  M.restart(r, 1);
  assert.ok(r.players.every(p => p.scores[0] == null));
});
test('a capped attempt still lets a teammate finish and the other team play', () => {
  const r = group('scramble');
  shot(r, 0, 0, 12, { pickup: true });
  shot(r, 1, 5, 11);
  assert.equal(r.progress[1].balls[0].stroke, 11);
  shot(r, 2, 0, 1);
  shot(r, 0, 0, 12, { pickup: true });
  shot(r, 1, 0, 12, { pickup: true });
  assert.equal(r.n, 2);
  assert.deepEqual(M.winners(r), ['Ari & Ali']);
  assert.throws(() => M.create({ count: 9 }, ['Jo', 'Lee'], 'scramble'));
});
test('round outfits preserve individual choices and separate similar shirts and jackets', () => {
  const white = { shirt: { c: '#ffffff' }, hat: { k: 'cap' } };
  const red = { shirt: { c: '#cc0000' } };
  const coat = { jacket: { k: 'wind', c: '#cd0000' }, shirt: { c: '#ffffff' } };
  const picks = [];
  picks[3] = null; // explicitly chose Classic
  const looks = Players.outfits([white, red, coat, red], picks);
  assert.equal(new Set(looks.map(Players.top)).size, 4);
  assert.equal(looks[3], null);
  assert.equal(looks[0].hat.k, 'cap');
  assert.equal(looks[2].jacket.k, 'wind');
  assert.equal(looks[2].shirt.c, '#ffffff');
  assert.equal(white.shirt.c, '#ffffff');
  assert.equal(coat.jacket.c, '#cd0000');
  assert.equal(new Set(Players.outfits([white, white, white, white]).map(Players.top)).size, 4);
});
test('profiles stay distinct, keep their clubs and persist independent real-shot stats', () => {
  const data = new Map(), store = () => ({ getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) });
  let R = Players.roster(store, Scores, { outfit: null });
  const p = R.add('Terry'); p.omit.push('D'); p.color = 2;
  assert.equal(R.add(' terry '), p);
  R.hit(p, { club: { id: '7i' }, carryYd: 140 });
  R.hit(p, { club: { id: 'PT' } });
  R = Players.roster(store, Scores, { outfit: null });
  assert.equal(R.find('Terry').stats.shots, 2);
  assert.equal(R.find('Terry').stats.putts, 1);
  assert.equal(R.find('Terry').stats.clubs['7i'].carry, 140);
  assert.equal(R.matt.stats.shots, 0);
  assert.deepEqual(R.find('Terry').omit, ['D']);
  assert.equal(new Set(Players.distinct([2, 2, 3, 2])).size, 4);
  assert.equal(Scores.bestLine([{ course: 'one', team: true }], 'one'), '');
});
