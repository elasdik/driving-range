/* Overhead map of a hole, tee at the bottom and green at the top, painted from the same surface and height rasters the ball rolls on. */
(root => {
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
//            rough          fairway         green           tee             sand             path             water          heavy          beach            rock             fringe          ob
const COL = [[92, 121, 58], [118, 158, 74], [164, 205, 112], [136, 176, 92], [243, 234, 212], [190, 183, 168], [20, 72, 104], [134, 133, 78], [229, 214, 178], [158, 140, 117], [136, 178, 88], [100, 114, 70]], WATER = 6;
const PIEDMONT = { 0: [82, 122, 52], 1: [112, 161, 70], 7: [82, 102, 52], 9: [160, 104, 72], 11: [80, 108, 50] }; // parkland: greener rough, leaf-littered woods, red clay for bare ground
const ROUGHNESS = [.16, .05, .025, .04, .04, .04, .05, .30, .06, .34, .04, .20]; // how mottled each surface is
let noise; // 256 x 256 tile, two octaves
function mottle() {
  if (noise) return noise; let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647, N = 256, a = new Float32Array(N * N), oct = (n, k) => { const g = Float32Array.from({ length: n * n }, r), q = n / N; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * q, y = j * q, x0 = x | 0, y0 = y | 0, f = x - x0, h = y - y0, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n; a[j * N + i] += k * ((g[y0 * n + x0] * (1 - f) + g[y0 * n + x1] * f) * (1 - h) + (g[y1 * n + x0] * (1 - f) + g[y1 * n + x1] * f) * h - .5); } };
  oct(18, 1.1); oct(100, .9); return noise = a;
}
/** B-spline weights of the cells round a point (t = offset from the middle cell's centre): 3 cells, or 5 when a cell covers several pixels and outlines must be rounder */
const spline = (t, wide, o) => { if (!wide) { o[0] = .5 * (.5 - t) ** 2; o[1] = .75 - t * t; o[2] = .5 * (.5 + t) ** 2; return; } for (let k = 0; k < 5; k++) { const a = Math.abs(t - k + 2); o[k] = a < .5 ? 115 / 192 - .625 * a * a + .25 * a ** 4 : a < 1.5 ? (55 + 20 * a - 120 * a * a + 80 * a ** 3 - 16 * a ** 4) / 96 : a < 2.5 ? (5 - 2 * a) ** 4 / 384 : 0; } };
/** what part of the hole fits the canvas: mpp metres per pixel, (x0, z0) the top left corner */
function fit(site, w, h, u, zoom) {
  const { line, green: g, tees } = site.hole; let a, b, c, d, side = 7 * u, top = 17 * u, bot = 11 * u;
  if (zoom === 'green') { const r = g.r * 1.12 + 2.5; [a, b, c, d] = [g.cx - r, g.cx + r, g.cz - r, g.cz + r]; side = top = bot = 4 * u; }
  else { const P = [...line, [g.cx - g.r, g.cz - g.r], [g.cx + g.r, g.cz + g.r], ...Object.values(tees)], X = P.map(p => p[0]), Z = P.map(p => p[1]), m = 13; [a, b, c, d] = [Math.min(...X) - m, Math.max(...X) + m, Math.min(...Z) - 6, Math.max(...Z)]; }
  const mpp = Math.max((b - a) / (w - 2 * side), (d - c) / (h - top - bot)); return { mpp, x0: (a + b) / 2 - mpp * w / 2, z0: (c + d) / 2 - mpp * (h + top - bot) / 2 };
}
/** metres from each water cell to the nearest land, on a coarse grid (two-pass chamfer) */
function shore(site) {
  const { codes, tw, th, res } = site, k = Math.max(1, Math.round((site.W * site.D > 1.5e5 ? 2 : 1) / res)), w = Math.ceil(tw / k), h = Math.ceil(th / k), s = k * res, d = new Float32Array(w * h); let any = false;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (codes[j * k * tw + i * k] === WATER) { d[j * w + i] = 1e3; any = true; } if (!any) return null;
  const t = (i, j, a, b, c) => { const p = i + a, q = j + b; if (p >= 0 && q >= 0 && p < w && q < h) { const v = d[q * w + p] + c; if (v < d[j * w + i]) d[j * w + i] = v; } }, e = s * 1.414;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (d[j * w + i]) { t(i, j, -1, 0, s); t(i, j, 0, -1, s); t(i, j, -1, -1, e); t(i, j, 1, -1, e); }
  for (let j = h; j--;) for (let i = w; i--;) if (d[j * w + i]) { t(i, j, 1, 0, s); t(i, j, 0, 1, s); t(i, j, 1, 1, e); t(i, j, -1, 1, e); }
  return { d, w, h, s };
}
function paint(site, w, h, u, zoom, v) {
  const { X0, Z0, W, D, codes, tw, th, res, H, hw, hh } = site, k = v.mpp > res ? Math.min(3, Math.ceil(v.mpp / res), Math.max(1, Math.floor(Math.sqrt(3.6e5 / (w * h))))) : 1; // small maps are painted finer, then shrunk: that is the antialiasing
  const iw = w * k, ih = h * k, step = v.mpp / k, img = new ImageData(iw, ih), px = img.data, sh = shore(site), N = mottle(), near = zoom === 'green', sea = site.sea !== false, tone = root.HoleMap?.season, C0 = (site.region === 'piedmont' ? COL.map((c, i) => PIEDMONT[i] || c) : COL).map((c, i) => tone?.surf?.[i] || c), fine = v.mpp < res, sharp = Math.max(1, res / step), wt = new Float32Array(16), rd = fine ? 2 : 1, n2 = rd * 2 + 1, wx = new Float32Array(5), wz = new Float32Array(5);
  // hillshade, lit from the top left; greens are exaggerated in the close-up so the slopes show
  const hx = (hw - 1) / W, hz = (hh - 1) / D, i0 = clamp(Math.floor((v.x0 - X0) * hx) - 1, 1, hw - 2), i1 = clamp(Math.ceil((v.x0 + w * v.mpp - X0) * hx) + 2, 1, hw - 2), j0 = clamp(Math.floor((v.z0 - Z0) * hz) - 1, 1, hh - 2), j1 = clamp(Math.ceil((v.z0 + h * v.mpp - Z0) * hz) + 2, 1, hh - 2), sw = i1 - i0 + 1, sH = j1 - j0 + 1, shade = new Float32Array(sw * sH), ex = near ? 3.2 : 1.5;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * hw + i, a = (H[q + 1] - H[q - 1]) * hx / 2 * ex, b = (H[q + hw] - H[q - hw]) * hz / 2 * ex; shade[(j - j0) * sw + i - i0] = clamp(1 + ((.5 * a + .5 * b + .707) / Math.sqrt(1 + a * a + b * b) / .707 - 1) * .75, .6, 1.32); }
  // cells with another surface close by; everywhere else one lookup will do
  const a0 = clamp(Math.floor((v.z0 - Z0) / res) - 1, rd, th - rd - 1) * tw, a1 = clamp(Math.ceil((v.z0 + h * v.mpp - Z0) / res) + 1, rd, th - rd - 1) * tw + tw, mixed = new Uint8Array(a1 - a0), xa = clamp(Math.floor((v.x0 - X0) / res) - 1, rd, tw - rd - 1), xb = clamp(Math.ceil((v.x0 + w * v.mpp - X0) / res) + 1, rd, tw - rd - 1);
  for (let l = a0; l < a1; l += tw) for (let i = xa; i <= xb; i++) { const m = l + i, c = codes[m]; look: for (let p = -rd; p <= rd; p++) for (let q = m + p * tw - rd, e = q + n2; q < e; q++) if (codes[q] !== c) { mixed[m - a0] = 1; break look; } }
  for (let y = 0, o = 0; y < ih; y++) {
    const z = v.z0 + (y + .5) * step, cz = clamp((z - Z0) / res, rd, th - rd - .001), j = cz | 0, rj = j * tw, sz = clamp((z - Z0) * hz - j0, 0, sH - 1.001), sj = sz | 0, gz = sz - sj, nz = z * 2 + 4096, nj = nz | 0, nf = nz - nj; spline(cz - j - .5, fine, wz);
    for (let x = 0; x < iw; x++, o += 4) {
      const X = v.x0 + (x + .5) * step, cx = clamp((X - X0) / res, rd, tw - rd - .001), i = cx | 0, m = rj + i, c = codes[m], sx = clamp((X - X0) * hx - i0, 0, sw - 1.001), si = sx | 0, gx = sx - si, q = sj * sw + si, lit = (shade[q] * (1 - gx) + shade[q + 1] * gx) * (1 - gz) + (shade[q + sw] * (1 - gx) + shade[q + sw + 1] * gx) * gz, nx = X * 2 + 4096, ni = nx | 0, nt = (a, b) => N[(b & 255) * 256 + (a & 255)], ng = nx - ni, n = fine ? (nt(ni, nj) * (1 - ng) + nt(ni + 1, nj) * ng) * (1 - nf) + (nt(ni, nj + 1) * (1 - ng) + nt(ni + 1, nj + 1) * ng) * nf : nt(ni, nj);
      let r = 0, g = 0, b = 0, sum = 0;
      const add = (t, a) => {
        const C = C0[t]; let f = (1 + n * ROUGHNESS[t]) * (t === 4 ? .5 + lit * .5 : t === 2 && near ? clamp(lit * 1.6 - .6, .74, 1.13) : lit), R = C[0], G = C[1], B = C[2];
        if (t === WATER) { let e = 60; if (sh) { const p = clamp((X - X0) / sh.s - .5, 0, sh.w - 1.001), l = clamp((z - Z0) / sh.s - .5, 0, sh.h - 1.001), p0 = p | 0, l0 = l | 0, P = p - p0, L = l - l0, d = sh.d, I = l0 * sh.w + p0; e = (d[I] * (1 - P) + d[I + 1] * P) * (1 - L) + (d[I + sh.w] * (1 - P) + d[I + sh.w + 1] * P) * L; } e = Math.max(0, e + n * (sea ? 6 : 1)); if (!sea) { const s1 = Math.exp(-e / 2.2); R = 46 + 58 * s1; G = 88 + 56 * s1; B = 106 + 34 * s1; f = 1 + n * .05; } else { const s1 = Math.exp(-e / 15), s2 = e < 3.4 ? (1 - e / 3.4) * .8 : 0; R += (86 - R) * s1; G += (164 - G) * s1; B += (172 - B) * s1; R += (236 - R) * s2; G += (244 - G) * s2; B += (240 - B) * s2; f = 1 + n * .07; } }
        else if (t === 1) f *= Math.sin((X * .5 + z * .866) * .42) > 0 ? 1.045 : .965; // mowing
        else if (t === 2 && near) f *= Math.sin((X * .8 - z * .6) * 2.4) > 0 ? 1.014 : .988;
        r += R * f * a; g += G * f * a; b += B * f * a; sum += a;
      };
      if (!mixed[m - a0]) add(c, 1);
      else { // near an edge: smooth the cells round this pixel, then sharpen to one pixel, so outlines are curves and not steps
        spline(cx - i - .5, fine, wx); wt.fill(0); for (let p = 0; p < n2; p++) for (let q = 0, l = m + (p - rd) * tw - rd; q < n2; q++) wt[codes[l + q]] += wx[q] * wz[p];
        let best = 0; for (let t = 1; t < 12; t++) if (wt[t] > wt[best]) best = t; for (let t = 0; t < 12; t++) if (wt[t]) { const s = t === best ? Math.max(.02, (wt[t] - .5) * sharp + .5) : (wt[t] - .5) * sharp + .5; if (s > 0) add(t, Math.min(1, s)); }
      }
      px[o] = r / sum; px[o + 1] = g / sum; px[o + 2] = b / sum; px[o + 3] = 255;
    }
  }
  const make = (a, b) => { const c = document.createElement('canvas'); c.width = a; c.height = b; return c; }, raw = make(iw, ih); raw.getContext('2d').putImageData(img, 0, 0); let out = raw, ctx = raw.getContext('2d'); if (k > 1) { out = make(w, h); ctx = out.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(raw, 0, 0, w, h); }
  const TX = x => (x - v.x0) / v.mpp, TZ = z => (z - v.z0) / v.mpp, M = 1 / v.mpp, fill = (c, p) => { ctx.fillStyle = c; ctx.fill(p); };
  if (site.buildings?.length) { const roof = new Path2D(), cast = new Path2D(); for (const b of site.buildings) for (const [p, q] of [[roof, 0], [cast, Math.min(b.h || 5, 9) * .45 * M]]) { b.p.forEach(([x, z], i) => p[i ? 'lineTo' : 'moveTo'](TX(x) + q, TZ(z) + q)); p.closePath(); } fill('rgba(14,26,18,.42)', cast); fill('#b3a594', roof); ctx.strokeStyle = 'rgba(255,250,240,.45)'; ctx.lineWidth = Math.max(.6, .35 * M); ctx.stroke(roof); }
  const TREE = [['#25452c', '#3d6238'], ['#2c5030', '#46703c'], ['#586439', '#6f7b48'], ['#36602f', '#588646'], ['#426a33', '#68934d']].map((c, i) => tone?.tree?.[i] || c), T = [...TREE, ...TREE].map(() => [new Path2D(), new Path2D()]), cast = new Path2D(), dot = (p, x, z, r) => { p.moveTo(x + r, z); p.arc(x, z, r, 0, 6.2832); };
  let nth = 0; for (const [x, z, ht, kind] of site.trees || []) { const t = T[(kind === 3 && nth % 3 === 0 ? 4 : kind < 4 ? kind : 0) + (++nth & 1) * 5], X = TX(x), Z = TZ(z), r = Math.max((kind === 2 ? Math.min(2.4, ht * .5) : ht * (kind === 3 ? .34 : .27)) * M, .8 * u); if (X < -r * 2 || Z < -r * 2 || X > w + r || Z > h + r) continue; dot(cast, X + r * .55, Z + r * .55, r); dot(t[0], X, Z, r); dot(t[1], X - r * .26, Z - r * .28, r * .56); }
  fill('rgba(12,26,16,.36)', cast); T.forEach((t, i) => t.forEach((p, k) => fill(TREE[i % 5][k], p))); // two layers of each kind, so the crowns in a wood overlap but stay separate
  return out;
}

