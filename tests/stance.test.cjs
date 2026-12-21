// Run against the actual game with Chrome and Playwright. Pass a game URL to check a deployment.
const assert = require('node:assert/strict'), { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('node:path'), { pathToFileURL } = require('node:url');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    await page.waitForSelector('body:not(.loading) #play button', { timeout: 90000 });
    await page.evaluate(() => { GAME.save.asked = true; GAME.save.talk = false; });
    await page.click('[data-open=practice]');
    await page.click('[data-mode=practice]');
    await page.waitForFunction(() => GAME.S.state === 'address');
    const results = await page.evaluate(() => {
      const g = GAME.matt, original = g.spec, oldTime = g.time, shots = [];
      const bone = name => g.pos[g.idx[name]];
      const degrees = angle => angle * 180 / Math.PI;
      const inclination = (from, to) => {
        const v = bone(to).clone().sub(bone(from));
        return degrees(Math.atan2(v.z, v.y));
      };
      for (const club of Golf.CLUBS) {
        for (const tee of ['driver', 'wood', 'hybrid'].includes(club.type) ? [true, false] : [false]) {
          g.time = 0;
          g.setClub(club, tee);
          g.pose(g.sample(0));
          const chest = inclination('spine03', 'neck01'), neck = inclination('neck01', 'head');
          const knee = bone('lowerleg01.R');
          const flex = degrees(knee.clone().sub(bone('upperleg01.R')).angleTo(bone('foot.R').clone().sub(knee)));
          const reach = bone('wrist.R').z - bone('upperarm01.R').z;
          let error = 0;
          for (const [l, r] of [[0, 0], [.02, -.01], [-.025, -.025], [.03, .03], [0, 0]]) {
            g.setClub(club, tee);
            g.setFooting(l, r);
            for (const power of [1, .63, .25]) {
              g.pose(g.sample(g.T.hit, power));
              const target = g.headAt.clone();
              target.y += g.foot.sx * (target.x - g.ball.x) + g.foot.sz * (target.z - g.ball.z);
              error = Math.max(error, g.headTip.distanceTo(target));
            }
          }
          shots.push({ id: club.id, tee, chest, neck, flex, reach, error });
        }
      }
      g.time = oldTime;
      g.setClub(original);
      GAME.place();
      return shots;
    });
    for (const row of results) {
      const summary = JSON.stringify(row);
      assert.ok(row.chest > 20 && row.chest < 44, summary);
      assert.ok(Math.abs(row.neck - row.chest) < 18, summary);
      assert.ok(row.flex > 6 && row.flex < 37, summary);
      assert.ok(row.reach > -.06 && row.reach < .22, summary);
      assert.ok(row.error < .005, summary);
    }
    console.log('Stance and impact passed for', results.length, 'club and tee combinations.');
    if (process.env.SHOTS) {
      for (const id of ['D', '7i', '54']) {
        await page.click('#clubNow');
        await page.click('[data-club="' + id + '"]');
        await page.waitForTimeout(420);
        await page.screenshot({ path: path.join(process.env.SHOTS, 'stance-' + id + '.jpg'), quality: 93 });
      }
    }
    await page.evaluate(() => GAME.auto(1));
    await page.waitForFunction(() => GAME.S.state === 'result');
    assert.deepEqual(errors, []);
    console.log('Practice swing passed.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
