// Run with Playwright and Chrome. SHOTS can point at a directory for visual checks.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const clubs = { mizuno:'Mizuno Pro 241', wilson:'Wilson Staff Model CB', ping:'PING G430', cobra:'Cobra KING Tour Black' };

async function check(browser, phone) {
  const p = await browser.newPage({ viewport:phone ? {width:390,height:844} : {width:1280,height:780}, isMobile:phone, hasTouch:phone });
  p.setDefaultTimeout(65000);
  const errors = [], tap = sel => phone ? p.tap(sel) : p.click(sel);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && /WebGL|shader/i.test(m.text())) errors.push(m.text()); });
  const photo = async (name, delay = 0) => {
    if (!process.env.SHOTS) return;
    if (delay) await p.waitForTimeout(delay);
    await p.screenshot({path:path.join(process.env.SHOTS,name+(phone?'-phone':'')+'.jpg'),quality:95});
  };
  await p.addInitScript(() => {
    if (!localStorage.getItem('lojko-range-v1')) localStorage.setItem('lojko-range-v1',
      JSON.stringify({ v:3, asked:true, talk:false, wind:'calm', quality:'low', season:'summer', seasonPick:true }));
  });
  const ready = () => p.waitForSelector('body:not(.loading) #play button', {timeout:120000});
  const choose = async name => {
    await tap('#title [data-open=players]');
    await tap('#profiles button:has-text("'+name+'")');
    await p.waitForSelector('[data-act=profileGear]');
  };
  const checkWidth = () => p.evaluate(() => {
    const el = document.getElementById('panel');
    return el.scrollWidth <= el.clientWidth + 1;
  });
  const team = phone ? 'packGolf' : 'panthers', set = phone ? 'wilson' : 'mizuno';
  const player = phone ? 'Matt Lojko' : 'David Lojko';
  await p.goto(url); await ready(); await choose(player);
  if (!phone) {
    // Different profiles share iron geometry but keep their own club IDs and fits.
    const failures = await p.evaluate(keys => {
      const bad = [];
      for (const preset of ['matt','david','eddie','john']) {
        const base = Golf.clubsFor({preset}).map(c=>c.id);
        for (const key of keys) {
          const gear = {clubs:key}, bag = Golf.clubsFor({preset},gear);
          if (bag !== Golf.clubsFor({preset},gear) || bag.map(c=>c.id).join() !== base.join()) bad.push([preset,key]);
          for (const c of bag.filter(c=>c.type==='iron')) {
            const geom = Golf.head(c);
            if (!Number.isFinite(c.fit.back) || c.model !== key+'-'+c.id ||
              Object.values(geom.attributes).some(a => !a.array.every(Number.isFinite))) bad.push([preset,key,c.id]);
          }
        }
      }
      return bad;
    }, Object.keys(clubs));
    assert.deepEqual(failures,[]);
  }
  await tap('[data-act=profileGear]');
  const initial = await p.inputValue('#setClubs');
  const table = () => p.locator('#gearCarry td:last-child').allTextContents();
  const stock = await table();
  for (const [id,label] of Object.entries(clubs)) {
    await p.selectOption('#setClubs',id);
    assert.equal(await p.textContent('.gear b'),label);
    assert.deepEqual(await table(),stock);
    assert.ok(await checkWidth());
    await photo(id,150);
    await tap('.gear button:has-text("Putter")');
    assert.ok((await p.textContent('.gear b')).startsWith(label.split(' ')[0]));
  }
  await tap('[data-act=profileBack]');
  await tap('[data-act=profileGear]');
  assert.equal(await p.inputValue('#setClubs'),initial);
  await tap('.bagStyles [value='+team+']');
  const brand = phone ? 'NC State Golf' : 'Carolina Panthers';
  assert.equal(await p.textContent('.gear b'),brand+' stand bag');
  if (!phone) assert.ok(await p.evaluate(() => {
    const view = document.getElementById('gearView').getBoundingClientRect();
    const panel = document.getElementById('panel').getBoundingClientRect();
    return view.top >= panel.top && view.bottom <= panel.bottom;
  }));
  await photo(team+'-bag',150);
  await tap('.gear button:has-text("Covers")');
  assert.equal(await p.textContent('.gear b'),brand+' headcovers');
  await photo(team+'-covers',150);
  await p.selectOption('#setClubs',set);
  await tap('#saveGear');
  await tap('[data-act=profileDress]');
  await tap('[data-team='+team+']');
  assert.equal(await p.locator('[data-look]').count(), phone ? 6 : 4);
  for (const name of phone ? ['NC State Golf','Wolfpack tee'] : ['Panthers home','Panthers blue']) {
    await tap('[data-look]:has-text("'+name+'")');
    await p.waitForSelector('.wear:not(.busy)');
    assert.ok(await checkWidth());
    await photo(name.replaceAll(' ','-'),650);
  }
  await tap('[data-tab=covers]');
  assert.equal(await p.getAttribute('[data-cover][aria-pressed=true]','data-cover'),'match');
  await photo(team+'-match',600);
  await tap('[data-act=profileBack]'); await tap('#panel [data-act=close]');
  await p.reload(); await ready();
  assert.equal(await p.evaluate(() => Wardrobe.worn.shirt.k),'tee');
  assert.equal(await p.evaluate(() => Golf.clubAtlas().set.name),clubs[set].split(' ')[0]);
  await tap('[data-open=practice]'); await tap('[data-mode=practice]');
  await p.waitForFunction(() => GAME.S.state==='address');
  await tap('#clubNow');
  assert.match(await p.textContent('#clubs'),phone ? /Staff CB 7 iron/ : /Pro 241 7 iron/);
  await photo(team+'-picker');
  const id = phone ? '7i' : '4i';
  await tap('[data-club="'+id+'"]');
  assert.equal(await p.evaluate(() => GAME.matt.spec.model), set+'-'+id);
  await photo(team+'-address',400);
  await p.waitForFunction(() => GAME.auto());
  await p.waitForFunction(() => GAME.S.state==='flight' || GAME.S.state==='result');
  await photo(team+'-swing');
  await p.evaluate(() => { GAME.S.skip = true; });
  await p.waitForFunction(() => GAME.S.state==='result');
  await p.evaluate(() => GAME.title());
  await choose('John Lojko');
  await tap('[data-act=profileGear]');
  assert.equal(await p.inputValue('#setClubs'),'titleist');
  assert.equal(await p.inputValue('.bagStyles :checked'),'tour');
  await tap('[data-act=profileBack]'); await tap('#panel [data-act=close]');
  await choose(player); await tap('[data-act=profileGear]');
  assert.equal(await p.inputValue('#setClubs'),set);
  assert.equal(await p.inputValue('.bagStyles :checked'),team);
  assert.deepEqual(errors,[]);
  await p.close();
  console.log(player, 'four sets, previews, team filters, matching covers, reload, swing and player change passed');
}
(async () => {
  const browser = await chromium.launch({channel:'chrome',args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
  try { for (const phone of [false,true]) await check(browser,phone); }
  finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode=1;});
