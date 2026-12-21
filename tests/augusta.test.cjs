// Touch controls, both tee sets, named holes and live seasons. Accepts an optional game URL.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    const p = await browser.newPage({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    const shot = async name => {
      if (!process.env.SHOTS) return;
      await p.waitForTimeout(400);
      await p.screenshot({ path: path.join(process.env.SHOTS, 'augusta-' + name + '.jpg'), quality: 89 });
    };
    await p.goto(process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await p.waitForSelector('body:not(.loading) #play button', { timeout: 90000 });
    await p.evaluate(() => { GAME.save.asked = true; GAME.save.talk = false; });
    await p.tap('#play button');
    await p.fill('#courseSearch', 'Augusta');
    assert.equal(await p.inputValue('#courses'), 'augusta');
    assert.match(await p.textContent('#courseInfo'), /Augusta, Georgia.*18 holes.*Par 72/);
    assert.deepEqual(await p.locator('#courseTees b').allTextContents(), ['Masters', 'Members']);
    assert.deepEqual(await p.locator('#courseTees span').allTextContents(), ['7,565 yd', '6,365 yd']);
    await p.selectOption('#s_nine', 'true');
    assert.deepEqual(await p.locator('#courseTees span').allTextContents(), ['3,775 yd', '3,160 yd']);
    await p.selectOption('#s_nine', 'false');
    await p.tap('#courseTees [value=white]');
    await p.selectOption('#s_season', 'spring');
    await p.tap('[data-act=start]');
    async function play(n, name) {
      if (n !== 1) {
        await p.tap('#btnHole');
        assert.equal(await p.locator('#holes button').count(), 18);
        assert.ok(await p.evaluate(() => document.querySelector('#panel').scrollWidth <= innerWidth));
        const button = '#holes [data-hole="' + n + '"]';
        assert.ok((await p.textContent(button)).includes(name));
        if (n === 12) await shot('selector');
        await p.tap(button);
      }
      await p.waitForFunction(n => GAME.S.state === 'fly' && GAME.S.hole.n === n, n);
      assert.ok((await p.textContent('#introText')).includes(name));
      await p.tap('#intro');
      await p.waitForFunction(() => GAME.S.state === 'address');
      assert.equal(await p.evaluate(() => GAME.round.tee), 'white');
      await shot('mobile-' + n);
    }
    await play(1, 'Tea Olive');
    await play(12, 'Golden Bell');
    assert.ok(await p.evaluate(() => GAME.W.azaleaFlowers.visible && GAME.W.azaleaFlowers.count > 0));
    await p.evaluate(() => GAME.setSeason('winter'));
    await p.waitForFunction(() => !GAME.W.azaleaFlowers.visible);
    await p.evaluate(() => GAME.setSeason('spring'));
    await play(13, 'Azalea');
    await play(16, 'Redbud');
    await play(18, 'Holly');
    await p.evaluate(() => GAME.auto());
    await p.waitForFunction(() => GAME.S.state === 'flight');
    await p.evaluate(() => { GAME.S.skip = true; });
    await p.waitForFunction(() => GAME.S.state === 'result');
    assert.deepEqual(errors, []);
    console.log('Augusta mobile search, tees, nine and eighteen, named holes, spring blooms and closing drive passed');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
