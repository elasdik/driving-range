// First visit, returning player and the calendar. PLAYWRIGHT=<module> node tests/defaults.test.cjs [url]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
(async () => { const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11'] }); try {
  const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href, KEY = 'lojko-range-v1';
  const visit = async (date, saved) => { const c = await b.newContext({ viewport: { width: 1100, height: 660 } }), p = await c.newPage(); p.on('pageerror', e => { throw e; }); await p.clock.setFixedTime(new Date(date)); await p.addInitScript(([k, s]) => { if (s && !sessionStorage.seen) localStorage.setItem(k, JSON.stringify(s)); sessionStorage.seen = 1; }, [KEY, saved]);
    const look = async () => { await p.waitForSelector('body:not(.loading) #play button', { timeout: 60000 }); return p.evaluate(() => [GAME.save.weather, GAME.save.time, GAME.save.season, GAME.W.season.key, GAME.save.units]); }; await p.goto(url); return { p, look, close: () => c.close() }; };
  let v = await visit('2026-12-21T12:00:00'); assert.deepEqual(await v.look(), ['sunny', 'afternoon', 'winter', 'winter', 'yd']); if (process.env.SHOTS) await v.p.screenshot({ path: path.join(process.env.SHOTS, 'winter-title.jpg') });
  const camera = () => v.p.evaluate(() => [GAME.save.follow, GAME.save.broadcast]);
  assert.deepEqual(await camera(), [true, false]);
  const difficulty = () => v.p.evaluate(() => GAME.save.assist);
  assert.equal(await difficulty(), 'pro');
  await v.p.click('#title [data-open=settings]');
  assert.equal(await v.p.inputValue('#s_assist'), 'pro');
  await v.p.click('#panel [data-act=close]');
  await v.p.click('#title [data-open=practice]');
  await v.p.click('[data-mode=target]');
  await v.p.waitForSelector('#assist [data-assist=pro].go:focus');
  assert.equal(await v.p.textContent('#assist em'), 'Default');
  await v.p.keyboard.press('Enter');
  await v.p.waitForFunction(() => GAME.S.state === 'address' && GAME.S.need > 0);
  assert.equal(await v.p.isVisible('#mNeed'), false, 'no yellow tick on Unforgiving');
  assert.equal(await v.p.evaluate(() => GAME.swing.win().snap), 0);
  await v.p.reload(); await v.look();
  assert.equal(await difficulty(), 'pro');
  assert.equal(await v.p.evaluate(() => GAME.save.asked), true);
  const at = d => v.p.evaluate(d => GAME.nowSeason(new Date(d)), d); for (const [d, s] of [['2027-01-10T12:00', 'winter'], ['2027-03-19T12:00', 'winter'], ['2027-03-20T12:00', 'spring'], ['2027-06-20T12:00', 'spring'], ['2027-06-21T12:00', 'summer'], ['2027-09-21T12:00', 'summer'], ['2027-09-22T12:00', 'fall'], ['2027-12-20T12:00', 'fall'], ['2027-12-21T12:00', 'winter']]) assert.equal(await at(d), s, d);
  // picking another season sticks; picking the current one goes back to following the calendar
  await v.p.evaluate(() => GAME.setSeason('fall')); await v.p.reload(); assert.equal((await v.look())[3], 'fall'); await v.p.evaluate(() => GAME.setSeason('winter')); await v.p.clock.setFixedTime(new Date('2027-07-04T12:00:00')); await v.p.reload(); assert.equal((await v.look())[3], 'summer'); await v.close();
  // someone who played before the change gets the new defaults once and keeps everything else
  v = await visit('2027-10-05T12:00:00', { time: 'sunset', weather: 'cloudy', season: 'summer', units: 'm', asked: true }); assert.deepEqual(await v.look(), ['sunny', 'afternoon', 'fall', 'fall', 'm']); await v.close();
  v = await visit('2027-10-05T12:00:00', { v: 2, follow: false, broadcast: true, asked: true, assist: 'easy' });
  await v.look();
  assert.equal(await difficulty(), 'easy', 'respect the saved Forgiving setting');
  assert.deepEqual(await camera(), [false, false], 'preserve a saved tee camera while retiring the TV default');
  await v.close();
  console.log('Defaults passed');
} finally { await b.close(); } })().catch(e => { console.error(e); process.exitCode = 1; });
