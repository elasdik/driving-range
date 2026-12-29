// Recording scorecards, the score book and the best scores in the course list. PLAYWRIGHT=<module> node tests/scores.test.cjs [url]   ONLY=desktop runs one layout, SHOTS=<folder> keeps pictures
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href, EVIL = '<img src=x onerror=X=1>';

async function run(b, name, opts) {
  const p = await (await b.newContext(opts)).newPage(), errors = [], touch = !!opts.hasTouch, vp = opts.viewport; p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => { errors.push('dialog'); d.dismiss(); });
  const ev = (f, a) => p.evaluate(f, a), S = (f, a) => p.waitForFunction(f, a, { timeout: 60000 }), tap = s => touch ? p.tap(s) : p.click(s), text = s => p.textContent(s), shot = async n => { if (process.env.SHOTS) { await p.waitForTimeout(300); await p.screenshot({ path: path.join(process.env.SHOTS, `${name.replace(/ /g, '-')}-${n}.png`) }); } };
  const open = async () => { await p.goto(url); await p.waitForSelector('body:not(.loading) #play button', { timeout: 120000 }); await ev(() => { GAME.save.asked = true; GAME.save.talk = false; GAME.save.wind = 'calm'; }); };
  /** nothing in the panel sticks out sideways, and every button is big enough and reachable */
  const fits = async what => { const bad = await ev(() => { const d = document.getElementById('panel'), r = d.getBoundingClientRect(), out = []; if (r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1) out.push('panel'); if (d.scrollWidth > d.clientWidth + 1) out.push('scrolls sideways'); for (const e of d.querySelectorAll('button,input[type=text],h2,h3,p,label,table:not(.sc-card),.sc-wrap')) { const q = e.getBoundingClientRect(); if (q.width && (q.left < r.left - 1 || q.right > r.right + 1)) out.push(e.outerHTML.slice(0, 80)); if (e.tagName === 'BUTTON' && q.width && q.height < 43.5) out.push('small ' + e.textContent); } return out; }); assert.deepEqual(bad, [], `${name}: ${what}`); };
  /** a round with every hole scored but the first, `over` strokes over par on the others; then the first is really holed out */
  const finish = async (id, over, quit) => {
    await ev(id => { document.getElementById('panel').close(); GAME.title(); GAME.save.course = id; GAME.save.nine = id === 'pebble'; delete GAME.rounds[id]; }, id); await tap('#play button'); await tap('#panel [data-act=start]'); await S(() => GAME.S.state === 'fly');
    await ev(over => { const r = GAME.round, H = Course.list.find(c => c.id === r.id).holes; r.scores = r.scores.map((v, i) => i ? H[i].par + (i === 1 ? over : 0) : null); r.putts = r.putts.map((v, i) => i ? 2 : null); GAME.proceed(); const q = GAME.S.pin, a = [0, 1, 2, 3, 4, 5, 6, 7].map(k => k * .785).find(a => GAME.site.ground(q.x + Math.cos(a) * .3, q.z + Math.sin(a) * .3).type === 'green'); GAME.S.next = { x: q.x + Math.cos(a) * .3, z: q.z + Math.sin(a) * .3, lie: 'green' }; GAME.S.stroke = 3; GAME.ready(); }, over);
    for (let i = 0; i < 9 && !(await ev(() => GAME.S.over)); i++) { await S(() => GAME.S.state === 'address'); await ev(() => GAME.auto()); await S(() => GAME.S.state === 'result'); if (!(await ev(() => GAME.S.over))) await ev(() => GAME.proceed()); }
    if (quit) { await tap('#btnMenu'); await tap('#panel [data-act=title]'); } else await ev(() => GAME.proceed()); // leaving straight after the last putt still shows the final card
    await p.waitForSelector('#panel [data-act=newround]'); assert.match(await text('#panel h2'), /Round complete/); return ev(() => { const s = GAME.round.scores.reduce((a, b) => a + b), d = s - Course.list.find(c => c.id === GAME.round.id).holes.slice(0, GAME.round.count).reduce((a, h) => a + h.par, 0); return { s, t: `${s}, ${d ? (d > 0 ? '+' : '') + d : 'E'}` }; });
  };
  const saved = () => ev(() => JSON.parse(localStorage.getItem('lojko-scores-v1'))?.cards.map(c => c.who) || []), type = async n => { assert.equal(await p.inputValue('#player'), '', 'the box starts empty'); await p.fill('#player', n); if (touch) await tap('#whoForm button'); else await p.press('#player', 'Enter'); };
  const best = async () => {
    await ev(() => { document.getElementById('panel').close(); GAME.title(); });
    await tap('#play button'); await p.waitForSelector('#courses'); await fits('course picker');
    const scores = {};
    for (const id of await p.locator('#courses option').evaluateAll(options => options.map(o => o.value))) {
      await p.selectOption('#courses', id);
      scores[id] = await ev(() => document.querySelector('#courseInfo .best')?.textContent ?? null);
    }
    return scores;
  };
  const book = async () => { await ev(() => { document.getElementById('panel').close(); GAME.title(); }); await tap('#title [data-open=scores]'); await p.waitForSelector('#book'); };

  /* ---- the title screen: five buttons, all of them on the screen */
  await open(); assert.equal(await p.locator('#title .row [data-open=scores]').count(), 1); await ev(() => { const r = document.querySelector('#title .row'); if (r.children.length < 5) r.children[1].after(Object.assign(document.createElement('button'), { className: 'quiet', textContent: 'Wardrobe' })); });
  const row = await p.$$eval('#title button, #title h1', a => a.map(e => { const q = e.getBoundingClientRect(); return [e.textContent.trim().slice(0, 14), q.left, q.top, q.right, q.bottom, e.tagName === 'H1' ? 44 : q.height]; })); for (const [t, l, top, r, bot, h] of row) assert.ok(l >= 0 && top >= 0 && r <= vp.width && bot <= vp.height && h >= 43.5, `${name}: ${t} is on the screen: ${[l, top, r, bot, h].map(Math.round)}`); await shot('1-title');
  await book(); assert.match(await text('#book'), /No rounds yet\. Finish every hole.*on this device, in this browser only/s); await fits('empty book'); await shot('2-empty');

  /* ---- the title on more small phones, with and without a round to carry on: nothing off the top, where it could not be reached */
  if (name === 'small phone') {
    await ev(() => document.getElementById('panel').close()); for (const [width, height] of [[360, 640], [360, 761], [375, 667], [390, 664], [430, 740], [375, 553], [320, 454]]) for (const going of [false, true]) {
      await p.setViewportSize({ width, height }); await ev(going => { if (going) GAME.rounds.champions = { v: 1, id: 'champions', name: 'Bryan Park Champions', n: 12, count: 18, tee: 'white', scores: [4, ...Array(17).fill(null)], putts: [] }; else delete GAME.rounds.champions; GAME.save.course = 'champions'; GAME.title(); }, going); await p.waitForTimeout(150);
      const off = await p.$$eval('#title button, #title h1', a => a.filter(e => { const q = e.getBoundingClientRect(); return q.left < 0 || q.top < 0 || q.right > innerWidth || q.bottom > innerHeight; }).map(e => `${e.textContent.trim().slice(0, 16)} at ${Math.round(e.getBoundingClientRect().top)}`)); assert.deepEqual(off, [], `title at ${width}x${height}${going ? ' with a round' : ''}`);
    }
    await p.setViewportSize(vp); await ev(() => { delete GAME.rounds.champions; });
  }

  /* ---- Matt's round: nothing is kept until he says so, and a full store loses nothing */
  const mine = await finish('pebble', 11); assert.deepEqual(await saved(), []); assert.equal(await text('#panel [data-score=ask]'), 'Record this scorecard'); await fits('final card'); await shot('3-final');
  await tap('#panel [data-act=title]'); assert.equal((await best()).pebble, null, 'no best before a round is recorded'); await book(); assert.match(await text('.late'), /isn’t recorded: Pebble Beach, /); await fits('unrecorded round'); await shot('4-late'); await tap('.late button'); assert.match(await text('#panel h2'), /Who played this round\?/); assert.equal(await p.locator('.names button').count(), 0);
  await tap('#whoForm button'); assert.match(await text('#whoNote'), /Type a name/); await ev(() => { const s = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); }; window.mend = () => { Storage.prototype.setItem = s; }; }); await type(' matt '); assert.match(await text('#whoNote'), /won’t save it: its storage is full/); await fits('full store'); await ev(() => mend()); assert.deepEqual(await saved(), []);
  await tap('#whoForm button'); await p.waitForSelector('.rounds'); assert.deepEqual(await saved(), ['Matt Lojko']); assert.equal(await p.locator('.late').count(), 0);

  /* ---- a guest, with a name that would like to be a script, scores better; on another course nobody else has played */
  const hers = await finish('pebble', 2, true); assert.ok(hers.s < mine.s); await tap('#panel [data-score=ask]'); assert.deepEqual(await p.$$eval('.names button', a => a.map(b => b.textContent)), ['Matt Lojko']); await fits('who played'); await shot('5-who'); await tap('.names button'); assert.equal(await p.inputValue('#player'), 'Matt Lojko', 'a tap fills the name in'); assert.equal((await saved()).length, 1); await tap('[data-score=back]'); await tap('#panel [data-score=ask]');
  await type(EVIL); await p.waitForSelector('#panel .mine'); assert.equal(await text('#panel .mine'), `Recorded for ${EVIL}`); assert.ok(await p.isDisabled('#panel .mine')); assert.equal(await p.locator('#panel [data-score=ask]').count(), 0, 'only once'); assert.match(await text('#panel'), /Recorded\. It’s under Scores/); await fits('recorded'); await shot('6-recorded');
  const away = await finish('gillespie', 7); await tap('#panel [data-score=ask]'); await tap(`.names button:nth-child(2)`); await tap('#whoForm button'); await p.waitForSelector('#panel .mine'); assert.deepEqual(await saved(), [EVIL, EVIL, 'Matt Lojko']);

  /* ---- the course list and the book, after a reload too */
  for (const again of [false, true]) {
    if (again) await open(); const B = await best(); assert.equal(B.pebble, `Matt’s best ${mine.t}, nine holes`, 'his own, though the guest’s is better'); assert.equal(B.gillespie, `Best ${away.t}, by ${EVIL}`); assert.ok(Object.entries(B).every(([k, v]) => ['pebble', 'gillespie'].includes(k) || v === null), 'nothing on the others'); if (again) await shot('7-picker');
    await book(); assert.deepEqual(await p.$$eval('.names button', a => a.map(b => [b.textContent, b.ariaPressed])), [['Matt Lojko', 'true'], [EVIL, 'false']]); assert.equal(await p.locator('.rounds [data-score=card]').count(), 1); assert.match(await text('.rounds button'), new RegExp(`Pebble Beach${mine.t.replace('+', '\\+')}[A-Z][a-z]+ \\d+, \\d{4}\\. White tees, nine holes, \\d+ putts`)); await fits('book');
  }
  await tap('.rounds [data-score=card]'); await p.waitForSelector('.rounds .sc-card'); assert.match(await text('.rounds .sc-score'), new RegExp(`${mine.s}$`)); await fits('Matt’s card'); await shot('8-book');
  await tap('.names button:nth-child(2)'); assert.deepEqual(await p.$$eval('.rounds b', a => a.map(b => b.textContent)), ['Gillespie', 'Pebble Beach'], 'newest first'); assert.equal(await p.locator('#book table:not(.sc-card) td:first-child').count(), 2); await tap('.rounds [data-score=card]'); await p.waitForSelector('.rounds .sc-long'); assert.equal(await p.locator('.rounds .sc-card').count(), 2, 'two nines'); await fits('18-hole card'); await p.locator('.rounds [data-score=remove]').scrollIntoViewIfNeeded(); await shot('9-guest');
  await tap('.rounds [data-score=remove]'); assert.match(await text('.rounds [data-score=remove]'), /again/); assert.equal((await saved()).length, 3, 'one press removes nothing'); await tap('.rounds [data-score=card]'); await tap('.rounds [data-score=card]'); await p.waitForSelector('.rounds [data-score=remove]'); assert.match(await text('.rounds [data-score=remove]'), /^Remove this round$/, 'pressing elsewhere calls it off');
  await tap('.rounds [data-score=remove]'); await tap('.rounds [data-score=remove]'); await S(() => document.querySelectorAll('.rounds>div').length === 1); assert.deepEqual(await saved(), [EVIL, 'Matt Lojko']); assert.match(await text('.late'), /Gillespie/, 'the last round played can be recorded again'); assert.equal((await best()).gillespie, null);

  /* ---- an unfinished round has no button, and says why */
  if (!touch) {
    await ev(() => { document.getElementById('panel').close(); GAME.title(); GAME.save.course = 'pebble'; GAME.save.nine = true; delete GAME.rounds.pebble; }); await tap('#play button'); await tap('#panel [data-act=start]'); await S(() => GAME.S.state === 'fly'); await ev(() => { GAME.round.n = 9; GAME.round.scores = [4, 5, 4, null, 3, 5, 3, 4, null]; return GAME.loadHole(); }); await ev(() => { GAME.proceed(); GAME.round.scores[8] = 4; GAME.S.over = true; GAME.S.state = 'result'; GAME.proceed(); });
    await tap('#panel [data-act=endround]'); assert.match(await text('#panel'), /8 of 9 holes.*Only a finished round can be recorded, with a score on every hole/s); assert.equal(await p.locator('#panel [data-score]').count(), 0); assert.equal((await saved()).length, 2);
    await ev(() => localStorage.setItem('lojko-scores-v1', '{"cards":[{"id":')); await open(); await book(); assert.match(await text('#book'), /damaged and can’t be shown.*No rounds yet/s);
  }
  assert.equal(await ev(() => window.X), undefined); assert.equal(await p.locator('#panel img').count(), 0); assert.deepEqual(errors, []); console.log(name, 'ok', mine.t, '/', hers.t, '/', away.t);
}
(async () => {
  const phone = (width, height) => ({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), jobs = [['desktop', { viewport: { width: 1280, height: 720 } }], ['phone upright', phone(390, 844)], ['phone sideways', phone(568, 320)], ['small phone', phone(320, 568)]].filter(j => !process.env.ONLY || j[0] === process.env.ONLY);
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }); try { for (const j of jobs) await run(b, ...j); console.log('Scorecard checks passed'); } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
