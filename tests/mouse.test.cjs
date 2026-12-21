// Play through the mouse controls in Chrome. PLAYWRIGHT=<module> node tests/mouse.test.cjs [url]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11'] });
  try {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => {
      if (!localStorage.getItem('lojko-range-v1')) localStorage.setItem('lojko-range-v1',
        JSON.stringify({ v: 2, asked: true, wind: 'calm', talk: false, quality: 'low' }));
    });
    const open = async () => {
      await p.goto(process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href);
      await p.waitForSelector('body:not(.loading) #play button', { timeout: 90000 });
    };
    const ready = () => p.waitForFunction(() => GAME.S.state === 'address');
    async function swing(dx, after = false) {
      await ready();
      const m = p.mouse;
      await m.move(640, 220);
      await m.down();
      await m.move(640, 465, { steps: 4 });
      if (!dx) {
        await p.waitForTimeout(120);
        await m.move(640, 434);
      }
      // Swing out to the opposite side first. End exactly where we started.
      if (after) {
        await m.move(640, 220);
        await m.move(640 + dx, 215);
      } else {
        await m.move(640 - dx, 310);
        await m.move(640, 220);
      }
      await m.up();
      await p.waitForFunction(() => ['flight', 'result'].includes(GAME.S.state));
      await p.evaluate(() => { GAME.S.skip = true; });
      await p.waitForFunction(() => GAME.S.state === 'result');
      const shot = await p.evaluate(() => {
        const s = GAME.S.shots.at(-1);
        return { angle: Math.round(s.o.sw.angle), axis: s.axis, side: s.side, carry: s.carryYd, name: s.name, note: document.getElementById('swing').textContent };
      });
      console.log(shot);
      await p.evaluate(() => GAME.proceed());
      await ready();
      return shot;
    }
    async function sensitivity(key, expected) {
      await p.click('#btnMenu');
      await p.click('#panel [data-open=settings]');
      await p.press('#s_mouseSensitivity', key);
      assert.equal(await p.textContent('#s_mouseSensitivity_value'), expected + '%');
      await p.click('#panel [data-act=close]');
    }
    await open();
    assert.equal(await p.evaluate(() => GAME.save.mouseSensitivity), 100);
    await p.click('[data-open=practice]'); await p.click('[data-mode=practice]');
    const straight = await swing(0), left = await swing(-60), right = await swing(20), late = await swing(40, true);
    assert.ok(Math.abs(straight.axis) < 2);
    assert.ok(Math.abs(straight.carry - 140) < 2, 'pausing at the top keeps full power');
    assert.ok(left.angle < -30 && left.axis < -16 && left.side < -5);
    assert.match(left.name, /hook/i);
    assert.ok(right.angle > 10 && right.axis > 4.5 && right.side > 2);
    assert.match(right.name, /fade/i);
    assert.ok(late.axis > right.axis && late.angle > 20, 'still samples after crossing the start line');
    await sensitivity('End', 200);
    assert.ok((await swing(20)).axis > 1.6 * right.axis);
    await sensitivity('Home', 0);
    await open();
    assert.equal(await p.evaluate(() => GAME.save.mouseSensitivity), 0);
    await p.click('[data-open=practice]'); await p.click('[data-mode=practice]');
    const off = await swing(-60);
    assert.match(off.note, /curve off/);
    assert.ok(Math.abs(off.axis) < 2);
    assert.deepEqual(errors, []);
    console.log('Mouse finish, spin, sensitivity and reload passed');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
