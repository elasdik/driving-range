/* Decode the small recording pack after the first gesture. Synthesis remains
   available offline or while the browser is still decoding. */
(() => {
const recordings = Object.create(null);
function samples(pack) {
  for (const [key, encoded] of Object.entries(pack)) {
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    ctx.decodeAudioData(bytes.buffer, b => { recordings[key] = b; }, () => {});
  }
}
function play(key, gain, rate = 1, cutoff = 16000, dest = out) {
  const b = recordings[key];
  if (!b) return false;
  const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
  s.buffer = b; s.playbackRate.value = rate;
  f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = .4;
  g.gain.value = gain; s.connect(f).connect(g).connect(dest);
  s.start(now(), key === 'birds' ? 0 : .031);
  return true;
}
let ctx, out, noise, wash, amb, bed, vol = .8; const on = { surf: 0, creek: 0, rain: 0, scene: 'range' }; // what should be playing, remembered even before start()
const now = () => ctx.currentTime, rnd = (a, b) => a + Math.random() * (b - a);
function start() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  out = ctx.createGain(); out.gain.value = vol; const c = ctx.createDynamicsCompressor(); c.threshold.value = -10; const half = ctx.createGain(), soft = ctx.createWaveShaper(), cv = new Float32Array(2049); half.gain.value = .5; for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .7 ? a : .7 + .28 * Math.tanh((a - .7) / .28)); } soft.curve = cv; out.connect(c).connect(half).connect(soft).connect(ctx.destination); // rounds off the sharpest clicks instead of clipping them
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; ambience();
  window.Boot?.load('js/data/strikes.js').catch(() => {});
  document.addEventListener('visibilitychange', () => document.hidden ? ctx.suspend() : ctx.resume()); // no surf from a tab nobody is looking at
}
/** long stereo pink noise for water: no audible repeat, and the ends are blended so it loops cleanly. drops adds the patter of rain */
function water(secs, drops = 0) {
  const r = ctx.sampleRate, n = r * secs | 0, f = r * .1 | 0, b = ctx.createBuffer(2, n, r);
  for (let c = 0; c < 2; c++) { const o = b.getChannelData(c), p = new Float32Array(n + f); let x = 0, y = 0, z = 0; if (!drops) for (let i = 0; i < n + f; i++) { const w = Math.random() * 2 - 1; x = .99765 * x + w * .0990460; y = .96300 * y + w * .2965164; z = .57 * z + w * 1.0526913; p[i] = (x + y + z + w * .1848) * .16; }
    for (let i = 0; i < n; i++) o[i] = i < f ? p[i] * Math.sqrt(i / f) + p[n + i] * Math.sqrt(1 - i / f) : p[i];
    for (let k = 0; k < drops * secs; k++) { const at = Math.random() * n | 0, h = rnd(900, 5200), g = .05 + .5 * Math.random() ** 5, len = r * rnd(.004, .018) | 0; for (let i = 0; i < len; i++) o[(at + i) % n] += g * Math.sin(i / r * h * 6.283) * Math.exp(-i / len * 5) * Math.min(1, i / 12); } }
  return b;
}
function loop(buf, dest, ...filters) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.loop = true; let n = s; for (const [type, f, q = .7] of filters) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; n = n.connect(b); } g.gain.value = 0; n.connect(g).connect(dest); s.start(); return g.gain; }
const pan = (x, dest = amb) => { const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); if (p.pan) p.pan.value = x; p.connect(dest); return p; }, fade = (g, v, s = 1.2) => g.setTargetAtTime(v, now(), s);
/** an animal's voice: pitch follows points [seconds, hertz], shaped by a resonance, muffled by distance */
function voice(t, pts, g, type, res, q, dest) { const o = ctx.createOscillator(), b = ctx.createBiquadFilter(), a = ctx.createGain(), end = pts[pts.length - 1][0]; o.type = type; pts.forEach(([s, f], i) => i ? o.frequency.linearRampToValueAtTime(f, t + s) : o.frequency.setValueAtTime(f, t)); b.type = 'bandpass'; b.frequency.value = res; b.Q.value = q; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + end * .18); a.gain.setValueAtTime(g, t + end * .55); a.gain.linearRampToValueAtTime(0, t + end); o.connect(b).connect(a).connect(dest); o.start(t); o.stop(t + end + .02); }
/** one wave: draws up, breaks, hisses back down the sand */
function wave(l) { const t = now(), up = rnd(1.6, 3), dn = rnd(3, 5), k = l * rnd(.45, 1), s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = ctx.createGain(), p = pan(rnd(-.5, .5)); s.buffer = wash; s.loop = true; b.type = 'lowpass'; b.Q.value = .3; b.frequency.setValueAtTime(260, t); b.frequency.linearRampToValueAtTime(600 + 1500 * k, t + up); b.frequency.exponentialRampToValueAtTime(420, t + up + dn); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(.13 * k, t + up * .7); a.gain.linearRampToValueAtTime(.30 * k, t + up); a.gain.setTargetAtTime(0, t + up + .15, dn * .28); s.connect(b).connect(a).connect(p); s.start(t, rnd(0, 6)); s.stop(t + up + dn * 2); }
function thunder() { const t = now(), p = pan(rnd(-.6, .6)), g = rnd(.35, .75), n = 3 + Math.random() * 3 | 0, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = wash; s.loop = true; b.type = 'lowpass'; b.frequency.setValueAtTime(230, t); b.frequency.exponentialRampToValueAtTime(70, t + 5); a.gain.setValueAtTime(0, t); let u = t + .7; for (let i = 0; i < n; i++) { a.gain.linearRampToValueAtTime(g * rnd(.35, .8) * (1 - i / n * .6), u); u += rnd(.25, .5); a.gain.linearRampToValueAtTime(g * .16, u); u += rnd(.15, .5); } a.gain.setTargetAtTime(0, u, .9); s.connect(b).connect(a).connect(p); s.start(t, rnd(0, 6)); s.stop(u + 6); }
/** whistled phrases of an inland course: slurred cheers, a rolling three-note song, or a run of short notes */
function songbird() { const p = pan(rnd(-.9, .9)), k = Math.random(), f = rnd(.88, 1.12), g = rnd(.02, .06) * (1 - .75 * on.rain); let t = now() + .05; const note = (d, a, b, c = b) => { voice(t, [[0, a * f], [d * .5, b * f], [d, c * f]], g, 'sine', 3000, .5, p); t += d; }; if (k < .4) for (let i = 0, n = rnd(3, 6); i < n; i++) { note(.26, 4100, 2700, 2050); t += .07; } else if (k < .75) for (let i = 0, n = rnd(3, 5); i < n; i++) { note(.08, 2500, 3500); note(.07, 3500, 2900); note(.11, 3900, 3000, 2300); t += .035; } else for (let i = 0, n = rnd(5, 10); i < n; i++) { const h = rnd(2300, 3600); note(rnd(.07, .13), h, h * rnd(.8, 1.3)); t += rnd(.03, .1); } }
function seaLions() { const p = pan(rnd(-.9, .9)), f = rnd(250, 330), n = 4 + Math.random() * 6 | 0, g = rnd(.10, .22); let t = now() + .05; for (let i = 0; i < n; i++) { const d = rnd(.17, .26), h = f * rnd(.94, 1.06); voice(t, [[0, h * .8], [d * .3, h * 1.15], [d, h * .72]], g, 'sawtooth', 820, 1.6, p); hiss(t, d, 900, 1.4, g * .25, 'bandpass', 600, p); t += d + rnd(.09, .20); } }
function hiss(t, dur, f, q, g, type = 'bandpass', f2 = f, dest = out) { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + dur); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(b).connect(a).connect(dest); s.start(t, Math.random()); s.stop(t + dur + .02); return a; }
function tone(t, dur, f, g, type = 'sine', f2 = f, dest = out) { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .002); a.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(a).connect(dest); o.start(t); o.stop(t + dur + .02); }
const S = {
  whoosh(p) { const t = now(), s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = noise; b.type = 'bandpass'; b.Q.value = 1.1; b.frequency.setValueAtTime(260, t); b.frequency.exponentialRampToValueAtTime(1500 + 700 * p, t + .24); b.frequency.exponentialRampToValueAtTime(380, t + .52); a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(.32 * p, t + .24); a.gain.exponentialRampToValueAtTime(.0001, t + .55); s.connect(b).connect(a).connect(out); s.start(t); s.stop(t + .6); },
  hit(kind, p, pure, lie, thin = 0) {
    const wood = kind === 'driver' || kind === 'wood' || kind === 'hybrid';
    const key = lie === 'sand' ? 'sand' : pure < .72 && !wood ? 'miss' : wood ? 'driver' : kind;
    const rate = (kind === 'hybrid' ? .78 : kind === 'wood' ? .87 : kind === 'wedge' ? 1.01 : 1) * rnd(.98, 1.02);
    if (play(key, (.55 + p * .94) * (lie === 'sand' ? .58 : 1),
        rate * (.88 + .12 * pure + .08 * thin), 3200 + 12200 * pure)) {
      if (lie === 'sand') hiss(now(), .36, 3200, .38, .72, 'bandpass', 430);
      if (pure < .89 || lie === 'rough' || lie === 'heavy') {
        const t = now();
        tone(t, .125, thin > 0 ? 1850 : 155, .42 * (1 - pure), 'triangle', thin > 0 ? 1200 : 66);
        hiss(t, .15, 950, .52, .33, 'lowpass', 150);
      }
      return;
    }
    const t = now(), g = .35 + .65 * p; hiss(t, .012, 4200, .7, 1.3 * g, 'highpass');
    if (kind === 'driver') { tone(t, .20, 3350, .20 * g * pure, 'sine', 3290); tone(t, .13, 4870, .11 * g * pure, 'sine', 4800); tone(t, .09, 1650, .34 * g, 'triangle', 1180); hiss(t, .05, 2300, 1.4, 1.5 * g); tone(t, .09, 240, .55 * g, 'sine', 95); }
    else if (kind === 'wood' || kind === 'hybrid') { tone(t, .11, 2450, .16 * g * pure, 'sine', 2380); tone(t, .07, 1250, .32 * g, 'triangle', 900); hiss(t, .045, 1900, 1.2, 1.3 * g); tone(t, .10, 190, .55 * g, 'sine', 80); }
    else { tone(t, .045, 1900, .30 * g * pure, 'triangle', 1500); hiss(t, .030, 2700, 1.6, 1.5 * g * pure + .2); hiss(t + .004, .16, 520, .7, .95 * g, 'lowpass', 180); tone(t, .11, 130, .7 * g, 'sine', 58); }
    hiss(t + .03, .5, 900, .4, .05 * g, 'bandpass', 400);
  },
  land(lie, v, dist) { if (lie === 'sand' && play('plug', Math.min(.67, v * .05) / (1 + dist / 55), rnd(.86, 1.03))) return; const t = now() + Math.min(.4, dist / 343), k = Math.min(1, v / 22) * Math.max(.15, 1 - dist / 260); if (lie === 'water') { hiss(t, .5, 900, .6, .9 * k, 'bandpass', 2400); tone(t, .22, 320, .4 * k, 'sine', 90); tone(t + .12, .18, 520, .2 * k, 'sine', 1100); } else if (lie === 'sand') hiss(t, .16, 1500, .5, .8 * k, 'bandpass', 600); else if (lie === 'path') { hiss(t, .02, 3000, 1, .8 * k); tone(t, .04, 1400, .3 * k, 'triangle', 1000); } else { tone(t, .10, 150, .8 * k, 'sine', 60); hiss(t, .07, 700, .6, .5 * k, 'lowpass'); } },
  pin() { const t = now(); for (const f of [1180, 2730, 4420]) tone(t, .5, f, .12, 'sine', f * .995); hiss(t, .02, 3500, 1, .6); },
  rim(speed) {
    const t = now(), k = Math.min(1, .25 + speed * .43);
    hiss(t, .085, 940, .86, .26 * k, 'lowpass', 380);
    tone(t + .012, .051, 315, .23 * k, 'sine', 155);
    tone(t + .018, .034, 1310, .053 * k, 'triangle', 1100);
  },
  cup() { S.drop(); },
  /** falls on the bottom of the cup, then rattles round faster and quieter until it settles */
  drop() { if (play('cup', 1.1, rnd(.96, 1.05))) return; let t = now(), gap = .105, g = .55; tone(t, .12, 165, .5, 'sine', 90); for (let i = 0; i < 8; i++) { const k = rnd(.96, 1.05) * (i % 2 ? 1.12 : 1); tone(t, .085, 540 * k, g * .55, 'sine', 515 * k); tone(t, .05, 1270 * k, g * .34, 'sine', 1240 * k); tone(t, .03, 2350 * k, g * .18, 'triangle', 2300 * k); hiss(t, .014, 2600, 1, g * .5); t += gap * rnd(.9, 1.1); gap *= .76; g *= i ? .74 : .62; } },
  putt(p = .5) { if (play('putt', .38 + p * .73, rnd(.97, 1.03), 7300 + 6100 * p)) return; const t = now(), g = .28 + .34 * Math.min(1, p); tone(t, .030, 1480, g * .55, 'triangle', 1250); tone(t, .055, 610, g * .6, 'sine', 520); tone(t, .05, 210, g * .5, 'sine', 120); hiss(t, .009, 3000, .8, g * .8); },
  thunk() { const t = now(), k = rnd(.9, 1.1); tone(t, .09, 390 * k, .5, 'sine', 330 * k); tone(t, .055, 815 * k, .26, 'triangle', 760 * k); tone(t, .03, 1500 * k, .12, 'triangle', 1400 * k); tone(t, .10, 150, .4, 'sine', 80); hiss(t, .02, 1700, .8, .8); hiss(t + .05, .25, 2600, .7, .05); },
  gull() { const p = pan(rnd(-.9, .9)), f = rnd(820, 1050), n = 2 + Math.random() * 5 | 0, g = rnd(.10, .24); let t = now() + .05; for (let i = 0; i < n; i++) { const d = i ? rnd(.16, .24) : rnd(.32, .5), h = f * (1 - i * .025); voice(t, [[0, h * .86], [d * .22, h * 1.42], [d * .5, h * 1.25], [d, h * .78]], g, 'sawtooth', 2300, 1.3, p); t += d + rnd(.05, .12); } },
  clank() { const t = now(); for (const f of [410, 905, 1570, 2310]) tone(t, .6, f * rnd(.98, 1.02), .16, 'square', f * .98); hiss(t, .06, 2000, .6, .9); },
  firework(at) { const t = now() + at, f = rnd(.8, 1.15); hiss(t - .88, .8, 900 * f, 7, .05, 'bandpass', 2600 * f); tone(t + .16, .7, 78 * f, .75, 'sine', 30); hiss(t + .16, .55, 520 * f, .5, .75, 'lowpass', 90); for (let i = 0; i < 16; i++) hiss(t + .55 + Math.random() * 1.2, rnd(.01, .03), rnd(2500, 6500), 1.2, rnd(.03, .10)); },
  leaves() { const t = now(); for (let i = 0; i < 6; i++) hiss(t + i * .05 * Math.random(), .18, rnd(2200, 5200), .8, .12, 'bandpass'); },
  click() { const t = now(); tone(t, .035, 900, .10, 'triangle', 700); },
  point(n = 1) { const t = now(); [0, 4, 7, 12].slice(0, 1 + n).forEach((s, i) => tone(t + i * .075, .30, 523 * 2 ** (s / 12), .13, 'triangle')); },
  clap(n = 1) { const t = now(); for (let i = 0; i < 150 * n; i++) { const u = Math.random(), at = t + u * 2.6, g = .10 * Math.sin(Math.min(1, u * 1.25) * Math.PI) + .01; hiss(at, rnd(.012, .03), rnd(900, 2300), 1.6, g); } } };
