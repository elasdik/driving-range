// Advance just the game clock between real Space presses and touch taps.
// PLAYWRIGHT=<module> node tests/meter.test.cjs [url]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const near = (got, want) => assert.ok(Math.abs(got - want) < .001, `expected ${want}, got ${got}`);

async function check(browser, phone) {
  const viewport = phone ? { width: 320, height: 513 } : { width: 1100, height: 700 };
  const p = await browser.newPage({ viewport, isMobile: phone, hasTouch: phone }), errors = [];
  p.on('pageerror', e => { errors.push(e.message); console.error(e); });
  await p.addInitScript(() => {
    if (!localStorage.getItem('lojko-range-v1')) localStorage.setItem('lojko-range-v1',
      JSON.stringify({ v: 3, asked: true, assist: 'normal', swings: 3, quality: 'low', talk: false, volume: 0, wind: 'calm' }));
    const raf = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = cb => cb.name !== 'loop' ? raf(cb) : raf(t => {
      if (window.manualClock) requestAnimationFrame(cb);
      else cb(t);
    });
  });
  const load = async () => {
    await p.goto(url);
    await p.waitForSelector('body:not(.loading) #play button', { timeout: 90000 });
  };
  const tap = selector => phone ? p.tap(selector) : p.click(selector);
  const press = () => phone ? tap('#btnSwing') : p.keyboard.press('Space');
  const state = s => p.waitForFunction(s => GAME.S.state === s, s, { timeout: 60000 });
  const change = async value => {
    await p.fill('#s_meterSpeed', String(value));
    assert.equal(await p.textContent('#s_meterSpeed_value'), value + '%');
    assert.equal(await p.getAttribute('#s_meterSpeed', 'aria-valuetext'), value + '%');
    assert.ok(await p.evaluate(() => {
      const panel = document.querySelector('#panel');
      return panel.scrollWidth <= panel.clientWidth + 1;
    }), 'settings fit the screen');
  };
  const advance = seconds => p.evaluate(seconds => {
    for (let t = seconds; t > 1e-8; t -= .1) GAME.frame(Math.min(t, .1));
    const position = id => parseFloat(document.getElementById(id).style.left);
    return { width: parseFloat(document.getElementById('mFill').style.width), dot: position('mDot'),
      phase: GAME.meter?.phase, power: GAME.S.bar, hit: GAME.S.out?.sw };
  }, seconds);
  async function swing(fill, power, offset = 0) {
    await state('address');
    await p.evaluate(() => { window.manualClock = true; });
    await press();
    const half = power * fill / 2, halfway = await advance(half);
    near(halfway.width, 36 * power);
    near((await advance(half)).width, 72 * power);
    await press();
    const back = await advance(half);
    assert.equal(back.phase, 2);
    near(back.power, power);
    near(back.width, halfway.width);
    near(back.dot, 14 + halfway.width);
    const target = await advance(half + offset);
    near(target.dot, 14 - offset * 72 / fill);
    await press();
    const { hit } = await advance(0);
    assert.equal(hit.kind, 'meter');
    near(hit.ms, Math.round(offset * 1000));
    await p.evaluate(() => { window.manualClock = false; });
    await p.waitForFunction(() => ['flight', 'result'].includes(GAME.S.state));
    await p.evaluate(() => { GAME.S.skip = true; });
    await state('result');
    return hit.e;
  }
  await load();
  await tap('#title [data-open=settings]');
  assert.equal(await p.inputValue('#s_meterSpeed'), '100', 'older saves start at standard speed');
  await change(50);
  if (process.env.SHOTS) {
    await p.locator('#s_meterSpeed').evaluate(el => el.scrollIntoView({ block: 'center' }));
    await p.screenshot({ path: path.join(process.env.SHOTS, phone ? 'meter-phone.png' : 'meter-desktop.png') });
  }
  await load();
  assert.equal(await p.evaluate(() => GAME.save.meterSpeed), 50);
  await tap('[data-open=practice]');
  await tap('[data-mode=practice]');
  // The same 30 ms late press is inside the white zone only at the slower speed.
  near(await swing(2.30, .8, .03), 0);
  await p.evaluate(() => GAME.proceed());
  await state('address');
  // At maximum power the automatic return uses the same rate. An actual
  // missed strike should be reported only after the red marker crosses HIT.
  await p.evaluate(() => { window.manualClock = true; });
  await press();
  const auto = await advance(1.25 * 2.30 + .01);
  assert.equal(auto.phase, 2);
  near(auto.power, 1.12);
  const center = await advance(1.12 * 2.30);
  near(center.dot, 14);
  assert.equal(center.phase, 2);
  assert.equal((await advance(.35)).hit.missed, true);
  await p.evaluate(() => { window.manualClock = false; GAME.S.skip = true; });
  await state('result');
  await p.evaluate(() => GAME.proceed());
  await tap('#btnMenu'); await tap('#panel [data-open=settings]');
  await change(100); await tap('#panel [data-act=close]');
  assert.ok(await swing(1.15, .8, .03) > 0);
  await p.evaluate(() => GAME.proceed());
  await state('address');
  await tap('#btnMenu'); await tap('#panel [data-act=title]');
  await tap('#title [data-open=settings]'); await change(25); await tap('#panel [data-act=close]');
  await tap('#play button'); await tap('#panel [data-act=start]'); await state('fly'); await tap('#intro');
  await state('address');
  await p.evaluate(() => {
    const q = GAME.S.pin;
    GAME.S.next = { x: q.x + 1, z: q.z, lie: 'green' };
    GAME.ready();
  });
  assert.equal(await p.evaluate(() => GAME.S.club.id), 'PT');
  near(await swing(5.40, .35), 0);
  assert.deepEqual(errors, []);
  console.log(phone ? 'Touch' : 'Space', 'passed: reload, 100%, 50%, 25%, matched speeds, strike timing and putts');
  await p.close();
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try { for (const phone of [false, true]) await check(browser, phone); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
