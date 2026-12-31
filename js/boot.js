/* Load the engine in dependency order, then overlap downloads with building the scene.
   Track streamed bytes and build progress, with classic script tags for disk play. */
(() => {
const V = /v=(\d+)/.exec(document.currentScript?.src || '')?.[1] || '56';
const code = ['vendor/three.bundle.js', 'js/physics.js', 'js/range.js', 'js/clubs.js', 'js/data/swing.js', 'js/character.js', 'js/bag.js', 'js/flora.js', 'js/wildlife.js', 'js/course-life.js', 'js/weather.js', 'js/season.js', 'js/trees.js', 'js/obstacles.js', 'js/grounds.js', 'js/world.js', 'js/audio.js', 'js/fireworks.js', 'js/scores.js', 'js/players.js', 'js/avatars.js', 'js/rangefinder.js', 'js/online.js', 'js/effects.js', 'js/game.js'];
const data = [['js/data/matt.js', 2], ['js/data/textures.js', .6], ['js/data/trees-range.js', .35]], W = { 'vendor/three.bundle.js': .9 }, BUILD = 2.5; // weights roughly in compressed megabytes; BUILD is the building and warming up
const total = code.reduce((s, f) => s + (W[f] || .03), 0) + data.reduce((s, d) => s + d[1], 0) + BUILD, bar = document.getElementById('loadBar'), say = document.getElementById('loadText');
let got = 0, built = 0; window.SKIES = {};
const part = {}, show = () => { bar.style.width = Math.min(100, (got + Object.values(part).reduce((s, v) => s + v, 0) + built * BUILD) / total * 100).toFixed(1) + '%'; };
const fail = m => { say.textContent = m; document.body.classList.add('failed'); };
/** ordered scripts run in the order they were added; unordered ones (the data files) run as soon as they arrive, so they never hold up code */
const script = (src, unordered, f = src, priority = 'auto') => new Promise((ok, no) => { const s = document.createElement('script'); s.async = !!unordered; s.fetchPriority = priority; s.src = src; s.onload = ok; s.onerror = () => no(new Error(f)); document.head.append(s); });
window.loadScript = (f, unordered, priority) => script(f + '?v=' + V, unordered, f, priority);
/** over http(s) a big file is read as it streams, so the bar moves with the bytes (the server gives only the compressed size, so the share is
    estimated and held under 95% until the file is in), then run from memory; from disk, or if anything goes wrong, a plain script tag */
async function streamed(f, w) {
  if (!/^https?:$/.test(location.protocol) || !window.ReadableStream) return loadScript(f, true);
  let res; try { res = await fetch(f + '?v=' + V); } catch { return loadScript(f, true); } if (!res.ok || !res.body) return loadScript(f, true);
  const n = +res.headers.get('content-length') || 0, est = n * (res.headers.get('content-encoding') ? 1.5 : 1), rd = res.body.getReader(), parts = []; let have = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); have += value.length; if (est) { part[f] = Math.min(.95, have / est) * w; show(); } }
  const url = URL.createObjectURL(new Blob(parts, { type: 'text/javascript' })); try { await script(url, true, f); } finally { URL.revokeObjectURL(url); delete part[f]; }
}
const loads = {};
window.Boot = { load(f) {
  return loads[f] ??= (async () => {
    const item = data.find(d => d[0] === f);
    if (!item) return loadScript(f, true);
    // Keep the large golfer download ahead of the two maps. Decode those
    // maps together while the golfer's geometry and shaders are built.
    if (item !== data[0]) await Boot.load(data[0][0]);
    await streamed(f, item[1]);
    got += item[1]; show();
  })().catch(e => { delete loads[f]; delete part[f]; throw e; });
} };
// Restore the name before the 3D scene loads. Names come from the
// local roster and are always inserted as plain text.
const owners = document.querySelectorAll('[data-owner]');
function fitTitle() {
  for (const owner of owners) {
    const label = owner.parentElement, heading = label.parentElement;
    const width = heading.clientWidth;
    if (!width) continue;
    label.style.fontSize = '';
    const natural = label.getBoundingClientRect().width;
    if (natural > width) label.style.fontSize = (width - 1) / natural + 'em';
  }
}
Boot.namePlayer = name => {
  const possessive = name + (/s$/i.test(name) ? '’' : '’s');
  document.title = possessive + ' Driving Range';
  for (const owner of owners) owner.textContent = possessive;
  fitTitle();
};
let firstPlayer;
try { firstPlayer = JSON.parse(localStorage.getItem('lojko-range-v1'))?.homePlayer; } catch { }
Boot.namePlayer(typeof firstPlayer === 'string' && firstPlayer.trim() ? firstPlayer : 'Matt Lojko');
window.addEventListener('resize', fitTitle);
document.fonts?.ready.then(fitTitle);
// repeat visits over https: files come from a local cache keyed by content hash, so only what changed is downloaded again (sw.js)
if ('serviceWorker' in navigator && isSecureContext && /^https?:$/.test(location.protocol)) {
  const sw = async () => { try { const r = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); r.update().catch(() => { }); /* look for a new version on every visit, used from the next one */ (await navigator.serviceWorker.ready).active?.postMessage({ loaded: [location.href, ...performance.getEntriesByType('resource').map(e => e.name)] }); } catch { } };
  if (navigator.serviceWorker.controller) sw(); else addEventListener('load', () => setTimeout(sw, 4000)); // first visit: only once the game is up, so it never competes with the download
}
/* Keeps itself up to date where the player can't easily refresh (home-screen app, browsers inside other apps): asks the server past every
   cache which version is out, when the game opens and when he comes back to it. On the main menu it then reloads by itself, once per
   version; in the middle of a hole it waits until he is back there, and the menu offers it. */