const cache = new WeakMap(); // site -> painted maps by size; only the markers are drawn each time
function prepare(canvas, site, zoom) {
  const w = canvas.width, h = canvas.height, css = canvas.clientWidth || 150;
  const u = w / css * clamp(css / 150, .72, 1.35), key = [zoom, w, h, u.toFixed(2), root.HoleMap.season?.key].join();
  let all = cache.get(site);
  if (!all) cache.set(site, all = new Map());
  if (!all.has(key)) {
    if (all.size > 5) all.clear();
    const v = fit(site, w, h, u, zoom);
    all.set(key, { v, u, img: paint(site, w, h, u, zoom, v) });
  }
  return all.get(key);
}
/** o: pin, ball, shots, aim, live, zoom ('green' for the putting close-up). The caller sets canvas.width and height (css size x pixel ratio); marker sizes follow the css width. */
function draw(canvas, site, { pin, ball, shots = [], aim, live, zoom, players, seat, color = '#fff' } = {}) {
  const m = prepare(canvas, site, zoom), { u } = m, { width: w, height: h } = canvas;
  const g = canvas.getContext('2d'), P = (x, z) => [(x - m.v.x0) / m.v.mpp, (z - m.v.z0) / m.v.mpp], disc = (p, r) => { g.beginPath(); g.arc(p[0], p[1], r, 0, 6.2832); }, INK = 'rgba(12,26,18,.62)';
  const path = (pts, col, wd, dash = []) => { if (pts.length < 2) return; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.strokeStyle = INK; g.lineWidth = wd + 1.5 * u; g.setLineDash([]); if (!dash.length) g.stroke(); g.strokeStyle = col; g.lineWidth = wd; g.setLineDash(dash); g.stroke(); g.setLineDash([]); };
  g.lineJoin = g.lineCap = 'round'; g.drawImage(m.img, 0, 0);
  for (const s of shots) path((s.path?.length ? s.path : []).map(p => P(...p)).concat(s.end ? [P(s.end.x, s.end.z)] : []), 'rgba(255,255,255,.86)', 1.1 * u);
  // Historical shot paths stay as lines. Only current balls get markers.
  if (aim && ball) { const a = P(ball.x, ball.z), b = P(aim.x, aim.z), L = Math.hypot(b[0] - a[0], b[1] - a[1]), r = 5 * u, e = L > r ? [b[0] + (a[0] - b[0]) * r / L, b[1] + (a[1] - b[1]) * r / L] : b; g.lineCap = 'butt'; path([a, e], '#fff', 1.4 * u, [4 * u, 3 * u]); g.lineCap = 'round'; disc(b, r); g.strokeStyle = INK; g.lineWidth = 3.2 * u; g.stroke(); g.strokeStyle = '#ffd84a'; g.lineWidth = 1.7 * u; g.stroke(); disc(b, 1.1 * u); g.fillStyle = '#ffd84a'; g.fill(); }
  if (pin) { const [x, y] = P(pin.x, pin.z), q = zoom === 'green' ? 1.35 * u : u; disc([x, y], 1.9 * q); g.fillStyle = '#10231b'; g.fill(); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 13 * q); g.strokeStyle = INK; g.lineWidth = 2.6 * q; g.stroke(); g.beginPath(); g.moveTo(x, y - 13.4 * q); g.lineTo(x + 8.5 * q, y - 10.2 * q); g.lineTo(x, y - 7 * q); g.closePath(); g.lineWidth = 1.6 * q; g.stroke(); g.fillStyle = '#d8362a'; g.fill(); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 13.4 * q); g.strokeStyle = '#fff'; g.lineWidth = 1.2 * q; g.stroke(); }
  if (live) path(live.map(p => P(...p)), '#ffd84a', 1.8 * u);
  if (ball && !players) { const p = P(ball.x, ball.z); disc(p, 3.3 * u); g.strokeStyle = 'rgba(12,26,18,.85)'; g.lineWidth = 2 * u; g.stroke(); g.fillStyle = color; g.fill(); }
  if (players) {
    // Keep the active ball centered. Fan out numbered markers at a shared tee
    // or scramble spot, with a line back to the true position.
    const taken = [], r = 7 * u, margin = r + 3 * u;
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold ' + 11 * u + 'px sans-serif';
    for (const p of players.slice().sort((a, b) => (b.index === seat) - (a.index === seat))) {
      const active = p.index === seat, spot = active && ball ? ball : p, home = P(spot.x, spot.z);
      let x, y;
      for (let i = 0; i <= 24; i++) {
        const a = i * Math.PI / 4, d = Math.ceil(i / 8) * 18 * u;
        x = clamp(home[0] + d * Math.cos(a), margin, w - margin);
        y = clamp(home[1] + d * Math.sin(a), margin, h - margin);
        if (taken.every(q => Math.hypot(q[0] - x, q[1] - y) > 16 * u)) break;
      }
      const pos = [x, y]; taken.push(pos);
      if (Math.hypot(x - home[0], y - home[1]) > r) path([home, pos], p.color, u);
      disc(pos, r); g.strokeStyle = '#10231b'; g.lineWidth = 2 * u; g.stroke();
      if (active) { disc(pos, r + 2 * u); g.strokeStyle = '#fff'; g.lineWidth = 1.7 * u; g.stroke(); }
      disc(pos, r); g.fillStyle = p.color; g.fill();
      g.fillStyle = '#10231b'; g.fillText(String(p.index + 1), x, y + .5 * u);
    }
    g.restore();
  }
}
root.HoleMap = { prepare, draw };
})(globalThis);
