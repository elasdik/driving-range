// Local play, with real Chrome controls. PLAYWRIGHT=<module> node tests/multiplayer.test.cjs [url]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11'] });
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: true });
    const errors = [], ev = (f, a) => p.evaluate(f, a), tap = s => p.tap(s), state = s => p.waitForFunction(s => GAME.S.state === s, s);
    p.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
    const photo = async name => {
      if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, name + '.jpg'), quality: 85 });
    };
    const open = async () => {
      await p.goto(url); await p.waitForSelector('body:not(.loading) #play button', { timeout: 90000 });
      await ev(() => { GAME.save.talk = false; GAME.save.wind = 'calm'; });
      await tap('#play button');
      await p.waitForSelector('#playerCount');
    };
    const skip = async () => { await state('fly'); await tap('#intro'); await state('address'); };
    const current = () => ev(() => [GAME.seat, GAME.S.stroke, GAME.S.putts, GAME.S.lie, GAME.S.at.x, GAME.S.at.z]);
    const shot = async (putt = false) => {
      await state('address');
      await ev(putt => {
        if (putt) {
          const q = GAME.S.pin;
          GAME.S.next = { x: q.x + .22, z: q.z, lie: 'green' };
          GAME.ready();
        }
        GAME.auto();
      }, putt);
      await p.waitForFunction(() => ['flight', 'result'].includes(GAME.S.state));
      await ev(() => { GAME.S.skip = true; });
      await state('result');
      if (putt) assert.ok(await ev(() => GAME.S.over), 'tap-in finished the hole');
      const next = await ev(() => GAME.S.next);
      await ev(() => GAME.proceed());
      return next;
    };
    await open();
    assert.equal(await p.isVisible('#groupOptions'), false);
    await tap('#playerCount [value="2"]');
    await p.fill('[data-player="0"]', 'Alex & Sam');
    await tap('[data-act=start]');
    assert.ok(await p.isVisible('#groupError'));
    await p.fill('[data-player="1"]', 'Jo <b>');
    await tap('#courses [value=champions]');
    await p.waitForFunction(() => GAME.save.course === 'champions');
    assert.equal(await p.inputValue('[data-player="1"]'), 'Jo <b>');
    await photo('players');
    await tap('[data-act=start]'); await tap('[data-assist=normal]'); await skip();
    const tee = await current();
    assert.deepEqual(tee.slice(0, 4), [0, 0, 0, 'tee']);
    assert.match(await p.textContent('#turnBadge'), /Alex & Sam/);
    await photo('tee');
    const first = await shot();
    assert.deepEqual(await current(), [1, ...tee.slice(1)]);
    assert.match(await p.textContent('#turnBadge'), /Jo <b>/);
    const second = await shot();
    assert.deepEqual((await current()).slice(3), [first.lie, first.x, first.z]);
    assert.equal(await ev(() => GAME.S.shots.length), 1);
    await tap('#btnMenu'); await tap('[data-act=title]'); await open();
    await tap('[data-act=resumeGroup]'); await skip();
    assert.deepEqual(await current(), [0, 1, 0, first.lie, first.x, first.z]);
    await shot(true);
    assert.deepEqual(await current(), [1, 1, 0, second.lie, second.x, second.z]);
    await tap('#turnBadge'); assert.equal(await p.locator('.playerCards details').count(), 2);
    await tap('.playerCards section:first-child summary'); await photo('cards'); await tap('[data-act=close]');
    await tap('#btnHole'); await tap('[data-hole="8"]'); await skip();
    assert.deepEqual((await current()).slice(0, 4), [0, 0, 0, 'tee']);
    await tap('#btnHole'); await tap('[data-hole="1"]'); await skip();
    assert.deepEqual(await current(), [1, 1, 0, second.lie, second.x, second.z]);
    await shot(true); await p.waitForSelector('[data-act=nexthole]');
    assert.deepEqual(await ev(() => GAME.round.players.map(p => [p.scores[0], p.putts[0]])), [[2, 1], [2, 1]]);
    await tap('[data-act=nexthole]'); await skip();
    assert.deepEqual(await ev(() => [GAME.seat, GAME.S.hole.n, GAME.S.stroke]), [0, 2, 0]);
    console.log('Two players, shot rotation, saved lies, hole changes and individual cards passed');
    await tap('#btnMenu'); await tap('[data-act=title]');
    await p.setViewportSize({ width: 320, height: 568 });
    await tap('#play button'); await tap('#playerCount [value="4"]');
    for (let i = 0; i < 4; i++) await p.fill('[data-player="' + i + '"]', ['Anna', 'Bob', 'Cory', 'Dee'][i]);
    await tap('#turnOrder [value=hole]'); await photo('four');
    await tap('#courses [value=pebble]');
    await p.waitForFunction(() => GAME.save.course === 'pebble');
    assert.ok(await ev(() => document.getElementById('panel').scrollWidth <= innerWidth));
    await tap('[data-act=start]'); await skip(); await photo('small');
    assert.equal(await ev(() => GAME.round.order), 'hole');
    await shot();
    assert.deepEqual((await current()).slice(0, 2), [0, 1]);
    await tap('#btnMenu'); await tap('[data-act=rehole]'); await tap('[data-restart]'); await skip();
    assert.deepEqual((await current()).slice(0, 4), [0, 0, 0, 'tee']);
    // Supply previous scores for the other holes, then play each player's last hole out.
    await ev(() => GAME.round.players.forEach((p, i) => { p.scores.fill(4 + i, 1); p.putts.fill(2, 1); }));
    for (let i = 0; i < 4; i++) {
      assert.deepEqual((await current()).slice(0, 4), [i, 0, 0, 'tee']);
      await shot(true);
    }
    await p.waitForSelector('[data-record-player="3"]');
    assert.match(await p.textContent('#panel'), /Anna wins/);
    assert.equal(await ev(() => Scores.parse(localStorage.getItem(Scores.KEY)).cards.length), 0);
    await tap('[data-record-player="1"]'); await tap('[data-record-player="3"]');
    assert.deepEqual(await ev(() => Scores.parse(localStorage.getItem(Scores.KEY)).cards.map(c => c.who).sort()), ['Bob', 'Dee']);
    await photo('finish');
    await tap('[data-act=title]'); await tap('#play button');
    await tap('[data-act=start]'); await skip();
    assert.ok(await p.isHidden('#turnBadge'));
    assert.deepEqual(errors, []);
    console.log('Four players, hole rotation, restart, winner, opt-in score recording and return to solo passed');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
