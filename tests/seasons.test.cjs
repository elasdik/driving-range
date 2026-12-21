// PLAYWRIGHT=<module> node tests/seasons.test.cjs [url]. Set SHOTS to save screenshots.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), path = require('node:path');
const assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11'] });
  try {
    const p = await b.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const errors = [], requests = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    p.on('request', r => requests.push(r.url()));
    const tap = s => p.locator(s).tap(), select = (s, v) => p.selectOption('#s_' + s, v);
    const ready = () => p.waitForSelector('body:not(.loading) #play button', { timeout: 45000 });
    const check = async name => {
      if (process.env.SHOTS) {
        await p.waitForTimeout(350);
        await p.screenshot({ path: path.join(process.env.SHOTS, name + '.jpg'), quality: 89 });
      }
      const overflow = await p.evaluate(() => {
        const panel = document.querySelector('#panel');
        return panel.open ? panel.scrollWidth - panel.clientWidth : document.body.scrollWidth - innerWidth;
      });
      assert.ok(overflow < 2, name + ' overflowed by ' + overflow);
    };
    const season = async k => {
      await select('season', k);
      await p.waitForFunction(k => GAME.W.season.key === k, k);
      for (const id of ['leaves', 'litter']) assert.equal(await p.isVisible('#s_' + id), k === 'fall');
    };
    const foliage = async (trees, ground) => {
      await p.waitForFunction(([a, b]) => GAME.W.uni.leafK.value === a && GAME.W.uni.litA.value.w === b, [trees, ground], { timeout: 5000 });
      const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('lojko-range-v1')));
      assert.deepEqual([saved.leaves, saved.litter, saved.season], [trees, ground, 'fall']);
      for (const [id, value] of [['leaves', trees], ['litter', ground]]) {
        assert.equal(await p.textContent('#s_' + id + '_value'), Math.round(value * 100) + '%');
      }
    };
    const start = Date.now();
    await p.goto(process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await ready(); console.log('Phone layout ready in', Date.now() - start, 'ms');
    assert.ok(!requests.some(url => /data\/(course-|season-)/.test(url)), 'courses and seasons load on demand');
    await check('mobile-title');
    await tap('#title [data-open=players]'); await tap('[data-profile="0"]'); await tap('[data-act=profileGear]');
    for (const [i, name] of ['Titleist stand bag', 'Titleist headcovers', 'Titleist AP2', 'Scotty Cameron Newport'].entries()) {
      await p.locator('.gear button').nth(i).tap();
      assert.equal(await p.textContent('.gear figcaption b'), name);
      assert.equal(await p.locator('.gear [aria-pressed=true]').count(), 1);
      await check('mobile-gear' + i);
    }
    await tap('#panel [data-act=profileBack]'); await tap('#panel [data-act=close]');
    await tap('#play button');
    await p.selectOption('#courses', 'meadowlands');
    await p.waitForSelector('.tees [value=black]');
    await check('mobile-setup');
    await season('fall');
    await p.press('#s_leaves', 'Home'); await foliage(0, .4);
    await p.press('#s_litter', 'End'); await foliage(0, 1);
    await check('mobile-sliders');
    await tap('#panel [data-act=start]');
    await tap('#panel [data-assist=easy]');
    await p.waitForFunction(() => GAME.S.state === 'fly');
    await tap('#intro');
    await p.waitForFunction(() => GAME.S.state === 'address');
    await check('mobile-tee');
    await tap('#btnMenu'); await tap('#panel [data-open=settings]');
    await p.press('#s_leaves', 'End'); await foliage(1, 1);
    await p.press('#s_litter', 'Home'); await foliage(1, 0);
    await season('winter'); await season('summer');
    await select('season', 'spring'); await select('season', 'winter'); await season('fall');
    await p.waitForTimeout(500); await foliage(1, 0);
    await season('spring'); await season('fall');
    await p.press('#s_litter', 'ArrowRight'); await foliage(1, .01);
    await p.reload(); await ready();
    await tap('#title [data-open=settings]');
    assert.equal(await p.inputValue('#s_season'), 'fall'); await foliage(1, .01);
    await check('mobile-restored');
    assert.deepEqual(errors, []);
    console.log('Equipment, seasons, separate sliders and saved settings passed');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
