// Chrome + Playwright. Check the ball in camera space, not just the saved setting.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;

async function check(browser, mobile) {
  const label = mobile ? 'phone' : 'desktop';
  const page = await browser.newPage(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1300, height: 780 } });
  const tap = s => mobile ? page.tap(s) : page.click(s);
  const state = name => page.waitForFunction(name => GAME.S.state === name, name);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    // A returning golfer on mobile and a fresh desktop profile.
    await page.addInitScript(old => {
      const key = 'lojko-range-v1';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
        asked: true, talk: false, wind: 'calm', quality: 'low',
        ...(old ? { v: 2, broadcast: true, follow: true } : {})
      }));
    }, mobile);
    await page.goto(url);
    const defaults = async () => {
      await page.waitForSelector('body:not(.loading) #play button', { timeout: 60000 });
      return page.evaluate(() => [GAME.save.follow, GAME.save.broadcast]);
    };
    assert.deepEqual(await defaults(), [true, false]);
    await tap('#play button');
    await page.selectOption('#courses', 'augusta');
    await tap('#panel [data-act=start]');
    await state('fly');
    await tap('#intro');
    await state('address');

    const track = async (kind, follow = true) => {
      await page.evaluate(() => {
        const { cam, S } = GAME, start = cam.position.clone();
        const frames = window.tracking = [];
        function sample() {
          if (S.state === 'flight') {
            const { p } = GAME.ball;
            const point = cam.position.clone().copy(p).project(cam);
            const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
            frames.push({ time: S.t, x: point.x, y: point.y, z: point.z, move: dist(start, cam.position),
              behind: dist(cam.position, p), dist: dist(S.at, p), tv: S.greenCut });
          }
          if (S.state !== 'result') requestAnimationFrame(sample);
        }
        GAME.auto();
        requestAnimationFrame(sample);
      });
      await state('flight');
      if (process.env.SHOTS && follow) {
        await page.waitForFunction(() => GAME.S.t > .49 || GAME.S.state === 'result');
        await page.screenshot({ path: path.join(process.env.SHOTS, label + '-follow-' + kind + '.jpg'), quality: 92 });
      }
      // A ball can plug immediately in a bunker with no roll. Allow the
      // damped camera a half-second to close the gap even on those shots.
      await page.waitForFunction(() => GAME.S.state === 'result' && GAME.S.t > .55);
      const { frames, gap, carry, lie } = await page.evaluate(() => {
        const { cam, ball, S } = GAME;
        return { frames: window.tracking, carry: !!ball.carry, lie: S.shots.at(-1)?.lie,
          gap: Math.hypot(cam.position.x - ball.p.x, cam.position.z - ball.p.z) };
      });
      assert.ok(frames.length > 5, kind);
      if (!follow) {
        assert.ok(frames.every(s => s.move < .1), 'a saved tee view stays with the golfer');
        return;
      }
      const visible = s => Math.abs(s.x) < .98 && Math.abs(s.y) < .98 && s.z > 0 && s.z < 1;
      const early = frames.find(s => s.time > .36);
      const off = frames.filter(s => !visible(s));
      const round = a => +a.toFixed(2);
      console.log(label, kind, 'frames', frames.length, 'off screen', off.length, 'early motion', round(early.move),
        'final gap', round(gap), lie, 'max y', round(Math.max(...frames.map(s => Math.abs(s.y)))));
      assert.ok(early.move > .1, 'camera should move before the old delay or distance threshold');
      assert.equal(off.length, 0, JSON.stringify(off[0]));
      assert.ok(frames.every(s => !s.tv), 'no cut to the cup');
      assert.ok(gap < 9, 'camera catches up as the ball stops');
      if (kind === 'drive') {
        assert.ok(carry, 'the drive landed');
        assert.ok(frames.some(s => s.dist > 80 && s.behind < 26));
      }
    };
    const place = async (lie, distance) => {
      await page.evaluate(([lie, distance]) => {
        const { S } = GAME;
        S.over = false;
        S.next = { x: S.pin.x, z: S.pin.z + distance, lie };
        GAME.ready();
      }, [lie, distance]);
      await state('address');
      await page.waitForTimeout(150);
    };
    await track('drive');
    await place('rough', 5);
    await track('chip');
    await place('green', 6);
    await track('putt');
    await page.evaluate(() => GAME.title());
    await tap('[data-open=practice]');
    await tap('[data-mode=practice]');
    await state('address');
    if (mobile) await track('range');
    else {
      await page.keyboard.press('b');
      assert.equal(await page.evaluate(() => GAME.save.follow), false);
      await track('tee', false);
      await page.reload();
      assert.deepEqual(await defaults(), [false, false]);
      await tap('#title [data-open=settings]');
      await page.selectOption('#s_follow', 'true');
      await page.selectOption('#s_broadcast', 'true');
      await page.reload();
      assert.deepEqual(await defaults(), [true, true], 'TV close-ups remain available after opting in');
    }
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11'] });
  try {
    for (const mobile of [false, true]) await check(browser, mobile);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
