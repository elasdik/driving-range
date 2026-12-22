// Playwright + Chrome. Measure real scene pixels on the range and a green.
// PLAYWRIGHT=<module> node tests/rangefinder.test.cjs [published URL]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = process.argv[2] || require('node:url').pathToFileURL(path.resolve(__dirname, '../index.html')).href;

async function run(browser, touch) {
  const label = touch ? 'phone' : 'desktop';
  const viewport = touch ? { width: 390, height: 844 } : { width: 1280, height: 720 };
  const p = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (/shader error|WebGL: INVALID|CONTEXT_LOST/i.test(m.text())) errors.push(m.text().slice(-500)); });
  const tap = selector => touch ? p.tap(selector) : p.click(selector);
  const state = s => p.waitForFunction(s => GAME.S.state === s, s);
  const settle = () => p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok()))));
  const shot = () => p.evaluate(() => {
    const { S, save, matt, meter } = GAME;
    return [S.at.toArray(), S.aim, S.club.id, S.cam, S.orbit, S.shape, S.height, S.scale, S.stroke, save.follow, !!meter, matt.group.visible];
  });
  const read = () => p.evaluate(() => ['rangeDistance', 'rangeTarget', 'rangeDetail'].map(s => document.getElementById(s).textContent));
  const photo = async name => {
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'laser-' + label + '-' + name + '.jpg'), quality: 94, scale: 'css' });
  };
  const trigger = async ([x, y]) => {
    if (touch) await p.touchscreen.tap(x, y);
    else await p.mouse.click(x, y);
    await settle();
    return read();
  };
  const project = (x, z, h = null) => p.evaluate(([x, z, y]) => {
    const { W, cam } = GAME;
    const v = new THREE.Vector3(x, y ?? W.surface(x, z), z).project(cam);
    return [Math.floor((v.x + 1) * innerWidth / 2), Math.floor((1 - v.y) * innerHeight / 2)];
  }, [x, z, h]);
  const ready = async () => {
    await state('scope'); await settle();
    assert.equal(await p.isVisible('#hud'), false);
    assert.equal(await p.textContent('#zoomLevel'), '2×');
    assert.equal((await read())[0], '');
  };
  try {
    await p.addInitScript(touch => localStorage.setItem('lojko-range-v1', JSON.stringify({
      v: 3, asked: true, talk: false, wind: 'calm', season: 'summer', seasonPick: true, quality: touch ? 'low' : 'high'
    })), touch);
    await p.goto(url);
    await p.waitForSelector('body:not(.loading) #play button', { timeout: 60000 });
    await tap('[data-open=practice]'); await tap('[data-mode=practice]'); await state('address');
    const start = await shot();
    if (touch) {
      await tap('#btnMore'); await tap('#btnRangefinder');
    } else {
      await p.keyboard.down('r'); await p.keyboard.down('r'); await p.keyboard.up('r');
    }
    await ready();
    const [fx, fy, distance] = await p.evaluate(() => {
      const { cam, W } = GAME, flag = W.pins[3].g.position;
      const v = flag.clone(); v.y += 1.5; v.project(cam);
      return [Math.round((1 + v.x) * innerWidth / 2), Math.round((1 - v.y) * innerHeight / 2),
        Math.round(Math.hypot(flag.x, flag.z) / .9144)];
    });
    const pin = await trigger([fx, fy]);
    assert.equal(pin[1], 'Flag', JSON.stringify(pin));
    assert.equal(pin[0], distance + ' yd');
    const near = await trigger(await project(-1, -15));
    assert.equal(near[1], 'Fairway');
    assert.ok(Math.abs(parseFloat(near[0]) - 15 / .9144) <= 1, JSON.stringify(near));
    assert.deepEqual((await trigger([viewport.width / 2, 105])).slice(0, 2), ['', 'No target']);
    if (!touch) {
      await p.mouse.move(199, 177);
      const r = await p.locator('#reticle').boundingBox();
      assert.deepEqual([r.x + r.width / 2, r.y + r.height / 2], [199, 177]);
      await p.mouse.move(viewport.width / 2, viewport.height - 40);
      assert.ok((await p.locator('#rangePanel').boundingBox()).y < viewport.height / 2);
      await p.mouse.move(199, 177);
      // A drag and normal shot hotkeys must neither shoot a laser nor affect the golfer.
      await p.mouse.down(); await p.mouse.move(302, 142, { steps: 4 }); await p.mouse.up();
      for (const key of ['b', 'c', 'p', 'ArrowRight', 'q', 'w']) await p.keyboard.press(key);
      assert.equal((await read())[1], 'No target');
      await p.keyboard.press('Escape');
    } else await tap('#rangeBack');
    await state('address'); await settle();
    assert.deepEqual(await shot(), start);
    assert.equal(await p.isVisible('#hud'), true);

    // The isolated palm and the practice pond lie in the same field of view.
    await p.evaluate(() => { GAME.S.aim = 13; GAME.place(); });
    const aimed = await shot();
    if (touch) await tap('#btnMore');
    await tap('#btnRangefinder'); await ready();
    const pond = await project(47, -158), water = await trigger(pond);
    assert.equal(water[1], 'Water', JSON.stringify(water));
    const [front, back] = water[2].match(/\d+/g).map(Number);
    assert.ok(Math.abs(front - 147) <= 2 && Math.abs(back - 215) <= 2 && front < parseFloat(water[0]) && parseFloat(water[0]) < back, JSON.stringify(water));
    await photo('water');
    const lock = async () => {
      const r = await p.locator('#rangeMark').boundingBox();
      return [r.x + r.width / 2, r.y + r.height / 2];
    };
    const before = await lock();
    for (let zoom = 3; zoom <= 8; zoom++) {
      if (!touch) await p.mouse.wheel(0, -100);
      else await tap('#zoomIn');
      await p.waitForFunction(z => document.querySelector('#zoomLevel').textContent === z + '×', zoom);
      await settle();
    }
    const after = await lock();
    assert.ok(Math.hypot(after[0] - before[0], after[1] - before[1]) < 1, 'zoom keeps the selected point in place');
    assert.deepEqual(await trigger(pond), water, 'magnification alone cannot change the water reading');
    await photo('zoom');
    for (let i = 0; i < 6; ++i) { await tap('#zoomOut'); await settle(); }
    const tree = await trigger(await project(30, -190, 7.2));
    assert.equal(tree[1], 'Tree', JSON.stringify(tree));
    assert.ok(Math.abs(parseFloat(tree[0]) - 210) <= 4, JSON.stringify(tree));
    await photo('tree');
    await p.keyboard.press('r'); await state('address'); await settle();
    assert.deepEqual(await shot(), aimed);
    await p.keyboard.press('f'); await state('fly');
    await p.keyboard.press('f'); await state('address');
    assert.deepEqual(await shot(), aimed);
    if (!touch) {
      await p.keyboard.press('Space'); await state('back');
      await p.keyboard.press('r'); await p.keyboard.press('f');
      assert.equal(await p.isVisible('#rangefinder'), false);
      assert.equal(await p.isVisible('#intro'), false);
      await p.evaluate(() => GAME.ready());
    }

    await p.evaluate(() => { GAME.title(); GAME.save.units = 'm'; });
    await tap('#play button'); await p.selectOption('#courses', 'augusta'); await tap('[data-act=start]');
    await state('fly'); await tap('#intro'); await state('address');
    await p.evaluate(() => {
      const { S, site } = GAME;
      for (let i = 0; i < 16; ++i) {
        const x = S.pin.x + 5 * Math.sin(i * Math.PI / 8), z = S.pin.z + 5 * Math.cos(i * Math.PI / 8);
        if (site.ground(x, z).type === 'green') { S.next = { x, z, lie: 'green' }; break; }
      }
      GAME.ready();
      S.aim = Math.atan2(S.pin.x - S.at.x, S.at.z - S.pin.z) * 180 / Math.PI;
      GAME.place();
    });
    const putt = await shot();
    await p.keyboard.press('r'); await ready();
    const cup = await trigger([viewport.width / 2, viewport.height / 2]);
    assert.deepEqual(cup.slice(0, 2), ['5.0 m', 'Cup']);
    await photo('cup');
    await p.keyboard.press('f'); await state('fly'); await tap('#introSkip'); await state('address');
    assert.deepEqual(await shot(), putt);
    assert.deepEqual(errors, []);
    console.log(label, 'passed', pin[0], 'flag,', water[0], 'pond,', tree[0], 'palm,', cup[0], 'putt');
  } finally { await p.close(); }
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11'] });
  try { for (const touch of [false, true]) await run(browser, touch); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
