// Plays real shots in Chrome through the actual controls. Needs playwright: PLAYWRIGHT=<path to module> node tests/play.test.cjs [url]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), assert = require('node:assert'), path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/voice-/.test(m.location().url)) errors.push(m.text()); }); p.on('requestfailed', r => { if (!/voice-/.test(r.url())) errors.push('failed ' + r.url()); });
  const open = async () => { await p.goto(process.argv[2] || 'file:///' + path.resolve(__dirname, '../index.html').replace(/\\/g, '/')); await p.waitForFunction(() => !document.body.classList.contains('loading'), null, { timeout: 120000 }); };
  const S = (f, a) => p.waitForFunction(f, a, { timeout: 60000 }), ev = (f, a) => p.evaluate(f, a), address = () => S(() => GAME.S.state === 'address'), result = () => S(() => GAME.S.state === 'result'), calm = () => ev(() => { GAME.save.wind = 'calm'; GAME.S.wind = { x: 0, y: 0, z: 0 }; });
  const last = () => ev(() => { const s = GAME.S.shots.at(-1); return { n: GAME.S.shots.length, club: s.club.id, carry: s.carryYd, total: s.total, side: s.side, face: s.face, name: s.name, lie: s.lie }; });
  const drag = async (full, dx = 0) => { await address(); await p.waitForTimeout(300); const y = 250, d = 245 * full; await p.mouse.move(640, y); await p.mouse.down(); for (let i = 1; i <= 16; i++) { await p.mouse.move(640, y + d * i / 16); await p.waitForTimeout(22); } await p.waitForTimeout(120); for (let i = 1; i <= 9; i++) { await p.mouse.move(640 + dx * i / 8, y + d - d * i / 8); await p.waitForTimeout(13); } await p.mouse.up(); await result(); return last(); };
  const meter = async (offset, power = .97) => {
    await address(); await p.waitForTimeout(300);
    await ev(([offset, power]) => new Promise((ok, fail) => {
      const key = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
      key();
      const t = setInterval(() => {
        const m = GAME.meter;
        if (!m) { clearInterval(t); return fail(Error('Missed the strike window')); }
        if (m.phase === 1 && m.p > power) key();
        if (m.phase === 2 && GAME.S.dt >= m.from * m.fill + offset) { clearInterval(t); key(); ok(); }
      }, 1);
    }), [offset, power]);
    await result(); return last();
  };

  // data from the old version: a swing speed that no longer exists, and clubs that left the bag
  await open();
  // Commentary loads after the title appears. Let it finish before navigating
  // away so this deliberate reload cannot abort an in-flight script request.
  await S(() => !!window.Commentary);
  await ev(() => localStorage.setItem('lojko-range-v1', JSON.stringify({ pace: .9, wind: 'off', assist: 'normal', bag: { '7i': { n: 2, carry: 280, off: 4, best: 141 }, LW: { n: 5, carry: 300, off: 9, best: 62 } }, bests: { ctp: 2.5 } }))); await open();
  assert.deepEqual(await ev(() => [GAME.save.pace, GAME.save.reach, GAME.save.wind, Object.keys(GAME.save.bag).join(), GAME.save.bests.ctp]), [undefined, 1, 'calm', '7i', 2.5], 'old saves are migrated');

  /* ---- the range */
  const bag = await ev(() => Golf.CLUBS.filter(c => c.id !== 'PT').map(c => [c.id, GAME.carry[c.id], Phys.CARRY[c.id]])); for (const [id, got, want] of bag) assert.ok(Math.abs(got - want) < 1, `${id} carries ${got}, should be ${want}`); assert.deepEqual(bag.map(c => c[2]), [230, 205, 195, 185, 170, 150, 140, 130, 115, 100, 90, 70]);
  // a save from before the question existed (it already says assist: 'normal') is asked once how to play
  await p.click('[data-open=practice]'); await p.click('[data-mode=practice]'); await p.waitForSelector('#panel [data-assist=easy].go'); assert.match(await p.textContent('#panel h2'), /How do you want to play/); await p.click('#panel [data-assist=normal]'); await address(); assert.deepEqual(await ev(() => [GAME.save.assist, GAME.save.asked, JSON.parse(localStorage.getItem('lojko-range-v1')).asked]), ['normal', true, true]); await calm(); assert.equal(await p.textContent('#clubCarry'), '140 yd carry');
  const full = await drag(1), half = await drag(.5), right = await drag(1, 90), left = await drag(1, -90); console.log({ full, half, right, left }); assert.ok(!(await p.textContent('#mGrid')).includes('NaN'), 'no NaN on the monitor'); assert.match(await p.textContent('#swing'), /Finish \d+° left/, 'the swing strip says what the hand did');
  assert.ok(full.carry > 125 && full.carry < 150, 'full 7 iron carries about 140'); assert.ok(half.carry < full.carry * .75, 'half swing is much shorter'); assert.ok(right.side > 2.5 && left.side < -2.5, 'swipe direction steers the ball');
  const good = await meter(-.005), early = await meter(-.10), late = await meter(.075); console.log({ good, early, late }); assert.ok(Math.abs(good.face) < 2); assert.ok(early.face < -1.5 && late.face > 1.2, 'meter timing sets the face');
  // fireworks: the owner's two examples, and a short one that must not count
  const fire = async (id, power) => { await address(); await ev(([id, power]) => { GAME.S.club = Golf.CLUBS.find(c => c.id === id); GAME.S.aim = 0; GAME.place(); GAME.S.bar = GAME.S.power = 1; GAME.S.out = { power, pace: 1, face: 0, path: 0, toe: 0, high: 0, height: 0, aim: 0 }; GAME.strike(); GAME.S.skip = true; }, [id, power]); await result(); return ev(() => [GAME.S.shots.at(-1).carryYd, GAME.S.fw]); };
  for (const [id, yd] of [['6i', 150], ['5i', 170]]) { const a = await fire(id, 1), b = await fire(id, .7); console.log(id, a, b); assert.ok(a[0] >= yd - 2 && a[1], id + ' fireworks'); assert.ok(b[0] < yd && !b[1], id + ' none when short'); }
  await address(); const c0 = await ev(() => GAME.S.club.id); await p.keyboard.press('ArrowUp'); assert.notEqual(c0, await ev(() => GAME.S.club.id)); await p.keyboard.down('ArrowRight'); await p.waitForTimeout(400); await p.keyboard.up('ArrowRight'); assert.ok(await ev(() => GAME.S.aim) > .5);
  const seq = await ev(() => { GAME.begin('target'); return [...Array(10)].map((_, i) => { GAME.S.shots = Array(i).fill({ end: { x: 0, z: -90 } }); GAME.ready(); return [GAME.S.target, GAME.S.club.id, GAME.S.need]; }); }); console.log('targets', JSON.stringify(seq)); assert.ok(seq.every(s => s[2]), 'every target can be reached');

  /* ---- settings take effect at once */
  const look = () => ev(() => ({ stimp: Phys.stimp(), rain: GAME.W.time.rain, wet: document.getElementById('s_wet')?.value, wind: GAME.S.wind, d: GAME.carry.D })), set = (k, v) => p.selectOption('#s_' + k, v); await p.click('#btnMenu'); await p.click('#panel [data-open=settings]');
  await set('weather', 'rain'); await S(() => GAME.W.time.rain > 0); let l = await look(); assert.equal(l.wet, '1', 'rain softens the ground'); assert.ok(l.stimp < 10); await set('wet', '-1'); l = await look(); assert.ok(l.stimp > 10, 'his own choice of ground wins'); await set('weather', 'sunny'); await S(() => !GAME.W.time.rain); await set('wet', '0');
  await set('wind', 'strong'); await set('windDir', 'into'); l = await look(); assert.ok(l.wind.z > 5 && Math.abs(l.wind.x) < 4, 'wind into you'); await set('windDir', 'left'); l = await look(); assert.ok(l.wind.x > 5, 'wind from the left'); await set('reach', '0.9'); assert.ok((await look()).d < l.d - 10, 'shorter swing'); await set('reach', '1'); await set('wind', 'calm'); await p.click('#panel [data-act=close]'); await p.click('#btnMenu'); await p.click('#panel [data-act=title]');

  /* ---- a hole, played with the real controls */
  const start = async () => { await p.click('#play button'); await p.click('#panel [data-act=start]'); await S(() => GAME.S.state === 'fly'); await p.mouse.click(640, 300); await address(); }, where = () => ev(() => ({ x: GAME.S.at.x, z: GAME.S.at.z, lie: GAME.S.lie, stroke: GAME.S.stroke, need: GAME.S.need, club: GAME.S.club.id, D: Math.hypot(GAME.S.at.x - GAME.S.pin.x, GAME.S.at.z - GAME.S.pin.z) }));
  await start(); assert.equal(await ev(() => GAME.round.tee), 'white'); let w = await where(), strokes = 0, putts = 0; assert.equal(w.lie, 'tee'); const t0 = w.D;
  while (true) { w = await where(); const how = strokes % 2 ? 'meter' : 'drag', r = how === 'drag' ? await drag(Math.min(1.05, w.need || 1)) : await meter(-.005, Math.min(1.05, w.need || 1) - .02); strokes++; if (w.club === 'PT') putts++; console.log(`${how} ${w.club} from ${w.lie}, ${(w.D / .9144).toFixed(0)} yd to ${r.lie}`); if (await ev(() => GAME.S.over)) break; await p.mouse.click(640, 300); await address(); }
  assert.ok(w.D < t0); const s1 = await ev(() => [GAME.round.scores[0], GAME.round.putts[0], GAME.S.shots.at(-1).state, GAME.S.shots.filter(s => s.lie === 'water' || s.lie === 'ob').length]); console.log('hole 1', s1); assert.equal(s1[1], putts); assert.equal(s1[0], Math.min(10, strokes + s1[3])); assert.ok(putts >= 1);
  await p.mouse.click(640, 300); await p.waitForSelector('#panel [data-act=nexthole]'); assert.match(await p.textContent('#panel h2'), /hole 1/);

  /* ---- save and continue */
  await p.click('#panel [data-act=title]'); await open(); assert.match(await p.textContent('#play em'), /On hole 2/); await p.click('#play button'); assert.equal(await p.locator('#panel [data-assist]').count(), 0, 'asked only once'); await p.click('#panel [data-act=continue]'); await S(() => GAME.S.state === 'fly' && GAME.S.hole.n === 2); assert.equal(await ev(() => GAME.round.scores[0]), s1[0]);

  /* ---- into the ocean: a penalty stroke and a dry drop no nearer the hole */
  await ev(() => { GAME.round.n = 7; GAME.loadHole(); }); await S(() => GAME.S.state === 'fly' && GAME.S.hole.n === 7); await p.keyboard.press(' '); await address(); await calm(); const c7 = await where();
  await ev(() => { GAME.S.club = Golf.CLUBS.find(c => c.id === '7i'); GAME.S.scale = 1; GAME.place(); }); await p.evaluate(() => { GAME.S.out = null; }); const wet = await drag(1); assert.equal(wet.lie, 'water'); assert.match(await p.textContent('#call'), /In the ocean.*One penalty stroke/); await p.mouse.click(640, 300); await address();
  const d7 = await where(), kind = await ev(() => GAME.site.ground(GAME.S.at.x, GAME.S.at.z).type); console.log('drop', d7, kind); assert.equal(d7.stroke, 2); assert.ok(['rough', 'fairway', 'heavy', 'fringe', 'tee'].includes(kind)); assert.ok(d7.x !== c7.x || d7.lie === 'tee');

  /* ---- a tap-in at the tick drops, even on a steep green */
  for (const [dx, dz] of [[0, .4], [0, -.4], [.4, 0], [-.3, .3]]) { await ev(([dx, dz]) => { const q = GAME.S.pin; GAME.S.next = { x: q.x + dx, z: q.z + dz, lie: 'green' }; GAME.S.stroke = 1; GAME.ready(); }, [dx, dz]); const n = await where(); await drag(n.need); assert.equal(await ev(() => GAME.S.shots.at(-1).state), 'holed', `tap-in from ${dx}, ${dz}`); await p.mouse.click(640, 300); await p.waitForTimeout(400); await ev(() => document.getElementById('panel').open && document.getElementById('panel').close()); await ev(() => { GAME.S.over = false; GAME.round.n = 7; GAME.round.scores[6] = null; }); }

  /* ---- all the holes, played by the machine */
  for (const [id, n] of process.env.FULL ? [['pebble', 9], ['gillespie', 18], ['bryan', 18], ['champions', 18], ['national', 18], ['oaks', 18], ['crooked', 18], ['pine', 18], ['meadowlands', 18], ['beachwood', 18], ['augusta', 18]] : [['pebble', 9]]) {
    await ev(id => { document.getElementById('panel').open && document.getElementById('panel').close(); GAME.title(); GAME.save.course = id; GAME.save.nine = false; delete GAME.rounds[id]; }, id); await p.click('#play button'); await p.click('#panel [data-act=start]');
    for (let h = 1; h <= n; h++) {
      await S(h => GAME.S.state === 'fly' && GAME.S.hole.n === h, h);
      await ev(() => GAME.proceed());
      if (process.env.SHOTS) {
        await address(); await p.waitForTimeout(180);
        await p.screenshot({ path: path.join(process.env.SHOTS, id + h + '.jpg'), quality: 82 });
      }
      for (let k = 0; k < 14; k++) {
        await address(); await ev(() => GAME.auto(1)); await S(() => ['flight', 'result'].includes(GAME.S.state));
        await ev(() => { GAME.S.skip = true; }); await result();
        if (await ev(() => GAME.S.over)) break;
        await ev(() => GAME.proceed());
      }
      await ev(() => GAME.proceed()); await p.waitForSelector(h < n ? '#panel [data-act=nexthole]' : '#panel [data-act=newround]');
      if (h < n) await p.click('#panel [data-act=nexthole]');
    }
    const r = await ev(() => [GAME.round.scores, GAME.S.hole && document.querySelector('#panel .result').textContent]), sum = r[0].reduce((a, b) => a + b), par = await ev(id => Course.list.find(c => c.id === id).holes.reduce((s, h) => s + h.par, 0), id); console.log(id, r[0].join(' '), '=', sum, 'par', par); assert.equal(r[0].length, n); assert.ok(sum > par * .6 && sum < par * 1.6, 'a sane score'); assert.ok(await ev(([id, s]) => GAME.save.bests[id] <= s, [id, sum]), 'best saved');
  }
  assert.deepEqual(errors, []); console.log('all play checks passed'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
