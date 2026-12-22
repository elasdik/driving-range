/* Starts the game as early as it can: the engine and code come first, and the range is built while the big data files (Matt, the
   textures) are still downloading. The bar follows the bytes of the big files, the code files and the build steps. Classic scripts, so index.html opens straight from disk. */
(() => {
const code = ['vendor/three.bundle.js', 'js/physics.js', 'js/range.js', 'js/clubs.js', 'js/data/swing.js', 'js/character.js', 'js/bag.js', 'js/flora.js', 'js/weather.js', 'js/season.js', 'js/trees.js', 'js/obstacles.js', 'js/grounds.js', 'js/world.js', 'js/audio.js', 'js/fireworks.js', 'js/scores.js', 'js/players.js', 'js/avatars.js', 'js/game.js'];
const data = [['js/data/matt.js', 2], ['js/data/textures.js', .6], ['js/data/trees-range.js', .35]], W = { 'vendor/three.bundle.js': .9 }, BUILD = 2.5; // weights roughly in compressed megabytes; BUILD is the building and warming up
const total = code.reduce((s, f) => s + (W[f] || .03), 0) + data.reduce((s, d) => s + d[1], 0) + BUILD, bar = document.getElementById('loadBar'), say = document.getElementById('loadText');
let got = 0, built = 0; window.SKIES = {};
const part = {}, show = () => { bar.style.width = Math.min(100, (got + Object.values(part).reduce((s, v) => s + v, 0) + built * BUILD) / total * 100).toFixed(1) + '%'; };
const fail = m => { say.textContent = m; document.body.classList.add('failed'); };
/** ordered scripts run in the order they were added; unordered ones (the data files) run as soon as they arrive, so they never hold up code */
const script = (src, unordered, f = src) => new Promise((ok, no) => { const s = document.createElement('script'); s.async = !!unordered; s.src = src; s.onload = ok; s.onerror = () => no(new Error(f)); document.head.append(s); });
window.loadScript = (f, unordered) => script(f + '?v=30', unordered, f); // bump with index.html when files change, so caches never mix versions
/** over http(s) a big file is read as it streams, so the bar moves with the bytes (the server gives only the compressed size, so the share is
    estimated and held under 95% until the file is in), then run from memory; from disk, or if anything goes wrong, a plain script tag */
async function streamed(f, w, bytesIn) {
  if (!/^https?:$/.test(location.protocol) || !window.ReadableStream) return loadScript(f, true);
  let res; try { res = await fetch(f + '?v=30'); } catch { return loadScript(f, true); } if (!res.ok || !res.body) return loadScript(f, true);
  const n = +res.headers.get('content-length') || 0, est = n * (res.headers.get('content-encoding') ? 1.5 : 1), rd = res.body.getReader(), parts = []; let have = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); have += value.length; if (est) { part[f] = Math.min(.95, have / est) * w; show(); } } bytesIn();
  const url = URL.createObjectURL(new Blob(parts, { type: 'text/javascript' })); try { await script(url, true, f); } finally { URL.revokeObjectURL(url); delete part[f]; }
}
const loads = {}, fetched = Object.fromEntries(data.map(([f]) => { let done; const p = new Promise(r => { done = r; }); p.done = done; return [f, p]; })); let codeIn; const coded = new Promise(r => { codeIn = r; });
/** each data file is fetched once, whoever asks first; the big ones queue behind the code and each other (the next starts as soon as the last one's bytes are in) so the first one needed arrives first */
window.Boot = { load: f => loads[f] ??= (async () => { const i = data.findIndex(d => d[0] === f); if (i >= 0) { await coded; if (i) { Boot.load(data[i - 1][0]).catch(() => { }); await fetched[data[i - 1][0]]; } } try { await (i >= 0 ? streamed(f, data[i][1], fetched[f].done) : loadScript(f, true)); } finally { fetched[f]?.done(); } got += data[i]?.[1] || 0; show(); })().catch(e => { delete loads[f]; throw e; }) };
// repeat visits over https: files come from a local cache keyed by content hash, so only what changed is downloaded again (sw.js)
if ('serviceWorker' in navigator && isSecureContext && /^https?:$/.test(location.protocol)) {
  const sw = async () => { try { const r = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); r.update().catch(() => { }); /* look for a new version on every visit, used from the next one */ (await navigator.serviceWorker.ready).active?.postMessage({ loaded: [location.href, ...performance.getEntriesByType('resource').map(e => e.name)] }); } catch { } };
  if (navigator.serviceWorker.controller) sw(); else addEventListener('load', () => setTimeout(sw, 4000)); // first visit: only once the game is up, so it never competes with the download
}
/* Keeps itself up to date where the player can't easily refresh (home-screen app, browsers inside other apps): asks the server past every
   cache which version is out, when the game opens and when he comes back to it. On the main menu it then reloads by itself, once per
   version; in the middle of a hole it waits until he is back there, and the menu offers it. */
const V = /v=(\d+)/.exec(document.currentScript?.src || '')?.[1], web = /^https?:$/.test(location.protocol); let asked = 0;
Boot.refresh = async () => {
  try { const r = await navigator.serviceWorker?.getRegistration(), old = navigator.serviceWorker?.controller; if (r && old) { const taken = new Promise(ok => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true })); await r.update(); if (r.installing || r.waiting) await Promise.race([taken, new Promise(ok => setTimeout(ok, 5000))]); } } catch { }
  location.replace(location.pathname + '?u=' + Date.now());
};
const settle = () => { if (!Boot.stale || document.body.classList.contains('loading') || document.getElementById('title').hidden || document.getElementById('panel').open) return; try { if (sessionStorage.getItem('updated') === Boot.stale) return; sessionStorage.setItem('updated', Boot.stale); } catch { return; } Boot.refresh(); };
const ask = async () => { if (!web || !V || document.hidden || Date.now() - asked < 60000) return; asked = Date.now(); try { const v = /boot\.js\?v=(\d+)/.exec(await (await fetch('index.html?now=' + asked, { cache: 'no-store' })).text())?.[1]; if (v && +v > +V) { Boot.stale = v; settle(); setInterval(settle, 1500); } } catch { } };
document.addEventListener('visibilitychange', ask); setTimeout(ask, 6000);
(async () => {
  say.textContent = 'Mowing the range'; await Promise.all(code.map(f => loadScript(f).then(() => { got += W[f] || .03; show(); }))); // fetched together, run in order
  codeIn(); for (const [f] of data) Boot.load(f).catch(() => { }); // Matt first: he is built and compiled while the textures arrive
  const c = document.createElement('canvas'); if (!c.getContext('webgl2')) return fail('This browser has 3D graphics (WebGL 2) turned off, so the range can’t open. Try Chrome, Edge, Firefox or Safari with hardware acceleration on.');
  say.textContent = 'Setting out the balls'; await startGame(p => { built = Math.max(built, p); show(); }); document.body.classList.remove('loading'); try { sessionStorage.removeItem('reset'); } catch { }
})().catch(e => { console.error(e); if (e.reset) try { if (!sessionStorage.getItem('reset')) { sessionStorage.setItem('reset', 1); return location.reload(); } } catch { } /* the graphics card went away while loading: start over once */ fail('Something didn’t load (' + e.message + '). Refresh to try again.'); });
})();