const web = /^https?:$/.test(location.protocol); let asked = 0;
Boot.refresh = async () => {
  try { const r = await navigator.serviceWorker?.getRegistration(), old = navigator.serviceWorker?.controller; if (r && old) { const taken = new Promise(ok => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true })); await r.update(); if (r.installing || r.waiting) await Promise.race([taken, new Promise(ok => setTimeout(ok, 5000))]); } } catch { }
  location.replace(location.pathname + '?u=' + Date.now());
};
const settle = () => { if (!Boot.stale || document.body.classList.contains('loading') || document.getElementById('title').hidden || document.getElementById('panel').open) return; try { if (sessionStorage.getItem('updated') === Boot.stale) return; sessionStorage.setItem('updated', Boot.stale); } catch { return; } Boot.refresh(); };
const ask = async () => { if (!web || !V || document.hidden || Date.now() - asked < 60000) return; asked = Date.now(); try { const v = /boot\.js\?v=(\d+)/.exec(await (await fetch('index.html?now=' + asked, { cache: 'no-store' })).text())?.[1]; if (v && +v > +V) { Boot.stale = v; settle(); setInterval(settle, 1500); } } catch { } };
document.addEventListener('visibilitychange', ask); setTimeout(ask, 6000);
(async () => {
  say.textContent = 'Mowing the range';
  const scripts = code.map(f => loadScript(f).then(() => { got += W[f] || .03; show(); }));
  // Use one context for the compatibility check, tier selection and rendering.
  const canvas = document.getElementById('view');
  if (!canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'high-performance' })) return fail('This browser has 3D graphics (WebGL 2) turned off, so the range can’t open. Try Chrome, Edge, Firefox or Safari with hardware acceleration on.');
  await Promise.all(scripts);
  for (const [f] of data) Boot.load(f).catch(() => { });
  say.textContent = 'Setting out the balls'; await startGame(p => { built = Math.max(built, p); show(); }); document.body.classList.remove('loading'); try { sessionStorage.removeItem('reset'); } catch { }
})().catch(e => { console.error(e); if (e.reset) try { if (!sessionStorage.getItem('reset')) { sessionStorage.setItem('reset', 1); return location.reload(); } } catch { } /* the graphics card went away while loading: start over once */ fail('Something didn’t load (' + e.message + '). Refresh to try again.'); });
})();
