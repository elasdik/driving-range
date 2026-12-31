// PLAYWRIGHT=<module> node tests/living.test.cjs [url]
// Set SHOTS to inspect the actual meshes, a real putt and its replay.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const url = process.argv[2] || require('node:url').pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const shots = process.env.SHOTS;
function image(name, data) {
  if (data && shots) fs.writeFileSync(path.join(shots, name + '.jpg'), Buffer.from(data.split(',')[1], 'base64'));
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
    page.on('console', m => { if (/shader error|WebGL: INVALID|CONTEXT_LOST/i.test(m.text())) errors.push(m.text().slice(-650)); });
    await page.addInitScript(() => localStorage.setItem('lojko-range-v1', JSON.stringify({
      v: 4, asked: true, quality: 'high', season: 'spring', seasonPick: true, time: 'afternoon',
      talk: false, weather: 'sunny', wind: 'light', follow: true, broadcast: true, nine: false
    })));
    await page.goto(url);
    const check = fn => page.waitForFunction(fn, undefined, { timeout: 90000 });
    await check(() => window.GAME && !document.body.classList.contains('loading'));
    async function start(id) {
      await page.click('#play button'); await page.selectOption('#courses', id);
      await page.click('[data-act=start]'); await tee();
    }
    async function tee() {
      await check(() => GAME.S.state === 'fly'); await page.click('#introSkip');
      await check(() => GAME.S.state === 'address');
    }
    const view = async name => {
      if (!shots) return;
      image(name, await page.evaluate(name => {
        const { W, R, cam, S } = GAME, c = cam.clone(), v = W.wildlife;
        const lens = (target, x, y, z, fov) => {
          c.position.copy(target).add(new THREE.Vector3(x, y, z));
          c.lookAt(target); c.fov = fov; c.near = .02; c.updateProjectionMatrix(); c.updateMatrixWorld();
        };
        if (name === 'flock') lens(v.flock.boundingSphere.center, 25, -14, 42, 29);
        else if (name === 'ducks') {
          const p = new THREE.Vector3().fromArray(v.drake.instanceMatrix.array, 12);
          lens(p, 2.1, .84, 3.3, 29);
        } else if (name === 'grass') lens(W.uni.ball.value, .38, .19, .38, 25);
        else {
          const p = W.life[name].group.position.clone();
          p.y += 1; lens(p, -12, 6, 48, 6.1);
        }
        W.update(0, c, S.wind);
        R.render(W.scene, c);
        return R.domElement.toDataURL('image/jpeg', .94);
      }, name));
    };
    await start('pine');
    const traffic = await page.evaluate(() => {
      const { W, S, cam } = GAME, { cart, golfer } = W.life;
      const p = cart.group.position.clone(), a = golfer.top.rotation.y;
      W.update(.5, cam, S.wind);
      const { x, z } = cart.group.position;
      return [p.distanceTo(cart.group.position) > .2, W.site.ground(x,z).type, a !== golfer.top.rotation.y];
    });
    assert.deepEqual(traffic, [true, 'path', true]);
    await view('cart'); await view('golfer');
    // Find a full wedge into this day's pin, then watch the recorded hop.
    const wedge = await page.evaluate(() => {
      const { S, site } = GAME;
      S.wind = Phys.v3(0, 0, 0);
      for (let d = 67; d <= 72; d++) for (let a = 0; a <= 36; a++) {
        const aim = a * (a % 2 ? 1 : -1), angle = aim * Math.PI / 180;
        const x = S.pin.x - Math.sin(angle)*d, z = S.pin.z + Math.cos(angle)*d;
        if (site.ground(x, z).type !== 'fairway') continue;
        const o = { power: 1, pace: 1, face: 0, path: 0, toe: 0, high: 0, height: 0, aim, lie: 'fairway' };
        const prediction = Phys.simulate(Phys.launch('54', o), { ground: site, start: Phys.v3(x, site.height(x,z) + Phys.R, z) });
        const hit = prediction.ball.events[0];
        if (hit.lie !== 'green' || Math.hypot(hit.p.x-S.pin.x, hit.p.z-S.pin.z) < 2) continue;
        S.stroke = 1; S.next = { x, z, lie: 'fairway' }; GAME.ready();
        S.club = Golf.CLUBS.find(c => c.id === '54'); S.aim = aim; GAME.place();
        S.bar = S.power = 1; S.out = o; GAME.strike(); S.skip = true;
        for (let i = 0; i < 90 && S.state === 'flight'; i++) GAME.frame(1/60);
        return [GAME.ball.events[0].lie, GAME.ball.bounces, GAME.W.grounds.marks.count];
      }
    });
    assert.ok(wedge && wedge[0] === 'green' && wedge[1] > 1 && wedge[2] >= 2, JSON.stringify(wedge));
    await page.keyboard.press('p'); await page.waitForSelector('#replayTV:visible');
    const bounce = await page.evaluate(([total, capture]) => {
      const { W, cam, R, ball } = GAME;
      const d = () => Math.hypot(W.uni.ball.value.x-ball.carry.x, W.uni.ball.value.z-ball.carry.z);
      for (let i = 0; i < 140; i++) {
        GAME.frame(.12);
        if (d() > .62 || W.grounds.marks.count !== total) continue;
        return [cam.position.distanceTo(W.uni.ball.value), capture && R.domElement.toDataURL('image/jpeg', .95)];
      }
    }, [wedge[2], !!shots]);
    assert.ok(bounce && bounce[0] < 2.5, 'side camera tracks the wedge landing');
    image('check', bounce[1]);
    await page.keyboard.press('p');
    console.log('Wedge contact and landing replay passed');
    await page.evaluate(() => GAME.title());
    await start('augusta');
    await page.evaluate(() => { GAME.round.n = 12; GAME.loadHole(); });
    await tee();
    const wildlife = await page.evaluate(() => {
      const { W, S, cam } = GAME, { flock, drake, hens, wakes } = W.wildlife;
      const p = flock.boundingSphere.center.clone(), x = drake.instanceMatrix.array[12];
      W.update(.45, cam, S.wind);
      const water = [drake, hens].every(m => Array.from({ length: m.count }, (_, i) => {
        const p = new THREE.Vector3().fromArray(m.instanceMatrix.array, 16*i+12);
        return W.site.ground(p.x,p.z).type === 'water';
      }).every(Boolean));
      return [p.distanceTo(flock.boundingSphere.center) > 1, x !== drake.instanceMatrix.array[12],
        water, wakes.visible, wakes.count, hens.count];
    });
    assert.deepEqual(wildlife, [true, true, true, true, 4, 3]);
    await view('flock'); await view('ducks');
    console.log('Pine Knolls traffic and Augusta 12 spring wildlife passed');
    const rough = await page.evaluate(() => {
      const { S, W, site } = GAME;
      for (let d = 12; d < 45; d++) for (let a = 0; a < 6.28; a += .14) {
        const x = S.pin.x + Math.sin(a)*d, z = S.pin.z + Math.cos(a)*d, g = site.ground(x,z);
        if (g.type !== 'rough' || g.ny < .99 || Phys.roughDepth(x,z,g.type) < .8) continue;
        S.stroke = 1; S.next = { x, z, lie: g.type }; GAME.ready(); GAME.frame(.025);
        return [W.tuft.visible, W.uni.ball.value.y < g.h + Phys.R - .008];
      }
    });
    assert.deepEqual(rough, [true, true]);
    await view('grass');
    const result = await page.evaluate(capture => {
      const { W, S, R } = GAME, q = S.pin;
      S.stroke = 2; S.next = { x: q.x, z: q.z + .65, lie: 'green' };
      GAME.ready(); GAME.frame(.02);
      const pin = W.pins[0], open = !pin.cup.visible && pin.liner.visible && !W.tuft.visible &&
        Math.abs(W.uni.cutCup.value.z - Phys.HOLE ** 2) < 1e-8;
      if (!GAME.auto()) throw Error('Could not start putt');
      const images = {};
      let falling = 0, captured = 0;
      for (let i = 0; i < 180 && S.state !== 'result'; i++) {
        GAME.frame(1 / 60);
        if (GAME.ball?.sink) {
          captured++;
          if (GAME.ball.p.y < q.h && W.ballObj.visible) falling++;
          const tag = GAME.ball.p.y < q.h ? 'drop' : 'rim';
          if (capture && !images[tag]) images[tag] = R.domElement.toDataURL('image/jpeg', .95);
        }
      }
      return { open, falling, captured, images, state: GAME.ball?.state, score: GAME.round.scores[11] };
    }, !!shots);
    for (const [name, data] of Object.entries(result.images)) image(name, data);
    delete result.images;
    console.log('Cup', result);
    assert.ok(result.open && result.falling >= 3 && result.captured > result.falling);
    assert.equal(result.state, 'holed'); assert.equal(result.score, 3);
    await page.keyboard.press('p'); await page.waitForSelector('#replayTV:visible');
    await page.selectOption('#replaySpeed', '.25');
    await check(() => GAME.W.ballObj.visible && GAME.W.uni.ball.value.y < GAME.S.pin.h &&
      GAME.W.uni.ball.value.y > GAME.S.pin.h - .08 && GAME.W.pins[0].liner.visible);
    await page.keyboard.press('p');
    assert.equal(await page.evaluate(() => GAME.round.scores[11]), 3);
    assert.deepEqual(errors, []);
    console.log('Deep grass, animated cup, replay and scoring passed');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
