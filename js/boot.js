/* Loads the (large) engine and data scripts in order with real progress, then starts the game. Classic scripts so index.html opens straight from disk. */
(() => {
const files = [['vendor/three.bundle.js', 2], ['js/data/matt.js', 5], ['js/data/textures.js', 4], ['js/physics.js', .1], ['js/range.js', .1], ['js/character.js', .1], ['js/flora.js', .1], ['js/weather.js', .1], ['js/obstacles.js', .1], ['js/world.js', .1], ['js/audio.js', .1], ['js/fireworks.js', .1], ['js/game.js', .1]];
const total = files.reduce((s, f) => s + f[1], 0), bar = document.getElementById('loadBar'), say = document.getElementById('loadText'); let done = 0; window.SKIES = {};
const fail = m => { say.textContent = m; document.body.classList.add('failed'); };
window.loadScript = f => new Promise((ok, no) => { const s = document.createElement('script'); s.async = false; s.src = f + '?v=4'; /* bump with index.html when files change, so caches never mix versions */ s.onload = ok; s.onerror = () => no(new Error(f)); document.head.append(s); });
(async () => {
  say.textContent = 'Mowing the range'; await Promise.all(files.map(f => loadScript(f[0]).then(() => { done += f[1]; bar.style.width = done / total * 60 + '%'; }))); // fetched together, run in order
  say.textContent = 'Setting out the balls'; await new Promise(r => setTimeout(r, 30));
  const c = document.createElement('canvas'); if (!c.getContext('webgl2')) return fail('This browser has 3D graphics (WebGL 2) turned off, so the range can’t open. Try Chrome, Edge, Firefox or Safari with hardware acceleration on.');
  await startGame(p => { bar.style.width = 60 + p * 40 + '%'; }); document.body.classList.remove('loading');
})().catch(e => { console.error(e); fail('Something didn’t load (' + e.message + '). Refresh to try again.'); });
})();
