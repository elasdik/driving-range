// Run with PLAYWRIGHT=<module> node tests/range.test.cjs [game URL].
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;

async function check(browser, phone) {
  const view = phone ? 'phone' : 'desktop';
  const p = await browser.newPage({ isMobile: phone, hasTouch: phone,
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 740 } });
  const errors = [];
  p.on('pageerror', err => errors.push(err.message));
  p.on('console', m => { if (m.type() === 'error' && /Shader|WebGL/i.test(m.text())) errors.push(m.text()); });
  const shot = async name => {
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, view + '-' + name + '.jpg'), quality: 94 });
  };
  const tap = selector => phone ? p.tap(selector) : p.click(selector);
  const start = async () => {
    await p.goto(url);
    await p.waitForSelector('body:not(.loading) #play button', { timeout: 90000 });
  };
  const choose = async name => {
    await tap('#title [data-open=practice]');
    await p.selectOption('#practicePlayer', { label: name });
  };
  const mode = async id => {
    await tap(`[data-mode="${id}"]`);
    await p.waitForFunction(() => GAME.S.state === 'address');
  };
  const swing = async () => {
    await p.waitForFunction(() => GAME.auto());
    await p.waitForFunction(() => ['flight', 'result'].includes(GAME.S.state));
    await p.evaluate(() => { GAME.S.skip = true; });
    await p.waitForFunction(() => GAME.S.state === 'result');
  };
  const finishPin = async distances => {
    // Fix distances so the result is independent of wind and aim. Play through
    // all five swings for the winning card, then shorten the edge cases.
    if (distances.length === 1) await p.evaluate(() => { GAME.S.balls = 1; });
    for (const ctp of distances) {
      await swing();
      await p.evaluate(value => {
        GAME.S.shots.at(-1).ctp = value;
        GAME.proceed();
      }, ctp);
    }
    await p.waitForSelector('#panel .result');
  };
  const home = async name => {
    await p.waitForFunction(() => !document.getElementById('panel').open && GAME.S.state === 'title' && GAME.matt.last.stand);
    const facing = await p.evaluate(() => {
      const { matt, cam } = GAME;
      const toCamera = cam.position.clone().sub(matt.group.position).setY(0).normalize();
      return matt.group.getWorldDirection(new THREE.Vector3()).dot(toCamera);
    });
    await shot(name);
    assert.ok(facing > .85, `${view} ${name} should face the menu camera, got ${facing}`);
  };
  await p.addInitScript(legacyPin => {
    if (!localStorage.getItem('lojko-range-v1')) localStorage.setItem('lojko-range-v1',
      JSON.stringify({ v: 4, asked: true, talk: false, wind: 'calm', quality: 'low', bests: { ctp: legacyPin } }));
    if (!localStorage.getItem('lojko-players-v1')) localStorage.setItem('lojko-players-v1',
      JSON.stringify([{ name: 'R. Alvarez' }, { name: 'A&B <b>Q</b>' }]));
  }, phone ? 1.905 : 2.3);
  await start();
  await choose('David Lojko');
  await mode('practice');
  // Aiming left takes the model past 90 degrees before the replay saves its stance.
  await p.evaluate(() => { GAME.S.aim = -15; GAME.place(); });
  await swing();
  await tap('#replayShot');
  await tap('#replayStop');
  await tap('#btnMenu');
  await tap('[data-act=title]');
  await home('after-replay');

  await tap('#title [data-open=players]');
  await tap('#profiles button:has-text("David Lojko")');
  await tap('[data-act=profileDress]');
  for (let i = 0; i < 10; i++) await p.locator('.glass').press('ArrowRight');
  await p.waitForFunction(() => GAME.matt.group.getWorldDirection(new THREE.Vector3()).z < -.9);
  await tap('.wear [data-act=profileBack]');
  await tap('#panel [data-act=close]');
  await home('after-wardrobe');

  const pinBest = () => p.textContent('[data-mode=ctp] em');
  const best = `6' 3"`;
  await choose('Matt Lojko');
  assert.equal(await pinBest(), '', 'the old device best belongs to no one yet');
  await tap('#oldPin summary');
  await p.selectOption('#practicePlayer', { label: 'David Lojko' });
  assert.equal(await p.textContent('#creditPin'), 'Credit to David Lojko');
  await shot('claim');
  await tap('#creditPin');
  assert.equal(await pinBest(), phone ? best : `7' 7"`);
  await mode('ctp');
  await finishPin([9, null, 1.905, 4, 2.3]);
  assert.equal(await p.textContent('.envelope'), 'CTP #6$20David Lojko');
  assert.deepEqual(await p.locator('#panel tr.me td').allTextContents(), ['David Lojko', best]);
  assert.equal(await p.locator('#panel tr').nth(1).getAttribute('class'), 'me');
  assert.equal((await p.textContent('#panel')).includes('New personal best'), !phone);
  assert.doesNotMatch(await p.textContent('#panel'), /Matt Lojko/);
  await shot('pin');

  await start();
  await choose('David Lojko');
  assert.equal(await pinBest(), best);
  assert.equal(await p.locator('#oldPin').count(), 0);
  await p.selectOption('#practicePlayer', { label: 'Matt Lojko' });
  assert.equal(await pinBest(), '');
  await mode('ctp');
  await finishPin([3.048]);
  assert.equal(await p.locator('.envelope').count(), 0);
  assert.deepEqual(await p.locator('tr.me td').allTextContents(), ['Matt Lojko', `10' 0"`]);
  await tap('[data-act=again]');
  await p.waitForFunction(() => GAME.S.state === 'address');
  await finishPin([null]);
  assert.equal(await p.locator('.envelope, tr.me').count(), 0);
  await tap('[data-act=title]');
  await choose('Matt Lojko');
  assert.equal(await pinBest(), `10' 0"`);
  await p.selectOption('#practicePlayer', { label: 'David Lojko' });
  assert.equal(await pinBest(), best);
  await p.selectOption('#practicePlayer', { label: phone ? 'A&B <b>Q</b>' : 'R. Alvarez' });
  await mode('ctp');
  await finishPin([0]);
  const name = phone ? 'A&B <b>Q</b>' : 'R. Alvarez';
  assert.equal(await p.textContent('.envelope'), 'CTP #6$20' + name);
  assert.deepEqual(await p.locator('tr.me td').allTextContents(), [name, `0' 0"`]);
  await tap('[data-act=title]');
  await choose('David Lojko');
  const challenge = phone ? 'target' : 'drive';
  await mode(challenge);
  await swing();
  await p.evaluate(() => {
    const s = GAME.S;
    if (s.mode === 'drive') s.shots[0].drive = 252;
    else s.score = s.shots[0].points = 100;
    s.balls = 0;
    GAME.proceed();
  });
  await tap('#panel [data-act=title]');
  await start();
  await tap('#title [data-open=players]');
  await tap('#profiles button:has-text("David Lojko")');
  assert.deepEqual(await p.locator('#panel tr:has-text("Closest to the pin") td').allTextContents(), ['Closest to the pin', best]);
  assert.ok((await p.textContent('#panel')).includes(phone ? '100 pts' : '252 yd'));
  await p.locator('#panel tr:has-text("Closest to the pin")').evaluate(row => row.scrollIntoView({ block: 'center' }));
  await shot('david-profile');
  assert.deepEqual(errors, []);
  await p.close();
  console.log(view, 'range checks passed');
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11'] });
  try { for (const phone of [false, true]) await check(browser, phone); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
