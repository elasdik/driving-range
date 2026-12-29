// Check the selectable golfer, the saved home screen and on-course player changes.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;

async function check(browser, phone) {
  const p = await browser.newPage({ isMobile:phone, hasTouch:phone,
    viewport:phone ? { width:390,height:844 } : { width:1344,height:825 } });
  p.setDefaultTimeout(65000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type()==='error' && /shader|WebGL/i.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => localStorage.getItem('lojko-range-v1') ||
    localStorage.setItem('lojko-range-v1', JSON.stringify({
      v:3, asked:true, talk:false, wind:'calm', season:'summer', seasonPick:true
    })));
  const tap = selector => phone ? p.tap(selector) : p.click(selector);
  const capture = async name => {
    if (process.env.SHOTS) await p.screenshot({
      path:path.join(process.env.SHOTS,'david-'+name+(phone?'-phone':'')+'.jpg'), quality:97
    });
  };
  const ready = () => p.waitForSelector('body:not(.loading) #play button', { timeout:120000 });
  const state = s => p.waitForFunction(s => GAME.S.state === s, s);
  const david = async () => {
    await p.waitForFunction(() => GAME.matt.alt?.face.name === 'male-david-face' && window.Wardrobe?.worn?.shirt.c === '#98bbe3');
    assert.deepEqual(await p.evaluate(() => {
      const g = GAME.matt;
      return [g.alt.face.visible, g.alt.teeth.visible, g.style.name, g.glasses.visible,
        !!g.shades?.visible, Wardrobe.worn.hat.k, Golf.clubAtlas().set.iron];
    }), [true,true,'crew-hair',true,false,'none','AP2']);
    assert.deepEqual(errors, []);
  };
  const home = async () => {
    await p.waitForFunction(() => !document.querySelector('#panel').open &&
      document.querySelector('#title [data-owner]').textContent === 'David Lojko’s');
    assert.equal(await p.title(),'David Lojko’s Driving Range');
    await david();
  };
  const swing = async () => {
    await p.evaluate(() => GAME.auto(1));
    await p.waitForFunction(() => ['flight','result'].includes(GAME.S.state));
    await p.evaluate(() => { GAME.S.skip = true; });
    await state('result');
  };
  await p.goto(url); await ready();
  await tap('#title [data-open=players]');
  await p.waitForSelector('#profiles button:has-text("David Lojko") canvas');
  assert.deepEqual((await p.locator('#profiles b').allTextContents()).slice(0,3), ['Matt Lojko','Eddie Hayes','David Lojko']);
  await capture('roster');
  await tap('#profiles button:has-text("David Lojko")');
  await tap('[data-act=close]');
  await home();
  await capture('home');
  await p.reload(); await ready(); await home();
  await tap('[data-open=practice]');
  assert.equal(await p.textContent('#practicePlayer option:checked'),'David Lojko');
  await tap('[data-mode=practice]');
  await state('address'); await david(); await swing();
  await p.evaluate(() => GAME.title()); await home();
  await tap('#play button');
  assert.equal(await p.inputValue('#soloPlayer'),'David Lojko');
  await tap('[data-act=start]'); await state('fly'); await tap('#intro'); await state('address');
  await david(); await capture('tee'); await swing();
  await p.evaluate(() => GAME.title()); await home();
  console.log(phone ? 'Phone' : 'Desktop','roster, reload, practice and solo play passed');
  if (!phone) {
    await tap('#play button');
    await tap('#playerCount [value="3"]');
    for (const [seat,name] of ['Matt Lojko','Eddie Hayes','David Lojko'].entries())
      await p.fill('[data-player="'+seat+'"]',name);
    await tap('[data-act=start]'); await state('fly'); await tap('#intro');
    for (const [seat,face] of ['matt','eddie','david'].entries()) {
      await state('address');
      assert.deepEqual(await p.evaluate(() => [GAME.seat,GAME.matt.appearance.face,
        !!GAME.matt.shades?.visible, !!GAME.matt.glasses?.visible]),[seat,face,seat===1,seat===2]);
      if (seat===2) await david();
      await swing();
      if (seat<2) await p.evaluate(() => GAME.proceed());
    }
    await p.evaluate(() => GAME.title()); await home();
    console.log('All three local golfers took a turn');
  }
  await tap('#title [data-open=players]');
  await tap('#profiles button:has-text("Matt Lojko")');
  await tap('[data-act=close]');
  await p.waitForFunction(() => GAME.matt.appearance.face==='matt' && !GAME.matt.glasses.visible);
  assert.equal(await p.title(),'Matt Lojko’s Driving Range');
  assert.deepEqual(errors, []);
  await p.close();
}
(async () => {
  const browser = await chromium.launch({channel:'chrome',args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
  try { for (const phone of [false,true]) await check(browser,phone); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
