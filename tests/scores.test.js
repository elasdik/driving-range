// node --test tests/scores.test.js
const test = require('node:test'), assert = require('node:assert'), S = require('../js/scores.js'), Card = require('../js/scorecard.js');
const PAR = [4, 5, 4, 4, 3, 5, 3, 4, 4], holes = n => Array.from({ length: n }, (_, i) => ({ n: i + 1, par: PAR[i % 9], hcp: i + 1, yards: { white: 300 + i, blue: 320 + i } }));
const info = (n = 9, id = 'pebble', name = 'Pebble Beach') => ({ id, name: name + ', long name', short: name, tees: [{ key: 'white', name: 'White' }, { key: 'blue', name: 'Championship' }], holes: holes(n) });
/** a finished round of n holes, `over` strokes over par */
let clock = Date.UTC(2026, 11, 1, 12); const round = (over = 0, n = 9, id = 'pebble', tee = 'white') => ({ v: 1, id, tee, at: clock += 864e5, scores: holes(n).map((h, i) => h.par + (i === 0 ? over : 0)), putts: Array(n).fill(2) });
const store = (start = {}) => { const m = new Map(Object.entries(start)); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); } }; }, open = (s = store()) => Object.assign(S.book(() => s), { s });
const play = (b, name, over, n, id, label) => { b.finish(S.card(info(n, id, label), round(over, n, id))); return b.record(name); };

