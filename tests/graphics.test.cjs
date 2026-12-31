// Smoke-test the common Ultra renderer, rangefinder and on-demand flyover on every course.
// PLAYWRIGHT=<module> node tests/graphics.test.cjs [url]   SHOTS=<optional directory>
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 830 } });
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (/shader error|WebGL: INVALID|CONTEXT_LOST|no surroundings/i.test(m.text())) errors.push(m.text().slice(-500)); });
    await p.addInitScript(() => localStorage.setItem('lojko-range-v1', JSON.stringify({
      v: 2, quality: 'ultra', asked: true, talk: false, time: 'afternoon', weather: 'partly',
      wind: 'calm', season: 'summer', seasonPick: true
    })));
    await p.goto(process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await p.waitForSelector('body:not(.loading) #play button', { timeout: 120000 });
    await p.click('#play button');
    await p.waitForSelector('#courses option', { state: 'attached', timeout: 60000 });
    const courses = await p.locator('#courses option').evaluateAll(a => a.map(o => o.value).filter(Boolean));
    assert.ok(courses.length > 0);
    const state = s => p.waitForFunction(s => GAME.S.state === s, s, { timeout: 60000 });
    const capture = async name => {
      if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'course-' + name + '.jpg'), quality: 94 });
    };
    for (const id of courses) {
      await p.selectOption('#courses', id);
      await p.click('[data-act=start]');
      await state('fly'); await p.click('#intro'); await state('address');
      // Lofoten's treeless opening hole must load a complete scene too.
      await p.waitForFunction(() => GAME.W.grove.loaded);
      const scene = await p.evaluate(() => {
        const { W, R, S, round } = GAME;
        return {
          id: round.id, ultra: W.q.ultra, range: W.grove.near.r, flag: !!W.pins[0].flag.material.map,
          trees: W.grove.trees.length, expectedTrees: W.site.trees.length,
          water: !W.waterMesh || W.grounds.rt?.width > 512,
          lost: R.getContext().isContextLost(), club: S.club.id, aim: S.aim, stroke: S.stroke
        };
      });
      assert.equal(scene.id, id);
      assert.equal(scene.trees, scene.expectedTrees, id + ' course trees');
      assert.ok(scene.ultra && scene.range >= 300 && scene.flag && scene.water && !scene.lost, JSON.stringify(scene));
      assert.equal(await p.textContent('#lieSurface'), id === 'thistle' ? 'On the green' : 'On the tee');
      const distances = await p.evaluate(() => {
        const { at, pin } = GAME.S, d = Math.hypot(pin.x - at.x, pin.z - at.z);
        const putting = GAME.S.club.id === 'PT';
        const format = m => putting ? Math.round(m / .3048) + ' ft' : Math.round(m / Phys.YD) + ' yd';
        return [document.querySelector('#score .hot b').textContent, document.querySelector('#slopeDistance b').textContent,
          format(d), format(Phys.playsLike(d, pin.h - at.y, putting))];
      });
      assert.deepEqual(distances.slice(0, 2), distances.slice(2), id + ' distance and slope');
      await capture(id);
      await p.keyboard.press('r'); await state('scope');
      await p.mouse.click(718, 526);
      await p.waitForFunction(() => document.querySelector('#rangeDistance').textContent);
      await p.keyboard.press('r'); await state('address');
      assert.deepEqual(await p.evaluate(() => [GAME.S.club.id, GAME.S.aim, GAME.S.stroke]), [scene.club, scene.aim, scene.stroke]);
      await p.keyboard.press('f'); await state('fly');
      await p.waitForFunction(() => GAME.S.t > .55 && GAME.cam.position.toArray().every(Number.isFinite));
      await p.keyboard.press('f'); await state('address');
      assert.deepEqual(await p.evaluate(() => [GAME.S.club.id, GAME.S.aim, GAME.S.stroke]), [scene.club, scene.aim, scene.stroke]);
      assert.deepEqual(errors, []);
      console.log(id, 'passed');
      await p.evaluate(() => GAME.title());
      await p.click('#play button');
    }
    console.log(courses.length, 'course renderers, rangefinders and flyovers passed');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
