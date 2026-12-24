// Exercise NC course selection, the turn at Keith Hills and real shots. Optional URL.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const rounds = [
  ['blowing rock', 'blowingrock', 'gold', 15, 3],
  ['old home place walburg', 'oldehomeplace', 'gray', 17, 4],
  ['country hills brown summit', 'countryhills', 'white', 18, 5],
  ['tanglewood champions', 'tanglewood', 'gold', 14, 5],
  ['tanglewood reynolds', 'reynolds', 'blue', 17, 3],
  ['raleigh country club', 'raleigh', 'burgundy', 6, 3],
  ['astor creek', 'astorcreek', 'black', 18, 4, 'The Waldorf'],
  ['keith hills', 'keithorange', 'orange', 10, 4, 'Black 1'],
  ['keith hills', 'keithblack', 'white', 10, 4, 'White 1'],
  ['keith hills', 'keithwhite', 'black', 10, 4, 'Orange 1'],
];

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    const p = await browser.newPage({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => localStorage.setItem('lojko-range-v1', JSON.stringify({
      v: 2, asked: true, talk: false, wind: 'calm', season: 'summer', seasonPick: true
    })));
    await p.goto(process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    const state = s => p.waitForFunction(s => GAME.S.state === s, s, { timeout: 60000 });
    const capture = async name => {
      if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, name + '.jpg'), quality: 91 });
    };
    await p.waitForSelector('body:not(.loading) #play button', { timeout: 120000 });
    for (const [query, id, tee, hole, par, name] of rounds) {
      await p.tap('#play button');
      if (id === 'tanglewood') {
        await p.fill('#courseSearch', 'Tanglewood');
        assert.deepEqual(await p.locator('#courses option').allTextContents(), ['Tanglewood Championship', 'Tanglewood Reynolds']);
      }
      await p.fill('#courseSearch', query);
      const isKeith = id.startsWith('keith');
      assert.equal(await p.locator('#courses option').count(), isKeith ? 3 : 1, query);
      if (isKeith) await p.selectOption('#courses', id);
      assert.equal(await p.inputValue('#courses'), id);
      assert.match(await p.textContent('#courseInfo'), /18 holes/);
      await p.selectOption('#s_nine', 'true');
      assert.match(await p.textContent('#courseLength'), /9 holes/);
      await p.selectOption('#s_nine', 'false');
      await p.tap('#courseTees [value="' + tee + '"]');
      assert.ok(await p.evaluate(() => document.querySelector('#panel').scrollWidth <= innerWidth), id + ' setup fits');
      await capture(id + '-setup');
      await p.tap('[data-act=start]');
      await state('fly');
      await p.tap('#intro');
      await state('address');
      assert.deepEqual(await p.evaluate(() => [GAME.round.id, GAME.round.tee, GAME.S.hole.n]), [id, tee, 1]);
      await p.tap('#btnHole');
      assert.equal(await p.locator('#holes button').count(), 18);
      const button = '#holes [data-hole="' + hole + '"]';
      if (name) assert.ok((await p.textContent(button)).includes(name));
      await p.tap(button);
      await state('fly');
      if (name) assert.ok((await p.textContent('#introText')).includes(name));
      await p.tap('#intro');
      await state('address');
      assert.deepEqual(await p.evaluate(() => [GAME.S.hole.n, GAME.S.hole.par, GAME.W.site.hole.n]), [hole, par, hole]);
      await capture(id + '-tee');
      await p.evaluate(() => GAME.auto());
      await state('flight');
      await p.evaluate(() => { GAME.S.skip = true; });
      await state('result');
      assert.deepEqual(errors, []);
      console.log(id, 'mobile search, tees, jump to', hole, 'and shot passed');
      await p.evaluate(() => GAME.title());
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
