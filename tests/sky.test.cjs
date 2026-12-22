// Verify clear and cloudy sky rendering, time changes and solar alignment.
// PLAYWRIGHT=<module> node tests/sky.test.cjs [published URL]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;

async function check(browser, phone) {
  const p = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 720 } });
  try {
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (/shader error|WebGL: INVALID|CONTEXT_LOST/i.test(m.text())) errors.push(m.text().slice(-550)); });
    await p.addInitScript(mobile => localStorage.setItem('lojko-range-v1', JSON.stringify({
      v: 3, quality: mobile ? 'low' : 'high', asked: true, talk: false, season: 'summer', seasonPick: true
    })), phone);
    await p.goto(url);
    await p.waitForSelector('body:not(.loading) #reloadGame', { timeout: 90000 });
    await p.click('#title [data-open=settings]');
    const phases = new Set();
    for (const weather of ['sunny', 'partly', 'cloudy', 'rain']) {
      await p.selectOption('#s_weather', weather);
      for (const time of ['afternoon', 'golden', 'sunset', 'morning']) {
        await p.selectOption('#s_time', time);
        await p.waitForFunction(([time, weather]) => {
          const a = GAME.W.time, b = Weather.look(time, weather);
          return a.sky === b.sky && a.az === b.az && a.forecast === b.forecast;
        }, [time, weather]);
        const result = await p.evaluate(() => {
          const { W, R } = GAME, u = W.skyMat.uniforms;
          const elevation = Math.asin(W.sunDir.y) + u.sunShift.value;
          return {
            error: Math.abs(elevation * 180 / Math.PI - SKIES[W.wanted].sunEl),
            sameLight: u.sun.value.equals(W.sunDir),
            phase: u.lowSky.value.getHex(),
            layer: !!u.cumulus.value?.image?.width,
            lost: R.getContext().isContextLost()
          };
        });
        assert.ok(result.error < .001 && result.sameLight && !result.lost, time + ' ' + weather);
        assert.equal(result.layer, weather === 'sunny');
        if (weather === 'sunny') phases.add(result.phase);
      }
    }
    assert.equal(phases.size, 4);
    await p.selectOption('#s_weather', 'sunny');
    await p.selectOption('#s_time', 'afternoon');
    await p.click('#panel [data-act=close]');
    await p.waitForFunction(() => GAME.W.time.sky === 'clear');
    const last = await p.evaluate(async () => {
      const { W } = GAME, original = W.skyFor;
      // Force an older request for the same low-sun image to finish last.
      let release;
      const delay = new Promise(r => { release = r; });
      W.skyFor = function (...args) {
        W.skyFor = original;
        return delay.then(() => original.apply(this, args));
      };
      const late = W.setSky({ time: 'morning', weather: 'sunny' });
      await W.setSky({ time: 'golden', weather: 'sunny' });
      release();
      await late;
      return W.time.az;
    });
    assert.equal(last, await p.evaluate(() => Weather.look('golden','sunny').az));
    await p.click('#play button');
    await p.selectOption('#courses', 'pebble');
    await p.click('#panel [data-act=start]');
    await p.waitForFunction(() => GAME.S.state === 'fly');
    await p.click('#intro');
    await p.waitForFunction(() => GAME.S.state === 'address');
    const flow = await p.evaluate(() => GAME.W.skyMat.uniforms.flow.value.toArray());
    await p.waitForFunction(f => GAME.W.skyMat.uniforms.flow.value.toArray().some((v, i) => v !== f[i]), flow);
    assert.ok(await p.evaluate(() => {
      const { W, R } = GAME;
      return W.skyMat.uniforms.sun.value.equals(W.sunDir) && !!W.seaMat?.uniforms.sky.value && !R.getContext().isContextLost();
    }));
    assert.deepEqual(errors, []);
    console.log(phone ? 'Phone' : 'Desktop', 'passed 16 skies, last selection, cloud movement and ocean lighting');
  } finally { await p.close(); }
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11'] });
  try { for (const phone of [false, true]) await check(browser, phone); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
