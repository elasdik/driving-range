// Run with Playwright and Chrome. The optional URL can point at GitHub Pages.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      const key = 'lojko-range-v1';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ v: 3, asked: true, talk: false, quality: 'low' }));
    });
    await page.goto(url);
    const ready = () => page.waitForSelector('body:not(.loading) #reloadGame', { timeout: 60000 });
    await ready();
    for (const [width, height] of [[1280,720],[844,340],[568,320],[320,513],[390,844]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250);
      const fitsLongName = await page.evaluate(() => {
        const name = 'Maxwell & Jo <b> Johnson';
        Boot.namePlayer(name);
        const title = document.querySelector('#title h1');
        const valid = title.scrollWidth <= title.clientWidth + 1 && !title.querySelector('b') &&
          title.querySelector('[data-owner]').textContent === name + '’s' && document.title === name + '’s Driving Range';
        Boot.namePlayer('Matt Lojko');
        return valid;
      });
      assert.ok(fitsLongName, 'custom player title fits at ' + width + ' x ' + height);
      const fit = await page.evaluate(() => {
        const b = document.querySelector('#reloadGame'), r = b.getBoundingClientRect();
        const menu = document.querySelectorAll('#title h1, #title .inner button');
        return r.width >= 44 && r.height >= 44 && r.top >= 0 && r.top < 40 && r.right <= innerWidth &&
          r.right >= innerWidth - 40 && b.contains(document.elementFromPoint(r.right - 10, r.top + 15)) &&
          [...menu].every(item => {
            const m = item.getBoundingClientRect();
            return m.top >= r.bottom || m.right <= r.left;
          });
      });
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'reload-' + width + '.jpg'), quality: 91 });
      assert.ok(fit, 'top right reload overlaps the menu at ' + width + ' x ' + height);
    }
    const reload = async selector => {
      const old = page.url();
      await Promise.all([
        page.waitForURL(u => u.href !== old && u.searchParams.has('u'), { timeout: 30000 }),
        page.tap(selector)
      ]);
      await ready();
      assert.equal(await page.evaluate(() => GAME.save.mouseSensitivity), 135);
    };
    await page.tap('#title [data-open=settings]');
    await page.fill('#s_mouseSensitivity', '135');
    await page.tap('#panel [data-act=close]');
    await reload('#reloadGame');
    await page.tap('#title [data-open=settings]');
    await reload('#panel [data-act=reload]');
    await page.tap('[data-open=practice]');
    await page.tap('[data-mode=practice]');
    await page.waitForFunction(() => GAME.S.state === 'address');
    assert.equal(await page.isVisible('#reloadGame'), false);
    await page.tap('#btnMenu');
    await reload('#panel [data-act=reload]');
    assert.deepEqual(errors, []);
    console.log('Reload placement, three refresh actions and saved controls passed');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
