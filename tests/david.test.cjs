// Check the selectable golfer, the saved home screen and on-course player changes.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const roster = ['Matt Lojko','Eddie Hayes','David Lojko','John Lojko'];
const carries = [['D',240],['21H',200],['4i',190],['5i',180],['6i',170],['7i',160],
  ['8i',150],['9i',140],['PW',120],['56',70]];
async function check(browser, phone, player) {
  const name = player === 'john' ? 'John Lojko' : 'David Lojko';
  const portrait = '#profiles button:has-text("'+name+'")';
  const p = await browser.newPage({ isMobile:phone, hasTouch:phone,
    viewport:phone ? { width:390,height:844 } : { width:1344,height:825 } });
  p.setDefaultTimeout(65000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type()==='error' && /shader|WebGL/i.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => localStorage.getItem('lojko-range-v1') ||
    localStorage.setItem('lojko-range-v1', JSON.stringify({
      v:3, asked:true, talk:false, wind:'calm', season:'summer', seasonPick:true, quality:'low'
    })));
  const tap = selector => phone ? p.tap(selector) : p.click(selector);
  const capture = async name => {
    if (process.env.SHOTS) await p.screenshot({
      path:path.join(process.env.SHOTS,player+'-'+name+(phone?'-phone':'')+'.jpg'), quality:97
    });
  };
  const ready = () => p.waitForSelector('body:not(.loading) #play button', { timeout:120000 });
  const state = s => p.waitForFunction(s => GAME.S.state === s, s);
  const model = async (id = player) => {
    const john = id === 'john';
    await p.waitForFunction(id => GAME.matt.alt?.face.name === 'male-'+id+'-face' &&
      GAME.matt.style?.visible && window.Wardrobe?.worn?.legs.k === (id === 'john' ? 'pants' : 'shorts'), id);
    assert.deepEqual(await p.evaluate(() => {
      const g = GAME.matt;
      return [g.alt.face.visible, g.alt.teeth.visible, g.style.name, !!g.glasses?.visible,
        !!g.shades?.visible, Wardrobe.worn.hat.k, Golf.clubAtlas().set.iron];
    }), [true,true,john?'temples-hair':'crew-hair',!john,false,'none',john?'AP2':'Big Bertha']);
    const distances = await p.evaluate(() => Object.fromEntries(
      Object.entries(GAME.carry).map(([id,yd]) => [id,Math.round(yd)])));
    if (john) {
      assert.equal(distances.D,230);
      assert.equal(distances['4i'],undefined);
    } else assert.deepEqual(distances,Object.fromEntries(carries));
    assert.deepEqual(errors, []);
  };
  const home = async () => {
    await p.waitForFunction(name => !document.querySelector('#panel').open &&
      document.querySelector('#title [data-owner]').textContent === name+'’s', name);
    assert.equal(await p.title(),name+'’s Driving Range');
    await model();
    assert.equal(await p.evaluate(() => Wardrobe.worn.shirt.c),player==='john'?'#ffffff':'#98bbe3');
  };
  const swing = async () => {
    // A club click hides the dialog before its close event unblocks the swing.
    await p.waitForFunction(() => GAME.auto(1));
    await p.waitForFunction(() => ['flight','result'].includes(GAME.S.state));
    await p.evaluate(() => { GAME.S.skip = true; });
    await state('result');
  };
  await p.goto(url); await ready();
  await tap('#title [data-open=players]');
  await p.waitForSelector(portrait+' canvas');
  assert.deepEqual((await p.locator('#profiles b').allTextContents()).slice(0,roster.length), roster);
  await capture('roster');
  await tap(portrait);
  if (player === 'david') {
    await tap('.personalBag summary');
    assert.deepEqual(await p.locator('.personalBag input:disabled').evaluateAll(xs => xs.map(x=>x.dataset.include)),['56','PT']);
    assert.deepEqual(await p.locator('.personalBag small').allTextContents(),carries.map(([,y])=>y+' yd'));
    await p.locator('.personalBag').scrollIntoViewIfNeeded();
    await capture('distances');
    await tap('[data-act=profileGear]');
    assert.equal(await p.inputValue('#setClubs'),'bigBertha');
    assert.match(await p.textContent('#gearFeel'), /MAVRIK.*Callaway hybrid.*1994 Big Bertha.*56°.*PING mallet/);
    assert.deepEqual(await p.locator('#gearCarry td:last-child').allTextContents(),[...carries.map(([,y])=>y+' yd'),'—']);
    for (const [tab, caption] of [['Bag','Callaway stand bag'],['Irons','Callaway Big Bertha (1994)'],['Putter','PING mallet']]) {
      await tap('.gear nav button:has-text("'+tab+'")');
      assert.equal(await p.textContent('.gear b'),caption);
      await capture(tab.toLowerCase());
    }
    await tap('#saveGear');
  }
  await tap('[data-act=close]');
  await home();
  await capture('home');
  await p.reload(); await ready(); await home();
  await tap('[data-open=practice]');
  assert.equal(await p.textContent('#practicePlayer option:checked'),name);
  await tap('[data-mode=practice]');
  await state('address'); await model();
  if (player === 'david') {
    await tap('#clubNow');
    assert.deepEqual(await p.locator('#clubs button').evaluateAll(xs => xs.map(x=>[x.dataset.club,parseInt(x.querySelector('span').textContent)])),carries);
    assert.match(await p.textContent('#clubs'), /MAVRIK driver.*Callaway hybrid.*Big Bertha 4 iron.*Callaway 56°/);
    await capture('clubs');
    await tap('[data-club="4i"]');
    assert.deepEqual(await p.evaluate(()=>[GAME.matt.spec.model, Bag.group.inUse]), ['bertha-4i','4i']);
  }
  await swing();
  await p.evaluate(() => GAME.title()); await home();
  await tap('#play button');
  assert.equal(await p.inputValue('#soloPlayer'),name);
  await tap('[data-act=start]'); await state('fly'); await tap('#intro'); await state('address');
  await model(); await capture('tee');
  if (player === 'david') {
    await tap('#clubNow');
    assert.match(await p.getAttribute('[data-club="PT"]','aria-label'),/PING mallet putter/);
    await tap('[data-club="D"]');
    assert.equal(await p.evaluate(()=>GAME.matt.spec.model),'mavrik');
  }
  await swing();
  await p.evaluate(() => GAME.title()); await home();
  console.log(name,phone ? 'Phone' : 'Desktop','roster, reload, practice and solo play passed');
  if (!phone && player==='john') {
    await tap('#play button');
    await tap('#playerCount [value="4"]');
    for (const [seat,name] of roster.entries())
      await p.fill('[data-player="'+seat+'"]',name);
    await tap('[data-act=start]'); await state('fly'); await tap('#intro');
    for (const [seat,face] of ['matt','eddie','david','john'].entries()) {
      await state('address');
      assert.deepEqual(await p.evaluate(() => [GAME.seat,GAME.matt.appearance.face,
        !!GAME.matt.shades?.visible, !!GAME.matt.glasses?.visible]),[seat,face,seat===1,seat===2]);
      if (seat>=2) await model(face);
      await swing();
      if (seat<3) await p.evaluate(() => GAME.proceed());
    }
    await p.evaluate(() => GAME.title()); await home();
    console.log('All four local golfers took a turn');
  }
  await tap('#title [data-open=players]');
  await tap('#profiles button:has-text("Matt Lojko")');
  await tap('[data-act=close]');
  await p.waitForFunction(() => GAME.matt.appearance.face==='matt' && !GAME.matt.glasses?.visible);
  assert.equal(await p.title(),'Matt Lojko’s Driving Range');
  assert.deepEqual(errors, []);
  await p.close();
}
(async () => {
  const browser = await chromium.launch({channel:'chrome',args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
  try {
    for (const player of ['david','john'])
      for (const phone of [false,true]) await check(browser,phone,player);
  }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
