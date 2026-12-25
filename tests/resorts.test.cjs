// Mobile course picker, tournament and combo tees, shots and putts. Optional URL.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const rounds = [
  ['Banff Stanley', 'banff', 'black', 4, 3, 'Devil’s Cauldron'],
  ['Tunnel Mountain', 'tunnel', 'goldred', 9, 4, 'Castle'],
  ['Pinehurst 1', 'pinehurst1', 'white', 14, 4],
  ['Pinehurst #2', 'pinehurst2', 'white', 8, 5],
  ['Pinehurst3', 'pinehurst3', 'green', 5, 4],
  ['The Cradle', 'cradle', 'white', 5, 3],
  ['Thistle Dhu', 'thistle', 'white', 18, 2],
  ['Pinehurst No. 4', 'pinehurst4', 'orange', 16, 4],
  ['Pinehurst 5', 'pinehurst5', 'blue', 13, 5],
  ['Pinehurst No6', 'pinehurst6', 'fazio', 17, 4],
  ['Pinehurst 7', 'pinehurst7', 'jones', 9, 3],
  ['Pinehurst 8', 'pinehurst8', 'red', 14, 4],
  ['Pinehurst 9', 'pinehurst9', 'goldenbear', 4, 5],
  ['Pinehurst 10', 'pinehurst10', 'bluewhite', 18, 4],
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
      if (id === 'banff') {
        await p.fill('#courseSearch', 'Pinehurst');
        const ids = await p.locator('#courses option').evaluateAll(a => a.map(o => o.value));
        assert.equal(ids.length, 12);
        assert.deepEqual(ids.filter(i => i.startsWith('pinehurst')), Array.from({ length: 10 }, (_, i) => 'pinehurst' + (i + 1)));
        await p.fill('#courseSearch', 'Fairmont Banff Springs');
        assert.equal(await p.locator('#courses option').count(), 2);
      }
      await p.fill('#courseSearch', query);
      assert.equal(await p.locator('#courses option').count(), 1, query);
      assert.equal(await p.inputValue('#courses'), id);
      const size = id === 'tunnel' || id === 'cradle' ? 9 : 18;
      assert.match(await p.textContent('#courseInfo'), new RegExp(size + ' holes'));
      if (size === 18) {
        await p.selectOption('#s_nine', 'true');
        assert.match(await p.textContent('#courseLength'), /9 holes/);
        await p.selectOption('#s_nine', 'false');
      } else assert.ok(await p.isHidden('#roundLength'));
      if (id === 'pinehurst2') {
        await p.tap('#courseTees [value="usopen"]');
        assert.match(await p.textContent('#courseLength'), /Par 70/);
      }
      await p.tap('#courseTees [value="' + tee + '"]');
      if (id === 'pinehurst2') assert.match(await p.textContent('#courseLength'), /Par 72/);
      if (id === 'banff') await capture('banff-picker');
      assert.ok(await p.evaluate(() => document.querySelector('#panel').scrollWidth <= innerWidth), id + ' setup fits');
      await capture(id + '-setup');
      await p.tap('[data-act=start]');
      await state('fly');
      await p.tap('#intro');
      await state('address');
      assert.deepEqual(await p.evaluate(() => [GAME.round.id, GAME.round.tee, GAME.S.hole.n]), [id, tee, 1]);
      await p.tap('#btnHole');
      assert.equal(await p.locator('#holes button').count(), size);
      const button = '#holes [data-hole="' + hole + '"]';
      if (name) assert.ok((await p.textContent(button)).includes(name));
      await p.tap(button);
      await state('fly');
      if (name) assert.ok((await p.textContent('#introText')).includes(name));
      await p.tap('#intro');
      await state('address');
      assert.deepEqual(await p.evaluate(() => [GAME.S.hole.n, GAME.S.hole.par, GAME.W.site.hole.n]), [hole, par, hole]);
      if (id === 'thistle') {
        assert.deepEqual(await p.evaluate(() => [GAME.S.club.id, GAME.S.lie]), ['PT', 'green']);
        await p.tap('#clubNow');
        assert.equal(await p.locator('#clubs button').count(), 1);
        await p.tap('#clubs button');
      }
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
