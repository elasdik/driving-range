// Rangefinder and hole selector, with keys and with touch. PLAYWRIGHT=<module> node tests/holes.test.cjs [url]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href, ARGS = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];

async function run(b, name, opts) {
  const p = await (await b.newContext(opts)).newPage(), errors = [], touch = !!opts.hasTouch; p.on('pageerror', e => errors.push(e.message));
  const ev = (f, a) => p.evaluate(f, a), S = (f, a) => p.waitForFunction(f, a, { timeout: 60000 }), address = () => S(() => GAME.S.state === 'address'), tap = s => touch ? p.tap(s) : p.click(s);
  const look = () => ev(() => ({ on: !!GAME.S.scope, view: document.body.classList.contains('scoping'), fov: GAME.cam.fov, d: Math.hypot(GAME.cam.position.x - (GAME.S.pin?.x ?? 0), GAME.cam.position.z - (GAME.S.pin?.z ?? 0)) }));
  await p.goto(url); await p.waitForSelector('body:not(.loading) #play button', { timeout: 120000 }); await ev(() => { GAME.save.asked = true; GAME.save.talk = false; GAME.save.wind = 'calm'; });
  const skip = async () => { await S(() => GAME.S.state === 'fly'); await ev(() => document.getElementById('intro').click()); await address(); await p.waitForTimeout(250); };
  /** press the control for a while: the key on a computer, the button on a phone */
  const hold = async ms => { if (!touch) { await p.keyboard.down('r'); await p.waitForTimeout(ms); return () => p.keyboard.up('r'); } const q = await p.locator('#btnRange').boundingBox(), c = await p.context().newCDPSession(p), at = [{ x: q.x + q.width / 2, y: q.y + q.height / 2 }]; await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at }); await p.waitForTimeout(ms); return () => c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };

  /* ---- on the range */
  await ev(() => GAME.begin('practice')); await address(); await p.waitForTimeout(200); const home = await look();
  await tap('#btnRange'); await p.waitForTimeout(300); let l = await look(); assert.ok(l.on && l.view && home.d - l.d < -60, 'a tap opens the rangefinder'); assert.match(await p.textContent('#scopeD'), /^1\d\d yd$/);
  await tap('#btnRange'); await p.waitForTimeout(200); l = await look(); assert.ok(!l.on && !l.view && Math.abs(l.d - home.d) < .5 && Math.abs(l.fov - home.fov) < .5, 'a second tap goes straight back');
  let up = await hold(700); assert.ok((await look()).view); await up(); await p.waitForTimeout(150); assert.ok(!(await look()).on, 'letting go of a long press goes back');
  await tap('#btnRange'); await p.waitForTimeout(100); const vp = p.viewportSize(); if (touch) await p.touchscreen.tap(vp.width / 2, vp.height / 2); else await p.keyboard.press('Space'); await p.waitForTimeout(100); assert.ok(!(await look()).on); assert.equal(await ev(() => GAME.S.state), 'address', 'leaving the rangefinder never starts a swing');

  /* ---- any hole from the top bar */
  await ev(() => { GAME.title(); GAME.save.course = 'gillespie'; GAME.save.nine = false; delete GAME.rounds.gillespie; }); await tap('#play button'); await tap('#panel [data-act=start]'); await skip();
  await tap('#btnHole'); assert.equal(await p.locator('#holes button').count(), 18); const list = await p.locator('#panel').boundingBox(); assert.ok(list.x >= 0 && list.x + list.width <= vp.width + 1, 'the list fits the screen'); await tap('[data-hole="17"]'); await skip();
  assert.deepEqual(await ev(() => [GAME.round.n, GAME.S.hole.n, GAME.S.hole.par]), [17, 17, 3]); assert.match(await p.textContent('#btnHole'), /^17(Hole, p|P)ar 3/);
  await tap('#btnRange'); await p.waitForTimeout(400); l = await look(); assert.ok(l.view && l.d < 61, 'looks at the flag from close by'); const pinD = await ev(() => Math.round(Math.hypot(GAME.S.at.x - GAME.S.pin.x, GAME.S.at.z - GAME.S.pin.z) / .9144)); assert.equal(parseInt(await p.textContent('#scopeD')), pinD, 'reads the distance to the pin'); await tap('#btnRange');

  /* ---- a slow zoom on the green, back out when it is let go */
  const green = d => ev(d => { const q = GAME.S.pin, a = [0, 1, 2, 3, 4, 5, 6, 7].map(k => k * .785).find(a => GAME.site.ground(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d).type === 'green'); GAME.S.next = { x: q.x + Math.cos(a) * d, z: q.z + Math.sin(a) * d, lie: 'green' }; GAME.ready(); }, d);
  await green(5); await address(); await p.waitForTimeout(300); const far = (await look()).d; up = await hold(1300); const mid = (await look()).d; await p.waitForTimeout(2900); const near = (await look()).d; assert.ok(!(await look()).view); assert.ok(mid < far - .5 && near < mid - .5 && near < 2, `slowly in to the hole: ${far.toFixed(1)}, ${mid.toFixed(1)}, ${near.toFixed(1)} m`); await up(); await p.waitForTimeout(1300); assert.ok(Math.abs((await look()).d - far) < .1, 'and back out');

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
  const b = await chromium.launch({ channel: 'chrome', args: ARGS }); try { for (const j of jobs) await run(b, ...j); console.log('Rangefinder and hole selector checks passed'); } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
