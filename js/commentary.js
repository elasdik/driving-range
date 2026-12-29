/* The booth: Rupert (play-by-play) and Walt (analyst). Recorded clips live in js/data/voice-*.js, written by tools/build_voices.py from tools/commentary_lines.py.
   Packs: core, bag, range, course (introductions), play (shots and scores), banter (the chat over the scorecard), and one each for the courses in OWN.
   Each pack holds clips {id: [speaker, caption, seconds, base64 mp3]} and units [pool, weight, ...clip ids]: a unit is one line, or an exchange that is always played whole.
   This file only decides which pools fit the moment. Anything missing (packs, audio permission, info fields) means silence, never an error. */
(() => {
const W = typeof window === 'undefined' ? globalThis : window, D = W.document;
const WHO = { A: 'Rupert', B: 'Walt' }, BAG = { D: 230, '5W': 205, '21H': 195, '24H': 185, '5i': 170, '6i': 150, '7i': 140, '8i': 130, '9i': 115, PW: 100, 50: 90, 54: 70 }; // yards of carry
const LATE = 2500, OWN = ['pebble', 'gillespie'], SHARED = ['core', 'bag', 'range', 'course', 'play', 'banter']; // LATE ms: a line older than this is dropped
// when a pool runs dry: plain facts may come round again after 4 minutes, scores after 15, Walt's jokes not until the next round (silence is fine)
const rest = u => /^(yd|ft|par|went)\./.test(u.pool) ? 240e3 : u.clips[0][0] === 'B' ? 1e12 : /^(for|breaks|club|wind)\./.test(u.pool) ? 240e3 : /^out\./.test(u.pool) ? 900e3 : 1e12;
const WAITS = { hole: 14e3, setup: 6000, puttSetup: 4000 }; // talk before a shot stays true while he stands there, so it may queue behind the welcome; a swing clears it
const PRIO = { idle: 0, welcome: 1, hole: 1, setup: 2, puttSetup: 2, result: 3, putt: 3, card: 3, holeOut: 4, end: 4 };
let on = true, vol = .9, cur = null, queue = [], timer = 0, swinging = 0, gen = 0, greeting = null;
const used = new Map(), loading = {}, st = {}; // course and hole context is shared
const golfers = new Map();
let slot = null, guest = false;
function shotHistory() {
  if (!golfers.has(slot)) golfers.set(slot, {});
  return golfers.get(slot);
}
function setPlayer(index, isMatt) {
  const other = index != null && !isMatt;
  if (slot === index && guest === other) return;
  // Invalidate pending downloads, decoded audio, captions and queued replies together.
  quiet(0);
  swinging = 0;
  slot = index;
  guest = other;
}

/* ------------------------------------------------------------------ audio */
let ctx, out;
const wake = () => { if (!on) return; try { if (!ctx) { ctx = new (W.AudioContext || W.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = vol; out.connect(ctx.destination); } if (ctx.state !== 'running' && !D.hidden) ctx.resume().catch(() => { }); } catch { } };
if (D) { for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown']) D.addEventListener(e, wake, { capture: true, passive: true }); D.addEventListener('visibilitychange', () => { if (!ctx) return; if (D.hidden) { api.stop(); ctx.suspend().catch(() => { }); } else if (on) ctx.resume().catch(() => { }); }); }
const decode = b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Promise((ok, no) => { const p = ctx.decodeAudioData(u.buffer, ok, no); if (p && p.catch) p.catch(no); }); };
// env is swapped out by tests/commentary.test.js, which runs a whole round on a virtual clock
const env = {
  now: () => performance.now(), rnd: Math.random, later: (f, ms) => setTimeout(f, ms), cancel: id => clearTimeout(id), may: () => !!ctx && !D.hidden, can: () => env.may() && ctx.state === 'running', // the click that starts a round also unlocks the audio, a moment later
  // decoded only when needed, so a phone never holds more than the line being spoken and the one after it
  fetch: clip => { const p = decode(clip[3]); p.catch(() => { }); return p; },
  play(buf, clip, done) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.connect(g).connect(out); s.onended = done; s.start(); return ms => { const t = ctx.currentTime; s.onended = null; g.gain.setValueAtTime(1, t); g.gain.linearRampToValueAtTime(0, t + ms / 1000); s.stop(t + ms / 1000 + .01); }; } };

/* ------------------------------------------------------------------ packs */
const packs = () => W.VOICES || {};
function load(name) {
  if (!OWN.includes(name) && !SHARED.includes(name)) return Promise.resolve(false); // a course with no pack of its own uses the shared course recordings
  if (packs()[name]) return Promise.resolve(true);
  if (!loading[name]) {
    const path = `js/data/voice-${name}.js`;
    loading[name] = Promise.resolve().then(() => W.loadScript ? W.loadScript(path, true, 'low') : new Promise((ok, no) => {
      if (!D) return no();
      const s = D.createElement('script'); s.src = path; s.onload = ok; s.onerror = no; D.head.append(s);
    })).then(() => !!packs()[name], () => false).finally(() => { delete loading[name]; });
  }
  return loading[name];
}
// mode: 'range', or 'course' with the course id as the second argument (a course id alone works too)
const introPack = id => id === 'range' || OWN.includes(id) ? id : 'course';
async function preload(mode, course) {
  const id = mode === 'course' ? course || st.course : mode;
  // Send the greeting first. Keep only one large background download
  // active so play and the next hole can share the connection.
  const names = mode === 'range' ? ['range', 'core', 'bag'] :
    mode ? [introPack(id), 'course', 'core', 'play', 'bag', 'banter'] : ['core', 'bag'];
  for (const name of new Set(names)) {
    if (!on) return;
    await load(name);
  }
}

/* ------------------------------------------------------------------ choosing */
const P = p => env.rnd() < p;
// pick('a', 'b*3') takes one unused unit from those pools together; the suffix multiplies the weight of a pool
function pick(...pools) {
  const want = new Map(pools.filter(Boolean).map(p => { const [n, w] = String(p).split('*'); return [n, w ? +w : 1]; })), t = env.now(), c = []; let sum = 0;
  for (const { clips, units } of Object.values(packs())) {
    for (const u of units) {
      const m = want.get(u[0]);
      if (!m) continue;
      // Select an approved recording before weighting, decoding or displaying its caption.
      // A missing index or an unknown line means silence for guests.
      const count = guest ? W.GUEST_LINES?.[u[2]] : u.length - 2;
      if (!count) continue;
      c.push({ id: u[2], pool: u[0], w: u[1] * m, last: used.get(u[2]), clips: u.slice(2, 2 + count).map(i => clips[i]) });
    }
  }
  let pool = c.filter(u => u.last === undefined); if (!pool.length) pool = c.filter(u => t - u.last > rest(u) || u.last < st.start).sort((a, b) => a.last - b.last).slice(0, 1);
  for (const u of pool) sum += u.w; let r = env.rnd() * sum; const hit = pool.find(u => (r -= u.w) <= 0) || pool[0]; if (!hit) return null;
  used.set(hit.id, t); hit.clips.key = hit.id; return hit.clips;
}
const first = (...sets) => { for (const s of sets) { if (!s) continue; const u = pick(...[].concat(s)); if (u) return u; } return null; };
// Pebble's original greeting and sign-off describe a nine-hole round.
const fullPebble = i => st.course === 'pebble' && i.holes === 18;
const any = (p, alt, i) => fullPebble(i) ? pick(alt) :
  OWN.includes(st.course) ? pick(here(p)) : first([here(p)], [alt]);
const near = (v, list, tol) => { const b = list.reduce((a, x) => Math.abs(x - v) < Math.abs(a - v) ? x : a); return Math.abs(b - v) <= tol ? b : null; };
const secs = l => l.reduce((s, c) => s + c[2] + .25, 0);

/* ------------------------------------------------------------------ what to say for each event: returns clips, or null for silence */
const RANGE = ['practice', 'target', 'ctp', 'drive'], isRange = i => i.mode ? i.mode === 'range' || RANGE.includes(i.mode) : st.mode !== 'course', here = p => `${st.course}.${p}`, holes = i => i.holes || (st.course === 'pebble' ? 9 : 18), sub = i => RANGE.includes(i.mode) ? i.mode : null;
const EV = {
  welcome(i) { st.mode = i.mode === 'course' || !i.mode && i.course ? 'course' : 'range'; st.start = env.now(); st.n = 0; st.intro = null; golfers.clear(); st.six = 0; return st.mode === 'range' ? pick('welcome.range') : any('welcome', 'any.welcome', i); },
  hole(i) { st.mode = 'course'; st.n = i.n; st.par = i.par; for (const p of golfers.values()) { p.putts = p.ob = 0; p.last = p.set = null; } const g = st.course === 'gillespie';
    // the Greensboro Six are told whole, once a round, with no joke beside it; if a swing cuts it short it is told once more at the next tee
    st.still = false; if (g && i.n >= 2 && st.six < 2) { const u = pick(here('six')); if (u) { st.six++; st.still = true; u.solemn = () => { st.six = 2; }; used.delete(u.key); return u; } }
    if (st.course === 'pebble' && i.n <= 9) return pick(here('h' + i.n));
    const u = any('h' + i.n, 'hole.' + i.n, i); const v = g && i.n > 9 && P(.35) ? pick(here('again')) : P(.65) && i.par ? pick(here('par' + i.par), 'tee.par' + i.par) : null; return [...(u || []), ...(v || [])]; },
  setup(i) {
    const range = isRange(i), m = sub(i), n = i.n || st.n, par = i.par || st.par, k = i.stroke, yd = i.yards, tee = i.lie === 'tee' || k === 1, full = i.stockCarry ?? BAG[i.club], lead = [], say = [];
    const player = shotHistory();
    player.set = { yards: yd, lie: i.lie, stroke: k, club: i.club }; player.putts = 0;
    if (range) {
      if (m && st.intro !== m) { st.intro = m; const u = pick('mode.' + m); if (u) return u; }
      if (!P(m === 'practice' || !m ? .35 : .5)) return null;
      const a = P(.5) ? pick('club.' + i.club, 'num.' + i.club) : pick(m && 'setup.' + m + '*2', i.wind && 'wind.' + i.wind, i.rain && 'rain', 'settle');
      return a;
    }
    if (st.still && k === 1) return null;
    const one = n === 1 && k === 1, pebble = st.course === 'pebble', chasm = pebble && n === 8 && k === 2 && yd > 110 && yd < full * 1.15, drive3 = par === 3 && k === 1;
    if (one) return pick('tee1'); if (chasm) return pick(here('chasm'));
    if (!P(drive3 ? .9 : .6)) return null;
    const reach = full && yd <= full * 1.08, short = yd < 45;
    // the situation first, then one detail
    if (drive3) lead.push('setup.par3'); else if (reach && !tee && k === par - 2) lead.push('setup.birdie*2'); else if (short && k === par - 1) lead.push('setup.updown*2'); else if (k > par) lead.push('setup.scramble');
    if (short && i.lie !== 'sand') lead.push('setup.pitch'); if (!tee && ['rough', 'heavy', 'sand', 'fairway'].includes(i.lie)) lead.push('lie.' + i.lie + (i.lie === 'fairway' ? '*.5' : '*3'));
    if (pebble && i.lie === 'beach') lead.push(here('beach') + '*3');
    if (!tee && !short && full && yd > full * 1.25) lead.push('setup.layup*3'); if (tee) lead.push('settle*.5');
    const number = yd >= 45 && yd < 235 && (!tee || drive3) ? pick('yd.' + Math.round(yd / 10) * 10) : null, a = number && P(.65) ? number : first(lead, ['settle']); if (a) say.push(...a);
    const fit = full && !tee && !short && yd <= full * 1.25 ? yd > full * 1.08 ? 'club.less*4' : yd < full * .8 && full > 110 ? 'club.more*3' : '' : '';
    const b = P(.7) && pick('club.' + i.club + (tee ? '' : '*1.5'), tee && 'num.' + i.club, fit, i.wind && 'wind.' + i.wind + '*1.5', i.rain && 'rain*.7');
    if (b) { if (secs(say) + secs(b) < 7) say.push(...b); else if (P(.5)) { if (a) used.delete(a.key); return b; } else used.delete(b.key); } return say; // too long together: one of the two, and the other is kept for later
  },
  result(i) {
    const player = shotHistory();
    let q = i.quality; const range = isRange(i), m = sub(i), s = player.set || {}, n = i.n || st.n, tp = i.toPin_m, tee = s.stroke === 1 || s.lie === 'tee', bad = q === 'poor' || i.water || i.ob || i.sand, after = player.last; player.last = bad ? 'bad' : q; player.set = null;
    player.ob = i.ob ? (player.ob || 0) + 1 : 0;
    if (!range && tp === 0) return null; // holed: 'holeOut' follows and says so
    if (!range && tee && st.par > 3) player.fair = i.lie === 'fairway' && !i.water && !i.ob ? (player.fair || 0) + 1 : 0; // fairways in a row from the tee
    if (q === 'great' && !range && i.lie === 'fairway' && !i.fireworks && P(.5)) q = 'good'; // the game calls every full, straight one great; the booth is harder to please
    if (i.ob) return first(player.ob >= 2 && player.ob <= 4 && 'again.ob.' + player.ob, 'res.ob', 'res.poor');
    if (i.water) { const w = player.wet = (player.wet || 0) + 1; return first([w === 2 || w === 3 ? 'again.water.' + w : ''], [!range && st.course === 'pebble' && n >= 3 && here('sea*3'), 'res.water']); }
    if (i.sand || i.lie === 'sand') { if (s.lie === 'sand') return pick('res.stillsand'); player.bunk = (player.bunk || 0) + 1; return player.bunk === 3 ? first(['again.sand'], ['res.sand']) : P(.85) ? pick('res.sand') : null; }
    if (i.trees && q !== 'great' && q !== 'good') return pick('res.trees');
    if (!range && tee && st.par > 3 && player.fair === 3) { const u = pick('streak.fairway'); if (u) return u; }
    if (!range && st.course === 'pebble' && n === 8 && s.stroke === 2 && s.yards > 110 && ['green', 'fringe'].includes(i.lie)) { const u = pick(here('across')); if (u) return u; }
    // Even a topped drive can finish on short grass and be rated "good" by the game.
    // The caddie also calls a full drive on a long hole a layup. Judge it by the planned landing spot.
    const meant = Math.min(i.stockCarry || BAG[i.club] || Infinity, s.yards ?? Infinity, i.plannedYards ?? Infinity);
    const duff = Number.isFinite(meant) && meant >= 60 && i.yards < meant * .7 && !['green', 'fringe'].includes(i.lie);
    if (duff && (tee || q === 'poor') && !i.partial && !i.fireworks && q !== 'great') {
      player.last = 'bad';
      const u = pick('res.duff');
      if (u) return u;
      q = 'poor';
    }
    const say = [], close = tp != null && (!range || m === 'ctp' || m === 'target');
    if (q === 'great') {
      const big = i.club === 'D' && i.yards >= 225 && i.yards < 285 && P(.45) ? pick('went.' + Math.round(i.yards / 10) * 10) : null;
      const u = close && tp < 1 && (!tee || s.yards < 230) ? first([range ? 'res.close' : 'res.kick'], ['res.close']) : close && tp < 3.05 ? first(['res.close*2', !range && 'res.close.c*2', m && 'res.' + m + '.great']) :
        !range && s.lie === 'sand' && i.lie === 'green' ? first(['res.splash'], ['res.great']) : after === 'bad' && P(.5) ? first(['res.answer'], ['res.great']) : first([i.club === 'D' ? 'res.great.D*2' : '', m && 'res.' + m + '.great*2', 'res.great'], ['res.good']);
      if (u) say.push(...u); if (big && say.length < 2) say.push(...big); if (i.fireworks) { const f = P(say.length > 1 ? .4 : .8) && pick('fireworks'); if (f) say.push(...f); } return say;
    }
    if (i.fireworks) { const f = pick('fireworks'); if (f) return f; }
    const off = Math.abs(i.side || 0) > 14 && (range ? tee : true), way = i.side > 0 ? 'right' : 'left'; if (off && q !== 'good') { player[way] = (player[way] || 0) + 1; if (player[way] === 3) { const u = pick('again.' + way); if (u) return u; } }
    if (!P({ good: range ? .5 : .8, ok: range ? .3 : .55, poor: range ? .5 : .75 }[q] || .5)) return null;
    if (q === 'good') return first([!range && tee && i.lie === 'fairway' && 'res.fairway*3', !range && i.lie === 'green' && (tp > 9 ? 'res.green.far*2' : 'res.green*2'), range && 'res.' + (m || 'practice') + '.good', 'res.good']);
    const want = !range && !tee || st.par === 3 && s.stroke === 1 ? (i.yards || 0) - (s.yards || i.yards || 0) : 0, miss = [off && 'res.' + way + '*2', s.yards <= (i.stockCarry ?? BAG[i.club]) * 1.1 && want < -14 && 'res.short*2', want > 14 && 'res.long*2'];
    if (q === 'poor') return first([m && 'res.' + m + '.poor*2', ...miss, 'res.poor']);
    return first([!range && i.lie === 'green' ? 'res.green' : '', !range && tee && i.lie === 'fairway' && 'res.fairway', ['rough', 'heavy'].includes(i.lie) && !range && 'res.rough*2', ...(i.lie === 'green' ? [] : miss), m && 'res.' + m + '.ok', 'res.ok']);
  },
  puttSetup(i) {
    const player = shotHistory();
    const f = i.feet, w = i.forWhat, big = w === 'birdie' || w === 'eagle', say = [];
    if (f < 2.8) return big ? pick('for.' + w) : P(.12) ? pick('putt.quick') : null;
    if (!big && !P(player.putts ? .4 : .7)) return null;
    const bin = near(f, [4, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60], Math.max(1.1, f * .13)), a = bin && P(.75) ? pick('ft.' + bin) : f > 65 ? pick('ft.60') : null, b = w && (big || P(.65)) ? pick('for.' + w) : null;
    const c = (!a || !b || P(.35)) && pick(i.breaks && 'breaks.' + i.breaks + '*1.5', i.uphill === true && 'uphill', i.uphill === false && 'downhill');
    if (a) say.push(...a); if (b) say.push(...b); if (c && secs(say) < 5) say.push(...c); return say;
  },
  putt(i) {
    const player = shotHistory();
    const f = i.feet; player.ob = 0; player.putts = (player.putts || 0) + 1;
    if (i.holed) return f >= 20 ? pick('in.long') : f >= 6 ? pick('in.mid') : null; // short ones are left to the score, which is read next
    if (i.lip) return first(['lip'], ['miss.' + i.missed]); if (player.putts >= 3) { const u = pick('miss.again'); if (u) return u; }
    return i.missed && P(.85) ? pick('miss.' + i.missed) : null;
  },
  holeOut(i) {
    const player = shotHistory();
    const d = i.strokes - i.par, n = st.n, chip = !player.putts; let u;
    if (i.strokes === 1) return pick('out.ace');
    const pool = d <= -3 ? 'out.albatross' : d === -2 ? 'out.eagle' : d === -1 ? 'out.birdie' : d === 0 ? 'out.par' : d === 1 ? 'out.bogey' : d === 2 ? 'out.double' : 'out.worse';
    u = first([pool, here(pool.slice(4) + '.h' + n) + '*6'], [d <= -2 && 'out.eagle']); const c = chip && d < 3 ? pick('in.chip') : null; return c ? [...c, ...(u || [])] : u;
  },
  card(i) { // the scorecard is on screen and nobody is swinging: the score now and then, and room for the two of them to talk
    const t = i.toPar, h = i.holesPlayed, H = holes(i); if (!h || h >= H) return null; const score = () => t == null || t < -3 ? null : pick('par.' + Math.min(10, t));
    if (h === 9) return [...(score() || []), ...(any('turn', 'any.turn', i) || [])];
    const say = h > 1 && P(h % 3 ? .3 : .9) ? [...(score() || [])] : []; if (say.length && P(.5) && t <= 1) say.push(...(pick('card.good') || []));
    const chat = !(st.course === 'gillespie' && st.six < 2) && P(.7) && secs(say) < 4 && pick(h >= H - 3 && 'banter.late*3', 'banter'), out = [...say, ...(chat || [])]; if (chat) out.retell = chat.key; return out; },
  end(i) {
    if (isRange(i)) return pick(i.best ? 'end.range.best' : 'end.range');
    const t = i.toPar, k = st.course === 'gillespie' && st.n <= 9 ? 'end.nine' : t < 0 ? 'end.under' : t === 0 ? 'end.level' : t <= holes(i) ? 'end.good' : 'end.over', u = t == null ? null : any(k, 'any.' + k, i), s = t >= 1 && t <= 9 || t < -1 && t >= -3 ? pick('par.' + t) : null;
    return [...(u || []), ...(s || []), ...(i.best && pick('end.best') || []), ...(pick('bye', here('bye')) || [])];
  },
  idle() { return pick('idle', isRange({}) ? 'idle.range*2' : 'idle.course*2', !isRange({}) && (st.course !== 'pebble' || st.n >= 4) && here('idle*2')); } };
// seconds of grace before the first word: let the ball settle and the crowd react
const LEAD = { result: 350, putt: 300, holeOut: 250, setup: 250, puttSetup: 350, hole: 600, welcome: 700, card: 400, end: 500, idle: 0 };

/* ------------------------------------------------------------------ speaking */
function caption(c) { if (api.onCaption) try { c ? api.onCaption(WHO[c[0]], c[1]) : api.onCaption(null, ''); } catch { } }
const forget = j => { if (j.clips.retell) used.delete(j.clips.retell); }; // a chat cut short, or never begun, may be told again later
function quiet(ms) { gen++; greeting = null; env.cancel(timer); queue.forEach(forget); queue = []; if (cur) { forget(cur); if (cur.stop) cur.stop(ms); const had = cur.said; cur = null; if (had) caption(null); } }
// cur: {clips, i, prio, t (event time), stop, said}
function run(job) {
  const g = ++gen; cur = job; job.next = null;
  timer = env.later(async () => {
    if (g !== gen) return; let i = 0, buf;
    const step = async () => {
      if (g !== gen) return; const c = job.clips[i]; if (!c) return finish();
      try { buf = await (job.next || env.fetch(c)); } catch { i++; job.next = null; return step(); } // a clip that will not decode is skipped
      if (g !== gen) return; if (!job.said && env.now() - job.t > job.late) { forget(job); return finish(); } if (!env.can()) return quiet(0);
      job.next = job.clips[i + 1] ? env.fetch(job.clips[i + 1]) : null; job.said = true; caption(c);
      job.stop = env.play(buf, c, () => { if (g !== gen) return; job.stop = null; const d = job.clips[++i]; if (!d) return finish(); timer = env.later(step, d[0] === c[0] ? 130 + 120 * env.rnd() : 190 + 220 * env.rnd()); });
    };
    step();
  }, Math.max(0, job.t + job.lead - env.now()));
}
function finish() { if (cur && cur.clips.solemn && cur.said) cur.clips.solemn(); gen++; const had = cur && cur.said; cur = null; if (had) caption(null); const t = env.now(); while (queue.length) { const j = queue.shift(); if (t - j.t < j.late) { j.lead = 0; j.t = Math.max(j.t, t - j.late + 400); run(j); return; } forget(j); } }

const api = {
  onCaption: null, WHO, env, pools: pick, setPlayer,
  enable(v) { on = !!v; if (!on) quiet(60); },
  volume(v) { vol = v; if (out) out.gain.value = v; },
  stop() { quiet(80); },
  // Only the short welcome pack is needed before a mode is chosen.
  prime: () => load('range'), preload, ready: name => !!packs()[name || 'core'],
  get busy() { return !!cur; },
  // returns true when something will be said
  say(event, info) {
    const i = info || {}, t = env.now(); if (event === 'swing') { swinging = t; quiet(80); return false; } if (!EV[event]) return false; if (i.course) st.course = i.course; else if (event === 'welcome') st.course = null;
    if (event !== 'idle') swinging = 0;
    if (!on) { if (event === 'hole' || event === 'welcome') EV[event](i); return false; }
    if (event !== 'hole' || greeting?.course !== st.course) greeting = null;
    if (event === 'welcome' || event === 'hole') {
      const range = event === 'welcome' && isRange({ mode: i.mode || (i.course ? 'course' : 'range') });
      const need = event === 'welcome' && fullPebble(i) ? 'course' : introPack(range ? 'range' : st.course);
      // The course welcome precedes terrain loading. The hole event
      // starts the remaining audio once the flyover can actually play.
      if (range) preload('range');
      else if (event === 'hole') preload('course');
      // A flyover can begin before a first download finishes. Keep the hole with
      // its greeting, but never announce it after a setup, a swing or a course change.
      if (event === 'welcome' && !api.ready(need)) {
        const pending = greeting = { course: st.course };
        load(need).then(ready => {
          if (greeting !== pending) return;
          greeting = null;
          if (!ready || env.now() - t >= 4000) return;
          api.say('welcome', i);
          if (pending.hole) api.say('hole', pending.hole);
        });
      } else if (event === 'hole' && greeting) greeting.hole = i;
    }
    if (event === 'idle' && (cur || swinging && t - swinging < 15e3)) return false;
    const prio = PRIO[event], follow = event === 'holeOut' || event === 'card' || event === 'end'; // these finish a thought already started, so they wait their turn a little longer
    let clips = null; try { clips = EV[event](i); } catch { } const solemn = clips && clips.solemn, retell = clips && clips.retell; clips = (clips || []).filter(Boolean); clips.solemn = solemn; clips.retell = retell; if (!clips.length || !env.may()) { forget({ clips }); return false; }
    const job = { clips, prio, t, lead: LEAD[event], late: follow ? 7000 : LATE };
    if (cur) job.late = Math.max(job.late, st.n === 1 && i.stroke === 1 ? 20e3 : WAITS[event] || 0); // the first tee always gets its line
    if (!cur) run(job); else if (follow || prio === cur.prio) { if (queue.length < 2) queue.push(job); else forget(job); } else if (prio > 2 && prio > cur.prio || cur.prio === 0) { quiet(110); run(job); } else if (queue.length < 2) queue.push(job); else forget(job); // before a shot nobody is cut off: wait, or let it go
    return true;
  } };
W.Commentary = api; if (typeof module !== 'undefined') module.exports = api;
})();
