// node --test tests/commentary.test.js      or, to read a round as a transcript:  node tests/commentary.test.js play [seed] [pebble|gillespie|bryan|range]
const fs = require('fs'), path = require('path'), assert = require('node:assert'), dir = path.join(__dirname, '../js/data');
globalThis.window = globalThis; for (const f of fs.readdirSync(dir)) if (/^voice-/.test(f)) require(path.join(dir, f));
require('../js/data/guest-lines.js');
const C = require('../js/commentary.js'), PACKS = window.VOICES;
// virtual clock: timers and clips run on it, so nine holes take milliseconds
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
let T = 1e6, timers = [], seq = 0, log = [], playing = 0; const tick = () => new Promise(r => setImmediate(r));
const later = (f, ms) => { timers.push({ at: T + ms, id: ++seq, f }); return seq; }, cancel = id => { timers = timers.filter(x => x.id !== id); };
async function wait(ms) { const end = T + ms; for (;;) { await tick(); timers.sort((a, b) => a.at - b.at || a.id - b.id); if (!timers.length || timers[0].at > end) break; const x = timers.shift(); T = Math.max(T, x.at); x.f(); } T = end; }
const reset = seed => { C.stop(); timers = []; T += 1e7; log = []; playing = 0; C.env.rnd = rng(seed); };
Object.assign(C.env, { now: () => T, later, cancel, can: () => true, may: () => true, fetch: c => Promise.resolve(c), play(buf, c, done) { assert.equal(playing, 0, 'two voices at once'); playing = 1; const e = { t: T, who: C.WHO[c[0]], text: c[1], cut: false }; log.push(e); const id = later(() => { playing = 0; done(); }, c[2] * 1000); return () => { if (!playing) return; playing = 0; cancel(id); e.cut = true; }; } });
const note = s => log.push({ t: T, note: s }), show = () => log.forEach(e => console.log(e.note ? `        -- ${e.note}` : `${e.who.padStart(7)}: ${e.text}${e.cut ? ' [cut]' : ''}`));

