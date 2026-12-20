/* Loads the (large) engine and data scripts in order with real progress, then starts the game. Classic scripts so index.html opens straight from disk. */
(() => {
const files = [['vendor/three.bundle.js', 1], ['js/data/matt.js', 8], ['js/data/textures.js', 3], ['js/data/skies.js', 4], ['js/physics.js', .1], ['js/range.js', .1], ['js/character.js', .1], ['js/flora.js', .1], ['js/world.js', .1], ['js/audio.js', .1], ['js/game.js', .1]];
const text = ['Mowing the range', 'Getting Matt dressed', 'Planting palms', 'Waiting on the weather'], total = files.reduce((s, f) => s + f[1], 0), bar = document.getElementById('loadBar'), say = document.getElementById('loadText'); let done = 0;
const fail = m => { say.textContent = m; document.body.classList.add('failed'); };
const load = f => new Promise((ok, no) => { const s = document.createElement('script'); s.src = f; s.onload = ok; s.onerror = () => no(new Error(f)); document.head.append(s); });
(async () => {
  for (let i = 0; i < files.length; i++) { say.textContent = text[Math.min(i, 3)]; await load(files[i][0]); done += files[i][1]; bar.style.width = done / total * 85 + '%'; }
  say.textContent = 'Setting out the balls'; await new Promise(r => setTimeout(r, 30));
  const c = document.createElement('canvas'); if (!c.getContext('webgl2')) return fail('This browser has 3D graphics (WebGL 2) turned off, so the range can’t open. Try Chrome, Edge, Firefox or Safari with hardware acceleration on.');
  await startGame(p => { bar.style.width = 85 + p * 15 + '%'; }); document.body.classList.remove('loading');
})().catch(e => { console.error(e); fail('Something didn’t load (' + e.message + '). Refresh to try again.'); });
})();
