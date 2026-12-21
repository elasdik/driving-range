// PLAYWRIGHT=<module> node tests/foursome.test.cjs [url]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11'] });
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } }), errors = [];
    p.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
    const ev = (f, a) => p.evaluate(f, a), tap = s => p.click(s), state = s => p.waitForFunction(s => GAME.S.state === s, s);
    const photo = async n => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, n + '.jpg') }); };
    const load = async () => {
      await p.goto(url); await p.waitForSelector('body:not(.loading) #play button', { timeout: 90000 });
      await ev(() => { GAME.save.talk = false; GAME.save.asked = true; GAME.save.wind = 'calm'; });
    };
    const quit = async () => { await tap('#btnMenu'); await tap('[data-act=title]'); };
    const skip = async () => { await state('fly'); await tap('#intro'); };
    const start = async () => { await tap('[data-act=start]'); await skip(); await state('address'); };
    const auto = async () => {
      await state('address'); await ev(() => GAME.auto());
      await p.waitForFunction(() => ['flight', 'result'].includes(GAME.S.state));
      await ev(() => { GAME.S.skip = true; }); await state('result');
      const next = await ev(() => GAME.S.next); await ev(() => GAME.proceed()); return next;
    };
    await load(); await tap('[data-open=players]'); await p.fill('#newPlayer', 'Alex'); await tap('#addPlayer button');
    await tap('#ballColors input[value="4"]'); await tap('.personalBag summary'); await tap('[data-include="D"]');
    await photo('profile'); await tap('[data-act=profileDress]'); await tap('[data-look="1"]');
    await p.waitForSelector('.wear:not(.busy)'); await tap('[data-act=profileBack]'); await tap('[data-act=close]');
    await load(); await tap('#play button'); await p.selectOption('#soloPlayer', { label: 'Alex' }); await start();
    assert.equal(await ev(() => GAME.round.solo), 'Alex');
    assert.equal(await ev(() => Wardrobe.worn.hat.k), 'cap');
    await tap('#clubNow'); assert.equal(await p.locator('[data-club=D]').count(), 0); await tap('[data-club="7i"]');
    // Putt twice without holing out. No course shot may leave a static range ball.
    await ev(() => { const q = GAME.S.pin; GAME.S.next = { x: q.x + 5, z: q.z, lie: 'green' }; GAME.ready(); });
    for (let i = 0; i < 2; i++) {
      const start = await ev(() => {
        const s = GAME.S, pos = [s.at.x, s.at.z];
        s.out = { dist: 1.1, face: 0, aim: s.aim }; GAME.strike(); s.skip = true; return pos;
      });
      await state('result'); await ev(() => GAME.proceed()); await state('address');
      const result = await ev(() => {
        const balls = [];
        GAME.stage.traverseVisible(m => { if (m.geometry === GAME.W.ballGeo && (!m.isInstancedMesh || m.count)) balls.push([m.position.x, m.position.z]); });
        return { staticCount: GAME.W.hitN, balls, at: [GAME.S.at.x, GAME.S.at.z] };
      });
      assert.equal(result.staticCount, 0); assert.deepEqual(result.balls, [result.at]); assert.notDeepEqual(result.at, start);
    }
    assert.equal(await ev(() => JSON.parse(localStorage.getItem(Players.KEY)).find(p => p.name === 'Alex').stats.putts), 2);
    console.log('Profile reload, wardrobe, clubs, statistics and two single-ball putts passed');
    await quit(); await tap('#play button'); await tap('#playerCount [value="4"]');
    for (const [i, name] of ['Alex', 'Bill', 'Jo', 'Ron'].entries()) await p.fill('[data-player="' + i + '"]', name);
    await tap('[value=scramble]');
    await p.setViewportSize({ width: 360, height: 740 });
    await tap('[data-outfit="2"]'); await p.waitForSelector('.wear');
    assert.equal(await p.textContent('.wear h2'), 'Jo');
    await tap('[data-look="3"]'); await p.waitForSelector('.wear:not(.busy)'); await tap('[data-act=outfitBack]');
    await p.waitForSelector('#playerNames');
    assert.equal(await p.inputValue('[data-player="2"]'), 'Jo');
    assert.ok(await p.isChecked('[value=scramble]'));
    const tops = await ev(() => [...document.querySelectorAll('[data-outfit] svg')].map(s => s.style.fill));
    assert.equal(new Set(tops).size, 4);
    assert.ok(await ev(() => document.querySelector('#panel').scrollWidth <= document.querySelector('#panel').clientWidth));
    await photo('outfits'); await p.setViewportSize({ width: 1280, height: 800 });
    await tap('[data-outfit="1"]'); await p.waitForSelector('[data-act=outfitBack]');
    await p.keyboard.press('Escape'); await p.waitForSelector('#playerNames');
    assert.ok(await p.isChecked('[value=scramble]'));
    await photo('teams'); await start();
    const checkOutfit = async () => {
      await p.waitForFunction(() => Wardrobe.worn && Players.top(Wardrobe.worn) === Players.top(GAME.round.outfits[GAME.seat]));
      return ev(() => Players.top(Wardrobe.worn));
    };
    const firstShirt = await checkOutfit();
    assert.equal(firstShirt, '#cc0000');
    const colors = [];
    for (let i = 0; i < 2; i++) {
      colors.push(await ev(() => document.querySelector('#turnBadge b').style.backgroundColor));
      if (i === 0) await auto();
    }
    assert.notEqual(colors[0], colors[1]); assert.equal(await ev(() => GAME.seat), 1);
    assert.notEqual(await checkOutfit(), firstShirt);
    await photo('partner'); const second = await auto();
    await p.waitForSelector('#ballChoices'); await photo('choice');
    await tap('[data-act=title]'); await load(); await tap('#play button'); await tap('[data-act=resumeGroup]'); await skip();
    await tap('[data-ball="1"]'); await state('address'); assert.equal(await ev(() => GAME.seat), 2);
    await checkOutfit();
    assert.equal(await ev(() => Wardrobe.worn.jacket.k), 'puff');
    assert.equal(await ev(() => JSON.parse(localStorage.getItem(Players.KEY)).find(p => p.name === 'Jo').outfit.jacket), undefined);
    await auto(); await checkOutfit(); await auto(); await tap('[data-ball="0"]'); await state('address');
    assert.equal(await checkOutfit(), firstShirt);
    console.log('Phone outfit picker, four unique outfits, turn changes and round-only outfit reload passed');
    assert.deepEqual(await ev(() => [GAME.seat, GAME.S.at.x, GAME.S.at.z]), [0, second.x, second.z]);
    assert.equal(await ev(() => GAME.S.stroke), 1);
    await tap('#turnBadge'); assert.equal(await p.locator('.playerCards details').count(), 2);
    await tap('[data-act=close]'); await quit();
    console.log('Scramble partners, colors, mid-choice save and reload, chosen spots and team cards passed');
    await tap('#play button'); await tap('#playerCount [value="2"]');
    await p.fill('[data-player="1"]', 'Jo'); await tap('[value=traditional]');
    await p.selectOption('#courses', 'champions'); await start();
    const a = await auto(), c = await auto();
    const q = await ev(() => ({ x: GAME.S.pin.x, z: GAME.S.pin.z }));
    const away = pt => Math.hypot(pt.x - q.x, pt.z - q.z);
    assert.equal(await ev(() => GAME.seat), away(a) >= away(c) ? 0 : 1);
    console.log('Traditional away player passed');
    assert.deepEqual(errors, []);
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
