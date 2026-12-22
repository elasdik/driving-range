// Exercise the real automatic graphics controller at reproducible frame intervals.
// Browser rAF still draws each frame. Only the game clock sees simulated pacing.
const path = require('node:path'), { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
(async () => {
  const browser = await chromium.launch({channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist']});
  try {
    const p = await browser.newPage({viewport: {width: 960, height: 680}});
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => {
      localStorage.setItem('lojko-range-v1', JSON.stringify({v:2, quality:'ultra', talk:false, asked:true, wind:'calm', season:'summer'}));
      const raf = requestAnimationFrame.bind(window);
      let clock;
      window.pacing = { hz: 30, count: 0 };
      window.requestAnimationFrame = cb => cb.name !== 'loop' ? raf(cb) : raf(now => {
        clock = (clock || now) + 1000/pacing.hz;
        pacing.count++;
        cb(clock);
      });
    });
    await p.goto(process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await p.waitForFunction(() => window.GAME && pacing.count > 5, null, {timeout:90000});
    const sample = () => p.evaluate(() => ({
      dpr: GAME.R.getPixelRatio(), grass: GAME.W.blades.map(b => b.geometry.instanceCount)
    }));
    const run = async (hz, seconds) => {
      const end = await p.evaluate(([hz, n]) => { pacing.hz = hz; return pacing.count + n; }, [hz, hz*seconds]);
      await p.waitForFunction(n => pacing.count >= n, end, {timeout:90000});
      return sample();
    };
    const start = await sample();
    assert.ok(start.dpr > 1 && start.grass.length);
    assert.deepEqual(await run(30, 9), start, 'a 30 Hz cap must not blur the picture');
    const busy = await run(36, 19);
    assert.ok(busy.dpr < start.dpr && busy.grass[0] < start.grass[0]);
    const clear = await run(60, 38);
    assert.ok(clear.dpr > busy.dpr);
    assert.deepEqual(clear.grass, start.grass, 'grass should recover with frame rate');
    await p.click('#title [data-open=settings]');
    if (await p.evaluate(() => GAME.R.capabilities.maxTextureSize >= 8192)) {
      for (const time of ['morning', 'sunset', 'afternoon']) {
        await p.selectOption('#s_time',time);
        await p.waitForFunction(time => {
          const w = GAME.W;
          const key = Weather.look(time, GAME.save.weather, 0, false).sky;
          const texture = w.skyMat.uniforms.map.value;
          return w.time.sky === key && texture !== w.baseSky && texture.image?.width >= 6144;
        }, time, {timeout:30000});
        console.log(time, await p.evaluate(() => [GAME.W.wanted, GAME.W.skyMat.uniforms.map.value.image.width]));
        assert.equal(await p.evaluate(() => GAME.R.getContext().isContextLost()), false);
      }
    }
    assert.deepEqual(errors, []);
    console.log('30 Hz frame cap, slower frames, restored detail and sky rotation passed', start, busy, clear);
  } finally { await browser.close(); }
})().catch(e => {console.error(e); process.exitCode = 1;});
