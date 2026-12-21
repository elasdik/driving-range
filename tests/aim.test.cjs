// Test visible aim markers in Chrome. PLAYWRIGHT=<module> node tests/aim.test.cjs [url]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11'] });
  try {
    const p = await b.newPage({ viewport: { width: 1340, height: 800 }, hasTouch: true });
    const errors = [];
    p.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
    const check = async name => {
      if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, name + '.jpg'), quality: 93 });
    };
    const address = () => p.waitForFunction(() => GAME.S.state === 'address');
    const read = () => p.evaluate(() => {
      const c = document.getElementById('map'), a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0, x = 0, y = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (a[i] < 244 || Math.abs(a[i + 1] - 216) > 9 || Math.abs(a[i + 2] - 74) > 11) continue;
        ++n; x += i / 4 % c.width; y += Math.floor(i / 4 / c.width);
      }
      return { angle: GAME.S.aim, x: x / n, y: y / n, n };
    });
    async function steer(name) {
      await address(); await p.waitForTimeout(320);
      const a = await read(); assert.ok(a.n > 5, 'visible yellow ring');
      await p.tap('#aimR'); const r = await read();
      assert.ok(r.angle > a.angle && r.x > a.x, 'tap moves the ring right');
      await p.click('#resetAim');
      const reset = await read();
      assert.ok(Math.abs(reset.angle - a.angle) < .01 && Math.abs(reset.x - a.x) < .1, 'reset realigns map and aim');
      await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(290); const l = await read();
      await p.waitForTimeout(355); const held = await read(); await p.keyboard.up('ArrowLeft');
      assert.ok(l.x < a.x && held.x < l.x && held.angle < l.angle, 'left key tracks during hold');
      await p.waitForTimeout(230); await check(name + '-left');
      const box = await p.locator('#aimR').boundingBox();
      await p.mouse.move(box.x + 16, box.y + 18); await p.mouse.down();
      await p.waitForTimeout(450); const press = await read(); await p.mouse.up();
      assert.ok(press.x > held.x, 'on-screen hold moves the ring');
      await p.click('#resetAim'); await p.keyboard.press('ArrowDown');
      const changed = await read(); assert.ok(Math.abs(changed.y - a.y) > 2, 'shorter club updates the map');
      console.log(name, 'aim ring positions', [a.x, r.x, l.x, held.x, press.x].map(n => n.toFixed(1)).join(', '));
    }
    await p.goto(process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await p.waitForSelector('body:not(.loading) #play button'); await p.waitForTimeout(860); await check('title');
    await p.tap('[data-open=practice]'); await p.tap('[data-mode=practice]'); await p.tap('[data-assist=easy]'); await steer('range');
    await p.click('#btnMenu'); await p.click('#panel [data-act=title]'); await p.click('#play button');
    await p.selectOption('#courses', 'meadowlands'); await p.selectOption('#s_wind', 'calm');
    await p.click('#panel [data-act=start]'); await p.waitForFunction(() => GAME.S.state === 'fly');
    await p.keyboard.press('Space'); await steer('course');
    await p.evaluate(() => {
      const pin = GAME.S.pin;
      GAME.S.next = { x: pin.x, z: pin.z + 4, lie: 'green' };
      GAME.ready();
    });
    await address(); await p.keyboard.down('ArrowRight'); await p.waitForTimeout(720); await p.keyboard.up('ArrowRight');
    const angled = await read(); await p.click('#btnLine'); const lined = await read();
    assert.ok(angled.angle > lined.angle && angled.x > lined.x, 'caddie updates putting line');
    await check('putt');
    assert.deepEqual(errors, []);
    console.log('Aiming and mini-map checks passed');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
