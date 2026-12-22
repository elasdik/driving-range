// Flyover and hole selector, with keys and with touch. PLAYWRIGHT=<module> node tests/holes.test.cjs [url]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href, ARGS = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];

async function run(b, name, opts) {
  const p = await (await b.newContext(opts)).newPage(), errors = [], touch = !!opts.hasTouch; p.on('pageerror', e => errors.push(e.message));
  const ev = (f, a) => p.evaluate(f, a), S = (f, a) => p.waitForFunction(f, a, { timeout: 60000 }), address = () => S(() => GAME.S.state === 'address'), tap = s => touch ? p.tap(s) : p.click(s);
  const pose = () => ev(() => GAME.cam.position.toArray());
  const state = () => ev(() => {
    const { at, aim, club, stroke, lie, shape, height, scale } = GAME.S;
    return [at.x, at.y, at.z, aim, club.id, stroke, lie, shape, height, scale, GAME.round?.n];
  });
  const moved = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
  const toggle = () => touch ? tap('#btnFlyover') : p.keyboard.press('r');
  const airborne = () => S(() => GAME.S.state === 'fly' && GAME.S.t > GAME.S.flyT * .38);
  await p.goto(url); await p.waitForSelector('body:not(.loading) #play button', { timeout: 120000 }); await ev(() => { GAME.save.asked = true; GAME.save.talk = false; GAME.save.wind = 'calm'; });
  const skip = async () => { await S(() => GAME.S.state === 'fly'); await ev(() => document.getElementById('intro').click()); await address(); await p.waitForTimeout(250); };
  /* ---- preview a practice target without starting a shot */
  await ev(() => GAME.begin('practice')); await address(); await p.waitForTimeout(250);
  const vp = p.viewportSize(), home = await pose(), practice = await state();
  assert.ok(await p.isVisible('#btnFlyover'));
  await toggle(); await airborne();
  assert.ok(moved(await pose(), home) > 10);
  assert.match(await p.textContent('#introText'), /to the flag/);
  assert.equal(await p.isVisible('#hud'), false);
  if (touch) await tap('#introSkip'); else await p.keyboard.press('r');
  await address(); await p.waitForTimeout(250);
  assert.ok(moved(await pose(), home) < .5);
  assert.deepEqual(await state(), practice);
  await tap('#btnFlyover'); await p.waitForSelector('#intro.preview');
  if (touch) await p.touchscreen.tap(vp.width / 2, vp.height / 2);
  else await p.keyboard.press('Space');
  await address(); assert.deepEqual(await state(), practice);

  /* ---- any hole from the top bar */
  await ev(() => { GAME.title(); GAME.save.course = 'gillespie'; GAME.save.nine = false; delete GAME.rounds.gillespie; }); await tap('#play button'); await tap('#panel [data-act=start]'); await skip();
  await tap('#btnHole'); assert.equal(await p.locator('#holes button').count(), 18); const list = await p.locator('#panel').boundingBox(); assert.ok(list.x >= 0 && list.x + list.width <= vp.width + 1, 'the list fits the screen'); await tap('[data-hole="17"]'); await skip();
  assert.deepEqual(await ev(() => [GAME.round.n, GAME.S.hole.n, GAME.S.hole.par]), [17, 17, 3]); assert.match(await p.textContent('#btnHole'), /^17(Hole, p|P)ar 3/);
  await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(200);
  const address17 = await state(), start = await pose();
  if (touch) await toggle(); else {
    await p.keyboard.down('r'); await p.keyboard.down('r');
    await p.waitForTimeout(650); await p.keyboard.up('r');
  }
  await airborne();
  assert.ok((await pose())[1] > start[1] + 4, 'fly above the fairway');
  await S(() => GAME.S.t > GAME.S.flyT && GAME.S.state === 'fly');
  assert.ok(await ev(() => Math.hypot(GAME.cam.position.x - GAME.S.pin.x, GAME.cam.position.z - GAME.S.pin.z) < 20));
  await address();
  assert.deepEqual(await state(), address17, 'return automatically without resetting club, aim or stroke');
  assert.equal(await p.isVisible('#hud'), true);

  /* ---- a lower, shorter preview from a putting lie */
  const green = d => ev(d => { const q = GAME.S.pin, a = [0, 1, 2, 3, 4, 5, 6, 7].map(k => k * .785).find(a => GAME.site.ground(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d).type === 'green'); GAME.S.next = { x: q.x + Math.cos(a) * d, z: q.z + Math.sin(a) * d, lie: 'green' }; GAME.ready(); }, d);
  await green(5); await address(); await p.waitForTimeout(250);
  const putt = await state(), low = await pose();
  await toggle(); await airborne();
  assert.match(await p.textContent('#introText'), /to the cup/);
  assert.ok(moved(await pose(), low) > 1);
  if (touch) await tap('#introSkip'); else await p.keyboard.press('Escape');
  await address(); assert.deepEqual(await state(), putt);

  /* ---- holes in any order: the card, the skipped holes, carrying on and finishing early */
  const play = async () => { await green(.3); await address(); for (let i = 0; i < 9 && !(await ev(() => GAME.S.over)); i++) { await address(); await ev(() => GAME.auto()); await S(() => GAME.S.state === 'result'); if (!(await ev(() => GAME.S.over))) await ev(() => GAME.proceed()); } await ev(() => GAME.proceed()); await p.waitForSelector('#panel [data-act=nexthole]'); };
  await play(); assert.match(await p.textContent('#panel'), /after one hole/); assert.equal(await p.textContent('#panel [data-act=nexthole]'), 'Hole 18'); await tap('#panel [data-act=nexthole]'); await skip(); assert.equal(await ev(() => GAME.S.hole.n), 18);
  await play(); assert.match(await p.textContent('#panel'), /16 holes are still to play/); assert.equal(await p.textContent('#panel [data-act=nexthole]'), 'Hole 1'); await tap('#panel [data-open=holes]'); assert.equal(await p.locator('#holes em').count(), 2, 'two holes have scores'); await tap('#panel [data-act=card]'); await tap('#panel [data-act=title]');
  assert.match(await p.textContent('#play'), /On hole 1/, 'a round with scores is still there on hole 1'); await tap('#play button'); assert.match(await p.textContent('#panel [data-act=continue]'), /hole 1,/); await tap('#panel [data-act=continue]'); await skip(); assert.equal(await ev(() => GAME.round.scores.filter(v => v != null).length), 2, 'scores survive');
  await tap('#btnHole'); await tap('[data-hole="18"]'); await skip(); await play(); await tap('#panel [data-act=endround]'); assert.match(await p.textContent('#panel h2'), /2 of 18 holes/); assert.deepEqual(await ev(() => [GAME.save.bests.gillespie ?? null, GAME.rounds.gillespie ?? null]), [null, null], 'no best from part of a round');
  assert.deepEqual(errors, []); console.log(name, 'ok');
}
(async () => {
  const jobs = [['desktop', { viewport: { width: 1280, height: 720 } }], ['phone upright', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }], ['phone sideways', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }]].filter(j => !process.env.ONLY || j[0].includes(process.env.ONLY));
  const b = await chromium.launch({ channel: 'chrome', args: ARGS }); try { for (const j of jobs) await run(b, ...j); console.log('Flyover and hole selector checks passed'); } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
