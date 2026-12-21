// node --test tests/multiplayer.test.js
const test = require('node:test'), assert = require('node:assert/strict');
const M = require('../js/multiplayer.js'), Scores = require('../js/scores.js');
const round = (count, order) => M.create({ id: 'test', count: 9, tee: 'white', n: 1 },
  ['Lee', 'Terry', 'Pat', 'Chris'].slice(0, count), order);
const state = (i, n) => ({
  stroke: n, putts: Math.max(0, n - 2), next: { x: i * 10, z: -n * 20, lie: n >= 2 ? 'green' : 'rough' },
  wind: { x: 1, y: 0, z: -1 }
});

for (const size of [2, 3, 4]) for (const order of ['shot', 'hole']) {
  test(`${size} players, after each ${order}, through a full nine with reloads`, () => {
    let r = round(size, order);
    for (let hole = 1; hole <= r.count; hole++) {
      assert.equal(r.n, hole);
      // Each player needs a different number of shots. Construct the turn list independently.
      const turns = [];
      for (let i = 0; i < size; i++) for (let n = 1; n <= i + 2; n++) turns.push({ i, n });
      if (order === 'shot') turns.sort((a, b) => a.n - b.n);
      for (const { i, n } of turns) {
        const progress = r.progress[hole];
        assert.equal(progress?.turn ?? 0, i);
        assert.equal(progress?.balls[i]?.stroke ?? 0, n - 1);
        if (n > 1) assert.deepEqual(progress.balls[i].next, state(i, n - 1).next);
        M.settle(r, hole, i, state(i, n), n === i + 2 ? n : null);
        r = JSON.parse(JSON.stringify(r));
      }
      assert.ok(M.complete(r, hole));
      assert.equal(r.progress[hole], undefined);
    }
    for (const [i, p] of r.players.entries()) {
      assert.deepEqual(p.scores, Array(9).fill(i + 2));
      assert.deepEqual(p.putts, Array(9).fill(i));
    }
    assert.equal(M.nextHole(r), null);
    assert.deepEqual(M.winners(r), ['Lee']);
  });
}

test('a stroke plus a penalty switches just once and saves the correct drop', () => {
  const r = round(3, 'shot'), ball = state(0, 2);
  M.settle(r, 1, 0, ball, null);
  ball.next.x = 400;
  assert.equal(r.progress[1].turn, 1);
  assert.equal(r.progress[1].balls[0].stroke, 2);
  assert.equal(r.progress[1].balls[0].next.x, 0);
  assert.equal(r.progress[1].balls[1], undefined);
});

test('a picked-up ball stays out of rotation, restarting affects only that hole', () => {
  const r = round(2, 'shot');
  M.settle(r, 1, 0, state(0, 1), null);
  r.n = 9;
  M.settle(r, 9, 0, state(0, 12), 12);
  M.settle(r, 9, 1, state(1, 1), null);
  assert.equal(r.progress[9].turn, 1);
  M.settle(r, 9, 1, state(1, 2), 2);
  assert.equal(r.n, 1);
  M.restart(r, 9);
  assert.equal(r.n, 9);
  assert.deepEqual(r.players.map(p => p.scores[8]), [null, null]);
  assert.equal(r.progress[1].turn, 1);
  assert.deepEqual(r.progress[1].balls[0].next, state(0, 1).next);
});

test('ties and individual recording leave the last solo card available', () => {
  const r = round(3, 'hole'), store = new Map();
  const book = Scores.book(() => ({ getItem: k => store.get(k), setItem: (k, v) => store.set(k, v) }));
  const info = { name: 'Test course', holes: Array.from({ length: 9 }, (_, i) => ({ n: i + 1, par: 4, yards: { white: 400 } })) };
  r.players.forEach((p, i) => p.scores.fill(i === 1 ? 5 : 4));
  assert.deepEqual(M.winners(r), ['Lee', 'Pat']);
  const card = i => Scores.card(info, { ...r, ...r.players[i], at: i + 1 });
  book.finish(card(0));
  book.record('Terry', card(1)); book.record('Pat', card(2)); book.record('Pat', card(2));
  assert.equal(book.read().cards.length, 2);
  assert.equal(book.read().last.id, card(0).id);
});
