// Playwright + Chrome. Inspect real patches of rough, sand and green on a loaded hole.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = process.argv[2] || require('node:url').pathToFileURL(path.join(__dirname, '../index.html')).href;

async function check(browser, mobile) {
  const viewport = mobile ? { width: 320, height: 513 } : { width: 1280, height: 720 };
  const page = await browser.newPage({ viewport, hasTouch: mobile, isMobile: mobile });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const click = sel => mobile ? page.tap(sel) : page.click(sel);
  const photo = async name => {
    if (!process.env.SHOTS) return;
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(process.env.SHOTS, `lie-${mobile ? 'phone' : 'desktop'}-${name}.jpg`), quality: 93 });
  };
  async function place(lie, buried = 0) {
    await page.evaluate(([lie, buried]) => {
      const { S, site } = GAME;
      for (let r = lie === 'green' ? 3 : 12; r < 65; r++) {
        for (let a = 0; a < Math.PI * 2; a += .07) {
          const x = S.pin.x + Math.sin(a) * r, z = S.pin.z + Math.cos(a) * r;
          if (site.ground(x, z).type !== lie || site.ground(x, z).ny < .97) continue;
          if (lie === 'rough' && Math.abs(Phys.stance(site, { x, z }, a * 180 / Math.PI, lie).grass.grain) < .65) continue;
          S.stroke = 1; S.next = { x, z, lie, buried }; GAME.ready(); return;
        }
      }
      throw Error('No ' + lie + ' on this hole');
    }, [lie, buried]);
    assert.equal(await page.getAttribute('#lieBox', 'data-lie'), lie);
  }
  async function distance() {
    const [actual, adjusted, expected, slope] = await page.evaluate(() => {
      const { S, save } = GAME, putt = S.club.id === 'PT';
      const d = Math.hypot(S.at.x - S.pin.x, S.at.z - S.pin.z);
      const format = m => {
        if (d >= 25 && !putt) return save.units === 'm' ? Math.round(m) + ' m' : Math.round(m / Phys.YD) + ' yd';
        if (save.units === 'm') return m.toFixed(m < 10 ? 1 : 0) + ' m';
        const inches = Math.round(m / .0254);
        return m < 3.05 ? `${inches / 12 | 0}' ${inches % 12}"` : Math.round(m / .3048) + ' ft';
      };
      return [document.querySelector('#score .hot b').textContent, document.querySelector('#slopeDistance b').textContent,
        format(d), format(Phys.playsLike(d, S.pin.h - S.at.y, putt))];
    });
    assert.equal(actual, expected);
    assert.equal(adjusted, slope);
  }
  try {
    await page.goto(url);
    await page.waitForSelector('body:not(.loading) #play button', { timeout: 90000 });
    await page.evaluate(() => Object.assign(GAME.save, { asked: true, talk: false, wind: 'calm', season: 'summer' }));
    await click('#play button'); await page.selectOption('#courses', 'augusta'); await click('[data-act=start]');
    await click('#introSkip'); await page.waitForFunction(() => GAME.S.state === 'address');
    assert.equal(await page.textContent('#slopeDistance span'), 'Plays like with slope');
    assert.equal(await page.textContent('.lieTitle'), 'Lie of Golf Ball');
    assert.equal(await page.textContent('#lieSurface'), 'On the tee');
    await distance(); await photo('tee');
    await place('rough'); await distance(); await photo('rough');
    const factors = () => page.locator('#lieFactors > span').allTextContents();
    const before = await factors();
    assert.equal(before.length, 4);
    await page.evaluate(() => { GAME.S.aim += 180; GAME.place(true); });
    const after = await factors();
    assert.notEqual(before[0], after[0]);
    assert.deepEqual(before.slice(1), after.slice(1));
    const shot = () => page.evaluate(() => [GAME.S.at.toArray(), GAME.S.aim, GAME.S.club.id, GAME.S.need, GAME.S.stroke]);
    const saved = await shot();
    await click('#lieBox');
    assert.deepEqual(await page.locator('.lieRows > span').allTextContents(), after);
    await photo('details'); await click('#panel [data-act=close]');
    assert.deepEqual(await shot(), saved);
    await place('sand');
    assert.match((await factors())[1], /Clean lie.*Faster/);
    await photo('sand');
    await place('sand', .8); await distance(); await photo('plugged');
    assert.equal(await page.textContent('#lieSurface'), 'Plugged bunker');
    assert.match((await factors())[1], /plugged.*Slower/);
    assert.match(await page.textContent('#lieEffect'), /Ball speed −[0-9]+%/);
    await click('#lieBox'); await photo('sand-details'); await click('#panel [data-act=close]');
    await page.evaluate(() => { GAME.save.units = 'm'; GAME.hud(); });
    await distance();
    await place('green'); await distance(); await photo('green');
    assert.match(await page.textContent('#lieEffect'), /Green speed/);
    assert.deepEqual(await factors(), []);
    await page.evaluate(() => GAME.auto(0));
    await page.waitForFunction(() => GAME.S.state === 'flight');
    assert.equal(await page.isVisible('#lieBox'), false);
    assert.equal(await page.isVisible('#slopeDistance'), false);
    assert.deepEqual(errors, []);
    console.log(mobile ? 'Phone' : 'Desktop', 'lie, grain, bunker, units, putt and shot preservation passed');
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try { await check(browser, false); await check(browser, true); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
