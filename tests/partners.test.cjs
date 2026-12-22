// PLAYWRIGHT=<module> node tests/partners.test.cjs [game URL]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--mute-audio'] });
  try {
    const p = await b.newPage({ viewport: { width: 1160, height: 740 }, hasTouch: true });
    const errors = [], ev = f => p.evaluate(f), tap = s => p.tap(s);
    const shot = async name => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, name + '.jpg') }); };
    p.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
    const state = s => p.waitForFunction(s => GAME.S.state === s, s);
    const load = async () => {
      await p.goto(url);
      await p.waitForFunction(() => window.GAME && window.Commentary?.ready('range') && !document.body.classList.contains('loading'), null, { timeout: 90000 });
      assert.equal(await ev(() => Commentary.ready('core')), false, 'the menu defers shared recordings');
      await tap('#play button'); await p.waitForSelector('#playerCount');
      await ev(async () => {
        GAME.save.asked = true; GAME.save.wind = 'calm';
        const C = Commentary;
        await C.preload('course', 'bryan');
        if (!C.ready('core')) throw Error('missing shared commentary');
        window.heard = [];
        const play = C.env.play;
        C.env.rnd = () => .01;
        C.env.play = (buf, clip, done) => {
          heard.push({ seat: GAME.seat, line: clip[1], caption: document.querySelector('#caption').textContent });
          return play(buf, clip, done);
        };
      });
    };
    const skip = async () => { await state('fly'); await tap('#intro'); await state('address'); };
    const drive = async () => {
      await ev(() => GAME.auto());
      await p.waitForFunction(() => GAME.S.state === 'flight' || GAME.S.state === 'result');
      await ev(() => { GAME.S.skip = true; }); await state('result');
    };
    const poor = async () => {
      await ev(() => {
        const C = Commentary;
        C.say('swing'); heard.length = 0;
        C.say('setup', { club: 'D', stroke: 1, lie: 'tee', yards: 400 });
        C.say('swing');
        C.say('result', { club: 'D', yards: 4, quality: 'poor', toPin_m: 300 });
      });
      await p.waitForFunction(() => heard.length > 0, null, { timeout: 6000 });
      return ev(() => heard[0]);
    };
    const advance = async () => { await ev(() => GAME.proceed()); await state('address'); };
    await load(); await tap('#playerCount [value="4"]');
    for (const [i, name] of ['Matt Lojko', 'Alex', 'Matt Jones', 'Jo <b>'].entries()) await p.fill('[data-player="' + i + '"]', name);
    await p.selectOption('#courses', 'bryan'); await tap('[data-act=start]'); await skip();
    await drive();
    const matt = await poor();
    assert.equal(matt.seat, 0); assert.match(matt.line, /Matt's grandson/);
    assert.ok(matt.caption.includes(matt.line));
    await advance();
    assert.equal(await ev(() => GAME.seat), 1);
    assert.doesNotMatch(await ev(() => document.querySelector('#caption.on')?.textContent || ''), /Matt|Graham/);
    assert.equal(await p.locator('#ballLabels [data-seat="0"]').count(), 1);
    await shot('drive'); await tap('#btnMenu'); await tap('[data-act=title]');
    await load(); await tap('[data-act=resumeGroup]'); await state('fly');
    await p.waitForFunction(() => heard.length > 0);
    assert.equal(await ev(() => heard[0].seat), 1);
    assert.match(await ev(() => heard[0].line), /Bryan Park/);
    await skip();
    const alex = await poor();
    assert.equal(alex.seat, 1); assert.ok(alex.caption.includes(alex.line));
    assert.doesNotMatch(alex.line, /Matt|Graham|Rene/);
    await drive(); await advance();
    const guest = await poor();
    assert.equal(guest.seat, 2); assert.doesNotMatch(guest.line, /Matt|Graham|Rene/);
    console.log('Matt-only speech, cut-off captions, resumed guest intro and neutral replies for two guests passed');
    // Put all four balls on the green, two almost touching. Inspect the
    // real scene instances and the visible tags independently of the map.
    await ev(async () => {
      Commentary.stop();
      const q = GAME.S.pin, h = GAME.round.progress[GAME.round.n];
      h.turn = 2;
      h.balls = [[-.45, 1.6],[-.37, 1.6],[0, 5],[.55, 2.1]].map(([dx, dz]) =>
        ({ stroke: 2, putts: 0, next: { x: q.x + dx, z: q.z + dz, lie: 'green' } }));
      await GAME.loadHole();
    });
    await skip(); await p.waitForSelector('#ballLabels [data-seat="3"] span');
    const balls = await ev(() => {
      const points = [];
      GAME.stage.traverseVisible(m => {
        if (m.geometry === GAME.W.ballGeo && m.isInstancedMesh) {
          for (let i = 0; i < m.count; i++) {
            const t = new THREE.Matrix4();
            m.getMatrixAt(i, t); points.push([t.elements[12],t.elements[14]]);
          }
        }
      });
      const pending = GAME.round.progress[GAME.round.n].balls.filter((_, i) => i !== GAME.seat);
      return { n: points.length, match: pending.every(({next}) => points.some(([x,z]) => Math.hypot(next.x-x, next.z-z)<.001)) };
    });
    assert.deepEqual(balls, { n: 3, match: true });
    const checkLabels = async () => {
      const labels = await ev(() => [...document.querySelectorAll('#ballLabels div:not([hidden]) span')].map(e => {
        const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height];
      }));
      assert.equal(labels.length, 3);
      for (const [i,[x,y,w,h]] of labels.entries()) for (const [a,b,c,d] of labels.slice(i+1))
        assert.ok(x+w<=a || a+c<=x || y+h<=b || b+d<=y, 'labels overlap');
    };
    await checkLabels(); await shot('green');
    await tap('#ballMap'); await p.waitForSelector('#overviewMap');
    assert.match(await p.textContent('.ballOverview'), /Jo <b>/);
    assert.equal(await p.locator('.ballOverview>div>div').count(), 4);
    await shot('fullmap'); await tap('[data-act=close]');
    await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(400);
    await checkLabels(); await shot('greenphone');
    await tap('#ballMap'); await p.waitForSelector('#overviewMap');
    assert.ok(await ev(() => document.querySelector('#panel').scrollWidth <= document.querySelector('#panel').clientWidth));
    await shot('phonemap'); await tap('[data-act=close]');
    await ev(() => { const q = GAME.S.pin; GAME.S.next = { x: q.x + .20, z: q.z, lie: 'green' }; GAME.ready(); });
    await drive(); assert.ok(await ev(() => GAME.S.over)); await advance();
    assert.equal(await p.locator('#ballLabels div').count(), 2);
    assert.equal(await p.locator('#ballLabels [data-seat="2"]').count(), 0);
    await tap('#ballMap'); assert.match(await p.textContent('.ballOverview'), /Finished/);
    await tap('[data-act=close]'); await tap('#btnMenu'); await tap('[data-act=title]');
    assert.equal(await p.locator('#ballLabels div').count(), 0);
    assert.deepEqual(errors, []);
    console.log('Three accurate ball locations, separate labels and touch maps, holed player removal and cleanup passed');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
