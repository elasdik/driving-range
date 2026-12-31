// PLAYWRIGHT=<module> node tests/effects.test.cjs [published URL]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const { pathToFileURL } = require('node:url'), path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 620 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => {
      if (/shader error|WebGL: INVALID|CONTEXT_LOST|GL_INVALID/i.test(msg.text())) errors.push(msg.text().slice(-600));
    });
    const shot = async file => {
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, file + '.jpg'), quality: 94 });
    };
    await page.addInitScript(level => {
      if (!localStorage.getItem('lojko-range-v1')) localStorage.setItem('lojko-range-v1', JSON.stringify({
        v: 4, quality: level, time: 'sunset', weather: 'sunny', wind: 'calm', asked: true, talk: false
      }));
    }, process.env.QUALITY || 'high');
    await page.goto(process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await page.waitForSelector('body:not(.loading) #play button', { timeout: 90000 });
    await shot('menu');
    const maps = await page.evaluate(() => {
      const { W, cam, R } = GAME, { geometry, material } = W.ground.children[0];
      const varied = texture => {
        const data = texture.image.data;
        return data.some((v, i) => i % 4 === 1 && v !== data[1]);
      };
      const { x, y, z } = Range.POND, test = cam.clone();
      test.position.set(x + 6, y + 4, z + 17);
      test.lookAt(x, y, z); test.updateMatrixWorld();
      W.grounds.refresh = 0;
      W.grounds.mirror(test, 1);
      const gl = R.getContext();
      return {
        roughness: varied(material.roughnessMap) && !!geometry && varied(W.ballMat.roughnessMap),
        normal: !!W.ballMat.normalMap && W.ballMat.clearcoatNormalMap === W.ballMat.normalMap,
        hdr: W.scene.environment.type === THREE.HalfFloatType,
        mirror: Math.abs(W.uni.waterHeight.value - y) < .0001 && !!W.grounds.rt.texture.generateMipmaps && W.waterMesh.visible,
        shadow: !!W.sun.shadow.map && R.shadowMap.type === THREE.PCFSoftShadowMap,
        compiled: R.info.programs.every(p => gl.getProgramParameter(p.program, gl.LINK_STATUS))
      };
    });
    assert.deepEqual(maps, { roughness: true, normal: true, hdr: true, mirror: true, shadow: true, compiled: true });
    await page.click('#title [data-open=settings]');
    await page.selectOption('#s_motionBlur', 'off');
    await page.reload();
    await page.waitForSelector('body:not(.loading) #play button', { timeout: 90000 });
    await page.click('#title [data-open=settings]');
    assert.equal(await page.inputValue('#s_motionBlur'), 'off');
    await page.selectOption('#s_motionBlur', 'auto');
    await page.click('#panel [data-act=close]');
    // Compare the actual scene composite with its own unblurred input.
    // Draw twice for one frame, before bloom, with the same pixels and camera.
    await page.evaluate(() => {
      const { R } = GAME, render = R.render.bind(R);
      window.fx = { exposure: -1, air: false, impact: false };
      R.render = (obj, camera) => {
        const m = obj.material || obj.children?.[0]?.material;
        if (m?.defines?.AIR_STEPS) fx.air = !!m.uniforms.tLight.value && !!m.uniforms.tCanopy.value;
        if (m?.defines?.MOTION_TAPS) {
          const { exposureTime, keepBall } = m.uniforms;
          fx.exposure = exposureTime.value;
          fx.ballRadius = keepBall.value.z;
          if (fx.compare && fx.exposure > 0) {
            fx.compare = false;
            const target = R.getRenderTarget();
            const read = () => {
              render(obj, camera);
              const pixels = new Uint16Array(128 * 64 * 4);
              R.readRenderTargetPixels(target, target.width >> 2, target.height >> 3, 128, 64, pixels);
              return pixels;
            };
            exposureTime.value = 0;
            const still = read();
            exposureTime.value = fx.exposure;
            const moving = read();
            fx.changed = moving.reduce((n, value, i) => n + (Math.abs(still[i] - value) > 4), 0);
            return;
          }
        }
        const parts = GAME.stage.getObjectByName('Impact particles');
        if (parts.visible && parts.geometry.drawRange.count > 0) fx.impact = true;
        return render(obj, camera);
      };
    });
    await page.waitForFunction(() => fx.exposure === 0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.click('#play button');
    await page.fill('#courseSearch', 'Augusta');
    await page.click('#panel [data-act=start]');
    await page.waitForFunction(() => GAME.S.state === 'fly' && GAME.S.t > .32);
    assert.equal(await page.evaluate(() => fx.exposure), 0, 'automatic respects reduced motion');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const changed = await page.evaluate(() => {
      fx.compare = true;
      for (let i = 0; i < 5 && fx.compare; i++) GAME.frame(1/60);
      return fx.changed;
    });
    assert.ok(changed > 100, 'flyover should blur moving scenery, changed channels = ' + changed);
    await shot('flyover');
    await page.click('#intro');
    await page.waitForFunction(() => GAME.S.state === 'address' && fx.exposure === 0);
    await shot('aim');
    await page.waitForFunction(() => GAME.auto());
    await page.waitForFunction(() => GAME.S.state === 'flight' && fx.exposure > 0 && fx.ballRadius > 0);
    await shot('flight');
    assert.equal(await page.evaluate(() => fx.impact), true);
    await page.evaluate(() => { GAME.S.skip = true; });
    await page.waitForSelector('#replayShot:visible');
    await page.click('#replayShot');
    await page.waitForFunction(() => fx.exposure > 0 && !GAME.matt.group.visible);
    await shot('replay');
    await page.click('#replayStop');
    await page.waitForFunction(() => fx.exposure === 0);
    const result = await page.evaluate(() => {
      const { R, W, cam } = GAME, gl = R.getContext();
      const shutter = new GolfFX.Shutter(), camera = cam.clone();
      const step = dx => {
        camera.position.x += dx; camera.updateMatrixWorld();
        shutter.update(camera, 'fly', 'normal', { visible: false }, 1/60);
        return shutter.uniforms.exposureTime.value;
      };
      const particles = new GolfFX.Impacts(new THREE.Group(), 48);
      for (const surface of ['sand', 'grass', 'water']) {
        particles.burst(new THREE.Vector3(0, 1, 0), surface, 16, 1, 2, .02);
      }
      const advance = () => particles.update(1/30, 600, { x: 2, z: 1 }, () => 0);
      advance();
      const geo = particles.points.geometry;
      const kinds = new Set(Array.from({ length: geo.drawRange.count }, (_, i) => geo.attributes.shape.getY(i)));
      for (let i = 0; i < 60; ++i) advance();
      const settled = kinds.size === 4 && !particles.points.visible && geo.drawRange.count === 0;
      geo.dispose(); particles.points.material.dispose();
      return { samples: [step(0), step(.2), step(0), step(40)], air: fx.air,
        settled, lost: gl.isContextLost(), linked: R.info.programs.every(p => gl.getProgramParameter(p.program, gl.LINK_STATUS)) };
    });
    assert.deepEqual(result.samples.map(Boolean), [false, true, false, false], 'initial, moving, static, cut');
    assert.ok(result.air && result.settled && !result.lost && result.linked, JSON.stringify(result));
    assert.deepEqual(errors, []);
    console.log('Passed maps, HDR sky, reflections, shadows, sunlight, particles and motion blur. Changed channels:', changed);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
