// A tap-in uses the regular scoring, replay, celebration and turn-change paths.
// Run with node tests/eagle.test.cjs [url], optionally setting SHOTS.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;

async function check(browser, phone) {
  const p = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    isMobile: phone, hasTouch: phone });
  const errors = [];
  p.on('pageerror', e => { errors.push(e.message); console.error(e); });
  p.on('console', m => { if (m.type() === 'error' && /shader|WebGL/i.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => localStorage.setItem('lojko-range-v1', JSON.stringify({
    v: 2, asked: true, talk: false, wind: 'calm', season: 'summer', seasonPick: true
  })));
  const tap = q => phone ? p.tap(q) : p.click(q);
  const state = s => p.waitForFunction(s => GAME.S.state === s, s, { timeout: 60000 });
  const capture = async name => {
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, name + (phone ? '-phone' : '') + '.jpg'), quality: 95 });
  };
  const putt = async under => {
    await p.evaluate(under => {
      const { S } = GAME;
      S.next = { x: S.pin.x + .22, z: S.pin.z, lie: 'green' };
      S.stroke = S.hole.par - under - 1;
      GAME.ready();
      GAME.auto();
    }, under);
    await state('result');
    assert.deepEqual(await p.evaluate(() => {
      const { S } = GAME;
      return [S.over, S.stroke - S.hole.par, S.eagle, S.fw];
    }), [true, -under, under === 2, under === 1]);
  };
  await p.goto(url);
  await p.waitForSelector('body:not(.loading) #play button', { timeout: 120000 });
  assert.equal(await p.evaluate(() => typeof window.EagleShow), 'undefined');
  await tap('#play button');
  await p.selectOption('#courses', 'pebble');
  if (!phone) {
    await tap('#playerCount [value="2"]');
    await p.fill('[data-player="1"]', 'Eddie Hayes');
  }
  await tap('[data-act=start]');
  await state('fly'); await tap('#intro'); await state('address');
  await p.evaluate(() => {
    window.shells = 0;
    const launch = Fireworks.prototype.launch;
    Fireworks.prototype.launch = function (...args) { shells++; return launch.apply(this, args); };
    window.poses = [];
    const camera = EagleShow.prototype.camera;
    EagleShow.prototype.camera = function (...args) {
      const view = camera.apply(this,args);
      window.show = this;
      const b = this.bird;
      poses.push([b.position.x, b.material.uniforms.shoulder.value, view[2]]);
      return view;
    };
  });
  await putt(2);
  assert.match(await p.textContent('#call'), /^Eagle/);
  await p.waitForSelector('body.eagle #eagleScore');
  assert.equal(await p.textContent('#eagleScore'), 'Hole 1 · Two under par');
  await p.waitForFunction(() => GAME.S.t - GAME.S.fwAt >= 3.58);
  await capture('eagle');
  assert.ok(await p.evaluate(() => show.group.visible && show.group.parent === GAME.stage &&
    show.sparks.geometry.attributes.params.array.filter((x,i) => i%4 === 0 && x === 1).length === 50));
  assert.equal(await p.isVisible('#replayShot'), true);
  assert.equal(await p.isVisible('#call'), false);
  if (!phone) {
    await tap('#replayShot');
    await p.waitForSelector('#replayTV');
    assert.equal(await p.isVisible('#eagleTitle'), false);
    assert.equal(await p.evaluate(() => show.group.visible), false);
    await tap('#replayStop');
    await p.waitForSelector('#eagleTitle');
    await state('address');
    assert.equal(await p.evaluate(() => GAME.seat), 1);
    assert.ok(await p.evaluate(() => poses.some(([, ,fov]) => fov > 52) && poses.some(([, ,fov]) => fov < 28) && poses.some(([x]) => x > 1) && poses.some(([x]) => x < -1) &&
      poses.some(([,angle]) => angle > .4) && poses.some(([,angle]) => angle < -.1)));
  } else {
    await tap('#view');
    await p.waitForSelector('.sc-card');
    assert.equal(await p.evaluate(() => GAME.round.scores[0]), 2);
    await tap('[data-act=nexthole]');
    await state('fly'); await tap('#intro'); await state('address');
  }
  assert.equal(await p.isVisible('#eagleTitle'), false);
  assert.equal(await p.evaluate(() => show.group.parent === null && !GAME.S.eagle), true);
  assert.equal(await p.evaluate(() => shells), 0);
  await putt(1);
  assert.match(await p.textContent('#call'), /^Birdie/);
  await p.waitForFunction(() => shells === 1 && GAME.S.t > 5);
  assert.equal(await p.isVisible('#eagleTitle'), false);
  await capture('birdie');
  await p.keyboard.press('Space');
  await p.waitForSelector('#panel[open] .sc-card', { state: 'attached' });
  if (phone) {
    // Pebble Beach's seventh is a par 3. An ace keeps its scorecard name.
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await tap('[data-open=holes]'); await tap('[data-hole="7"]');
    await state('fly'); await tap('#intro'); await state('address');
    await putt(2);
    assert.match(await p.textContent('#call'), /^Hole in one/);
    await p.waitForSelector('body.eagle #eagleScore');
    assert.equal(await p.textContent('#eagleScore'), 'Hole 7 · Hole in one');
    assert.ok(await p.evaluate(() => show.still && show.group.visible && shells === 1));
    await tap('#view');
    await p.waitForSelector('.sc-card');
    assert.equal(await p.evaluate(() => GAME.round.scores[6]), 1);
  }
  assert.deepEqual(errors, []);
  await p.close();
  console.log((phone ? 'Phone solo' : 'Desktop multiplayer') + ' eagle flight, turn change and birdie fireworks passed');
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try { for (const phone of [false, true]) await check(browser, phone); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