test('names: tidied, cut to 24 letters, and the same player however they are typed', () => {
  assert.equal(S.tidy('  Dave \t  Smith\n'), 'Dave Smith'); assert.equal(S.tidy('x'.repeat(40)).length, 24); assert.equal(S.tidy('a'.repeat(23) + ' bcd'), 'a'.repeat(23)); assert.equal(S.tidy(' \u200b\u0000 '), ''); assert.equal(S.tidy(null), ''); assert.equal([...S.tidy('⛳'.repeat(30))].length, 24);
  for (const n of ['Matt', 'matt', ' MATT ', 'matt lojko', 'Matt  Lojko', 'Ma\u200btt']) assert.equal(S.tidy(n), 'Matt Lojko', n); for (const n of ['Matthew', 'Matt L', 'Matt Jones', 'Lojko']) assert.notEqual(S.tidy(n), 'Matt Lojko', n);
  assert.equal(S.key('DAVE  smith '), S.key('Dave Smith')); assert.equal(S.key('Jose\u0301'), S.key('José'));
  const b = open(); play(b, 'Dave Smith', 3); play(b, 'dave   SMITH', 1); play(b, 'matt', 9); assert.deepEqual(S.players(b.read().cards).map(p => [p.name, p.cards.length]), [['Matt Lojko', 1], ['Dave Smith', 2]], 'Matt first, one Dave, spelled as the first time');
});
test('only a finished round makes a card, and it carries its own par, stroke index and yards', () => {
  const r = round(5, 9, 'pebble', 'blue'), i = info(), c = S.card(i, r); assert.deepEqual(c.holes[1], [2, 5, 2, 321, 5, 2]); assert.deepEqual([c.name, c.tee, c.tees, S.total(c), S.score(c), S.putts(c)], ['Pebble Beach', 'blue', 'Championship', 41, '41, +5', 18]);
  assert.equal(S.card(i, { ...r, scores: r.scores.map((v, k) => k === 4 ? null : v) }), null); assert.equal(S.card(i, { ...r, scores: r.scores.slice(0, 5) }), null);
  i.holes[0].par = 5; i.holes.length = 3; i.short = 'Renamed'; const back = JSON.parse(JSON.stringify(c)), html = Card.html({ ...S.sheet(back), units: 'yd' });
  assert.equal(html, Card.html({ course: { ...info(), name: 'Pebble Beach' }, scores: r.scores, putts: r.putts, tee: 'blue', units: 'yd' }), 'drawn as it was on the day'); assert.match(html, /Championship/); assert.match(html, /\+5 after 9 holes/);
  assert.equal(S.score(S.card(info(), round(0))), '36, E'); assert.equal(S.score(S.card(info(), round(-1))), '35, -1');
});
test('a round is recorded once, and only when somebody does', () => {
  const b = open(); assert.equal(b.record('Matt'), null, 'nothing played yet'); b.finish(S.card(info(), round(4))); assert.equal(b.read().cards.length, 0); assert.equal(b.record('  '), null); assert.equal(b.record('Dave').who, 'Dave'); assert.equal(b.record('Matt').who, 'Dave', 'still Dave’s'); assert.equal(b.read().cards.length, 1);
  b.finish(S.card(info(), round(2))); const later = S.book(() => b.s); assert.equal(S.total(later.read().last), 38, 'an unrecorded round survives a reload'); assert.equal(later.record('matt').who, 'Matt Lojko'); assert.deepEqual(later.read().cards.map(c => c.who), ['Matt Lojko', 'Dave'], 'newest first');
});
test('bests: Matt before anyone, 18 before nine, then strokes, then who was first', () => {
  const b = open(), line = (id, n) => S.bestLine(b.read().cards, id, n); assert.equal(line('pebble'), '');
  play(b, 'Dave', 7, 18, 'bryan', 'Bryan Park Players'); assert.equal(line('bryan'), 'Best 79, +7, by Dave'); assert.equal(line('pebble'), '');
  play(b, 'Matt', 5, 9, 'bryan', 'Bryan Park Players'); assert.equal(line('bryan'), 'Matt’s best 41, +5, nine holes'); play(b, 'Matt', 12, 18, 'bryan', 'Bryan Park Players'); assert.equal(line('bryan'), 'Matt’s best 84, +12'); play(b, 'Matt', 10, 18, 'bryan', 'Bryan Park Players'); play(b, 'Matt', 11, 18, 'bryan', 'Bryan Park Players'); assert.equal(line('bryan'), 'Matt’s best 82, +10'); assert.equal(line('bryan', 9), 'Matt’s best 41, +5, nine holes');
  play(b, 'Zoe', 3); play(b, 'Dave', 3); assert.equal(line('pebble'), 'Best 39, +3, nine holes, by Zoe', 'level: whoever got there first'); play(b, 'Matt', 20); assert.equal(line('pebble'), 'Matt’s best 56, +20, nine holes', 'his own, though Zoe’s is better');
  assert.deepEqual(S.bests(S.players(b.read().cards)[0].cards).map(c => [c.name, c.holes.length, S.total(c)]), [['Bryan Park Players', 18, 82], ['Bryan Park Players', 9, 41], ['Pebble Beach', 9, 56]]);
});
test('any number of courses, known to the game or not', () => { const b = open(); for (let i = 0; i < 30; i++) play(b, 'Matt', i, 18, 'new-' + i, 'Course ' + i); assert.equal(S.bests(b.read().cards).length, 30); assert.equal(S.bestLine(b.read().cards, 'new-29'), 'Matt’s best 101, +29'); });
test('removing: only that round goes, and the last one can be recorded again', () => {
  const b = open(), a = play(b, 'Dave', 1), c = play(b, 'Matt', 2); assert.ok(b.remove(a.id)); assert.deepEqual(b.read().cards.map(x => x.id), [c.id]); assert.ok(b.remove(c.id)); assert.ok(b.remove('nothing')); assert.equal(b.read().cards.length, 0); assert.equal(b.record('Zoe').id, c.id, 'recorded under the wrong name: remove it and record it again');
});
test('damaged data: whole cards are kept, the rest is put aside', () => {
  const good = { ...S.card(info(), round(3)), who: 'Dave' }, bad = [null, 7, 'x', [], {}, { ...good, holes: [] }, { ...good, holes: [[1, 4]] }, { ...good, holes: [[1, 4, 1, 300, '<b>', 2]] }, { ...good, at: 'yesterday' }, { ...good, at: 1e300 }, { ...good, who: ' ' }, { ...good, who: 5 }, { ...good, name: null }], raw = JSON.stringify({ v: 1, cards: [good, ...bad], last: { id: 1 } });
  let b = open(store({ [S.KEY]: raw })), r = b.read(); assert.deepEqual([r.cards.length, r.bad, r.last], [1, true, null]); play(b, 'Matt', 1); r = b.read(); assert.deepEqual([r.cards.length, r.bad], [2, false]); assert.equal(b.s.m.get(S.KEY + '-damaged'), raw);
  for (const raw of ['{"cards":[', '', 'null', '7', '[]', '{}', '{"cards":{}}']) { b = open(store({ [S.KEY]: raw })); assert.deepEqual([b.read().cards.length, b.read().bad], [0, true], raw); assert.ok(play(b, 'Matt', 1)); assert.equal(b.read().cards.length, 1); }
  assert.equal(open().read().bad, false, 'an empty browser is not damaged');
});
test('a full or blocked store says so and loses nothing', () => {
  const s = store(), b = open(s); play(b, 'Dave', 1); const set = s.setItem; s.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; assert.equal(play(b, 'Matt', 2), null); assert.equal(b.remove(b.read().cards[0].id), false); assert.equal(b.read().cards.length, 1); s.setItem = set; assert.equal(b.record('Matt').who, 'Matt Lojko', 'the round was held, so he can try again');
  const off = S.book(() => { throw new DOMException('no', 'SecurityError'); }); off.finish(S.card(info(), round(1))); assert.equal(off.record('Matt'), null); assert.equal(S.total(off.read().last), 37);
  const blind = store({ [S.KEY]: 'x' }); blind.getItem = () => { throw new Error('unreadable'); }; const c = S.book(() => blind); assert.equal(play(c, 'Matt', 1), null); assert.equal(blind.m.get(S.KEY), 'x', 'never written over when it can’t be read');
});
test('two open tabs add to each other’s book', () => { const s = store(), a = S.book(() => s), b = S.book(() => s); play(a, 'Matt', 1); play(b, 'Dave', 2); play(a, 'Matt', 3); assert.equal(a.read().cards.length, 3); });
test('script-like names are shown, never run', () => {
  const b = open(), n = '<img src=x onerror=X=1>'; play(b, n, 1); const line = S.bestLine(b.read().cards, 'pebble'); assert.equal(line, 'Best 37, +1, nine holes, by &lt;img src=x onerror=X=1&gt;'); play(b, '__proto__', 1); assert.equal(S.players(b.read().cards).length, 2);
  const h = Card.html({ ...S.sheet({ ...b.read().cards[0], name: '<b>x', tee: 'a"><i>', tees: '<u>' }), units: 'yd' }); assert.ok(!/<b>|<u>|<i>/.test(h)); assert.match(h, /&lt;b&gt;x/);
});