const HOLES = [[4, 376], [5, 502], [4, 377], [4, 326], [3, 187], [5, 498], [3, 106], [4, 416], [4, 462]], LONG = [[4, 395], [4, 410], [3, 165], [5, 480], [4, 350], [4, 380], [3, 180], [4, 400], [5, 510], [4, 380], [4, 400], [3, 140], [4, 440], [4, 340], [4, 360], [3, 150], [4, 390], [5, 490]], DIST = { D: 230, '5W': 205, '24H': 185, '5i': 170, '6i': 150, '7i': 140, '8i': 130, '9i': 115, PW: 100, 50: 90, 54: 70 };
const NAME = { '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey' };
async function say(ev, i, ms) { note(ev + ' ' + JSON.stringify(i)); C.say(ev, i); await wait(ms); }
async function round(r, course = 'pebble') {
  const holes = course === 'pebble' ? HOLES : LONG; await say('welcome', { mode: 'course', course }, 11000); let toPar = 0;
  for (let h = 0; h < holes.length; h++) {
    const [par, len] = holes[h], n = h + 1, wind = [null, 'into', 'helping', 'cross'][r() * 4 | 0], rain = r() < .1; let left = len, k = 0, lie = 'tee', feet; await say('hole', { n, par, yards: len }, 15000);
    for (; ;) {
      k++; const club = left < 45 ? '54' : Object.keys(DIST).filter(c => c !== 'D' || lie === 'tee').sort((a, b) => Math.abs(DIST[a] - left) - Math.abs(DIST[b] - left))[0], full = Math.min(left, DIST[club]);
      await say('setup', { club, yards: left, lie, stroke: k, par, n, mode: 'course', wind, rain }, 2500 + r() * 5000); C.say('swing'); assert.equal(playing, 0); note('swing'); await wait(5500);
      const x = r(), q = x < .17 ? 'great' : x < .55 ? 'good' : x < .83 ? 'ok' : 'poor', side = (r() - .5) * { great: 8, good: 20, ok: 44, poor: 70 }[q], yd = full * { great: 1.01, good: .97, ok: .92, poor: .7 }[q]; left = Math.max(1, Math.hypot(left - yd, side));
      const on = left < 18, water = q === 'poor' && (n > 3 || course !== 'pebble') && r() < .4, sand = !water && !on && q !== 'great' && r() < .18; lie = on ? 'green' : sand ? 'sand' : Math.abs(side) > 16 ? 'rough' : 'fairway';
      await say('result', { club, yards: yd, side, lie: water ? 'water' : lie, toPin_m: left * .9144, quality: q, water, sand, ob: false, trees: lie === 'rough' && r() < .2, fireworks: q === 'great' && r() < .5, mode: 'course', n }, 6000);
      if (water) { k++; lie = 'rough'; left += 20; } if (on && !water) { feet = left * 3; break; }
    }
    for (let p = 1; ; p++) {
      const d = k + 1 - par; await say('puttSetup', { feet: Math.round(feet), forWhat: { '-2': 'eagle', '-1': 'birdie', 0: 'par', 1: 'bogey' }[d] || null, breaks: ['left', 'right', null][r() * 3 | 0], uphill: [true, false, null][r() * 3 | 0] }, 3000 + r() * 3000); C.say('swing'); note('stroke'); await wait(3000); k++;
      const holed = p > 2 || r() < Math.min(.98, 4.5 / feet); await say('putt', { holed, feet, missed: holed ? null : ['short', 'long', 'left', 'right'][r() * 4 | 0], lip: !holed && r() < .15 }, holed ? 20 : 5000); if (holed) break; feet = Math.max(1, feet * .12);
    }
    toPar += k - par; await say('holeOut', { strokes: k, par, name: NAME[k - par] || '+' + (k - par) }, 4500); await say('card', { toPar, holesPlayed: n }, 5000);
  }
  await say('end', { toPar, best: r() < .3 }, 25000);
}
async function range(r) {
  await say('welcome', { mode: 'range' }, 9000);
  for (const mode of ['practice', 'target', 'ctp', 'drive']) for (let b = 0; b < 8; b++) {
    const club = mode === 'drive' ? 'D' : ['7i', '5i', 'PW', '24H'][r() * 4 | 0], q = ['great', 'good', 'ok', 'poor'][r() * 4 | 0]; await say('setup', { club, yards: DIST[club], lie: 'tee', mode, wind: null }, 4000); C.say('swing'); note('swing'); await wait(6000);
    await say('result', { club, yards: DIST[club] + (q === 'great' ? 8 : -5), side: (r() - .5) * 40, lie: 'fairway', toPin_m: q === 'great' ? 2 : 14, quality: q, fireworks: q === 'great', mode }, 5000);
  }
  await say('end', { best: false }, 8000);
}
if (process.argv[2] === 'play') (async () => { const s = +process.argv[3] || 1; reset(s); const w = process.argv[4]; await (w === 'range' ? range(rng(s + 99)) : round(rng(s + 99), w)); show(); const l = log.filter(e => e.text); console.log(`\n${l.length} lines, ${l.length - new Set(l.map(e => e.text)).size} repeated`); })();
else {
  const SEA = /ocean|pacific|\bsea\b|\bsurf\b|gull|seal\b|cliff|(?<!Myrtle )beach(?! music)|pebble|chasm|nine holes/i; // Matt's beach music and Myrtle Beach may be mentioned anywhere
  const test = require('node:test'), spoken = () => log.filter(e => e.text), hear = async (ev, i, ms = 9000) => { log = []; C.say(ev, i); await wait(ms); return spoken(); };
  test('every unit points at clips that exist and are 0.3 to 7 seconds', () => { for (const p of Object.values(PACKS)) for (const u of p.units) for (const id of u.slice(2)) { const c = p.clips[id]; assert.ok(c && c[2] > .3 && c[2] < 7, id + ' ' + (c && c.slice(0, 3))); } });
  test('guests get general play, welcomes and history without Matt or personal replies', async () => {
    reset(42); C.setPlayer(1, false);
    const personal = /\b(matt|lo[jy]ko|rene|graham|david|ellie|chief|police\w*|retired|grandson|shag|patrol\w*|myrtle|jurisdiction|at his age|captain tom)\b/i;
    try {
      for (const course of ['pine','bryan','champions','meadowlands','oaks','national','crooked','gillespie','pebble']) {
        reset(8);
        const welcome = await hear('welcome', { mode: 'course', course });
        assert.ok(welcome.length, course);
        for (const e of welcome) assert.doesNotMatch(e.text, personal);
        const pool = course === 'gillespie' ? 'gillespie.six' : 'res.duff';
        assert.ok(C.pools(pool));
      }
      for (const pack of Object.values(PACKS)) for (const u of pack.units) {
        const count = GUEST_LINES[u[2]];
        if (!count) continue;
        if (count < u.length - 2) assert.match(u[0], /\.welcome$/);
        for (const id of u.slice(2, 2 + count)) assert.doesNotMatch(pack.clips[id][1], personal);
      }
      for (let s = 1; s <= 5; s++) {
        reset(s); await round(rng(s), s % 2 ? 'pebble' : 'bryan');
        assert.ok(spoken().length > 20);
        for (const e of spoken()) assert.doesNotMatch(e.text, personal);
      }
      const index = globalThis.GUEST_LINES;
      try { delete globalThis.GUEST_LINES; assert.equal(C.pools('tee1'), null); }
      finally { globalThis.GUEST_LINES = index; }
    } finally { C.setPlayer(null); }
  });
  test('changing players clears the current caption, audio and queued replies', async () => {
    reset(2);
    const caps = [];
    C.onCaption = (_, text) => caps.push(text);
    try {
      C.setPlayer(2, true);
      C.say('welcome', { mode: 'course', course: 'bryan' });
      C.say('hole', { n: 1, par: 4 });
      await wait(950);
      assert.ok(playing && C.busy);
      C.setPlayer(0, false);
      assert.ok(!playing && !C.busy);
      assert.equal(caps.at(-1), '');
      await wait(15000);
      assert.equal(spoken().length, 1);
      assert.equal(spoken()[0].cut, true);
      C.setPlayer(2, true);
      const again = await hear('welcome', { mode: 'course', course: 'bryan' });
      assert.ok(again.some(c => c.text.includes('Matt Lojko')));
    } finally { C.onCaption = null; C.setPlayer(null); }
  });
  test('a late voice pack cannot bring Matt back after a handoff', async () => {
    reset(12); const pack = PACKS.course;
    let deliver;
    globalThis.loadScript = () => new Promise(ok => { deliver = () => { PACKS.course = pack; ok(); }; });
    delete PACKS.course;
    try {
      C.setPlayer(0, true);
      C.say('welcome', { mode: 'course', course: 'bryan' });
      await tick();
      C.setPlayer(1, false);
      deliver();
      await wait(12000);
      assert.deepEqual(spoken(), []);
    } finally { PACKS.course = pack; delete globalThis.loadScript; C.setPlayer(null); }
  });
  test('two players missing once each do not get a repeat miss call', async () => {
    reset(8);
    const water = { water: true, mode: 'course' };
    try {
      C.setPlayer(0, true);
      await hear('welcome', { mode: 'course', course: 'bryan' });
      await hear('result', water);
      C.setPlayer(1, false);
      const a = await hear('result', water);
      C.setPlayer(0, true);
      const b = await hear('result', water);
      const twice = PACKS.core.units.filter(u => u[0] === 'again.water.2').map(u => PACKS.core.clips[u[2]][1]);
      assert.ok(a.length && !twice.includes(a[0].text));
      assert.ok(twice.includes(b[0].text));
    } finally { C.setPlayer(null); }
  });
  test('no line repeats within a round, and every pool gets used', async () => {
    const FACTS = new Set(Object.values(PACKS).flatMap(p => p.units.filter(u => /^(yd|ft|par|went)\./.test(u[0]) || p.clips[u[2]][0] === 'A' && /^(for|breaks|club|wind|out)\./.test(u[0])).flatMap(u => u.slice(2).map(i => p.clips[i][1])))), seen = new Set(), SIX = new Set(PACKS.gillespie.units.filter(u => u[0] === 'gillespie.six').flatMap(u => u.slice(2).map(i => PACKS.gillespie.clips[i][1]))); // cut short by a swing, the Six are told once more: tested on its own below
    const CHAT = new Map(PACKS.banter.units.flatMap((u, k) => u.slice(2).map(i => [PACKS.banter.clips[i][1], k]))); // a chat a swing cut short comes back later: tested on its own below
    for (let s = 1; s <= 80; s++) { reset(s); C.enable(true); await round(rng(s), ['pebble', 'gillespie', 'bryan'][s % 3]); const l = spoken().map(e => e.text), cutChat = new Set(spoken().filter(e => e.cut && CHAT.has(e.text)).map(e => CHAT.get(e.text))), jokes = l.filter(x => !FACTS.has(x) && !SIX.has(x) && !cutChat.has(CHAT.get(x))); l.forEach(x => seen.add(x)); assert.equal(jokes.length, new Set(jokes).size, 'seed ' + s + ': ' + jokes.filter((x, i) => jokes.indexOf(x) !== i)); reset(s); await range(rng(s)); spoken().forEach(e => seen.add(e.text)); }
    for (let s = 1; s <= 60; s++) for (const course of ['pebble', 'gillespie', 'bryan', 'champions', 'national', 'meadowlands', 'oaks', 'pine', 'crooked', 'elsewhere']) { // the things a tidy round never shows
      reset(s); const m = { mode: 'course', course }, go = async (e, i) => (await hear(e, { ...m, ...i })).forEach(x => seen.add(x.text)); await go('welcome'); await go('hole', { n: 5, par: 4 }); for (const club in DIST) { await go('setup', { club, lie: 'tee', stroke: 1, par: 3, n: 5, yards: DIST[club] }); await go('setup', { club, lie: ['beach', 'heavy'][s % 2], stroke: 2, par: 4, n: 5, yards: DIST[club] * 1.1 }); }
      for (const wind of ['into', 'helping', 'cross']) for (const yards of [160, 100, 150]) await go('setup', { club: '7i', yards, lie: 'fairway', stroke: 2, par: 4, n: 5, wind, rain: s % 2 > 0 }); // wind, rain, too much club, too little
      await go('setup', { club: 'D', lie: 'tee', stroke: 1, par: 4, n: 5, yards: 400 }); await go('result', { quality: 'poor', club: 'D', yards: 90, side: 3, lie: 'rough', toPin_m: 280 }); // a drive that goes nowhere
      await go('setup', { club: '21H', lie: 'tee', stroke: 1, par: 3, n: 5, yards: 195 }); await go('result', { quality: 'great', club: 'D', yards: 230 + s % 6 * 10, side: 0 }); await go('setup', { club: '9i', yards: 85, lie: 'fairway', stroke: 2, par: 4 }); await go('result', { quality: 'ok', club: '9i', yards: 118, side: 0 });
      for (let miss = 0; miss < 4; miss++) await go('result', { ob: true, quality: 'poor' });
      for (const feet of [70, 30, 4]) { await go('puttSetup', { feet, forWhat: 'eagle' }); await go('putt', { holed: false, feet, missed: 'long' }); } await go('holeOut', { strokes: 1 + s % 3, par: 3 + s % 3 }); await go('hole', { n: 6, par: 5 }); await go('holeOut', { strokes: 2 + s % 2, par: 5 }); await go('idle'); await go('idle'); await go('idle'); await go('end', { toPar: 3 }); await go('hole', { n: 18, par: 5 }); await go('end', { toPar: [0, 25, -2][s % 3], best: true });
      await go('welcome', { mode: 'range', course: undefined }); for (const club of ['7i', '5W', '21H', '8i', '9i', '54']) await go('setup', { club, mode: 'practice', yards: 100 }); for (let k = 0; k < 4; k++) await go('idle', { mode: 'range' }); await go('end', { mode: 'range', best: true }); }
    const rare = Object.values(PACKS).flatMap(p => p.units.filter(u => !seen.has(p.clips[u[2]][1])).map(u => u[0])); if (process.env.V) console.log('never heard in 80 rounds:', [...new Set(rare)].join(' ')); assert.deepEqual(rare, []);
  });
  test('swing silences the booth at once', async () => { reset(1); C.say('welcome', { mode: 'course', course: 'pebble' }); await wait(1500); assert.ok(C.busy && playing); C.say('swing'); assert.ok(!C.busy && !playing); await wait(9000); assert.equal(spoken().length, 1); });
  test('a result cuts off idle talk, idle never cuts anything', async () => { reset(2); C.say('idle'); await wait(300); C.say('result', { quality: 'great', club: '7i', yards: 141 }); await wait(6000); assert.ok(spoken()[0].cut && spoken().length >= 2); log = []; C.say('result', { quality: 'great', club: '7i' }); await wait(500); assert.equal(C.say('idle'), false); });
  test('a welcome waits for its pack', async () => { reset(7); const p = PACKS.gillespie; delete PACKS.gillespie; globalThis.loadScript = async () => { PACKS.gillespie = p; }; assert.equal(C.say('welcome', { mode: 'course', course: 'gillespie' }), false); for (let k = 0; k < 20; k++) await tick(); await wait(9000); delete globalThis.loadScript; assert.ok(spoken().length >= 2); });
  test('cold start announces the first hole without waiting on the full play pack, unless a swing intervenes', async () => {
    for (const interrupted of [false, true]) {
      reset(4);
      const { course, play } = PACKS;
      delete PACKS.course; delete PACKS.play;
      let finishPlay;
      globalThis.loadScript = src => src.endsWith('voice-course.js') ? Promise.resolve().then(() => { PACKS.course = course; }) :
        new Promise(resolve => { finishPlay = () => { PACKS.play = play; resolve(); }; });
      try {
        C.say('welcome', { mode: 'course', course: 'pine' });
        C.say('hole', { course: 'pine', n: 1, par: 4 });
        if (interrupted) C.say('swing');
        await wait(16000);
        const text = spoken().map(e => e.text).join(' ');
        if (interrupted) assert.equal(text, '');
        else assert.match(text, /Pine Knolls.*first hole/);
      } finally {
        finishPlay?.(); await tick(); delete globalThis.loadScript;
        Object.assign(PACKS, { course, play });
      }
    }
  });
  test('a late line is dropped', async () => { reset(3); const f = C.env.fetch; C.env.fetch = c => new Promise(r => later(() => r(c), 4000)); const l = await hear('result', { quality: 'great' }); C.env.fetch = f; assert.equal(l.length, 0); });
  test('captions name the speaker and clear at the end', async () => { reset(4); const c = []; C.onCaption = (s, t) => c.push([s, t]); await hear('welcome', { mode: 'range' }, 12000); C.onCaption = null; assert.ok(['Rupert', 'Walt'].includes(c[0][0])); assert.deepEqual(c.at(-1), [null, '']); });
  test('events with missing info never throw', async () => { for (const e of ['welcome', 'hole', 'setup', 'swing', 'result', 'puttSetup', 'putt', 'holeOut', 'card', 'end', 'idle', 'nonsense']) for (const i of [undefined, null, {}, { mode: 'course' }, { n: 99, club: 'zz', quality: 'x' }]) { reset(5); C.say(e, i); await wait(8000); } });
  test('the facts are right', async () => {
    const all = async (ev, i, n = 30) => { const s = new Set(); for (let k = 1; k <= n; k++) { reset(k); for (const e of await hear(ev, i)) s.add(e.text); } return [...s]; };
    reset(1); await hear('welcome', { mode: 'course', course: 'pebble' }); await hear('hole', { n: 5, par: 3, yards: 180 });
    for (const t of await all('setup', { club: '7i', yards: 163, lie: 'fairway', stroke: 2, par: 4, n: 3, mode: 'course' })) assert.ok(!/\bone (ten|twenty|thirty|fifty|seventy|eighty)\b.*(flag|here|left|take)/i.test(t), t);
    assert.ok((await all('holeOut', { strokes: 1, par: 3 })).some(t => /hole in one/.test(t))); assert.ok((await all('holeOut', { strokes: 4, par: 4 })).every(t => !/birdie\.|bogey|eagle/i.test(t)));
    for (let t = -3; t <= 9; t++) assert.ok((await all('card', { toPar: t, holesPlayed: 6 }, 20)).some(x => /par|over/.test(x)), t);
    reset(1); await hear('hole', { n: 1, par: 4 }); assert.ok((await all('result', { water: true, mode: 'course', n: 1 })).every(t => !/ocean|Pacific|seal/i.test(t)));
  });
  test('each course keeps to its own lines', async () => {
    for (let s = 1; s <= 25; s++) { reset(s); await round(rng(s), 'gillespie'); const t = spoken().map(e => e.text).join(' '); assert.ok(!SEA.test(t), t.match(new RegExp('.{30}(' + SEA.source + ').{30}', 'i'))?.[0]); assert.match(t, /Greensboro Six\. They helped/); reset(s); await round(rng(s)); assert.ok(!/gillespie|greensboro|eighteen/i.test(spoken().map(e => e.text).join(' ')));
      reset(s); await round(rng(s), 'bryan'); const b = spoken().map(e => e.text).join(' '); assert.ok(!SEA.test(b) && !/gillespie|greensboro/i.test(b), b.match(new RegExp('.{30}(' + SEA.source + '|gillespie|greensboro).{30}', 'i'))?.[0]); }
  });
  test('the Greensboro Six are told whole: cut short, they are told again', async () => { reset(1); await hear('welcome', { mode: 'course', course: 'gillespie' }); C.say('hole', { n: 2, par: 4 }); await wait(3000); C.say('setup', { club: 'D', lie: 'tee', stroke: 1, par: 4 }); await wait(500); assert.ok(C.busy && !spoken().at(-1).cut); C.say('swing'); await wait(9000); const l = await hear('hole', { n: 3, par: 3 }, 20000); assert.equal(l.length, 3); assert.ok(l.every(e => !e.cut)); assert.ok((await hear('hole', { n: 4, par: 4 }, 20000)).every(e => !/Black golfers/.test(e.text))); });
  test('Pebble Beach full rounds announce the turn, back nine and full finish', async () => {
    const round = { course:'pebble', mode:'course', holes:18 };
    for (let s=1; s<=10; s++) {
      reset(s);
      const speak = async (event, data={}) => (await hear(event, {...round,...data}, 14000)).map(e=>e.text).join(' ');
      const welcome = await speak('welcome');
      assert.ok(welcome && !/nine holes/i.test(welcome), welcome);
      assert.match(await speak('card',{holesPlayed:9,toPar:0}), /halfway|front nine/i);
      assert.match(await speak('hole',{n:10,par:4}), /tenth/i);
      assert.match(await speak('hole',{n:18,par:5}), /eighteenth/i);
      const end = await speak('end',{toPar:0});
      assert.ok(end && !/nine/i.test(end), end);
    }
  });
  test('nine holes at Gillespie are not called eighteen', async () => { for (let s = 1; s < 20; s++) { reset(s); await hear('welcome', { mode: 'course', course: 'gillespie' }); await hear('hole', { n: 9, par: 4 }, 20000); assert.ok((await hear('end', { toPar: 4 }, 20000)).every(e => !/eighteen/.test(e.text))); } });
  test('a hurried start still gets a welcome, the hole and the first tee', async () => { for (let s = 1; s < 20; s++) { reset(s); C.say('welcome', { mode: 'course', course: 'pebble' }); await wait(200); C.say('hole', { n: 1, par: 4 }); await wait(3500); C.say('setup', { club: 'D', yards: 376, lie: 'tee', stroke: 1, par: 4, n: 1, mode: 'course' }); await wait(25000); const t = spoken().map(e => e.text).join(' '); assert.match(t, /Pebble Beach/); assert.match(t, /bends to the right|Short of the corner/); assert.match(t, /first tee|first shot/); } });
  test('a holed shot is left to the score', async () => { reset(3); await hear('welcome', { mode: 'course', course: 'pebble' }); await hear('hole', { n: 7, par: 3 }); assert.equal((await hear('result', { quality: 'great', club: 'PW', toPin_m: 0, lie: 'green', mode: 'course', yards: 106 })).length, 0); });
  test('without a course id only shared lines are used', async () => { for (let s = 1; s < 15; s++) { reset(s); C.say('welcome', { mode: 'range' }); await wait(1); await hear('hole', { n: 4, par: 4 }); assert.ok((await hear('result', { water: true, mode: 'course', n: 4 })).every(e => !/Pacific|seal|ocean/.test(e.text))); } });
  test('a course with no lines of its own still gets a welcome, every hole and a sign-off', async () => {
    for (const course of ['bryan', 'elsewhere']) for (let s = 1; s < 12; s++) { reset(s); assert.ok((await hear('welcome', { mode: 'course', course })).length >= 2); for (const n of [1, 7, 18]) assert.match((await hear('hole', { n, par: 4 }))[0].text, [/first/, , , , , , /seventh/][n - 1] || /eighteenth/); assert.ok((await hear('card', { toPar: 4, holesPlayed: 9 }, 12000)).some(e => /front nine/.test(e.text))); assert.ok((await hear('end', { toPar: 5 }, 20000)).length >= 2); }
    reset(1); const p = PACKS.course; delete PACKS.course; globalThis.loadScript = async () => { PACKS.course = p; }; assert.equal(C.say('welcome', { mode: 'course', course: 'bryan' }), false); for (let k = 0; k < 20; k++) await tick(); await wait(9000); delete globalThis.loadScript; PACKS.course = p; assert.match(spoken().map(e => e.text).join(' '), /Bryan Park/);
  });
  test('ten out of bounds calls are distinct, and the second through fourth count consecutive misses', async () => {
    const pool = text => PACKS.core.units.find(u => PACKS.core.clips[u[2]][1] === text)?.[0];
    const miss = async () => (await hear('result', { ob: true, quality: 'poor', mode: 'course' }, 16000)).map(e => e.text);
    for (let seed = 1; seed <= 12; seed++) {
      reset(seed); await hear('welcome', { mode: 'course', course: 'bryan' }); await hear('hole', { n: 3, par: 4 });
      const calls = new Set();
      for (let n = 1; n <= 10; n++) {
        const lines = await miss();
        assert.equal(pool(lines[0]), n >= 2 && n <= 4 ? 'again.ob.' + n : 'res.ob');
        calls.add(lines.join(' '));
      }
      assert.equal(calls.size, 10);
      await hear('result', { quality: 'good', lie: 'fairway', mode: 'course' });
      assert.equal(pool((await miss())[0]), 'res.ob');
      await hear('hole', { n: 4, par: 5 });
      assert.equal(pool((await miss())[0]), 'res.ob');
      assert.equal(pool((await miss())[0]), 'again.ob.2');
    }
  });
  test('a drive barely off the tee still gets a short-shot call if it lands on the fairway', async () => {
    reset(23); await hear('welcome', { mode: 'course', course: 'meadowlands' });
    await hear('hole', { n: 1, par: 4 });
    await hear('setup', { club: 'D', lie: 'tee', stroke: 1, yards: 380, mode: 'course' }); C.say('swing');
    const call = await hear('result', { quality: 'good', club: 'D', plannedYards: 235, yards: 34, lie: 'fairway', toPin_m: 315, mode: 'course' });
    assert.ok(PACKS.core.units.some(u => u[0] === 'res.duff' && PACKS.core.clips[u[2]][1] === call[0]?.text));
  });
  test('intentional partial swings and shots reaching the planned landing spot skip the short-drive jokes', async () => {
    const jokes = new Set(PACKS.core.units.filter(u => u[0] === 'res.duff').map(u => PACKS.core.clips[u[2]][1]));
    for (const opts of [{ plannedYards: 105 }, { partial: true }]) {
      reset(23); await hear('welcome', { mode: 'course', course: 'pine' });
      await hear('hole', { n: 2, par: 4 });
      await hear('setup', { club: '5i', lie: 'tee', stroke: 1, yards: 380, mode: 'course' });
      const call = await hear('result', { ...opts, quality: 'poor', club: '5i', yards: 104, lie: 'rough', mode: 'course' });
      assert.ok(call.every(e => !jokes.has(e.text)));
    }
  });
  test('the booth counts: water, bunkers, one side, fairways', async () => {
    const pool = (name, text) => Object.values(PACKS).some(p => p.units.some(u => u[0] === name && u.slice(2).some(i => p.clips[i][1] === text)));
    for (let s = 1; s < 12; s++) {
      reset(s); await hear('welcome', { mode: 'course', course: 'bryan' }); await hear('hole', { n: 3, par: 4 }); const wet = { water: true, quality: 'poor', mode: 'course', n: 3 };
      assert.ok(!pool('again.water.2', (await hear('result', wet))[0].text)); assert.ok(pool('again.water.2', (await hear('result', wet))[0].text)); assert.ok(pool('again.water.3', (await hear('result', wet))[0].text)); assert.ok(!/^again/.test((await hear('result', wet))[0]?.text || ''));
      const miss = { quality: 'poor', side: -30, club: '7i', yards: 130, lie: 'rough', mode: 'course', n: 3 }; await hear('result', miss); await hear('result', miss); assert.ok(pool('again.left', (await hear('result', miss))[0].text));
      const sand = { sand: true, lie: 'sand', quality: 'ok', mode: 'course', n: 3 }; await hear('result', sand); await hear('result', sand); assert.ok(pool('again.sand', (await hear('result', sand))[0].text));
      const tee = { club: 'D', lie: 'tee', stroke: 1, par: 4, yards: 400, mode: 'course' }, fair = { quality: 'good', club: 'D', yards: 228, side: 2, lie: 'fairway', toPin_m: 150, mode: 'course' }; let l;
      for (const n of [4, 5, 6]) { await hear('hole', { n, par: 4 }); await hear('setup', { ...tee, n }); C.say('swing'); l = await hear('result', { ...fair, n }); } assert.ok(pool('streak.fairway', l[0].text), l[0].text);
    }
  });
  test('a shot that goes nowhere is told so', async () => { const said = new Set(); for (let s = 1; s < 40; s++) { reset(s); await hear('welcome', { mode: 'course', course: 'bryan' }); await hear('hole', { n: 2, par: 4 }); await hear('setup', { club: 'D', lie: 'tee', stroke: 1, par: 4, n: 2, yards: 400, mode: 'course' }); C.say('swing'); for (const e of await hear('result', { quality: 'poor', club: 'D', yards: 90, side: 3, lie: 'rough', toPin_m: 280, mode: 'course', n: 2 })) said.add(e.text); } assert.ok([...said].some(t => /Graham could have hit it further/.test(t))); });
  test('the two of them talk over the scorecard, whole, and never before the Greensboro Six', async () => {
    let chats = 0; for (let s = 1; s < 40; s++) { reset(s); await hear('welcome', { mode: 'course', course: 'bryan' }); await hear('hole', { n: 4, par: 4 }); const l = await hear('card', { toPar: 3, holesPlayed: 4 }, 30000); if (l.length > 1) { chats++; assert.ok(l.every(e => !e.cut)); } }
    assert.ok(chats > 15, 'banter in ' + chats + ' of 39');
    for (let s = 1; s < 40; s++) { reset(s); await hear('welcome', { mode: 'course', course: 'gillespie' }); await hear('hole', { n: 1, par: 4 }); const banter = new Set(PACKS.banter.units.flatMap(u => u.slice(2).map(i => PACKS.banter.clips[i][1]))); assert.ok((await hear('card', { toPar: 1, holesPlayed: 1 }, 30000)).every(e => !banter.has(e.text))); }
  });
  test('a chat cut short by a swing is told again later, whole', async () => {
    const B = PACKS.banter, texts = u => u.slice(2).map(i => B.clips[i][1]); reset(1); await hear('welcome', { mode: 'course', course: 'bryan' }); await hear('hole', { n: 4, par: 4 }); let cut = null;
    for (let s = 1; s < 80 && !cut; s++) { C.env.rnd = rng(s); log = []; C.say('card', { toPar: 3, holesPlayed: 4 }); await wait(1500); const u = B.units.find(u => u.length > 4 && spoken().some(e => texts(u).includes(e.text))); if (u) { C.say('swing'); cut = u; } await wait(30000); }
    assert.ok(cut, 'no chat was caught in the act'); let whole = false; for (let k = 0; k < 400 && !whole; k++) { const l = await hear('card', { toPar: 3, holesPlayed: 5 }, 30000); whole = texts(cut).every(t => l.some(e => e.text === t && !e.cut)); } assert.ok(whole, 'the cut chat never came back: ' + texts(cut)[0]);
  });
  test('a poor little pitch is not called a short drive', async () => { const D = new Set(PACKS.core.units.filter(u => u[0] === 'res.duff').flatMap(u => u.slice(2).map(i => PACKS.core.clips[i][1]))); for (let s = 1; s < 60; s++) { reset(s); await hear('welcome', { mode: 'course', course: 'bryan' }); await hear('hole', { n: 2, par: 4 }); await hear('setup', { club: '54', lie: 'fairway', stroke: 3, par: 4, n: 2, yards: 30, mode: 'course' }); C.say('swing'); assert.ok((await hear('result', { quality: 'poor', club: '54', yards: 12, side: 2, lie: 'rough', toPin_m: 16, mode: 'course', n: 2 })).every(e => !D.has(e.text))); } });
  test('what must never be said', () => {
    const every = Object.entries(PACKS).flatMap(([k, p]) => p.units.flatMap(u => u.slice(2).map(i => [k, u[0], p.clips[i][1]])));
    for (const [k, pool, t] of every) { // arrests only where Gillespie cannot hear them; the town only at Gillespie; never his birthday
      if (pool !== 'gillespie.six') assert.ok(!/arrest|jail|handcuff|\bcuffs\b|prison|right to remain/i.test(t) || k === 'range' || k === 'pebble', t);
      assert.ok(!/greensboro/i.test(t) || /^(gillespie|national)\./.test(pool), t);
      if (pool !== 'gillespie.six') assert.doesNotMatch(t, /\b(?:19|20)\d{2}\b|birthday is|born on/i);
      assert.ok(!t.includes('!'), t);
    }
  });
  test('captions keep the family and golf spellings for both voices', () => {
    const clips = Object.values(PACKS).flatMap(p => Object.values(p.clips));
    for (const word of [/\bRene\b/, /\bbogey\b/i]) {
      assert.deepEqual(new Set(clips.filter(c => word.test(c[1])).map(c => c[0])), new Set(['A', 'B']));
    }
    for (const [, text] of clips) assert.doesNotMatch(text, /renée|reh-nay|boh-gi|\bbogie\b/i);
  });
  test('common outcomes and highlights each have ten or more distinct reactions', () => {
    const counts = new Map();
    for (const { clips, units } of Object.values(PACKS)) for (const [pool, , ...ids] of units) {
      if (!counts.has(pool)) counts.set(pool, new Set());
      counts.get(pool).add(ids.map(id => clips[id][1]).join(' '));
    }
    const pools = {
      res: 'great good ok poor close answer left right short long water ob sand stillsand trees duff kick fairway green rough splash',
      miss: 'short long left right again', in: 'long mid chip', out: 'ace albatross eagle birdie par bogey double worse'
    };
    for (const [group, names] of Object.entries(pools)) for (const name of names.split(' ')) {
      const pool = group + '.' + name;
      assert.ok(counts.get(pool)?.size >= 10, pool);
    }
    assert.ok(counts.get('lip').size >= 10);
  });
  test('the range loads only its packs, and concurrent courses share one copy of each pack', async () => {
    const had = { ...PACKS }, asked = [];
    for (const k in PACKS) delete PACKS[k];
    globalThis.loadScript = async src => {
      const name = src.match(/voice-(\w+)/)[1];
      asked.push(name);
      PACKS[name] = had[name];
    };
    try {
      await C.preload('range');
      assert.deepEqual(asked.sort(), ['bag', 'core', 'range']);
      await Promise.all(['bryan', 'pebble', 'pine', 'gillespie'].map(id => C.preload('course', id)));
      assert.deepEqual(asked.sort(), ['bag', 'banter', 'core', 'course', 'gillespie', 'pebble', 'play', 'range']);
    } finally { delete globalThis.loadScript; Object.assign(PACKS, had); }
  });
  test('switched off means silent', async () => { reset(6); C.enable(false); assert.equal((await hear('welcome', { mode: 'range' })).length, 0); C.enable(true); });
}
