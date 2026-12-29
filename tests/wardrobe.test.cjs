// The wardrobe: every piece, colour and logo, saved and restored, on a PC and a phone, and a shot in winter clothes.
// PLAYWRIGHT=<module> node tests/wardrobe.test.cjs [url] [part...]   parts: pieces saved prints profiles play phone small covers (all when left out). SOFT=1 draws on the processor, SHOTS=<folder> keeps pictures
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const args = process.argv.slice(2), url = args.find(a => /:/.test(a)) || pathToFileURL(path.resolve(__dirname, '../index.html')).href, only = args.filter(a => !/:/.test(a)), KEY = 'lojko-range-v1';
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: process.env.SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11'] });
  const visit = async (saved, view = { viewport: { width: 1280, height: 720 } }) => {
    const c = await b.newContext(view), p = await c.newPage(), errors = [], asked = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('request', r => asked.push(r.url()));
    if (saved !== undefined) await p.addInitScript(([k, s]) => { if (!sessionStorage.seen) localStorage.setItem(k, JSON.stringify(s)); sessionStorage.seen = 1; }, [KEY, { v: 2, asked: true, assist: 'normal', wind: 'calm', talk: false, ...saved }]);
    const start = async () => { asked.length = 0; await p.goto(url); await p.waitForSelector('body:not(.loading) #play button', { timeout: 90000 }); await p.evaluate(() => document.getElementById('soft')?.remove()); }, idle = () => p.waitForFunction(() => window.Wardrobe && !document.querySelector('.wear.busy'), null, { timeout: 60000 });
    return { p, errors, asked, start, idle, open: async () => { await p.click('#title [data-open=players]'); await p.click('[data-profile="0"]'); await p.click('[data-act=profileDress]'); await p.waitForSelector('.wear'); }, saved: () => p.evaluate(k => JSON.parse(localStorage.getItem(k)).outfit, KEY), tab: k => p.click(`[data-tab=${k}]`), pick: async s => { await p.locator(s).first().click(); await idle(); },
      worn: () => p.evaluate(() => { const m = GAME.matt, on = []; m.group.traverse(o => { if (o.visible && /^(wear|hat)-/.test(o.name)) on.push(o.name); }); return { on, polo: m.mesh.shirt.visible, shorts: m.mesh.shorts.visible }; }), shot: async n => { if (process.env.SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: path.join(process.env.SHOTS, `wardrobe-${n}.jpg`), quality: 90 }); } }, close: () => c.close() };
  };
  const wardrobe = l => l.filter(u => /wardrobe/.test(u)), heavy = l => l.filter(u => /data\/wardrobe/.test(u)), parts = {
    async covers() {
      for (const touch of [false, true]) {
        const v = await visit({}, touch ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : undefined);
        await v.start(); await v.open(); await v.tab('covers');
        const p = v.p, active = () => p.getAttribute('[data-cover][aria-pressed=true]', 'data-cover');
        assert.equal(await active(), 'match');
        const count = () => p.evaluate(() => Bag.sample().geometry.drawRange.count);
        const shell = await count();
        for (const style of ['penguin', 'panthers', 'packGolf', 'wolfpack']) {
          await v.pick('[data-cover=' + style + ']');
          assert.equal(await active(), style);
          assert.equal(await p.evaluate(() => Bag.sample().parent === GAME.stage && !GAME.matt.group.visible), true);
          assert.equal(await count() > shell, style === 'penguin');
          assert.equal(await p.evaluate(() => Bag.group.penguin), style === 'penguin');
          await v.shot(style + (touch ? '-phone' : ''));
          await p.locator('.glass').press('ArrowRight');
          await p.waitForFunction(() => Bag.sample().rotation.y > .26);
          if (style === 'penguin') await v.shot('penguin-turn' + (touch ? '-phone' : ''));
          await p.locator('.glass').press('ArrowLeft');
          await p.waitForFunction(() => Math.abs(Bag.sample().rotation.y) < .03);
        }
        await v.tab('shirt');
        assert.equal(await p.evaluate(() => GAME.matt.group.visible && !Bag.sample().parent), true);
        await v.start(); await v.open(); await v.tab('covers');
        assert.equal(await active(), 'wolfpack');
        await p.click('.wear [data-act=profileBack]'); await p.click('[data-act=profileGear]');
        assert.equal(await p.inputValue('#setCovers'), 'wolfpack');
        await p.selectOption('#setCovers', 'penguin');
        assert.match(await p.textContent('.gear figcaption'), /Penguin headcovers/);
        await v.shot('bag-' + (touch ? 'phone' : 'desktop'));
        await p.click('#saveGear'); await p.click('[data-act=profileDress]'); await v.tab('covers');
        assert.equal(await active(), 'penguin');
        await v.pick('[data-cover=match]');
        assert.equal(await active(), 'match');
        assert.deepEqual(v.errors, []); await v.close();
      }
      console.log('Headcover preview, selection and restore passed');
    },
    async pieces() { // nothing extra for the classic outfit, then every style, colour and logo of every piece
      const v = await visit({}); await v.start(); assert.deepEqual(wardrobe(v.asked), [], 'his classic outfit loads no wardrobe files'); assert.deepEqual((await v.worn()).on, []); await v.p.click('#title [data-open=help]'); await v.p.waitForSelector('#panel .fine'); const fine = await v.p.textContent('#panel .fine:last-of-type'); for (const s of ['Not affiliated with Pebble Beach Company', 'Not affiliated with NC State University or Titleist']) assert.equal(fine.split(s).length, 2, s + ' once in the credits'); await v.p.click('#panel [data-act=close]'); await v.open(); await v.shot('open');
      const seen = {}; for (const [tab, styles] of await v.p.evaluate(() => Object.entries(Wardrobe.KINDS).map(([k, d]) => [k, Object.keys(d.styles)]))) {
        await v.tab(tab); for (const s of styles.length ? styles : ['']) {
          if (s) await v.pick(`[data-style=${s}]`); if (s === 'none') { assert.equal(await v.p.locator('.wear [data-col]').count(), 0); continue; } const o = await v.saved(), w = await v.worn(), name = tab === 'hat' ? 'hat-' + s : 'wear-' + s; seen[tab + ' ' + s] = w.on.length;
          if (s && s !== 'polo' && s !== 'shorts') { assert.equal(o[tab].k, s); if (!(tab === 'shirt')) assert.ok(w.on.some(n => n.startsWith(name)), `${s} is on him: ${w.on}`); }
          const cols = v.p.locator('.wear .cols').first().locator('[data-col]'), n = await cols.count(); assert.ok(n >= 8, 'swatches'); for (const i of s === styles[1] || !s ? [...Array(n).keys()] : [0, 2]) { await cols.nth(i).click(); await v.idle(); const c = await cols.nth(i).getAttribute('data-col'); assert.equal((await v.saved())?.[tab]?.c ?? c, c, tab + ' colour is saved'); assert.equal(await cols.nth(i).getAttribute('aria-pressed'), 'true'); }
          await v.p.locator('.wear input[type=color]').first().evaluate(e => { e.value = '#7a1fa2'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); await v.p.waitForFunction(([k, t]) => JSON.parse(localStorage.getItem(k)).outfit?.[t]?.c === '#7a1fa2', [KEY, tab]); await v.idle();
          for (const l of s === styles[1] || s === 'polo' ? await v.p.locator('[data-logo]').evaluateAll(x => x.map(e => e.dataset.logo)) : []) { await v.pick(`[data-logo=${l}]`); assert.equal((await v.saved())[tab].l, l); }
        }
        await v.shot(tab);
      }
      // numbers that would make a hole or a spike: every point finite, every corner in range
      const bad = await v.p.evaluate(() => { const out = []; GAME.matt.group.traverse(o => { if (!o.isMesh) return; const g = o.geometry, n = g.attributes.position.count, I = g.index?.array; if (![...g.attributes.position.array].every(Number.isFinite)) out.push(o.name + ' not finite'); if (I && I.some(i => i >= n)) out.push(o.name + ' index'); }); return out; }); assert.deepEqual(bad, []);
      assert.deepEqual(v.errors, []); console.log('pieces ok', JSON.stringify(seen)); await v.close();
    },
    async saved() { // ready-made outfits, kept after a reload and worn before anything is opened; damaged and old saves
      const v = await visit({}); await v.start(); await v.open(); const n = await v.p.locator('[data-look]').count(); assert.ok(n >= 5); for (let i = n - 1; i >= 0; i--) { await v.pick(`[data-look="${i}"]`); assert.equal(await v.p.getAttribute(`[data-look="${i}"]`, 'aria-pressed'), 'true'); await v.shot('look' + i); } assert.equal(await v.saved(), null, 'the classic outfit is saved as nothing');
      await v.pick('[data-look="1"]'); await v.tab('hat'); await v.pick('.cols [data-col="#8db7dc"]'); const o = await v.saved(), w = await v.worn(); await v.p.click('.wear [data-act=profileBack]'); await v.p.click('#panel [data-act=close]'); await v.p.waitForFunction(() => !document.querySelector('#panel.mirror, .dressing'), null, { timeout: 5000 }); await v.shot('title'); await v.start(); assert.deepEqual(await v.saved(), o); assert.deepEqual((await v.worn()).on.sort(), w.on.sort(), 'dressed again after a reload'); assert.equal(heavy(v.asked).length, 1); await v.open(); await v.p.click('.wear [data-reset]'); await v.idle(); assert.deepEqual((await v.worn()), { on: [], polo: true, shorts: true }); await v.start(); assert.deepEqual(wardrobe(v.asked), [], 'and classic again costs nothing'); assert.deepEqual(v.errors, []); await v.close();
      const u = await visit({ outfit: { hat: { k: 'crown', c: 'red' }, shirt: 5, legs: { k: 'pants', c: '#123' } } }); await u.start(); assert.ok((await u.worn()).on.some(x => x.startsWith('wear-pants'))); assert.deepEqual(u.errors, []); await u.close(); const t = await visit({ outfit: 'x' }); await t.start(); assert.deepEqual((await t.worn()).on, []); assert.deepEqual(t.errors, []); await t.close(); console.log('saved ok,', n, 'ready-made outfits');
    },
    async prints() {
      const v = await visit({}), p = v.p;
      await v.start(); await v.open();
      const select = name => v.pick(`[data-look]:has-text("${name}")`);
      const active = () => p.getAttribute('[data-print][aria-pressed=true]', 'data-print');
      const fabrics = () => p.evaluate(() => [Wardrobe.worn.shirt.print || '', Wardrobe.worn.legs.print || '']);
      assert.equal(await p.evaluate(() => Wardrobe.classic({ shirt: { print: 'stars' }, legs: { print: '__proto__' } })), true);
      await v.pick('[data-team=daly]');
      assert.equal(await p.locator('[data-look] canvas').count(), 6);
      const patterns = ['argyle', 'hibiscus', 'stars', 'zebra', 'plaid', 'flamingo'];
      for (const [i, name] of ['Electric argyle', 'Island time', 'Stars & stripes', 'Pink zebra', 'Citrus plaid', 'Flamingo bay'].entries()) {
        await select(name); assert.deepEqual(await fabrics(), ['', patterns[i]]);
        assert.equal((await v.saved()).legs.print, patterns[i]);
        await v.shot(patterns[i]);
      }
      await v.pick('[data-team=tour]');
      assert.equal(await p.locator('[data-look]').count(), 6);
      await select('Harbor stripes'); assert.deepEqual(await fabrics(), ['stripe', '']); await v.shot('stripes');
      await select('Azalea Sunday'); assert.deepEqual(await fabrics(), ['azalea', '']); await v.shot('azalea');
      await select('Sunday red'); assert.deepEqual(await fabrics(), ['', '']);
      await v.tab('legs'); await v.pick('[data-print=stars]'); await v.pick('[data-style=shorts]');
      await v.pick('.cols [data-col="#15233f"]'); assert.equal(await active(), 'stars'); await v.shot('shorts-stars');
      await v.tab('shirt'); await v.pick('[data-print=stripe]'); await v.pick('[data-style=zip]');
      assert.equal(await active(), 'stripe'); await v.shot('zip-stripe');
      await v.pick('[data-print=solid]'); assert.equal(Object.hasOwn((await v.saved()).shirt, 'print'), false);
      await v.tab('legs'); await v.pick('[data-print=solid]'); assert.deepEqual(await fabrics(), ['', '']);
      await v.tab('looks'); await v.pick('[data-team=daly]'); await select('Electric argyle');
      await v.start(); assert.deepEqual(await fabrics(), ['', 'argyle']);
      await p.click('[data-open=practice]'); await p.click('[data-mode=practice]');
      await p.waitForFunction(() => GAME.S.state === 'address'); await v.shot('printed-address');
      await p.evaluate(() => GAME.auto());
      await p.waitForFunction(() => GAME.S.state === 'result', null, { timeout: 60000 });
      assert.deepEqual(await fabrics(), ['', 'argyle']);
      assert.ok((await v.worn()).on.includes('wear-pants'));
      assert.deepEqual(v.errors, []); await v.close();
      console.log('Daly and Tour collections, print controls, reload and swing passed');
    },
    async profiles() {
      const v = await visit({ quality: 'low' }, { viewport: { width: 320, height: 513 }, hasTouch: true, isMobile: true });
      const p = v.p, clothes = [
        ['Matt Lojko', 'daly', 'Stars & stripes'], ['Eddie Hayes', 'tour', 'Harbor stripes'],
        ['David Lojko', 'daly', 'Island time'], ['John Lojko', 'tour', 'Links layers']
      ];
      for (const reload of [false, true]) {
        await v.start();
        for (const [name, group, look] of clothes) {
          await p.tap('#title [data-open=players]'); await p.tap(`#profiles button:has-text("${name}")`);
          await p.tap('[data-act=profileDress]'); await p.tap(`[data-team=${group}]`);
          if (!reload) await v.pick(`[data-look]:has-text("${look}")`);
          assert.equal(await p.textContent('[data-look][aria-pressed=true]'), look);
          await v.shot('phone-' + name.split(' ')[0] + (reload ? '-restored' : ''));
          for (const tab of ['looks', 'shirt', 'legs']) {
            await v.tab(tab);
            assert.ok(await p.locator('.wear .opts').evaluate(o => o.scrollWidth <= o.clientWidth + 1 &&
              [...o.querySelectorAll('button')].every(b => b.clientHeight >= 44 && b.scrollWidth <= b.clientWidth + 1)), name + ' ' + tab);
          }
          await p.tap('.wear [data-act=profileBack]'); await p.tap('#panel [data-act=close]');
        }
      }
      assert.deepEqual(v.errors, []); await v.close();
      console.log('All four player wardrobes restored separately on a small phone');
    },
    async play() { // winter clothes on the range and on a course; nothing covered is drawn
      const v = await visit({}); await v.start(); const look = await v.p.evaluate(async () => { await loadScript('js/wardrobe.js'); return Wardrobe.LOOKS.find(l => l[0] === 'Winter')[1]; }); await v.p.evaluate(([k, o]) => { const s = JSON.parse(localStorage.getItem(k)); s.outfit = o; localStorage.setItem(k, JSON.stringify(s)); }, [KEY, look]); await v.start(); const w = await v.worn(); assert.ok(['hat-beanie', 'wear-puff', 'wear-pants'].every(n => w.on.includes(n)), w.on.join()); assert.ok(!w.polo && !w.shorts && !w.on.some(n => n.startsWith('wear-zip')), 'the shirt under the jacket is not drawn');
      const skin = await v.p.evaluate(() => { const m = GAME.matt, g = m.mesh.skin.geometry, y = g.attributes.position; return [...g.index.array].filter(i => y.getY(i) < .9 && Math.abs(y.getX(i)) < .35).length; }); assert.equal(skin, 0, 'no leg skin under trousers');
      await v.p.click('[data-open=practice]'); await v.p.click('[data-mode=practice]'); await v.p.waitForFunction(() => GAME.S.state === 'address'); await v.shot('address'); await v.p.evaluate(() => GAME.auto()); await v.p.waitForFunction(() => GAME.S.state === 'result', null, { timeout: 60000 }); const yd = await v.p.evaluate(() => GAME.S.shots.at(-1).carryYd); assert.ok(yd > 100, 'the shot carries ' + yd);
      await v.p.evaluate(() => { GAME.title(); }); await v.p.click('#play button'); await v.p.waitForSelector('#panel [data-act=start]'); await v.p.click('#panel [data-act=start]'); await v.p.waitForFunction(() => GAME.S.state === 'fly', null, { timeout: 90000 }); await v.p.keyboard.press(' '); await v.p.waitForFunction(() => GAME.S.state === 'address', null, { timeout: 60000 }); assert.deepEqual((await v.worn()).on.sort(), w.on.sort(), 'same clothes on the course'); await v.shot('course'); assert.deepEqual(v.errors, []); console.log('play ok, 7 iron in the winter jacket:', Math.round(yd), 'yd'); await v.close();
    },
    phone: () => parts.sizes([[320, 513], [390, 664], [390, 844]]), small: () => parts.sizes([[568, 320], [844, 340], [844, 390], [320, 640]]), // 320 x 513 is what the owner's own phone gives the page

    async sizes(all) { // upright, sideways and small: nothing runs off the side, buttons are big enough, he turns under a finger
      for (const [w, h] of all) {
        const v = await visit({ quality: process.env.SOFT ? 'bare' : 'low' }, { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), size = w + 'x' + h; await v.start(); const row = await v.p.evaluate(() => [...document.querySelectorAll('#title .row button')].map(b => { const r = b.getBoundingClientRect(); return [r.left, r.right, r.bottom, r.height]; })); for (const [l, r, bt, ht] of row) assert.ok(l >= 0 && r <= w && bt <= h && ht >= 44, `${size} title row ${[l, r, bt, ht]}`); await v.shot('title-' + size); await v.open();
        for (const t of ['looks', 'hat', 'jacket', 'shoes']) { await v.tab(t); if (t === 'hat') await v.pick('[data-style=cap]'); if (t === 'jacket') await v.pick('[data-style=puff]'); await v.shot(t + '-' + size); const o = await v.p.evaluate(() => { const g = document.querySelector('.glass').getBoundingClientRect(), r = document.querySelector('.wear .opts'), small = [...document.querySelectorAll('.wear button')].filter(b => b.getBoundingClientRect().height < 43.5).length; return { side: Math.max(r.scrollWidth - r.clientWidth, document.querySelector('.wear').scrollWidth - innerWidth), small, glass: [g.width, g.height], room: r.clientHeight, stacked: g.width === innerWidth && document.querySelector('.rail').getBoundingClientRect().top >= g.bottom - 1, done: innerHeight - document.querySelector('.wear [data-act=profileBack]').getBoundingClientRect().bottom, tip: document.querySelector('.rail').getBoundingClientRect().top - document.querySelector('.glass small').getBoundingClientRect().bottom }; }); assert.ok(o.side < 2 && !o.small && Math.min(...o.glass) > 180 && o.room > 90 && o.done >= 0 && o.stacked === h > w && (o.stacked ? o.tip >= 0 : true), size + ' ' + t + ' ' + JSON.stringify(o));
          if (t === 'looks') { await v.p.waitForTimeout(1200); const f = await v.p.evaluate(() => { const g = document.querySelector('.glass').getBoundingClientRect(), at = y => { const q = GAME.matt.group.localToWorld(new THREE.Vector3(0, y, 0)).project(GAME.cam); return [(q.x + 1) / 2 * innerWidth, (1 - q.y) / 2 * innerHeight]; }, [x, head] = at(1.88), [, shoe] = at(-.01); return { in: head >= g.top && shoe <= g.bottom, off: Math.abs(x - g.left - g.width / 2) / g.width, tall: (shoe - head) / g.height }; }); assert.ok(f.in && f.off < .12 && f.tall > .6, `${size}: Matt is not in the picture from head to shoes ${JSON.stringify(f)}`); } }
        const g = await v.p.locator('.glass').boundingBox(), before = await v.p.evaluate(() => GAME.matt.group.rotation.y); await v.p.mouse.move(g.x + g.width * .3, g.y + 60); await v.p.mouse.down(); await v.p.mouse.move(g.x + g.width * .7, g.y + 60, { steps: 5 }); await v.p.mouse.up(); await v.p.waitForFunction(b => Math.abs(GAME.matt.group.rotation.y - b) > .5, before); assert.deepEqual(v.errors, []); await v.close();
      } console.log('phone ok', JSON.stringify(all));
    } };
  try { for (const k of only.length ? only : ['pieces', 'saved', 'prints', 'profiles', 'play', 'phone', 'small', 'covers']) await parts[k](); } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
