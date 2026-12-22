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
    page.on('console', m => { if (m.type() === 'error' && m.text().includes('SHADER')) errors.push(m.text()); });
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
      // A relaxed face should settle into a more focused expression at
      // address. Shirt tension and hip flexion must follow the same pose.
      const face = g.mesh.face, brow = face.morphNames.indexOf('brow');
      if (brow < 0) throw Error('Missing brow shape');
      for (const a of face.geometry.morphAttributes.position) {
        if (a.count !== face.geometry.attributes.position.count) throw Error('Mismatched face vertices');
      }
      g.pose(g.stand());
      const relaxed = face.morphTargetInfluences[brow];
      for (const side of 'LR') {
        const padding = bone('elbowFold.' + side).distanceTo(bone('lowerarm01.' + side));
        if (!(padding > .005 && padding <= .0311)) throw Error('Invalid crossed elbow on ' + side);
      }
      g.pose(g.sample(0));
      if (!(face.morphTargetInfluences[brow] < relaxed)) throw Error('No change in expression');
      const hip = g.hips.value.clone(), shirt = g.twist.value, sleeves = g.sleeveBend.value.clone();
      g.pose(g.sample(g.T.top, 1));
      if (!(g.sleeveBend.value.distanceTo(sleeves) > .10)) throw Error('Sleeves did not follow elbow bend');
      if (!(g.hips.value.distanceTo(hip) > .04 && Math.abs(g.twist.value - shirt) > .1)) throw Error('Static fabric');
      g.pose(g.sample(g.T.hit, 1));
      const release = g.fabricSwing.value;
      g.pose(g.sample(g.T.hit + .105, 1));
      const travel = g.hairLag.value;
      if (!(travel > .95 && Math.abs(g.fabricSwing.value) < .25)) throw Error('Hair and fabric should settle separately');
      g.pose(g.sample(g.T.end, 1));
      if (!(release > .95 && g.fabricSwing.value === 0 && g.hairLag.value === 0)) throw Error('Swing did not settle');
      g.pose(g.sample(g.T.hit + .105, 1));
      if (travel !== g.hairLag.value) throw Error('Replay changed hair timing');
      g.pose(g.sample(g.T.hit, 1));
      if (g.fabricSwing.value !== release) throw Error('Replay changed the shirt timing');
      // A flexed elbow used to reverse the forearm frame at 90 degrees.
      // Approach it from both directions, independently of the club path.
      for (const side of 'LR') {
        const sh = new THREE.Vector3(0, 1.5, 0), pole = new THREE.Vector3(0, 0, 1);
        const [a, b] = g.armLen[side], q = new THREE.Quaternion();
        let prev;
        for (const bend of [88, 89, 90, 91, 92, 90, 88]) {
          const wr = sh.clone();
          wr.y -= Math.sqrt(a*a + b*b + 2*a*b*Math.cos(bend*Math.PI/180));
          g.arm(side, sh, wr, pole, q, q);
          const arm = g.world[g.idx['lowerarm01.' + side]];
          if (prev && !(degrees(arm.angleTo(prev)) < 5)) throw Error('Forearm snapped at ' + bend + ' on ' + side);
          if (!(bone('wrist.' + side).distanceTo(wr) < .0001)) throw Error('Wrist moved off target');
          prev = arm.clone();
        }
      }
      for (const club of Golf.CLUBS) {
        for (const tee of ['driver', 'wood', 'hybrid'].includes(club.type) ? [true, false] : [false]) {
          g.time = 0;
          g.setClub(club, tee);
          g.pose(g.sample(0));
          const chest = inclination('spine03', 'neck01'), neck = inclination('neck01', 'head');
          const knee = bone('lowerleg01.R');
          const flex = degrees(knee.clone().sub(bone('upperleg01.R')).angleTo(bone('foot.R').clone().sub(knee)));
          const reach = bone('wrist.R').z - bone('upperarm01.R').z;
          let error = 0, inner = Infinity, outer = 0, lift = 0;
          const p = new THREE.Vector3();
          const shoes = g.mesh.shoes;
          const checkSoles = () => {
            g.group.updateMatrixWorld(true);
            const lowest = [Infinity, Infinity];
            for (let i = 0; i < shoes.geometry.attributes.position.count; i++) {
              const foot = shoes.geometry.attributes.position.getX(i) > 0 ? 0 : 1;
              lowest[foot] = Math.min(lowest[foot], shoes.getVertexPosition(i, p).y);
            }
            lift = Math.max(lift, ...lowest);
          };
          // Test the distal joints in the real club frame. The trailing
          // pinky lies over the gloved hand, outside the grip itself.
          const checkGrip = () => {
            const inv = g.club.quaternion.clone().invert();
            for (const hand of 'LR') for (let i = 1; i <= 5; i++) {
              const n = 'finger' + i + '-3.' + hand, idx = g.idx[n];
              const tip = g.R(n).negate().add(new THREE.Vector3(...g.rest[idx].tail))
                .applyQuaternion(g.world[idx]).add(bone(n)).sub(g.club.position).applyQuaternion(inv);
              const radius = Math.hypot(tip.y, tip.z);
              if (hand === 'R' && i === 5) {
                if (!(radius > .025 && radius < .060)) throw Error('Pinky overlap on ' + club.id);
                continue;
              }
              inner = Math.min(inner, radius);
              outer = Math.max(outer, radius);
            }
          };
          checkGrip(); checkSoles();
          for (const t of [g.T.top, g.T.hit, g.T.end]) { g.pose(g.sample(t, 1)); checkGrip(); checkSoles(); }
          for (const [l, r] of [[0, 0], [.02, -.01], [-.025, -.025], [.03, .03], [0, 0]]) {
            g.setClub(club, tee);
            g.setFooting(l, r);
            for (const power of [1, .63, .25]) {
              g.pose(g.sample(g.T.hit, power));
              checkGrip();
              const target = g.headAt.clone();
              target.y += g.foot.sx * (target.x - g.ball.x) + g.foot.sz * (target.z - g.ball.z);
              error = Math.max(error, g.headTip.distanceTo(target));
            }
          }
          shots.push({ id: club.id, tee, chest, neck, flex, reach, error, inner, outer, lift });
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
      assert.ok(row.error < .005 && row.lift < .008, summary);
      assert.ok(row.inner > .015 && row.outer < .029, summary);
    }
    console.log('Grip, stance and impact passed for', results.length, 'club and tee combinations.');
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
