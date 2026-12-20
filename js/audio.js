/* Every sound is synthesised, so there is nothing to download. start() must be called from a user gesture. */
(() => {
let ctx, out, noise, amb, vol = .8;
const now = () => ctx.currentTime, rnd = (a, b) => a + Math.random() * (b - a);
function start() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  out = ctx.createGain(); out.gain.value = vol; const c = ctx.createDynamicsCompressor(); c.threshold.value = -10; out.connect(c).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; ambience();
}
function hiss(t, dur, f, q, g, type = 'bandpass', f2 = f, dest = out) { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + dur); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(b).connect(a).connect(dest); s.start(t, Math.random()); s.stop(t + dur + .02); return a; }
function tone(t, dur, f, g, type = 'sine', f2 = f, dest = out) { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .002); a.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(a).connect(dest); o.start(t); o.stop(t + dur + .02); }
const S = {
  whoosh(p) { const t = now(), s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = noise; b.type = 'bandpass'; b.Q.value = 1.1; b.frequency.setValueAtTime(260, t); b.frequency.exponentialRampToValueAtTime(1500 + 700 * p, t + .24); b.frequency.exponentialRampToValueAtTime(380, t + .52); a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(.32 * p, t + .24); a.gain.exponentialRampToValueAtTime(.0001, t + .55); s.connect(b).connect(a).connect(out); s.start(t); s.stop(t + .6); },
  hit(kind, p, pure) {
    const t = now(), g = .35 + .65 * p; hiss(t, .012, 4200, .7, 1.3 * g, 'highpass');
    if (kind === 'driver') { tone(t, .20, 3350, .20 * g * pure, 'sine', 3290); tone(t, .13, 4870, .11 * g * pure, 'sine', 4800); tone(t, .09, 1650, .34 * g, 'triangle', 1180); hiss(t, .05, 2300, 1.4, 1.5 * g); tone(t, .09, 240, .55 * g, 'sine', 95); }
    else if (kind === 'wood' || kind === 'hybrid') { tone(t, .11, 2450, .16 * g * pure, 'sine', 2380); tone(t, .07, 1250, .32 * g, 'triangle', 900); hiss(t, .045, 1900, 1.2, 1.3 * g); tone(t, .10, 190, .55 * g, 'sine', 80); }
    else { tone(t, .045, 1900, .30 * g * pure, 'triangle', 1500); hiss(t, .030, 2700, 1.6, 1.5 * g * pure + .2); hiss(t + .004, .16, 520, .7, .95 * g, 'lowpass', 180); tone(t, .11, 130, .7 * g, 'sine', 58); }
    hiss(t + .03, .5, 900, .4, .05 * g, 'bandpass', 400);
  },
  land(lie, v, dist) { const t = now() + Math.min(.4, dist / 343), k = Math.min(1, v / 22) * Math.max(.15, 1 - dist / 260); if (lie === 'water') { hiss(t, .5, 900, .6, .9 * k, 'bandpass', 2400); tone(t, .22, 320, .4 * k, 'sine', 90); tone(t + .12, .18, 520, .2 * k, 'sine', 1100); } else if (lie === 'sand') hiss(t, .16, 1500, .5, .8 * k, 'bandpass', 600); else if (lie === 'path') { hiss(t, .02, 3000, 1, .8 * k); tone(t, .04, 1400, .3 * k, 'triangle', 1000); } else { tone(t, .10, 150, .8 * k, 'sine', 60); hiss(t, .07, 700, .6, .5 * k, 'lowpass'); } },
  pin() { const t = now(); for (const f of [1180, 2730, 4420]) tone(t, .5, f, .12, 'sine', f * .995); hiss(t, .02, 3500, 1, .6); },
  cup() { const t = now(); for (let i = 0; i < 5; i++) { tone(t + i * .055 + i * i * .006, .05, 820 - i * 40, .30 / (i + 1), 'triangle', 500); hiss(t + i * .055, .03, 1400, 2, .35 / (i + 1)); } },
  clank() { const t = now(); for (const f of [410, 905, 1570, 2310]) tone(t, .6, f * rnd(.98, 1.02), .16, 'square', f * .98); hiss(t, .06, 2000, .6, .9); },
  firework(at) { const t = now() + at, f = rnd(.8, 1.15); hiss(t - .88, .8, 900 * f, 7, .05, 'bandpass', 2600 * f); tone(t + .16, .7, 78 * f, .75, 'sine', 30); hiss(t + .16, .55, 520 * f, .5, .75, 'lowpass', 90); for (let i = 0; i < 16; i++) hiss(t + .55 + Math.random() * 1.2, rnd(.01, .03), rnd(2500, 6500), 1.2, rnd(.03, .10)); },
  leaves() { const t = now(); for (let i = 0; i < 6; i++) hiss(t + i * .05 * Math.random(), .18, rnd(2200, 5200), .8, .12, 'bandpass'); },
  click() { const t = now(); tone(t, .035, 900, .10, 'triangle', 700); },
  point(n = 1) { const t = now(); [0, 4, 7, 12].slice(0, 1 + n).forEach((s, i) => tone(t + i * .075, .30, 523 * 2 ** (s / 12), .13, 'triangle')); },
  clap(n = 1) { const t = now(); for (let i = 0; i < 150 * n; i++) { const u = Math.random(), at = t + u * 2.6, g = .10 * Math.sin(Math.min(1, u * 1.25) * Math.PI) + .01; hiss(at, rnd(.012, .03), rnd(900, 2300), 1.6, g); } } };
function ambience() {
  amb = ctx.createGain(); amb.gain.value = .5; amb.connect(out); const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); s.buffer = noise; s.loop = true; b.type = 'lowpass'; b.frequency.value = 420; g.gain.value = .030; l.frequency.value = .11; lg.gain.value = .014; l.connect(lg).connect(g.gain); s.connect(b).connect(g).connect(amb); s.start(); l.start();
  const bird = () => { if (ctx.state === 'running' && document.visibilityState === 'visible') { const t = now() + .05, p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); if (p.pan) p.pan.value = rnd(-.9, .9); p.connect(amb); const f = rnd(2300, 4300), n = 1 + (Math.random() * 5 | 0), k = Math.random(), g = rnd(.012, .045); for (let i = 0; i < n; i++) tone(t + i * rnd(.11, .16), rnd(.05, .12), f * (k < .5 ? 1 : 1 + i * .05), g, 'sine', f * rnd(.75, 1.35), p); } setTimeout(bird, api.dusk ? rnd(2500, 9000) : rnd(700, 4200)); };
  const cricket = () => { if (api.dusk && ctx.state === 'running') { const t = now(); for (let i = 0; i < 7; i++) tone(t + i * .045, .028, 4550, .010, 'sine', 4500, amb); } setTimeout(cricket, rnd(650, 900)); };
  const others = () => { if (ctx.state === 'running' && document.visibilityState === 'visible') { const t = now(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); if (p.pan) p.pan.value = Math.random() < .5 ? -.8 : .8; p.connect(amb); hiss(t, .03, 1700, 1.2, .07, 'bandpass', 1700, p); tone(t, .05, 1500, .02, 'triangle', 1100, p); } setTimeout(others, rnd(6000, 17000)); };
  setTimeout(bird, 600); cricket(); setTimeout(others, 5000);
}
const api = { start, dusk: false, volume(v) { vol = v; if (out) out.gain.value = v; } };
for (const k in S) api[k] = (...a) => { if (ctx && ctx.state === 'running' && vol > 0) S[k](...a); };
window.Sound = api;
})();