function ambience() {
  amb = ctx.createGain(); amb.gain.value = .5; amb.connect(out); const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); s.buffer = noise; s.loop = true; b.type = 'lowpass'; b.frequency.value = 420; g.gain.value = .030; l.frequency.value = .11; lg.gain.value = .014; l.connect(lg).connect(g.gain); s.connect(b).connect(g).connect(amb); s.start(); l.start();
  const live = () => vol > 0 && ctx.state === 'running' && document.visibilityState === 'visible', often = (f, a, b) => { const go = () => { const k = live() ? f() || 1 : 1; setTimeout(go, rnd(a, b) * k); }; setTimeout(go, rnd(a, b) * .5); }, sea = () => on.scene === 'course', park = () => on.scene === 'park';
  often(() => { const t = now() + .05, p = pan(rnd(-.9, .9)), f = rnd(2300, 4300), n = 1 + (Math.random() * 5 | 0), k = Math.random(), g = rnd(.012, .045) * (1 - .75 * on.rain) * (sea() ? .7 : 1); for (let i = 0; i < n; i++) tone(t + i * rnd(.11, .16), rnd(.05, .12), f * (k < .5 ? 1 : 1 + i * .05), g, 'sine', f * rnd(.75, 1.35), p); return (api.dusk ? 2.4 : 1) * (1 + 2 * on.rain); }, 700, 4200);
  often(() => { if (api.dusk && !on.rain && !(park() && Math.random() < .5)) { const t = now(); for (let i = 0; i < 7; i++) tone(t + i * .045, .028, 4550, .010, 'sine', 4500, amb); } }, 650, 900);
  often(() => { if (on.scene !== 'range' || on.rain > .7) return; const t = now(), p = pan(Math.random() < .5 ? -.8 : .8); hiss(t, .03, 1700, 1.2, .07, 'bandpass', 1700, p); tone(t, .05, 1500, .02, 'triangle', 1100, p); }, 6000, 17000); // others hitting balls
  often(() => { if (sea()) S.gull(); return 1 + on.rain; }, 7000, 24000); often(() => { if (sea()) seaLions(); return 1 + on.rain; }, 22000, 60000);
  often(() => { if (sea() && on.surf > .03) wave(on.surf); }, 3200, 7500); often(() => { if (on.rain > .6) thunder(); }, 24000, 75000);
  often(() => { if (!sea() && !api.dusk && on.rain < .5) play('birds', .25, rnd(.91, 1.04), 11500, amb); }, 18000, 34000);
  often(() => { if (park()) songbird(); return (api.dusk ? 1.6 : 1) * (1 + 2 * on.rain); }, 3000, 11000); often(() => { if (park() && bed) { fade(bed.trees, rnd(.015, .085), 1.6); fade(bed.road, rnd(.02, .05), 4); } }, 3500, 8000); beds(); // gusts in the leaves, cars far away
}
/** continuous water, wind in the trees and far traffic, made the first time it is needed */
function beds() {
  if (!ctx || !vol || !bed && !on.surf && !on.rain && on.scene !== 'park') return; wash ??= water(7);
  bed ??= { creek: loop(wash, amb, ['highpass', 710], ['lowpass', 3550]), surf: loop(wash, amb, ['lowpass', 520]), rain: loop(wash, amb, ['highpass', 700], ['lowpass', 7500]), low: loop(wash, amb, ['bandpass', 260]), trees: loop(wash, amb, ['highpass', 500], ['lowpass', 3200]), road: loop(wash, amb, ['highpass', 70], ['lowpass', 190]) };
  if (on.rain && !bed.drops) bed.drops = loop(water(6, 260), amb);
  fade(bed.creek, on.scene === 'park' ? on.creek * .17 : 0);
  fade(bed.surf, on.scene === 'course' ? .12 * on.surf : 0); fade(bed.rain, .13 * on.rain); fade(bed.low, .07 * on.rain); if (bed.drops) fade(bed.drops, .07 * on.rain); const park = on.scene === 'park'; fade(bed.trees, park ? .04 : 0); fade(bed.road, park ? .035 : 0);
}
const set = (k, v) => { if (v === on[k] || v && Math.abs(v - on[k]) < .03) return; on[k] = v; beds(); };
const api = { start, samples, creek: v => set('creek', v), dusk: false, volume(v) { vol = v; if (out) { fade(out.gain, v, .03); beds(); } },
  surf: v => set('surf', v), rain: v => set('rain', v), scene: v => set('scene', v) }; // surf is only heard on the course; safe to call every frame
for (const k in S) api[k] = (...a) => { if (ctx && ctx.state === 'running' && vol > 0) S[k](...a); };
window.Sound = api;
})();
