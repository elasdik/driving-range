// Touch and desktop flows. Feedback posts are intercepted, including against the live game.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;
async function run(browser, touch) {
  const ctx = await browser.newContext({ viewport: touch ? { width: 375, height: 667 } : { width: 1280, height: 720 },
    isMobile: touch, hasTouch: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [], sent = [];
  const click = s => touch ? page.tap(s) : page.click(s);
  const wait = f => page.waitForFunction(f, undefined, { timeout: 60000 });
  const shot = name => process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, name + (touch ? '-phone' : '') + '.jpg'), quality: 85 });
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://driving-range-requests.cinemarked.chatgpt.site/feedback', async route => {
    const r = route.request();
    assert.equal(r.method(), 'POST');
    sent.push(r.postDataJSON());
    await route.fulfill({ status: sent.length === 1 ? 503 : 204, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  const start = async () => {
    await page.goto(url);
    await page.waitForSelector('body:not(.loading) #play button', { timeout: 120000 });
    await page.evaluate(() => { GAME.save.asked = true; GAME.save.talk = false; GAME.save.wind = 'calm'; GAME.save.nine = false; });
  };
  await start();
  await shot('home');
  const fit = async s => assert.ok(await page.locator(s).evaluate(e => {
    const b = e.getBoundingClientRect();
    return b.top >= 0 && b.bottom <= innerHeight + 1 && b.left >= 0 && b.right <= innerWidth + 1;
  }), s + ' fits');
  const main = '#title [data-open=feedback]', send = '#feedbackForm button[type=submit]';
  await fit(main);
  if (touch) {
    for (const [width, height] of [[320, 513], [568, 320], [667, 375], [390, 664]]) {
      await page.setViewportSize({ width, height });
      await fit(main);
      await fit('#title h1');
    }
    await page.setViewportSize({ width: 375, height: 667 });
  }
  await click(main);
  assert.deepEqual(await page.locator('#feedbackKind option').evaluateAll(a => a.map(o => o.value)), ['course', 'feature', 'bug']);
  assert.ok(await page.isDisabled(send));
  await shot('inbox');
  await page.fill('#feedbackText', 'test course');
  await click('#feedbackClear');
  assert.ok(await page.isDisabled(send));
  const msg = 'Test feature <img src=x onerror=alert(1)> & a newline\nplease';
  await page.selectOption('#feedbackKind', 'feature');
  await page.fill('#feedbackText', msg);
  await click('#feedbackForm [data-act=close]');
  await start(); await click(main);
  assert.equal(await page.inputValue('#feedbackText'), msg);
  assert.equal(await page.inputValue('#feedbackKind'), 'feature');
  assert.equal(sent.length, 0);
  await click(send); await wait(() => document.querySelector('#feedbackStatus').textContent.includes('couldn'));
  assert.equal(await page.inputValue('#feedbackText'), msg);
  await click(send); await wait(() => document.querySelector('#feedbackStatus').textContent.includes('Thank'));
  assert.deepEqual(sent[0], sent[1]);
  assert.deepEqual(sent[0], { id: sent[0].id, kind: 'feature', message: msg });
  assert.equal(await page.inputValue('#feedbackText'), '');
  assert.equal(await page.evaluate(() => localStorage.getItem('golf.feedback.v1')), null);
  await click('#feedbackForm [data-act=close]');
  console.log(touch ? 'phone' : 'desktop', 'feedback, draft, retry and confirmation passed');
  await click('#play button');
  await page.selectOption('#courses', 'beachwood');
  await page.waitForSelector('.tees [value=blue]');
  assert.equal(await page.locator('.tees input').count(), 5);
  await click('.tees [value=blue]');
  await click('#panel [data-act=start]');
  const skip = async () => {
    await wait(() => GAME.S.state === 'fly');
    await page.evaluate(() => GAME.proceed());
    await wait(() => GAME.S.state === 'address');
  };
  await skip();
  assert.deepEqual(await page.evaluate(() => [GAME.round.id, GAME.S.hole.n, GAME.S.hole.par]), ['beachwood', 1, 5]);
  await shot('beachwood1');
  await click('#btnHole');
  assert.equal(await page.locator('#holes button').count(), 18);
  await click('#holes [data-hole="18"]'); await skip();
  assert.deepEqual(await page.evaluate(() => [GAME.S.hole.n, GAME.S.hole.par, GAME.S.hole.yards.blue]), [18, 3, 224]);
  await shot('beachwood18');
  await click('#btnMenu'); await click('#panel [data-open=feedback]');
  await page.selectOption('#feedbackKind', 'bug');
  assert.match(await page.textContent('#feedbackPrivacy'), /Beachwood, hole 18/);
  await page.fill('#feedbackText', 'Test bug'); await click(send);
  await wait(() => document.querySelector('#feedbackStatus').textContent.includes('Thank'));
  assert.deepEqual(sent[2], { id: sent[2].id, kind: 'bug', message: 'Test bug', course: 'beachwood', hole: 18 });
  await click('#feedbackForm [data-act=close]');
  await page.evaluate(() => GAME.auto(1));
  await wait(() => GAME.S.state === 'result');
  assert.deepEqual(errors, []);
  console.log(touch ? 'phone' : 'desktop', 'Beachwood, hole selector, in-round bug and shot passed');
  await ctx.close();
}
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try { for (const touch of [true, false]) await run(b, touch); }
  finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
