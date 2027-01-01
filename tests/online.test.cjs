// Run against the game files and a local Worker. An explicit URL tests a release.
// FULL=1 continues through the 18th with short putts after the first hole.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const live = process.argv[2], root = path.resolve(__dirname, '..');
const url = live || 'https://elasdik.github.io/driving-range/';
const service = 'https://driving-range-requests.cinemarked.chatgpt.site';
const errors = [];
const ready = p => p.waitForSelector('body:not(.loading) #onlinePlay', { timeout:120000 });
const state = (p,s) => p.waitForFunction(s => GAME.S.state === s, s, { timeout:70000 });
const shot = async (p,name) => {
  if (process.env.SHOTS) await p.screenshot({ path:path.join(process.env.SHOTS,name+'.jpg'),quality:90 });
};
async function session(browser, phone) {
  const p = await browser.newPage({ serviceWorkers:'block', isMobile:phone, hasTouch:phone,
    viewport:phone ? { width:390,height:844 } : { width:1280,height:720 } });
  p.setDefaultTimeout(40000);
  p.on('pageerror', e => { errors.push(e.message); console.error(e.message,e.stack?.slice(0,280)); });
  p.on('console', m => { if (m.type()==='error' && /Error:|shader|WebGL/i.test(m.text())) console.error(m.text().slice(0,200)); });
  await p.addInitScript(() => {
    if (!localStorage.getItem('lojko-range-v1')) localStorage.setItem('lojko-range-v1',JSON.stringify({
      v:3, quality:'low', asked:true, talk:false, season:'winter', seasonPick:true, weather:'rain', wind:'calm',
      nine:true, bests:{pebble:39}
    }));
  });
  if (!live) {
    await p.route('https://elasdik.github.io/driving-range/**', async route => {
      const file = new URL(route.request().url()).pathname.slice('/driving-range/'.length) || 'index.html';
      const src = path.resolve(root,decodeURIComponent(file));
      if (!src.startsWith(root+path.sep)) return route.abort();
      await route.fulfill({path:src}).catch(()=>route.abort());
    });
    await p.route(service+'/**',async route => {
      const req = route.request(), endpoint = new URL(req.url()).pathname;
      assert.ok(['/activity','/rooms'].includes(endpoint));
      const response = await fetch('http://127.0.0.1:8874'+endpoint, { method:req.method(), body:req.postData(),
        headers:{Origin:'https://elasdik.github.io','Content-Type':'application/json'} });
      const raw = await response.text();
      if (response.status >= 400) console.error('Worker error',endpoint,response.status,raw.slice(0,130));
      if (p.dropResponse && req.postDataJSON().action === 'shot') {
        p.dropResponse = false;
        return route.abort();
      }
      await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:raw});
    });
  }
  p.events = [];
  p.on('request',r=>{ if (r.url() === service+'/activity' && r.method()==='POST') p.events.push(r.postDataJSON().action); });
  return p;
}
async function enter(p) {
  await state(p,'fly');
  await p.click('#intro');
  await state(p,'address');
}
async function swing(p, tap=false) {
  if (tap) await p.evaluate(()=>{
    const {S} = GAME;
    S.next = { x:S.pin.x+.22, z:S.pin.z, lie:'green' };
    GAME.ready();
  });
  await p.waitForFunction(()=>GAME.auto());
  await state(p,'flight');
  await p.evaluate(()=>{ GAME.S.skip = true; });
  await state(p,'result');
  await p.evaluate(()=>GAME.proceed());
}
async function watch(p) {
  await p.waitForSelector('#replayTV:not([hidden])');
  assert.equal(await p.textContent('#replayTV strong'),'Online');
  await p.click('#replayStop');
}
async function finishRound(a,b) {
  const both = f => Promise.all([a,b].map(f));
  const score = p => p.evaluate(() => GAME.round.players.map(({scores,putts}) => [scores,putts]));
  for (let n=2;n<=18;n++) {
    await both(async p => {
      assert.equal(await p.evaluate(() => GAME.S.hole.n),n);
      assert.equal(await p.evaluate(() => GAME.round.count),18);
    });
    if (n===10 || n===18) await shot(a,'online-tee-'+n);
    await Promise.all([swing(a,true),watch(b)]);
    await both(p => p.waitForFunction(() => GAME.S.state==='address' && GAME.seat===1));
    await Promise.all([swing(b,true),watch(a)]);
    await both(p => p.waitForSelector(n===18 ? '[data-record-player]' : '[data-act=nexthole]'));
    const [host,guest] = await both(score);
    assert.deepEqual(host,guest);
    for (const [scores,putts] of host) {
      assert.equal(scores.length,18);
      assert.equal(scores.filter(x=>x!=null).length,n);
      assert.equal(putts[n-1],1);
    }
    if (n===9 || n===18) {
      await both(async p => {
        await p.click('.playerCards summary >> nth=0');
        assert.equal(await p.locator('.playerCards details[open] .sc-card').count(),2);
        if (n===9) assert.equal(await p.textContent('[data-act=nexthole]'),'Hole 10');
        else assert.equal(await p.textContent('#panel h2'),'Round complete');
      });
      await shot(a,'online-card-'+n);
      console.log('Matching cards through hole',n);
    }
    if (n===18) break;
    await both(async p => {
      if (p===b && n===9) {
        await p.reload(); await ready(p); await p.click('#onlinePlay');
        await p.click('[data-resume-room="0"]');
      } else await p.click('[data-act=nexthole]');
      await enter(p);
    });
  }
  await b.click('[data-record-player="1"]');
  assert.equal(await b.evaluate(()=>Scores.parse(localStorage.getItem(Scores.KEY)).cards[0].holes.length),18);
  await both(p=>p.click('[data-act=title]'));
}
async function run(browser,a,b) {
  await a.goto(url);
  await ready(a);
  assert.deepEqual(a.events,[]);
  await shot(a,'online-home');
  if (!live || process.env.TEST_ACTIVITY) {
    await a.click('#title [data-open=settings]');
    await a.click('[data-open=activity]');
    await a.fill('#shareName','QA session');
    await a.click('#shareToggle');
    await a.waitForSelector('.netNotice');
    assert.deepEqual(a.events,['open']);
    await a.reload(); await ready(a);
    assert.deepEqual(a.events,['open','open']);
  }
  await a.click('#onlinePlay');
  await a.selectOption('#netPlayer','John Lojko');
  assert.equal(await a.inputValue('#netHoles'),'18');
  assert.deepEqual(await a.evaluate(()=>GAME.save.bests),{'pebble-9':39});
  await a.selectOption('#netHoles','9');
  await a.selectOption('#netCourse','cradle');
  assert.equal(await a.inputValue('#netHoles'),'9');
  await a.selectOption('#netHoles','18');
  assert.ok(await a.isVisible('#netLaps'));
  await a.selectOption('#netCourse','pebble');
  assert.ok(await a.isHidden('#netLaps'));
  assert.equal(await a.inputValue('#netHoles'),'18');
  await a.fill('#netName','Host');
  await shot(a,'online-setup');
  await a.click('#netGo');
  await a.waitForSelector('#roomCode');
  const code = (await a.textContent('#roomCode')).replace('-','');
  assert.equal(code.length,10);
  assert.ok(await a.isDisabled('#onlineStart'));
  await b.goto(url+'#join='+code); await ready(b);
  await b.waitForSelector('#netCode:visible');
  assert.equal(await b.inputValue('#netCode'),code);
  await b.selectOption('#netPlayer','David Lojko');
  await b.fill('#netName','Guest');
  await shot(b,'online-join');
  await b.click('#netGo');
  await b.waitForSelector('#roomCode');
  for (const p of [a,b]) assert.match(await p.textContent('.netCourse'),/Pebble Beach · 18 holes/);
  await a.waitForSelector('#onlineStart:enabled');
  await shot(b,'online-lobby');
  await a.click('#onlineStart');
  await Promise.all([enter(a),enter(b)]);
  console.log('Host and guest loaded');
  const checkJohn = async p => assert.deepEqual(await p.evaluate(() =>
    [GAME.matt.alt?.face.name, GAME.matt.style?.name, GAME.matt.appearance.build, Wardrobe.worn.legs.k]),
    ['male-john-face','temples-hair','broad','pants']);
  await Promise.all([a,b].map(checkJohn));
  const condition = p=>p.evaluate(()=>[GAME.S.pin.x,GAME.S.pin.z,GAME.S.wind.x,GAME.S.wind.z,GAME.round.tee,GAME.round.day]);
  assert.deepEqual(await condition(a),await condition(b));
  assert.ok(await b.evaluate(()=>document.body.classList.contains('watching') && !GAME.auto()));
  await b.keyboard.press('Space');
  assert.equal(await b.evaluate(()=>GAME.S.state),'address');
  await shot(b,'online-watching');
  await shot(a,'online-playing');
  if (!live) a.dropResponse = true;
  await swing(a);
  await watch(b);
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>GAME.seat===1 && GAME.S.state==='address')));
  const checkDavid = async p => assert.deepEqual(await p.evaluate(() =>
    [GAME.matt.alt?.face.name,GAME.matt.glasses?.visible,Wardrobe.worn.shirt.c,
      Golf.clubAtlas().set.iron, Math.round(GAME.carry['4i']), Math.round(GAME.carry.D)]),
    ['male-david-face',true,'#98bbe3','Big Bertha',190,240]);
  await Promise.all([a,b].map(checkDavid));
  const positions = p=>p.evaluate(()=>GAME.round.progress[1].balls);
  assert.deepEqual(await positions(a),await positions(b));
  assert.ok((await positions(b))[0].stroke >= 1);
  console.log('Shared ball, remote replay and turn lock passed');
  await b.reload(); await ready(b); await b.click('#onlinePlay'); await b.click('[data-resume-room="0"]');
  await enter(b);
  assert.equal(await b.evaluate(()=>GAME.seat),1);
  const wear = p => p.evaluate(() => GAME.W.wearLayer.history.map(row => row.map(r=>[r.k,r.x,r.z,r.d,r.f])));
  assert.deepEqual(await wear(a),await wear(b));
  assert.equal((await wear(b)).length,1,'retry and reconnect preserve a single stroke');
  await checkDavid(b);
  assert.deepEqual(await positions(a),await positions(b));
  await b.click('#clubNow');
  await b.click('[data-club="4i"]');
  assert.equal(await b.evaluate(()=>GAME.matt.spec.model),'bertha-4i');
  await swing(b);
  await watch(a);
  await a.waitForFunction(()=>GAME.seat===0 && GAME.S.state==='address');
  assert.equal(await a.evaluate(()=>GAME.round.last.club),'4i');
  assert.deepEqual(await wear(a),await wear(b));
  assert.ok((await wear(a))[1].some(([k])=>k===0),'guest iron divot is visible to the host');
  await checkJohn(a);
  assert.equal(await a.evaluate(()=>GAME.carry['4i']),undefined);
  await swing(a,true);
  await watch(b);
  await b.waitForFunction(()=>GAME.seat===1 && GAME.S.state==='address');
  await checkDavid(b);
  const strokes = (await positions(b))[1].stroke;
  await swing(b,true);
  assert.equal(await b.evaluate(()=>GAME.matt.spec.model),'ping');
  await watch(a);
  await Promise.all([a,b].map(p=>p.waitForSelector('[data-act=nexthole]')));
  const score = p=>p.evaluate(()=>GAME.round.players.map(x=>[x.scores[0],x.putts[0]]));
  assert.deepEqual(await score(a),await score(b));
  assert.deepEqual((await score(a))[1],[strokes+1,1]);
  await shot(a,'online-card');
  console.log('Rejoin, putts and shared scorecards passed');
  await Promise.all([a,b].map(async p=>{await p.click('[data-act=nexthole]');await enter(p);}));
  assert.equal(await b.evaluate(()=>GAME.S.hole.n),2);
  if (process.env.FULL) await finishRound(a,b);
  else {
    await a.click('#btnMenu'); a.once('dialog',d=>d.accept()); await a.click('#closeMatch');
    await Promise.all([a,b].map(async p=>{
      await p.waitForSelector('#panel [data-open=online]');
      await p.click('#panel [data-act=close]');
    }));
  }
  await Promise.all([a,b].map(async p=>{
    assert.deepEqual(await p.evaluate(()=>[GAME.save.season,GAME.save.weather,GAME.save.wind,Object.keys(GAME.rounds).length]),['winter','rain','calm',0]);
  }));
  assert.deepEqual(b.events,[]);
  if (!live || process.env.TEST_ACTIVITY) {
    assert.deepEqual(a.events,['open','open','course']);
    await a.click('#title [data-open=settings]');
    await a.click('[data-open=activity]');
    await a.click('#shareToggle');
    await a.waitForFunction(()=>document.querySelector('#shareNote')?.textContent.includes('deleted'));
    await a.reload(); await ready(a);
    assert.deepEqual(a.events,['open','open','course','stop']);
  } else assert.deepEqual(a.events,[]);
  assert.deepEqual(errors,[]);
  console.log('Hole transition, close, local saves and activity privacy passed');
}
(async()=>{
  const browser = await chromium.launch({channel:'chrome',args:['--use-angle=d3d11','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  const a=await session(browser,false), b=await session(browser,true);
  try { await run(browser,a,b); }
  catch(e) {
    for (const p of [a,b]) {
      await shot(p,p===a?'error-a':'error-b').catch(()=>{});
      console.error(await p.evaluate(()=>[window.GAME?.S.state,window.GAME?.seat,document.querySelector('#panel h2')?.textContent,document.querySelector('#netNote')?.textContent,document.querySelector('#onlineStatus')?.textContent,document.hidden]).catch(()=>null));
    }
    throw e;
  } finally {
    // The final score screen has no Close button. Only remove this test
    // context's freshly created room, even if a check failed mid-round.
    if (process.env.FULL) await a.evaluate(async service => {
      const ticket = JSON.parse(localStorage.getItem('lojko-rooms-v1')||'[]')[0];
      if (!ticket) return;
      const {code,token} = ticket;
      const r = await fetch(service+'/rooms',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'close',code,token})});
      if (![204,404].includes(r.status)) throw Error('Could not close test room');
    },service);
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
