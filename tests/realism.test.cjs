// Run with Chrome and Playwright. Optional argument is the published game's URL.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const { pathToFileURL } = require('node:url'), path = require('node:path'), assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    const mobile = !!process.env.MOBILE;
    const p = await browser.newPage(mobile ? { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true } : { viewport: { width: 1220, height: 700 } });
    const shot = async n => {
      if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, (mobile ? 'phone-' : 'tv-') + n + '.jpg'), quality: 92 });
    };
    const errors = [];
    p.on('pageerror', e => { if (!errors.length) console.error(e.stack); errors.push(e.message); });
    p.on('console', m => { if (m.type() === 'error' && /Shader|WebGL/.test(m.text())) { if (!errors.length) console.error(m.text().slice(-750)); errors.push(m.text()); } });
    await p.addInitScript(mobile => {
      const decode = BaseAudioContext.prototype.decodeAudioData;
      window.decodedClips = 0;
      BaseAudioContext.prototype.decodeAudioData = function (...args) {
        const promise = decode.apply(this, args);
        promise.then(() => window.decodedClips++, () => {});
        return promise;
      };
      if (localStorage.getItem('lojko-range-v1')) return;
      localStorage.setItem('lojko-range-v1', JSON.stringify({ v: 2, quality: mobile ? 'auto' : 'ultra', talk: false, asked: true, wind: 'calm', time: 'morning', gallery: true }));
      localStorage.setItem('lojko-players-v1', JSON.stringify([{ name: 'Matt Lojko', omit: ['21H'] }]));
    }, mobile);
    await p.goto(process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await p.waitForSelector('body:not(.loading) #play button', { timeout: 90000 });
    assert.ok(await p.evaluate(() => {
      const mesh = GAME.matt.mesh;
      for (const key of ['face','shirt','skin','bare','glove','shorts','shoes']) {
        const g = mesh[key].geometry, a = g.attributes, n = a.position.count;
        if (!a.position.array.every(Number.isFinite) || !g.index.array.every(i => i < n)) return false;
        if (a.skinIndex.count !== n || a.skinWeight.count !== n) return false;
        const w = a.skinWeight.array;
        for (let i = 0; i < w.length; i += 4) if (w[i]+w[i+1]+w[i+2]+w[i+3] !== 255) return false;
        for (const deltas of Object.values(g.morphAttributes)) {
          if (!deltas.every(d => d.count === n && d.array.every(Number.isFinite))) return false;
        }
      }
      const face = mesh.face.geometry;
      const shapes = mesh.face.morphNames;
      return ['smile', 'blink', 'brow'].every(name => {
        const i = shapes.indexOf(name);
        return i >= 0 && face.morphAttributes.position[i].array.some(x => Math.abs(x) > .0005) &&
          face.morphAttributes.normal[i].count === face.attributes.position.count;
      }) &&
        (!GAME.W.q.ultra || (face.index.count / 3 > 32000 && mesh.shirt.geometry.index.count / 3 > 25000));
    }), 'Golfer mesh, joint weights and facial animation stay valid on both detail levels');
    await p.click('#play button');
    await p.fill('#courseSearch', 'Augusta');
    await p.selectOption('#s_season', 'spring');
    await p.click('[data-act=start]');
    const play = async () => {
      await p.waitForFunction(() => GAME.S.state === 'fly'); await p.click('#intro');
      await p.waitForFunction(() => GAME.S.state === 'address');
    };
    await play();
    assert.ok(await p.evaluate(() => GAME.W.grounds.crowd?.count > 0 && GAME.W.uni.dew.value > 0));
    if (!mobile) assert.ok(await p.evaluate(() => GAME.W.q.ultra && GAME.W.blades.length === 4));
    await p.waitForFunction(() => window.decodedClips >= 9, null, { timeout: 12000 });
    assert.equal(await p.evaluate(() => Phys.stimp()), 11.8);
    await p.click('#clubNow');
    const hybrid = '[data-club="21H"]';
    assert.match(await p.textContent(hybrid), /21° hybrid195 yd carry/);
    await p.click(hybrid);
    assert.equal(await p.evaluate(() => GAME.S.club.id), '21H');
    await shot('hybrid');
    assert.ok(await p.evaluate(() => {
      const { matt } = GAME, impact = matt.key(matt.T.hit);
      const finish = axis => matt.through(matt.T.hit + .45, 1, { axis, o: {} });
      return Math.abs(impact.py - impact.cy - 33) < .01 && finish(17).cy - finish(-17).cy > 10;
    }));
    await p.click('#btnHole'); await p.click('[data-hole="12"]'); await play();
    await p.waitForTimeout(500); await shot('tee');
    if (!mobile) {
      assert.ok(await p.evaluate(() => {
        const { W, R } = GAME, pin = W.pins[0], pixels = R.domElement.width * R.domElement.height;
        return W.grove.near.r >= 300 && pin.flag.material.map && pin.pole.scale.x > 1 &&
          W.grounds.rt?.width >= 900 && pixels <= 8400000;
      }), 'Ultra keeps distant trees, the numbered flag, and the water reflection within budget');
    }
    await p.click('#btnFlyover'); await p.waitForFunction(() => GAME.S.state === 'fly' && GAME.S.t > .8);
    await shot('flyover'); await p.click('#introSkip');
    await p.waitForTimeout(600);
    await p.evaluate(() => GAME.auto());
    await p.waitForFunction(() => GAME.S.state === 'flight');
    await p.evaluate(() => { GAME.S.skip = true; });
    await p.waitForSelector('#replayShot:visible');
    const record = () => p.evaluate(() => {
      const { S, matt, ball } = GAME;
      return [S.stroke, S.state, S.at.toArray(), S.shots.length, ball?.p, S.aim, S.club.id,
        matt.spec.id, matt.group.position.toArray(), matt.group.quaternion.toArray(), matt.foot];
    });
    const before = await record();
    await p.click('#replayShot');
    await p.waitForSelector('#replayTV:visible');
    await p.selectOption('#replaySpeed', '.25');
    await shot('replay');
    await p.waitForFunction(() => document.getElementById('replayProgress').value > 0, null, { timeout: 6000 });
    assert.ok(await p.evaluate(() => document.getElementById('replayProgress').value > 0));
    await p.click('#replayStop');
    assert.deepEqual(await record(), before);
    await p.evaluate(() => GAME.proceed());
    await p.waitForFunction(() => GAME.S.state === 'address');
    const next = await record();
    await p.click('#btnMenu'); await p.click('[data-act=replay]');
    await p.waitForSelector('#replayTV:visible');
    await p.waitForFunction(id => GAME.matt.group.visible && GAME.matt.spec.id === id, before[7]);
    await p.keyboard.press('Escape');
    assert.deepEqual(await record(), next, 'leaving a swing replay restores the next club, stance, aim and ball');
    assert.equal(await p.evaluate(() => GAME.S.state), 'address');
    await p.click('#btnMenu'); await p.click('[data-open=settings]:visible');
    assert.equal(await p.textContent('#s_quality option[value=ultra]'), 'Ultra');
    await p.selectOption('#s_gallery', 'false');
    assert.equal(await p.evaluate(() => GAME.W.grounds.crowd.visible), false);
    await p.selectOption('#s_greenSpeed', '8');
    assert.equal(await p.evaluate(() => Phys.stimp()), 8);
    await Promise.all([
      p.waitForEvent('load', { timeout: 60000 }),
      p.selectOption('#s_quality', mobile ? 'ultra' : 'auto')
    ]);
    await p.waitForSelector('body:not(.loading) #play button', { timeout: 90000 });
    assert.equal(await p.evaluate(() => GAME.save.quality), mobile ? 'ultra' : 'auto');
    if (mobile) assert.ok(await p.evaluate(() => GAME.W.q.ultra && !GAME.W.q.msaa));
    assert.deepEqual(errors.slice(0, 2), []);
    console.log('Passed hybrid, gallery, morning, replay, graphics and green settings', mobile ? 'touch' : 'ultra');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
