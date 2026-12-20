// node --test tests/scorecard.test.js
const test = require('node:test'), assert = require('node:assert'), S = require('../js/scorecard.js');
const holes = [4, 5, 4, 4, 3, 5, 3, 4, 4].map((par, i) => ({ n: i + 1, par, hcp: i * 2 + 1, yards: { blue: 300 + i, white: 280 + i } })), course = { name: 'Test nine', holes };
const row = (h, cls) => h.match(new RegExp(`<tr class="sc-${cls}">.*?</tr>`, 's'))[0], cells = r => [...r.matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map(m => m[1].replace(/<span class="sc-hide">.*?<\/span>/g, '').replace(/<[^>]+>/g, ''));

test('names', () => {
  const n = [[1, 3, 'Hole in one'], [1, 4, 'Hole in one'], [2, 5, 'Albatross'], [2, 4, 'Eagle'], [3, 4, 'Birdie'], [4, 4, 'Par'], [5, 4, 'Bogey'], [6, 4, 'Double bogey'], [7, 4, 'Triple bogey'], [8, 4, '+4'], [13, 3, '+10']];
  for (const [s, p, t] of n) assert.equal(S.name(s, p), t);
});
test('versus par counts only the holes played', () => {
  assert.equal(S.vs([], holes), 'E'); assert.equal(S.vs([4, 5, null], holes), 'E'); assert.equal(S.vs([5, 6, null, null], holes), '+2'); assert.equal(S.vs([3, 4, null, 4], holes), '-2');
});
test('card rows and totals', () => {
  const h = S.html({ course, scores: [3, 3, 5, 6, 3, null, null, null, null], putts: [1, 1, 2, 3, 2], tee: 'blue', units: 'yd' });
  assert.deepEqual(cells(row(h, 'len')), ['300', '301', '302', '303', '304', '305', '306', '307', '308', '2736']);
  assert.equal(cells(row(h, 'par')).at(-1), '36'); assert.deepEqual(cells(row(h, 'score')), ['3', '3', '5', '6', '3', '', '', '', '', '20']); assert.equal(cells(row(h, 'putts')).at(-1), '9');
  assert.deepEqual([...row(h, 'score').matchAll(/sc-mark sc-(\w*)/g)].map(m => m[1]), ['c1', 'c2', 's1', 's2', '']);
  assert.match(h, /E after 5 holes/); assert.match(row(h, 'score'), /Double bogey/); // spoken, not only drawn
});
test('current hole: first unplayed, or the one given, or none at the end', () => {
  const now = o => h(o).match(/aria-current="true">(\d+)/)?.[1], h = o => S.html({ course, ...o });
  assert.equal(now({}), '1'); assert.equal(now({ scores: [4, 4] }), '3'); assert.equal(now({ scores: [4, 4], hole: 2 }), '2'); assert.equal(now({ scores: Array(9).fill(4) }), undefined);
});
test('other tees and metres; an empty card has no totals', () => {
  const h = S.html({ course, tee: 'white', units: 'm' }); assert.equal(cells(row(h, 'len'))[0], '256'); assert.match(h, /White/); assert.equal(cells(row(h, 'score')).at(-1), ''); assert.match(h, /Not started/);
});
test('18 holes: two nines with Out, In and Total; pars may differ between them', () => {
  const H = [...holes, ...holes.map((h, i) => ({ ...h, n: i + 10, par: i === 0 ? 5 : h.par }))], c = { name: 'Test 18', holes: H, tees: [{ key: 'blue', name: 'Championship' }] }, scores = H.map(h => h.par); scores[10] = 6;
  const h = S.html({ course: c, scores, putts: Array(18).fill(2), tee: 'blue' }), [a, b] = h.split('<div class="sc-wrap">').slice(1);
  assert.equal(cells(row(a, 'score')).at(-1), '36'); assert.deepEqual(cells(row(b, 'score')).slice(-2), ['38', '74']); assert.deepEqual(cells(row(b, 'par')).slice(-2), ['37', '73']); assert.deepEqual(cells(row(b, 'putts')).slice(-2), ['18', '36']);
  assert.match(b, /holes 10 to 18, Championship tees\. \+1 after 18 holes/); assert.equal(S.html({ course: c, scores: scores.slice(0, 11) }).match(/aria-current="true">(\d+)/)[1], '12'); assert.equal(S.vs(scores, H), '+1');
});
