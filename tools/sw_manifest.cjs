// Writes the content hash of every game file into sw.js (its FILES line). Run it last, just before each deploy:  node tools/sw_manifest.cjs
// After deploying, check that what the server sends matches:                                           node tools/sw_manifest.cjs --check https://elasdik.github.io/driving-range/
// A file whose hash is unchanged stays in players' caches; a changed one is downloaded once. A wrong or forgotten manifest is safe:
// the worker caches nothing whose bytes don't match and fetches it from the network as before (it just stops saving downloads).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), dirs = ['js', 'vendor', 'fonts', 'assets'], files = ['index.html', 'style.css'];
const walk = d => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
const list = [...files, ...dirs.flatMap(walk)].filter(f => /\.(html|js|css|woff2|svg|png|jpg|webp|mp3|json|webmanifest)$/.test(f)).sort();
// git (core.autocrlf) stores and serves text files with LF line ends whatever the working copy has, so hash them that way
const bytes = f => { const b = fs.readFileSync(path.join(root, f)); return /\.(html|js|css|svg|json|webmanifest)$/.test(f) ? Buffer.from(b.toString('latin1').replace(/\r\n/g, '\n'), 'latin1') : b; };
const hash = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
if (process.argv[2] === '--check') {
  const url = process.argv[3].replace(/\/?$/, '/'), src = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), FILES = JSON.parse(/^const FILES = (\{.*?\});/m.exec(src)[1]);
  (async () => { let bad = 0; for (const [f, h] of Object.entries(FILES)) { const r = await fetch(url + f), got = hash(Buffer.from(await r.arrayBuffer())); if (got !== h) { bad++; console.log('MISMATCH', f, r.status, got, '!=', h); } } console.log(bad ? `${bad} of ${Object.keys(FILES).length} files differ: those will not be cached` : `all ${Object.keys(FILES).length} files match`); process.exit(bad ? 1 : 0); })();
} else {
  const FILES = Object.fromEntries(list.map(f => [f, hash(bytes(f))]));
  const sw = path.join(root, 'sw.js'), src = fs.readFileSync(sw, 'utf8'), line = /^const FILES = .*$/m;
  if (!line.test(src)) throw new Error('no FILES line in sw.js');
  fs.writeFileSync(sw, src.replace(line, () => `const FILES = ${JSON.stringify(FILES)}; // written by tools/sw_manifest.cjs: path -> sha-256 (first 16 hex)`));
  console.log(`sw.js: ${list.length} files, ${(list.reduce((s, f) => s + fs.statSync(path.join(root, f)).size, 0) / 1e6).toFixed(1)} MB`);
}
