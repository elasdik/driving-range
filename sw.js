/* Repeat visits without re-downloading. Every game file, the page included, is kept in a local cache under its content hash (FILES,
   written by tools/sw_manifest.cjs at deploy), so a visit next week costs nothing and a new version downloads only the files that changed.
   - All files come from one manifest, so page and code always match. A new version is looked for on every visit (js/boot.js calls
     update()) and is used from the next visit on.
   - A file is stored only if its bytes match the hash listed here; anything else (an old copy, an error page) goes to the page uncached.
   - Any failure in here falls back to a plain network fetch. Only this game's caches (driving-range-*) are ever touched.
   - Registered by js/boot.js only over https (or localhost), never from file://.
   To switch it off for everyone, deploy a sw.js containing only:
     self.registration.unregister(); caches.keys().then(k => k.filter(n => n.startsWith('driving-range-')).forEach(n => caches.delete(n)));  */
const FILES = {"assets/flag.svg":"dc20b002c2dca93b","assets/icon.svg":"436aaec8d88efb8a","fonts/barlow-400.woff2":"b0a8ad37ac45f5fb","fonts/barlow-600.woff2":"4b52ddd4836b592d","fonts/barlow-condensed-600.woff2":"215a93c696f44203","fonts/barlow-condensed-700.woff2":"3787a5a419171630","fonts/caveat-600.woff2":"d51e2283010e661d","index.html":"9bf63bdf7097a95b","js/audio.js":"79f4d0bb19361812","js/boot.js":"8ccac3023a41eef4","js/character.js":"6c70eb622f88dae9","js/commentary.js":"29f378b5f6d08d53","js/course.js":"4ffd5b89dd54308f","js/data/course-gillespie-1.js":"3d0858ef21bbbd00","js/data/course-gillespie-10.js":"b0a9c67fab3db72e","js/data/course-gillespie-11.js":"37526d867f429c83","js/data/course-gillespie-12.js":"2ed197b4ac710a1a","js/data/course-gillespie-13.js":"2bb21a7fac299314","js/data/course-gillespie-14.js":"6a7b2a85a7bd1505","js/data/course-gillespie-15.js":"0beb9f154cf62dbb","js/data/course-gillespie-16.js":"959773831da88faa","js/data/course-gillespie-17.js":"9a47f126f73b631d","js/data/course-gillespie-18.js":"ca2179f185ee5816","js/data/course-gillespie-2.js":"63d6d981cb0872a0","js/data/course-gillespie-3.js":"4a6b6f87bc87f6db","js/data/course-gillespie-4.js":"f513965870b04033","js/data/course-gillespie-5.js":"de38995778ef96bd","js/data/course-gillespie-6.js":"fe1b775f6913c399","js/data/course-gillespie-7.js":"08af753b41fffb27","js/data/course-gillespie-8.js":"88c176099308b7f5","js/data/course-gillespie-9.js":"f53f9c403f99dac0","js/data/course-pebble-1.js":"f124ae0407d054ae","js/data/course-pebble-2.js":"9f4319a8013f35ad","js/data/course-pebble-3.js":"e5c6ba01c45936f7","js/data/course-pebble-4.js":"43d030a218a74519","js/data/course-pebble-5.js":"fded5081fca725cf","js/data/course-pebble-6.js":"81664d936083a623","js/data/course-pebble-7.js":"0a7f024398998611","js/data/course-pebble-8.js":"c381b386d4999fa3","js/data/course-pebble-9.js":"dff3867b083fba8c","js/data/course-pebble-far.js":"c80dc6f980b4021a","js/data/matt.js":"658114881bbdb74d","js/data/sky-afternoon-hd.js":"bb3e25fbdf7d8e4f","js/data/sky-afternoon.js":"ff1ae9127503186e","js/data/sky-clear-hd.js":"c1baba3e9315114e","js/data/sky-clear.js":"cda6cdaaacf17db1","js/data/sky-clearlow-hd.js":"f5e62d70dfd6c40e","js/data/sky-clearlow.js":"50564ad32df8b150","js/data/sky-golden-hd.js":"349c3024dbe24ab7","js/data/sky-golden.js":"1600bf65a618bb78","js/data/sky-overcast-hd.js":"f96205764c02cd71","js/data/sky-overcast.js":"0e9b928454583b43","js/data/sky-storm-hd.js":"8257758c89f7fa2d","js/data/sky-storm.js":"4d2489074069e87a","js/data/sky-sunset-hd.js":"cef3c58310642f56","js/data/sky-sunset.js":"ae465b2e2d4d1998","js/data/textures-course.js":"9903f371a75a5e6c","js/data/textures.js":"d7ff3b22acc00b98","js/data/voice-bag.js":"60fe7b72c542123b","js/data/voice-core.js":"62e1ccb6541f7f7e","js/data/voice-course.js":"978860aa72bbe6d2","js/data/voice-gillespie.js":"2c86aa34658bb188","js/data/voice-pebble.js":"805f7a8e17214b30","js/data/voice-range.js":"a3f3cab90a1764bc","js/fireworks.js":"ffe6cc949f5b4e50","js/flora.js":"4247910c28c58197","js/game.js":"69e8340c5d4eb5e9","js/greens.js":"65a9d86de206cf09","js/holemap.js":"2a311eebfe8d9fb4","js/obstacles.js":"0f1664fa455d3523","js/physics.js":"9d3cc04212468482","js/range.js":"5c330a3c402e70ce","js/scorecard.js":"11eca8e0e541e97a","js/weather.js":"0d7a04951f4b16e7","js/world.js":"8729c9fdc0709a60","style.css":"03d85fc3aa36e354","vendor/three.bundle.js":"cf0aa234f0f68b4d"}; // written by tools/sw_manifest.cjs: path -> sha-256 (first 16 hex)
const PREFIX = 'driving-range-', CACHE = PREFIX + 'files-v1', base = new URL('./', self.location).href;
const key = (p, h) => base + p + '?h=' + h;
const sha = async buf => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
const pathOf = u => { const p = decodeURIComponent(u.slice(base.length).split(/[?#]/)[0]); return p === '' ? 'index.html' : p; };
/** the cached copy if it matches the manifest; otherwise one fetch (revalidated, so a stale browser copy is not taken), checked, kept if right */
async function file(req, p, h, mode = 'no-cache') {
  const c = await caches.open(CACHE), hit = await c.match(key(p, h)); if (hit) return hit;
  const res = await fetch(req, { cache: mode });
  if (res.ok && res.type === 'basic' && await sha(await res.clone().arrayBuffer()) === h) await c.put(key(p, h), res.clone()).catch(() => { }); // a full disk is not an error
  return res;
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => { // drop copies the new manifest no longer lists, and old versions of this game's caches
  const keep = new Set(Object.entries(FILES).map(([p, h]) => key(p, h))), c = await caches.open(CACHE);
  for (const r of await c.keys()) if (!keep.has(r.url)) await c.delete(r);
  for (const n of await caches.keys()) if (n.startsWith(PREFIX) && n !== CACHE) await caches.delete(n);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || !r.url.startsWith(base)) return;
  const p = pathOf(r.url), h = FILES[p]; if (!h || (p === 'index.html') !== (r.mode === 'navigate')) return;
  e.respondWith(file(r.mode === 'navigate' ? new Request(r.url) : r, p, h).catch(() => fetch(r)));
});
/** the first visit loaded everything before this worker was running: copy those files in from the browser's own cache, no download */
self.addEventListener('message', e => {
  const urls = e.data?.loaded; if (!Array.isArray(urls)) return;
  e.waitUntil(Promise.all(urls.map(async u => { if (!u.startsWith(base)) return; const p = pathOf(u), h = FILES[p]; if (h) try { await file(new Request(u), p, h, 'force-cache'); } catch { } })));
});
