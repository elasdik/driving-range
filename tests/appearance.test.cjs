// Playwright and Chrome. With SHOTS=<directory>, capture the live player previews too.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;
async function check(browser, phone) {
  const p = await browser.newPage({ viewport: phone ? { width: 375, height: 667 } : { width: 1280, height: 780 }, isMobile: phone, hasTouch: phone });
  const errors = [];
  p.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  p.on('console', m => { if (m.type() === 'error' && m.text().includes('SHADER')) errors.push(m.text()); });
  const tap = q => phone ? p.tap(q) : p.click(q), ev = f => p.evaluate(f);
  const load = async () => {
    await p.goto(url); await p.waitForSelector('body:not(.loading) #play button', { timeout: 90000 });
    await ev(() => { GAME.save.asked = true; GAME.save.talk = false; });
  };
  const shot = async k => {
    if (!process.env.SHOTS) return;
    await p.waitForTimeout(440);
    await p.screenshot({ path: path.join(process.env.SHOTS, k + (phone ? '-mobile' : '') + '.jpg'), quality: 87 });
  };
  const pick = async v => {
    await tap('[data-pick="' + v + '"]');
    await p.waitForSelector('[data-save-look]:enabled', { timeout: 15000 });
  };
  const portraits = async () => {
    await p.locator('#profiles button:has-text("Alex")').scrollIntoViewIfNeeded();
    await p.waitForFunction(() => document.querySelectorAll('#profiles canvas').length === document.querySelectorAll('#profiles button').length);
    const rows = await p.locator('#profiles button').evaluateAll(buttons => buttons.map(b => {
      const c = b.querySelector('canvas'), rect = b.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, left: rect.left, pixels: c.toDataURL() };
    }));
    assert.ok(rows.every((row, i) => !i || rows[i-1].bottom <= row.top && row.left === rows[0].left), 'one profile per row');
    assert.equal(new Set(rows.map(r => r.pixels)).size, rows.length, 'each player has their own portrait');
    assert.deepEqual(await ev(() => GAME.matt.appearance), look, 'portraits leave the selected golfer alone');
    return rows.at(-1).pixels;
  };
  await load();
  await shot('crossed');
  await tap('[data-open=players]');
  await p.fill('#newPlayer', 'Alex');
  await tap('#addPlayer button');
  await tap('[data-act=profileLook]');
  await pick('female');
  // Compare untouched rest coordinates with the fitted calf and sleeve.
  // Switching builds repeatedly must be reversible, even on a phone.
  const dimensions = () => ev(() => {
    const g = GAME.matt;
    const width = (mesh,lo,hi) => {
      const p = mesh.geometry.attributes.position, rest = p.rest;
      let max = 0;
      for (let i=0; i<p.count; i++) {
        if (!Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i))) throw Error('Invalid fitted vertex');
        if (rest.getY(i) > lo && rest.getY(i) < hi) max = Math.max(max,p.getX(i));
      }
      return max;
    };
    return [width(g.mesh.skin,.33,.48), width(g.mesh.shirt,1.31,1.48)];
  });
  await pick('lean');
  const slim = await dimensions();
  await pick('broad');
  const wide = await dimensions();
  assert.ok(wide.every((x,i) => x > slim[i] + .003), 'sleeve and calf should follow the build');
  await pick('lean');
  assert.deepEqual(await dimensions(),slim);
  await pick('athletic');
  await shot('body');
  await tap('[data-tab=face]'); await pick('strong'); await shot('face');
  assert.ok(await ev(() => {
    const g = GAME.matt, head = g.alt.face.material;
    return head !== g.mats.skin && head.map === g.mats.skin.map && !head.normalMap;
  }), 'the custom face uses its own relief and matches the body texture');
  await tap('[data-tab=hair]');
  for (const style of ['short01','short02','short03','short04','afro01','ponytail01','braid01','bob02','bob01']) {
    await pick(style);
    assert.ok(await ev(() => {
      const hair = GAME.matt.style, attrs = hair.geometry.attributes;
      return hair.visible && Array.isArray(hair.morphNames) &&
        ['normal','hairTone','skinWeight','skinIndex','uv'].every(k => attrs[k]?.count === attrs.position.count);
    }), 'complete strand mesh for ' + style);
  }
  await pick('chestnut');
  await shot('hair');
  assert.equal(await ev(() => document.querySelector('.wear').scrollWidth <= innerWidth + 1), true);
  const look = { body: 'female', build: 'athletic', face: 'strong', eyewear: 'none', hair: 'bob01', color: 'chestnut' };
  assert.deepEqual(await ev(() => GAME.matt.appearance), look);
  await tap('[data-save-look]');
  assert.deepEqual(await ev(() => GAME.matt.appearance), look);
  await tap('#panel [data-open=players]');
  const original = await portraits();
  await tap('#profiles button:has-text("Alex") .portrait');
  await tap('[data-act=profileLook]'); await tap('[data-reset-look]'); await tap('[data-act=profileBack]');
  await tap('[data-act=profileControls]');
  await p.fill('#s_meterSpeed', '65');
  assert.equal(await p.textContent('#s_meterSpeed_value'), '65%');
  await p.fill('#s_mouseSensitivity', '165');
  await p.selectOption('#s_reach', '0.9');
  await p.selectOption('#s_units', 'm');
  await p.selectOption('#s_follow', 'false');
  await tap('[data-act=profileBack]');
  await tap('[data-act=profileGear]');
  assert.equal(await p.locator('.bagStyles input').count(), 14);
  assert.equal(await p.locator('#setBall option').count(), 5);
  await p.selectOption('#setClubs', 'taylormade');
  assert.equal(await p.textContent('.gear b'), 'TaylorMade P·790');
  await tap('.bagStyles input[value=black]');
  assert.equal(await p.textContent('.gear b'), 'TaylorMade stand bag');
  await shot('black');
  await tap('.bagStyles input[value=titleistBlack]');
  assert.equal(await p.textContent('.gear b'), 'Titleist stand bag');
  assert.ok(await ev(() => {
    const logo = document.querySelector('.bagStyles canvas');
    return logo.clientHeight <= logo.parentElement.clientHeight && logo.clientWidth <= logo.parentElement.clientWidth;
  }), 'the white script fits inside the black swatch');
  await shot('titleist-black');
  await p.selectOption('#setClubs', 'callaway');
  await shot('apex');
  await tap('.gear button:first-child');
  assert.equal(await p.textContent('.gear b'), 'Titleist stand bag', 'bag branding survives a club change');
  await tap('.bagStyles input[value=orange]');
  assert.equal(await p.textContent('.gear b'), 'Callaway stand bag');
  await shot('orange');
  await tap('.bagStyles input[value=titleistBlack]');
  await p.selectOption('#setBall', 'tp5x');
  assert.equal(await p.textContent('.gear b'), 'TaylorMade TP5x');
  assert.ok(await ev(() => document.querySelector('#panel').scrollWidth <= innerWidth));
  await shot('tp5x');
  await tap('#saveGear');
  await tap('[data-act=profileGear]');
  await p.selectOption('#setBall', 'chrome');
  await tap('[data-act=profileBack]');
  assert.match(await p.textContent('[data-act=profileGear]'), /TP5x/);
  const verify = async guest => {
    assert.equal(await ev(() => GAME.save.meterSpeed), guest ? 65 : 100);
    const values = await ev(() => [GAME.save.mouseSensitivity, GAME.save.reach, GAME.save.units, GAME.save.follow,
      Golf.clubAtlas().set.name, GAME.stage.children.find(o => o.isMesh && !o.isInstancedMesh && o.geometry === GAME.W.ballGeo).material.name]);
    assert.deepEqual(values, guest ? [165, .9, 'm', false, 'Callaway', 'TP5x'] : [100, 1, 'yd', true, 'Titleist', 'Pro V1']);
  };
  await verify(true);
  await tap('[data-act=profileDress]'); await tap('[data-look="1"]');
  await p.waitForSelector('.wear:not(.busy)');
  assert.deepEqual(await ev(() => GAME.matt.appearance), look);
  const clothes = await ev(() => Wardrobe.worn);
  await shot('clothed');
  await tap('[data-act=profileBack]'); await tap('#panel [data-open=players]');
  assert.ok(await portraits() !== original, 'saving an outfit refreshes the portrait');
  await shot('players-list');
  await tap('[data-act=close]');
  await load();
  await tap('#play button');
  const choose = label => p.selectOption('#soloPlayer', { label });
  assert.equal(await p.inputValue('#soloPlayer'), 'Alex');
  await choose('Matt Lojko');
  await p.waitForFunction(() => GAME.matt.appearance.face === 'matt');
  await verify(false);
  // Hold the first request until the user has already switched back to Matt.
  await ev(() => {
    const prepare = Golf.avatars.prepare;
    Golf.avatars.prepare = (...args) => {
      Golf.avatars.prepare = prepare;
      return new Promise(resolve => { window.releaseLook = async () => resolve(await prepare(...args)); });
    };
  });
  await choose('Alex');
  await choose('Matt Lojko');
  await ev(() => window.releaseLook());
  const checkPreview = async () => {
    await p.waitForFunction(() => GAME.matt.appearance.face === 'strong' && !document.querySelector('#soloStatus').textContent);
    assert.deepEqual(await ev(() => GAME.matt.appearance), look);
    assert.deepEqual(await ev(() => Wardrobe.worn), clothes);
    assert.equal(await ev(() => GAME.S.state), 'title');
    await verify(true);
    await p.waitForFunction(() => {
      const { matt, cam } = GAME, rect = document.querySelector('#panel').getBoundingClientRect();
      const head = matt.bones[matt.idx.head].getWorldPosition(new THREE.Vector3()).project(cam);
      const x = (head.x + 1) * innerWidth / 2, y = (1 - head.y) * innerHeight / 2;
      return x < innerWidth && y > 0 && (x > rect.right || y < rect.top);
    });
  };
  await p.waitForFunction(() => !!window.WARDROBE_DATA);
  assert.equal(await ev(() => GAME.matt.appearance.face), 'matt');
  await choose('Alex'); await checkPreview(); await shot('play-as');
  await p.selectOption('#courses', 'champions');
  await checkPreview();
  await tap('#playerCount [value="2"]');
  assert.deepEqual(await ev(() => GAME.matt.appearance), look);
  await tap('#playerCount [value="1"]');
  await checkPreview();
  await tap('[data-act=close]');
  await p.waitForSelector('#title [data-open=players]');
  assert.deepEqual(await ev(() => GAME.matt.appearance), look);
  await verify(true);
  await tap('#title [data-open=players]');
  await portraits();
  await tap('[data-act=close]');
  await tap('[data-open=practice]');
  assert.equal(await p.locator('#modes [data-mode]').count(), 4);
  await p.selectOption('#practicePlayer', { label: 'Alex' });
  await tap('[data-mode=drive]');
  await p.waitForFunction(() => GAME.S.state === 'address');
  await verify(true);
  await tap('#btnMenu'); await tap('[data-open=bag]');
  assert.equal(await p.inputValue('.bagStyles :checked'), 'titleistBlack');
  assert.equal(await p.textContent('.gear b'), 'Titleist stand bag');
  await tap('#saveGear');
  await tap('#btnMenu'); await tap('[data-act=title]');
  await verify(true);
  await tap('#play button');
  await choose('Alex'); await checkPreview(); await tap('[data-act=start]');
  await p.waitForFunction(() => GAME.S.state === 'fly'); await tap('#intro');
  await p.waitForFunction(() => GAME.S.state === 'address');
  assert.deepEqual(await ev(() => GAME.matt.appearance), look);
  assert.ok(await ev(() => GAME.matt.alt.face.visible && GAME.matt.style.visible && !GAME.matt.mesh.hair.visible));
  await verify(true);
  await shot('address');
  await ev(() => GAME.auto(1));
  await p.waitForFunction(() => GAME.S.state === 'result');
  if (!phone) {
    await load();
    await tap('#play button');
    await tap('#playerCount [value="2"]');
    await p.fill('[data-player="0"]', 'Matt Lojko');
    await p.fill('[data-player="1"]', 'Alex');
    await tap('[data-outfit="1"]');
    await p.waitForSelector('[data-act=outfitBack]');
    assert.deepEqual(await ev(() => GAME.matt.appearance), look);
    await tap('[data-act=outfitBack]');
    await tap('[data-act=start]'); await p.waitForFunction(() => GAME.S.state === 'fly'); await tap('#intro');
    await p.waitForFunction(() => GAME.S.state === 'address');
    for (const seat of [0, 1]) {
      assert.equal(await ev(() => GAME.seat), seat);
      await verify(seat === 1);
      assert.equal(await ev(() => GAME.matt.appearance.face), seat ? 'strong' : 'matt');
      await ev(() => GAME.auto(1));
      await p.waitForFunction(() => ['flight', 'result'].includes(GAME.S.state));
      await ev(() => { GAME.S.skip = true; });
      await p.waitForFunction(() => GAME.S.state === 'result');
      await ev(() => GAME.proceed());
      await p.waitForFunction(() => GAME.S.state === 'address');
    }
    assert.equal(await ev(() => GAME.matt.appearance.face), 'matt');
    assert.equal(await ev(() => GAME.matt.mesh.face.visible && !GAME.matt.alt && !GAME.matt.style), true);
    await verify(false);
    await ev(() => GAME.title());
    await p.waitForFunction(() => GAME.matt.appearance.face === 'strong');
    await verify(true);
    assert.equal(await p.title(), 'Alex’s Driving Range');
    console.log('two player handoff and return to the selected golfer passed');
  }
  assert.deepEqual(errors, []);
  console.log(phone ? 'phone' : 'desktop', 'preview, save, cancel, clothing, reload and course shot passed');
  await p.close();
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try { for (const phone of [true, false]) await check(browser, phone); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
