// Play through the public player selectors with Chrome. SHOTS is optional.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const expected = { D: 230, '3W': 225, '7W': 215, '5H': 200, '6i': 180, '7i': 165, '8i': 145,
  '9i': 135, PW: 120, 52: 100, 56: 85, 60: 75 };

async function check(browser, phone) {
  const p = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1344, height: 825 },
    isMobile: phone, hasTouch: phone });
  const errors = [];
  p.on('pageerror', e => { console.error(e.stack); errors.push(e.message); });
  p.on('console', m => { if (m.type() === 'error' && /SHADER/.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => localStorage.getItem('lojko-range-v1') || localStorage.setItem('lojko-range-v1', JSON.stringify({
    v: 2, asked: true, talk: false, wind: 'calm', season: 'summer', seasonPick: true
  })));
  const tap = q => phone ? p.tap(q) : p.click(q);
  const state = s => p.waitForFunction(s => GAME.S.state === s, s, { timeout: 60000 });
  const capture = async name => {
    if (!process.env.SHOTS) return;
    await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(process.env.SHOTS, name + (phone ? '-phone' : '') + '.jpg'), quality: 93 });
  };
  const checkPlayer = async () => {
    const view = await p.evaluate(() => ({
      face: GAME.matt.alt?.face.name, hair: GAME.matt.style?.name,
      shades: GAME.matt.shades?.visible, teeth: GAME.matt.alt?.teeth?.visible,
      ball: GAME.stage.children.find(o => o.isMesh && !o.isInstancedMesh && o.geometry === GAME.W.ballGeo).material.name,
      clubs: Golf.clubAtlas().set.iron, kit: Wardrobe.worn,
      carries: Object.fromEntries(Object.entries(GAME.carry).map(([k,v]) => [k, Math.round(v)]))
    }));
    assert.equal(view.face, 'male-eddie-face');
    assert.equal(view.shades, true);
    assert.equal(view.teeth, true);
    assert.equal(view.hair, 'sweptback-hair');
    assert.equal(view.ball, 'TP5x');
    assert.equal(view.clubs, 'P790');
    assert.deepEqual([view.kit.hat.k, view.kit.hat.c, view.kit.hat.l], ['cap', '#782f40', 'fsu']);
    assert.deepEqual([view.kit.shirt.k, view.kit.shirt.c, view.kit.shirt.l], ['polo', '#782f40', 'fsu']);
    assert.deepEqual([view.kit.legs.k,view.kit.legs.c,view.kit.shoes.c], ['shorts','#15233f','#ffffff']);
    for (const [id, d] of Object.entries(expected)) assert.equal(view.carries[id], d, id);
    assert.ok(!('21H' in view.carries));
  };
  const play = async () => {
    await p.evaluate(() => GAME.auto(1));
    await p.waitForFunction(() => ['flight','result'].includes(GAME.S.state));
    await p.evaluate(() => { GAME.S.skip = true; });
    await state('result');
    assert.deepEqual(errors, []);
  };
  await p.goto(url);
  await p.waitForSelector('body:not(.loading) #play button', { timeout: 120000 });
  await tap('#title [data-open=players]');
  await p.waitForSelector('#profiles button:has-text("Eddie Hayes") canvas');
  assert.deepEqual((await p.locator('#profiles b').allTextContents()).slice(0,2), ['Matt Lojko','Eddie Hayes']);
  await capture('eddie-roster');
  const eddieHome = async () => {
    await p.waitForFunction(() => !document.querySelector('#panel').open && GAME.matt.appearance.face === 'eddie'
      && document.querySelector('#title [data-owner]').textContent === 'Eddie Hayes’' && window.Wardrobe?.worn?.hat.l === 'fsu');
    assert.equal(await p.title(), 'Eddie Hayes’ Driving Range');
    assert.equal(await p.textContent('#loading [data-owner]'), 'Eddie Hayes’');
    await checkPlayer();
  };
  await tap('#profiles button:has-text("Eddie Hayes")');
  await tap('[data-act=close]');
  await eddieHome();
  await capture('eddie-home');
  await tap('#play button');
  assert.equal(await p.inputValue('#soloPlayer'), 'Eddie Hayes');
  await p.selectOption('#soloPlayer', {label:'Matt Lojko'});
  await p.waitForFunction(() => GAME.matt.appearance.face === 'matt');
  await p.selectOption('#soloPlayer', {label:'Eddie Hayes'});
  await tap('[data-act=close]');
  await eddieHome();
  await tap('#title [data-open=players]');
  await tap('#profiles button[aria-current=true]:has-text("Eddie Hayes")');
  await tap('[data-act=profileLook]');
  await tap('[data-tab=face]');
  await p.waitForSelector('[data-pick=eddie][aria-pressed=true]');
  await p.waitForSelector('[data-pick=mirror][aria-pressed=true]');
  await capture('eddie-face');
  await tap('[data-field=eyewear][data-pick=none]');
  await p.waitForFunction(() => !GAME.matt.shades.visible);
  await capture('eddie-smile');
  await tap('[data-act=profileBack]');
  await tap('[data-act=profileDress]');
  const outfit = label => tap('[data-look]:has-text("' + label + '")');
  await outfit('Eddie at the coast');
  await p.waitForFunction(() => Wardrobe.worn.hat.l === 'admirals' && GAME.matt.shades.visible);
  assert.deepEqual(await p.evaluate(() => [Wardrobe.worn.shirt.c, Wardrobe.worn.shirt.d]), ['#ffffff','#ffffff']);
  await capture('eddie-coast');
  await outfit('FSU game day');
  await p.waitForFunction(() => Wardrobe.worn.hat.l === 'fsu');
  await capture('eddie-fsu');
  await tap('[data-act=profileBack]');
  await tap('[data-act=profileGear]');
  assert.equal(await p.inputValue('#setClubs'), 'hayes');
  assert.equal(await p.inputValue('#setCovers'), 'fsu');
  assert.equal(await p.inputValue('#setBall'), 'tp5x');
  assert.equal(await p.inputValue('.bagStyles :checked'), 'fsu');
  assert.match(await p.textContent('#gearFeel'), /SIM2 Max.*P790.*Odyssey Ai-ONE 7S/);
  for (const [i,label] of ['bag','covers','irons','putter','ball'].entries()) {
    await tap('.gear nav button:nth-child(' + (i+1) + ')');
    await capture('eddie-' + label);
    if (i === 3) assert.match(await p.textContent('.gear b'), /Odyssey Ai-ONE 7S/);
  }
  await tap('#saveGear');
  await p.reload();
  await p.waitForSelector('body:not(.loading) #play button', { timeout: 120000 });
  await eddieHome();
  await tap('[data-open=practice]');
  assert.equal(await p.textContent('#practicePlayer option:checked'), 'Eddie Hayes');
  await tap('[data-mode=practice]');
  await state('address');
  await checkPlayer();
  await tap('#clubNow');
  await capture('eddie-clubs');
  assert.equal(await p.locator('#clubs button').count(), 12);
  assert.match(await p.textContent('#clubs'), /SIM2 Max.*TaylorMade 3 wood.*TaylorMade 7 wood/);
  await tap('[data-club="3W"]');
  assert.equal(await p.evaluate(() => Bag.group.inUse), '3W');
  await play();
  await p.evaluate(() => GAME.title());
  await eddieHome();
  console.log('Roster, home golfer, gear, reload and practice passed');

  for (const [query, id, tee, hole] of [['Sawgrass','sawgrass','players',17], ['Lofoten','lofoten','white',2]]) {
    await tap('#play button');
    await p.selectOption('#soloPlayer', { label: 'Eddie Hayes' });
    await p.waitForFunction(() => GAME.matt.appearance.face === 'eddie' && !document.querySelector('#soloStatus').textContent);
    await p.fill('#courseSearch', query);
    assert.equal(await p.inputValue('#courses'), id);
    await tap('#courseTees [value="' + tee + '"]');
    await capture('eddie-' + id + '-setup');
    await tap('[data-act=start]');
    await state('fly'); await tap('#intro'); await state('address');
    await checkPlayer();
    await tap('#btnHole'); await tap('#holes [data-hole="' + hole + '"]');
    await state('fly'); await tap('#intro'); await state('address');
    assert.deepEqual(await p.evaluate(() => [GAME.round.id, GAME.S.hole.n, GAME.S.hole.par]), [id, hole, 3]);
    await capture('eddie-' + id);
    await tap('#clubNow');
    assert.equal(await p.locator('#clubs button').count(), 13);
    await tap('[data-club=PT]');
    assert.equal(await p.evaluate(() => GAME.matt.club.userData.club.model), '7s');
    await tap('#clubNow'); await tap('[data-club="8i"]');
    await play();
    await p.evaluate(() => GAME.title());
    console.log(id, hole, 'Eddie played and returned to menu');
  }
  if (!phone) {
    await tap('#play button');
    await tap('#playerCount [value="2"]');
    assert.equal(await p.inputValue('[data-player="0"]'), 'Eddie Hayes');
    await p.fill('[data-player="0"]', 'Matt Lojko');
    await p.fill('[data-player="1"]', 'Eddie Hayes');
    await tap('[data-act=start]'); await state('fly'); await tap('#intro');
    for (const seat of [0,1,0]) {
      await state('address');
      assert.equal(await p.evaluate(() => GAME.seat), seat);
      if (seat) await checkPlayer();
      else {
        assert.equal(await p.evaluate(() => GAME.matt.shades?.visible), false);
        assert.deepEqual(await p.evaluate(() => [Math.round(GAME.carry['7i']), GAME.carry['3W'], Golf.clubAtlas().set.iron]), [140, undefined, 'AP2']);
      }
      await play();
      await p.evaluate(() => GAME.proceed());
    }
    await p.evaluate(() => GAME.title());
    await eddieHome();
  }
  await tap('#title [data-open=players]');
  await tap('#profiles button:has-text("Matt Lojko")');
  await tap('[data-act=close]');
  await p.waitForFunction(() => GAME.matt.appearance.face === 'matt' && !GAME.matt.shades.visible);
  assert.equal(await p.textContent('#title [data-owner]'), 'Matt Lojko’s');
  assert.equal(await p.title(), 'Matt Lojko’s Driving Range');
  assert.deepEqual(errors, []);
  await p.close();
  console.log(phone ? 'Phone passed' : 'Desktop and multiplayer passed');
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try { for (const phone of [false,true]) await check(browser,phone); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
