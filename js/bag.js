/* Matt's stand bag: the whole set in it, and headcovers that come off with the club in his hands.
   Everything that never moves on its own is merged: one mesh for bag and covers, one for the clubs, two legs and a soft shadow. */
(() => {
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rad = Math.PI / 180, { clamp, lerp, smoothstep: smooth } = THREE.MathUtils, UP = V(0, 1), LEAN = 19 * rad, LEG = .86;
const pw = (v, p) => Math.sign(v) * Math.abs(v) ** p;

const COVER = { D: ['1', 1], '5W': ['5', .82], '21H': ['21°', .70], '24H': ['24°', .70] };
// Reuse the four long-club fabric panels and sockets. The actual shafts,
// head shapes, club in use and the embroidery follow the player's bag.
const sockets = { '3W': '5W', '7W': '21H', '5H': '24H', 52: '5i', 56: '50', 60: '54' };
const socket = id => sockets[id] || id;
let clubs = Golf.CLUBS;
const number = id => clubs.some(c => c.id === '3W') ?
  ({ D: '1', '5W': '3', '21H': '7', '24H': '5H' })[id] : COVER[id][0];
let selected = { clubs: 'titleist', bag: 'tour', covers: 'match', ball: 'prov1' }, owner = 'Matt Lojko';
// The same original embroidery goes on the clothing, stand bags and covers.
// The second pass on the bag atlas records thread height rather than color.
const teamBag = id => id === 'packGolf' || id === 'panthers';
const coverStyle = () => selected.covers === 'match' && teamBag(selected.bag) ? selected.bag : selected.covers;
function teamBadge(g, id, x, y, size, relief = false) {
  g.save();
  g.translate(x, y); g.scale(size / 100, size / 100);
  const ink = (color, height) => relief ? `rgb(${height},155,0)` : color;
  const shape = (d, color) => { g.fillStyle = color; g.fill(new Path2D(d)); };
  const black = ink('#0b1119', 144), white = ink('#ffffff', 230), silver = ink(Players.PANTHERS.silver, 178);
  if (id === 'packGolf') {
    const red = ink('#cc0018', 190);
    // Shield with a white keyline, crossed irons and a ball.
    const shield = 'M0 -49L45 -38V-6Q45 29 0 49Q-45 29 -45 -6V-38Z';
    for (const [scale, color] of [[1, black], [.94, white], [.88, red], [.79, black]]) {
      g.save(); g.scale(scale, scale); shape(shield, color); g.restore();
    }
    shape('M-44 -28H44V1H-44Z', white);
    shape('M-42 -26H42V-1H-42Z', red);
    g.fillStyle = white; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 21px Arial, sans-serif'; g.fillText('NC STATE', 0, -12, 78);
    for (const side of [-1, 1]) {
      g.save(); g.scale(side, 1);
      shape('M-22 6L-19 4L13 26L18 23Q22 22 20 27L15 32L10 28Z', white);
      g.restore();
    }
    g.fillStyle = white; g.beginPath(); g.arc(0, 8, 5, 0, Math.PI * 2); g.fill();
  } else {
    const blue = ink(Players.PANTHERS.blue, 185);
    // Front-facing cat with swept ears, cheek stripes and two white fangs.
    const outline = 'M0 -37L21 -34Q45 -53 47 -40Q50 -31 42 -18L49 2L39 0L45 16L26 24L19 39L0 47L-19 39L-26 24L-45 16L-39 0L-49 2L-42 -18Q-50 -31 -47 -40Q-45 -53 -21 -34Z';
    for (const [scale, color] of [[1, white], [.94, blue], [.84, black]]) {
      g.save(); g.scale(scale, scale); shape(outline, color); g.restore();
    }
    for (const side of [-1, 1]) {
      g.save(); g.scale(side, 1);
      shape('M24 -25L37 -34L33 -18Z M7 -23L24 -26L32 -15L18 -20L4 -10Z M32 -6L18 4L37 1L18 13L11 9Z', blue);
      shape('M6 -5L27 -13L16 -3L9 -2Z M8 20L16 18L10 32Z', white);
      shape('M2 12L11 8L21 15L12 14L0 17Z M1 33L8 31L0 37Z', silver);
      g.restore();
    }
    shape('M-8 4L0 2L8 4L0 11Z', blue);
  }
  g.restore();
}
// Interlocking Block S, with the white keyline stitched around each letter.
function blockS(a, x, y, height) {
  const s = 'M18 1H82L99 18V36H76V23H24V43H83L99 59V101L82 118H18L1 101V83H24V96H76V76H17L1 60V18Z';
  const n = 'M27 20H36L64 41V20H73V52H64L36 31V52H27Z';
  const c = 'M34 67H66L73 72V81H64V76H36V94H64V89H73V98L66 103H34L27 98V72Z';
  a.both(g => {
    g.save();
    g.translate(x, y); g.scale(height / 134, height / 134); g.translate(-50, -59);
    const thread = (color, relief) => g === a.A ? color : `rgb(${relief},165,0)`;
    const outline = new Path2D('M16 -6H84L106 16V43H89L106 57V103L84 125H16L-6 103V76H10L-6 62V16Z');
    g.fillStyle = thread('#17161a', 120); g.fill(outline);
    g.lineJoin = 'miter'; g.lineWidth = 5;
    for (const path of [s, n, c]) {
      const letter = new Path2D(path);
      g.strokeStyle = thread('#ffffff', 210); g.stroke(letter);
      g.fillStyle = thread('#cc1026', 170); g.fill(letter);
    }
    g.restore();
  });
}
// The same sewn panels wrap both sides of the club. Draw into the existing
// color and relief atlas so changing the set needs no extra files or draw calls.
function coverArt(a, style, id) {
  const cell = a.cells['c' + id], [x, y, w, h] = cell;
  const wolf = style === 'wolfpack', dark = '#10141a', light = '#faf9f1';
  const fsu = style === 'fsu', panthers = style === 'panthers';
  const accent = fsu ? Players.FSU.gold : panthers ? Players.PANTHERS.blue : wolf || style === 'packGolf' ? '#cc0018' : '#f9aa20';
  const base = fsu ? Players.FSU.garnet : wolf ? accent : dark;
  a.pen(base, .73).fill(...cell);
  const oval = (color, cx, cy, rx, ry, angle = 0) => a.pen(color, .7, 0, .62).both(g => {
    g.beginPath(); g.ellipse(cx, cy, rx, ry, angle, 0, 2 * Math.PI); g.fill();
  });
  const edge = id === 'PT' ? 12 : 23;
  for (const v of [edge, h - edge]) {
    a.pen(light, .52, 0, .65).fill(x, y + v - 5, w, 10);
    a.pen(wolf ? dark : accent, .56, 0, .72).fill(x, y + v - 2, w, 4);
  }
  for (let i = 64; i < w; i += 128) {
    const cx = x + i, cy = y + h * .5 - (id === 'PT' ? 0 : 11);
    // The putter has a wide, shallow face, unlike the round wood covers.
    if (id === 'PT') a.both(g => { g.save(); g.translate(cx, cy); g.scale(.38, 1); g.translate(-cx, -cy); });
    if (teamBag(style)) {
      a.both(g => teamBadge(g, style, cx, cy - (id === 'PT' ? 0 : 3), id === 'PT' ? 82 : 88, g === a.B));
      if (id !== 'PT') a.pen(light, .55, 0, .85).text(panthers ? 'PANTHERS' : 'WOLFPACK', cx, cy + 46, 14, 84, 0, '900');
    } else if (fsu) {
      a.pen('#401421', .59, 0, .4).text('FSU', cx + 1, cy + 2, 56, 98, 0, '900');
      a.pen(accent, .52, 0, .85).text('FSU', cx, cy, 56, 98, 0, '900');
      for (const dy of [-30, 30]) a.pen(accent, .56, 0, .7).fill(cx - 42, cy + dy, 84, 3);
    } else if (wolf) {
      const h = id === 'PT' ? 85 : 89;
      blockS(a, cx, cy - (id === 'PT' ? 0 : 5), h);
      if (id !== 'PT') a.pen(light, .62, 0, .8).text('WOLFPACK', cx, cy + 46, 14, 80);
    } else {
      // Tuxedo bib, white cheeks and a two-tone bill.
      oval(light, cx, cy + 21, 34, 28);
      for (const side of [-1, 1]) {
        oval(light, cx + side * 16, cy - 7, 26, 34, side * .28);
        oval(dark, cx + side * 18, cy - 10, 6.7, 9);
        oval('#fff', cx + side * 18 - 1.6, cy - 13, 2.6, 3);
        oval('#fac8aa', cx + side * 28, cy + 3, 6, 3);
      }
      oval('#dc6b13', cx, cy + 6, 13, 9);
      oval(accent, cx, cy + 3, 15, 7);
      oval('#ffe096', cx - 3, cy + 1, 6, 1.5);
      for (const side of [-1, 1]) oval(accent, cx + side * 9, cy + 31, 9, 6, -side * .35);
      oval('#db7411', cx, cy + 31, 4, 4);
    }
    if (id === 'PT') a.both(g => g.restore());
    else a.pen(light, .62, 0, .75).text(number(id), cx, y + 147, 25, 56);
  }
  a.grain(cell, .15, .035, .085);
}
let kit = null; const atlas = () => kit ??= new Golf.Atlas(1024, {
  wrap: [0, 32, 1024, 416], cD: [0, 448, 256, 192], c5W: [256, 448, 256, 192], c21H: [512, 448, 256, 192], c24H: [768, 448, 256, 192],
  side: [0, 640, 160, 384], ball: [160, 640, 256, 224], front: [416, 640, 160, 160], name: [576, 640, 256, 80], knit: [576, 720, 128, 128], cPT: [704, 720, 128, 128], towel: [832, 640, 128, 256], flipper: [960, 640, 64, 216], strap: [160, 960, 512, 64], cuff: [160, 864, 512, 96] },
{ black: ['#131416', .62, 0], rubber: ['#0f1011', .85, 0], red: ['#b5121b', .5, 0], white: ['#e6e5e0', .55, 0], alloy: ['#1c1e21', .34, .7], steel: ['#c9cdd0', .22, 1], hole: ['#050505', 1, 0], cloth: ['#1a1b1e', .92, 0] },
a => {
  a.nameplate = () => {
    const [, , base, piping] = Players.bagStyles[selected.bag], [x, y, w, h] = a.cells.name;
    a.pen(base, .55).fill(x, y, w, h);
    a.pen(piping, .5, 0, .6).fill(x, y, w, 4).fill(x, y + h - 4, w, 4);
    a.pen('#f1f0ea', .6, 0, .75).text(owner, x + w / 2, y + h / 2, 44, w - 26);
    if (a.mat) a.mat.map.needsUpdate = a.mat.bumpMap.needsUpdate = true;
  };
  a.paint = () => {
    const [, W, K, RED] = Players.bagStyles[selected.bag], set = Players.clubSets[selected.clubs];
    const signature = selected.bag === 'titleistBlack', team = teamBag(selected.bag);
    const label = new THREE.Color(W).getHSL({}).l > .32 ? '#101113' : '#faf9f5';
    // The signature bag keeps its own lettering, even with a mixed set of clubs.
    const mark = (x, y, width, height, px, turn = 0) => {
      if (signature) a.both(g => Golf.titleistMark(g, x, y, width, height, turn));
      else if (selected.bag === 'fsu') a.pen(Players.FSU.gold, .55, 0, .8).text('FSU', x, y, height * 1.15, width, turn, '900');
      else if (team) {
        const panthers = selected.bag === 'panthers';
        a.text(panthers ? 'PANTHERS' : 'NC STATE', x, y, px, width, turn, '900');
        if (turn) {
          const stripe = panthers ? Players.PANTHERS.blue : K;
          for (const dx of [-1, 1]) a.pen(stripe, .5, 0, .8).fill(x + dx * 38 - 3, y - width * .46, 6, width * .92);
        }
      }
      else a.text(set.name.toUpperCase(), x, y, px, width, turn);
    };
    a.pen(RED, .5).fill(...a.cells.red);
    a.pen(W, .55).fill(...a.cells.white);
    a.pen(K, .62).fill(...a.cells.black);
    const C = a.cells, zip = (...p) => { a.pen('#050506', .5, 0, .3).line(6, ...p); a.pen('#6d7276', .35, .8, .7).line(1.6, ...p); }, stitch = (col, ...p) => { a.both(g => g.setLineDash([5, 3])); a.pen(col, .8, 0, .72).line(1.4, ...p); a.both(g => g.setLineDash([])); };
    const cloth = (c, col, rough = .72) => { a.pen(col, rough).fill(...c); a.grain(c, .05, .06, .05, 2); const [x, y, w, h] = c; for (let i = 6; i < w; i += 6) a.both(g => { g.globalAlpha = .10; }).pen('#000', .8, 0, .2).fill(x + i, y, 1, h); for (let j = 6; j < h; j += 6) a.fill(x, y + j, w, 1); a.both(g => { g.globalAlpha = 1; }); };
    { // body, wrapped round once: u 0 and 1 at the front, .5 at the straps
      const [x, y, w, h] = C.wrap; cloth(C.wrap, W); const U = u => x + u * w; for (const [u0, u1] of [[0, .085], [.36, .64], [.915, 1]]) { cloth([U(u0) | 0, y, (u1 - u0) * w | 0, h], K); }
      for (const u of [.085, .36, .64, .915]) { a.pen(RED, .5, 0, .8).fill(U(u) - 3, y, 6, h); stitch('#8a8a86', [U(u) - 9, y], [U(u) - 9, y + h]); stitch('#8a8a86', [U(u) + 9, y], [U(u) + 9, y + h]); } a.pen(K, .6).fill(x, y + h - 26, w, 26); a.pen(RED, .5, 0, .8).fill(x, y + h - 31, w, 5); }
    { const [x, y, w, h] = C.side; cloth(C.side, W); a.pen(K, .7).fill(x, y + h - 74, w, 74); a.pen(RED, .5, 0, .75).fill(x, y + h - 80, w, 6); a.pen(signature ? '#fff' : label, .55, 0, .68); mark(x + w * .56, y + (h - 80) / 2 + 4, h - 120, 110, 66, -Math.PI / 2); zip([x + 22, y + h - 92], [x + 22, y + 34], [x + 40, y + 16], [x + w - 16, y + 16]); stitch('#9a9a95', [x + 7, y + 4], [x + 7, y + h - 4]); stitch('#9a9a95', [x + w - 7, y + 4], [x + w - 7, y + h - 4]); }
    { const [x, y, w, h] = C.ball; cloth(C.ball, K); zip([x + 26, y + h - 40], [x + 26, y + 40], [x + 44, y + 24], [x + w - 44, y + 24], [x + w - 26, y + 40], [x + w - 26, y + h - 40]); a.pen(signature ? '#fff' : '#f7f7f2', .5, 0, .7); mark(x + w / 2, y + h * .52, 176, 46, 40); a.pen(RED, .5, 0, .7).fill(x + 50, y + h * .68, w - 100, 5); }
    { const [x, y, w, h] = C.front; cloth(C.front, K); zip([x + 22, y + 26], [x + w - 22, y + 26]); a.pen(RED, .5, 0, .7).fill(x, y + h - 20, w, 8); stitch('#77777a', [x + 10, y + 12], [x + w - 10, y + 12]); }
    if (team) {
      const [x, y, w] = C.front;
      a.both(g => teamBadge(g, selected.bag, x + w / 2, y + 83, 100, g === a.B));
    }
    a.nameplate();
    const [fx, fy, fw, fh] = C.flipper;
    a.pen('#202731', .84).fill(fx, fy, fw, fh);
    for (const dx of [3, 31, 60]) stitch('#777e86', [fx + dx, fy], [fx + dx, fy + fh]);
    a.grain(C.flipper, .21, .05, .08);
    a.covers = () => {
      const theme = coverStyle(), custom = theme !== 'match';
      const band = { fsu: Players.FSU.garnet, penguin: '#f9aa20', wolfpack: '#cc0018',
        packGolf: '#cc0018', panthers: Players.PANTHERS.blue }[theme] || RED;
      const trim = theme === 'fsu' ? Players.FSU.gold : theme === 'panthers' ? Players.PANTHERS.silver : custom ? '#f8f8f6' : W;
      { const [x, y, w, h] = C.knit; a.pen('#0f1012', .95, 0, .2).fill(x, y, w, h); for (let i = 0; i < 16; i++) for (let j = 0; j < 22; j++) { const X = x + i * 8 + 4, Y = y + j * 6, c = j % 22 < 4 ? trim : j % 22 < 6 ? band : '#1c1d20'; a.pen(c, .95, 0, .75).line(2.4, [X - 3, Y], [X, Y + 4], [X + 3, Y]); } }
      if (custom) {
        for (const id of [...Object.keys(COVER), 'PT']) coverArt(a, theme, id);
      } else {
        for (const id in COVER) { // leather: black, a white band with the number, red piping
          const c = C['c' + id], [x, y, w, h] = c; a.pen(K, .46).fill(...c); a.grain(c, .10, .10, .06); a.pen('#ebe9e3', .5).fill(x, y + 62, w, 84); a.grain([x, y + 62, w, 84], .08, .08, .03); a.pen(RED, .45, 0, .7).fill(x, y + 55, w, 8).fill(x, y + 145, w, 8); for (const j of [50, 158]) stitch('#c9c8c2', [x, y + j], [x + w, y + j]);
          for (const u of [0, .5, 1]) a.pen('#0d0e10', .5, 0, .3).fill(x + u * w - 1, y, 2, h); for (const u of [.25, .75]) a.pen('#131416', .5, 0, .62).text(number(id), x + u * w, y + 105, id === 'D' || id === '5W' ? 84 : 62, 104); }
        { const [x, y, w, h] = C.cPT; a.pen(K, .46).fill(x, y, w, h); a.grain(C.cPT, .10, .10, .06); a.pen('#ebe9e3', .5, 0, .6).text(set.stamp.toUpperCase(), x + w / 2, y + h * .5, 25, w - 22); a.pen(RED, .45, 0, .7).fill(x, y + h * .72, w, 5); stitch('#c9c8c2', [x + 4, y + 8], [x + w - 4, y + 8]); }
      }
      if (a.mat) a.mat.map.needsUpdate = a.mat.bumpMap.needsUpdate = true;
    };
    a.covers();
    { const [x, y, w, h] = C.towel; a.pen('#ecebe6', .97).fill(x, y, w, h); a.grain(C.towel, .5, .02, .10); a.pen(RED, .95, 0, .45).fill(x, y + h - 46, w, 10); a.pen(K, .95, 0, .45).fill(x, y + h - 32, w, 5).fill(x, y + h - 56, w, 5); a.pen(K, .95, 0, .4); mark(x + w / 2, y + h - 82, w - 20, 24, 24); }
    { const [x, y, w, h] = C.strap; cloth(C.strap, K, .85); for (const j of [8, h - 9]) stitch('#8f8f8c', [x, y + j], [x + w, y + j]); a.pen(RED, .5, 0, .7).fill(x + 150, y, 5, h).fill(x + 356, y, 5, h); }
    { const [x, y, w, h] = C.cuff; a.pen('#17181b', .5).fill(x, y, w, h); a.grain(C.cuff, .05, .08, .05); a.pen(RED, .5, 0, .7).fill(x, y + h - 9, w, 6); a.pen(signature ? '#fff' : '#eceae4', .5, 0, .65); for (const u of [.25, .75]) mark(x + u * w, y + h * .44, 170, 65, 38); }
    if (a.mat) a.mat.map.needsUpdate = a.mat.bumpMap.needsUpdate = true;
  };
  a.paint();
}, 1.6);

/** the bag leans towards +x on its two legs; the foot of it stays flat. Built upright, then bent over. */
const bend = v => { const a = LEAN * smooth(v.y, 0, .07), c = Math.cos(a), s = Math.sin(a), x = v.x; v.x = x * c + v.y * s; v.y = v.y * c - x * s; };
const tilt = new THREE.Matrix4().makeRotationZ(-LEAN);
/** the body's own shape: distance out along angle q (0 front, 90 side) at height y */
const girth = (q, y) => { const c = Math.abs(Math.cos(q)), s = Math.abs(Math.sin(q)), n = 2.7, k = 1 + .06 * smooth(y, .45, .85) - .03 * Math.sin(clamp(y / .8, 0, 1) * Math.PI); return k / ((c / .112) ** n + (s / .122) ** n) ** (1 / n); };
const on = (q, y, out = 0) => { const r = girth(q, y) + out; return [Math.cos(q) * r, y, Math.sin(q) * r]; };

/** a padded pocket on the body: centre angle, half width (rad), from y0 up to y1, this deep */
function pad(f, q0, hw, y0, y1, deep, cell, n = 12, taper = 0) {
  const g = [...Array(n + 1)].map((_, i) => Math.sin((i / n * 2 - 1) * Math.PI / 2)), e = t => (1 - Math.abs(t) ** 5) ** .45; f.patch(g.map(v => g.map(u => { const k = e(u) * e(v); return [...on(q0 - u * hw * (1 - taper * Math.max(0, v)), lerp(y0, y1, (v + 1) / 2), deep * k * (1 - .25 * v) - .004 * (1 - k)), .55 + .45 * Math.min(1, k * 1.6), (u + 1) / 2, (1 - v) / 2]; })), cell, [0, (y0 + y1) / 2, 0]);
}
/** a flat or round tube along points; w, t: half width and half thickness, side: the way the width runs */
function tube(f, pts, w, t, cell, n = 8, side = V(0, 0, 1), seg = 14) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), rows = []; for (let i = 0; i <= seg; i++) { const p = c.getPoint(i / seg), d = c.getTangent(i / seg), s = side.clone().addScaledVector(d, -side.dot(d)).normalize(), o = d.clone().cross(s), e = i === 0 || i === seg ? .6 : 1; rows.push([...Array(n + 1)].map((_, j) => { const q = j / n * 2 * Math.PI, a = pw(Math.cos(q), .7) * w * e, b = pw(Math.sin(q), .7) * t * e; return [p.x + s.x * a + o.x * b, p.y + s.y * a + o.y * b, p.z + s.z * a + o.z * b, 1, i / seg, .5 + Math.cos(q) * .48]; })); }
  f.patch(rows, cell, 1);
}
/** a soft-edged block */
function block(f, c, h, cell, n = 8, uv = false, p = .35) { const rows = []; for (let i = 0; i <= n; i++) { const v = (i / n - .5) * Math.PI; rows.push([...Array(n * 2 + 1)].map((_, j) => { const u = j / n * Math.PI, x = pw(Math.cos(v), p) * pw(Math.cos(u), p), y = pw(Math.sin(v), p), z = pw(Math.cos(v), p) * pw(Math.sin(u), p); return [c[0] + x * h[0], c[1] + y * h[1], c[2] + z * h[2], 1, ...(uv ? [.5 + x * Math.sign(z || 1) * .49, .5 - y * .49] : [])]; })); } f.patch(rows, cell, c); }

function shell(f) {
  const N = 40, ring = (y, out, s) => [...Array(N + 1)].map((_, i) => { const q = i / N * 2 * Math.PI; return [...on(q, y, out), s ?? 1, i / N, 1 - clamp((y - .03) / .77, 0, 1)]; }), Q = Math.PI / 2;
  f.patch([.035, .07, .11, .18, .26, .34, .42, .50, .58, .66, .73, .79].map(y => ring(y, 0)), 'wrap', [0, .4, 0]);
  f.patch([ring(0, -.12), ring(0, .001), ring(.006, .008), ring(.030, .010), ring(.045, .008), ring(.050, 0)], 'rubber', [0, .02, 0]); // moulded foot
  const lip = q => .885 - .014 * Math.cos(q), cuff = rows => rows.map(([t, out, s]) => [...Array(N + 1)].map((_, i) => { const q = i / N * 2 * Math.PI, y = lerp(.775, lip(q), t); return [...on(q, y, out), s ?? 1, 1 - i / N, 1 - clamp(t, 0, 1)]; }));
  f.patch(cuff([[0, -.002], [0, .006], [.12, .011], [.5, .013], [.88, .015], [.97, .012], [1, .006]]), 'cuff', [0, .8, 0]); f.patch(cuff([[1, .006], [1, .001], [.95, -.004], [.6, -.007, .5], [.1, -.008, .12]]), 'black', -1); f.patch([ring(.79, -.007, .1), ring(.79, -.11, .1)], 'hole', [0, .5, 0]);
  for (const x of [-.058, 0, .052]) block(f, [x, .862, 0], [.007, .020, .112], 'cloth', 6); block(f, [0, .860, 0], [.104, .018, .006], 'cloth', 6); // dividers
  pad(f, 0, 50 * rad, .055, .335, .072, 'ball', 14); pad(f, 0, 33 * rad, .40, .60, .030, 'front', 10);
  for (const s of [-1, 1]) { pad(f, s * 96 * rad, 36 * rad, .07, .665, .034, 'side', 14); f.patch([0, .5, 1].map(v => [...Array(9)].map((_, i) => { const u = i / 8; return [...on(s * 93 * rad + (.5 - u) * .92, lerp(.765, .692, v), .0022), 1, .01 + u * .98, .02 + v * .96]; })), 'name', [0, .7, 0]); }
  for (const u of [.085, .36, .64, .915]) { const q = u * 4 * Q; tube(f, [.05, .25, .45, .62, .775].map(y => on(q, y, .001)), .0032, .0032, 'red', 5, V(0, 0, 1), 8); }
  // carrying straps down the back, grab handle, leg housing
  for (const s of [-1, 1]) { tube(f, [[-.112, .800, s * .030], [-.160, .795, s * .045], [-.205, .68, s * .062], [-.198, .52, s * .060], [-.150, .40, s * .045], [-.108, .335, s * .03]], .029, .0085, 'strap', 10, V(0, 0, 1), 18); block(f, [.110, .800, s * .062], [.017, .024, .013], 'black', 6); }
  tube(f, [[-.02, .875, .128], [-.022, .885, .152], [.012, .888, .158], [.045, .885, .150], [.045, .872, .124]], .010, .006, 'black', 8, V(0, 1, 0), 12);
  // towel over the far side, on its ring
  const Tq = -132 * rad; f.patch([...Array(13)].map((_, j) => [...Array(13)].map((_, i) => { const u = i / 12 * 2 - 1, v = j / 12, edge = (1 - u ** 8) ** .5 * (1 - (v * 2 - 1) ** 12) ** .5, sp = lerp(.10, .30, smooth(v, 0, .30)), fold = Math.sin(u * 7 + v * 1.4) * .5 + .5; return [...on(Tq + u * sp + .03 * Math.sin(v * 5), .760 - v * .43, (.010 + .016 * fold * lerp(1.3, 1, v)) * edge - .001), .72 + .28 * fold, (1 - u) / 2, v]; })), 'towel', [0, .55, 0]); block(f, on(Tq, .772, .012), [.012, .008, .012], 'steel', 5);
}

function putterFrame(L) {
  const a = 70 * rad;
  return new THREE.Matrix4().makeBasis(V(Math.cos(a), 0, Math.sin(a)),
    V(Math.sin(a), 0, -Math.cos(a)), V(0, 1, 0)).setPosition(L + .004, -.012, .025);
}
/** headcover, in the club's own frame: knitted neck up the shaft (+x), leather over the head, which hangs back (-y) and out (+z) from the shaft line */
function cover(f, id, L) {
  if (id === 'PT') {
    const m = f.m;
    f.m = m.clone().multiply(putterFrame(L));
    block(f, [0, -.002, 0], [.066, .023, .024], 'cPT', 12, true);
    block(f, [-.036, -.032, .006], [.017, .022, .016], 'black', 8);
    f.m = m;
    return;
  }
  const k = COVER[id][1], N = 24, sec = (x, ry, rz, cy, cz, v, s = 1, wob = 0) => [...Array(N + 1)].map((_, i) => { const q = i / N * 2 * Math.PI, w = 1 + wob * Math.cos(q * 12); return [L + x, cy - Math.cos(q) * ry * w, cz + Math.sin(q) * rz * w, s, 1 - i / N, v]; }), c = [L, -.02, .02];
  f.patch([[-.30, .016, .5], [-.297, .021], [-.26, .0235], [-.21, .024], [-.16, .025], [-.12, .028], [-.095, .033, .7]].map(([x, r, s], i, a) => sec(x * k, r * lerp(1, k, .7), r * lerp(1, k, .7), 0, .002, 1 - i / (a.length - 1), s, .03)), 'knit', c);
  const T = [[-.108, .034, .034, 0, .002, .8], [-.103, .043, .042, -.003, .004], [-.080, .055, .053, -.014, .010], [-.045, .063, .060, -.026, .018], [-.005, .067, .063, -.033, .024], [.035, .067, .063, -.036, .027], [.064, .061, .059, -.036, .028], [.083, .049, .048, -.035, .028], [.094, .030, .030, -.034, .028], [.098, 0, 0, -.034, .028]];
  f.patch(T.map(([x, a, b, y, z, s], i) => sec(x * k, a * k, b * k, y * k, z * k, 1 - i / (T.length - 1), s)), 'c' + id, c);
}

// The flippers are stitched into the shell, with a tapered, padded cross
// section. +X follows the shaft, +Z is the front of the cover.
function wings(f, id, L) {
  const putter = id === 'PT', k = putter ? .60 : COVER[id][1], original = f.m;
  if (putter) {
    f.m = original.clone().multiply(putterFrame(L)).multiply(new THREE.Matrix4().makeRotationZ(Math.PI/2));
    L = 0;
  }
  const base = putter ? 0 : -.030, z = putter ? 0 : .028;
  const root = putter ? .087 : .045, length = putter ? .055 : .070;
  for (const side of [-1, 1]) {
    const rows = [];
    for (let j = 0; j <= 9; j++) {
      const t = j / 9, curve = Math.sin(t * Math.PI) ** .56, width = .026 * curve * (1.2 - t * .46);
      const x = .008 - length * t * (.52 + t * .47), y = root + length * t;
      const ring = [];
      for (let i = 0; i <= 12; i++) {
        const angle = i / 12 * 2 * Math.PI, p = width * Math.cos(angle);
        const depth = .012 * Math.sin(angle) * curve;
        ring.push([L + k * (x + .78 * p), k * (base + side * (y + .62 * p)),
          k * (z + depth + t * .006), .78 + .22 * t, .04 + i / 12 * .92, .04 + t * .92]);
      }
      rows.push(ring);
    }
    f.patch(rows, 'flipper', [L - .018*k, k * (base + side * (root + length/2)), k * z]);
  }
  f.m = original;
}

// where each club stands in the top of the bag, and which way its toe points (degrees, 0 = front, 90 = the side)
const SLOT = { D: [-.086, -.040, -150], '5W': [-.084, .050, 150], '21H': [-.030, -.086, -120], '24H': [-.026, .086, 115], PT: [-.030, .004, 90], '5i': [.022, -.066, -80], '6i': [.018, -.012, -96], '7i': [.022, .060, 82], '8i': [.054, -.078, -60], '9i': [.056, -.020, -84], PW: [.056, .048, 88], 50: [.090, -.046, -70], 54: [.090, .030, 76] };

// The 4 iron occupies the open space between the hybrid and long irons.
SLOT['4i'] = [-.027, .072, 114];

function build(clubs) {
  const at = atlas(), f = new Golf.Forge(at), root = new THREE.Group(), parts = { on: {}, off: {}, club: {} }, take = (o, id, forge, fn) => { const a = forge.I.length; fn(); o[id] = [a, forge.I.length - a]; };
  f.warp = bend; shell(f); f.warp = null;
  const fins = [];
  function dressed(c) {
    cover(f, socket(c.id), c.len);
    const start = f.I.length;
    wings(f, socket(c.id), c.len);
    fins.push([start, f.I.length - start]);
  }
  const seat = c => { const [x, z, q] = SLOT[socket(c.id)], y = c.id === 'PT' ? .115 : .085, d = V(x * .45, .87 - y, z * .45).normalize(), toe = V(Math.cos(q * rad), 0, Math.sin(q * rad)); toe.addScaledVector(d, -toe.dot(d)).normalize(); return new THREE.Matrix4().makeBasis(d, toe.clone().cross(d), toe).setPosition(x - d.x * (.87 - y) / d.y, y, z - d.z * (.87 - y) / d.y).premultiply(tilt); };
  const h = new Golf.Forge(Golf.clubAtlas()), v = V(), nm = new THREE.Matrix3();
  for (const c of clubs) {
    if (!SLOT[socket(c.id)]) continue; const m = seat(c), covered = socket(c.id) in COVER || c.id === 'PT';
    take(parts.club, c.id, h, () => { h.m = m; Golf.shaft(h, c, .78); if (covered) return; const g = Golf.head(c), P = g.attributes.position, N = g.attributes.normal, o = h.P.length / 3; nm.getNormalMatrix(m); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); h.P.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); h.N.push(v.x, v.y, v.z); } for (const x of g.attributes.uv.array) h.U.push(x); for (const x of g.attributes.color.array) h.C.push(x); for (const x of g.index.array) h.I.push(o + x); });
    if (!covered) continue; f.m = m; take(parts.on, c.id, f, () => dressed(c));
    // taken off: clipped to the side of the bag by its neck
    const k = c.id === 'PT' ? .7 : COVER[socket(c.id)][1], p = V(...on(128 * rad, .770, .012 + .030 * k)), out = V(Math.cos(128 * rad), 0, Math.sin(128 * rad)), dn = V(0, -1, 0).addScaledVector(out, .10).normalize(), y = out.clone().negate().addScaledVector(dn, .10).normalize(); // hangs head down, its flat side against the bag
    f.m = new THREE.Matrix4().makeBasis(dn, y.clone().negate(), dn.clone().cross(y.clone().negate())).setPosition(p.x - dn.x * (c.len - .30 * k), p.y - dn.y * (c.len - .30 * k), p.z - dn.z * (c.len - .30 * k)).premultiply(tilt); take(parts.off, c.id, f, () => dressed(c));
  }
  const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; root.add(o); return o; }, body = mesh(f.geometry(), at.mat), set = mesh(h.geometry(), Golf.clubAtlas().mat), full = [body, set].map(o => o.geometry.index.array.slice());
  const lf = new Golf.Forge(at); lf.turn([0, 0, 0], [0, -1, 0], [[-.012, .004], [-.010, .0075], [.05, .0075], [.052, .0062], [LEG - .05, .0056]], 'alloy', 10); lf.turn([0, 0, 0], [0, -1, 0], [[LEG - .055, .006], [LEG - .05, .0095], [LEG - .006, .0115], [LEG, .008], [LEG, 0]], 'rubber', 10); lf.turn([0, 0, 0], [0, -1, 0], [[.40, .0066], [.42, .0066]], 'red', 10); const lg = lf.geometry(), legs = [-1, 1].map(s => { const o = mesh(lg, at.mat); o.position.copy(V(.110, .795, s * .064).applyMatrix4(tilt)); return o; });
  // soft contact shadow under the foot, for days without a sun
  const n = 48, px = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) px[i * 4 + 3] = 255 * (1 - smooth(Math.hypot((i % n + .5) / n * 2 - 1, ((i / n | 0) + .5) / n * 2 - 1), .35, 1)) ** 1.5; const t = new THREE.DataTexture(px, n, n); t.needsUpdate = true;
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(.42, .42).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, map: t, transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); blob.renderOrder = 1; root.add(blob);
  /** the club in Matt's hands is not in the bag; its cover hangs from the side */
  root.setInUse = id => {
    const penguin = selected.covers === 'penguin';
    if (root.inUse === id && root.penguin === penguin) return;
    root.inUse = id; root.penguin = penguin;
    const hide = [penguin ? [] : fins.slice(), []];
    for (const k in parts.off) if (k !== id) hide[0].push(parts.off[k]);
    if (parts.on[id]) hide[0].push(parts.on[id]);
    if (parts.club[id]) hide[1].push(parts.club[id]);
    [body, set].forEach((o, i) => { const x = o.geometry.index; x.array.set(full[i]); for (const [a, c] of hide[i]) x.array.fill(0, a, a + c); x.needsUpdate = true; });
  };
  /** height(dx, dz): the ground round the foot of the bag, in the bag's own axes and relative to it. The bag keeps its lean; the legs find the ground. */
  root.settle = height => {
    const r = .10, gx = (height(r, 0) - height(-r, 0)) / (2 * r), gz = (height(0, r) - height(0, -r)) / (2 * r); blob.position.y = .006; blob.quaternion.setFromUnitVectors(UP, V(-gx, 1, -gz).normalize());
    legs.forEach((o, i) => { const d = V(.80, 0, (i * 2 - 1) * .60), p = o.position; let a = 4 * rad, b = 80 * rad; for (let k = 0; k < 14; k++) { const m = (a + b) / 2, h = Math.sin(m) * LEG; if (p.y - Math.cos(m) * LEG > height(p.x + d.x * h, p.z + d.z * h)) b = m; else a = m; } o.quaternion.setFromUnitVectors(V(0, -1), d.multiplyScalar(Math.sin(a)).setY(-Math.cos(a))); });
  };
  root.setInUse(null); root.settle(() => 0); return root;
}

/* ------------------------------------------------------------------ where it stands */
const BAD = new Set(['green', 'sand', 'water', 'beach', 'rock', 'ob']);
const inside = (P, x, z, m) => { let c = false, near = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, az] = P[i], [bx, bz] = P[j], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); near = Math.min(near, Math.hypot(x - ax - dx * t, z - az - dz * t)); if ((az > z) !== (bz > z) && x < dx * (z - az) / dz + ax) c = !c; } return c || near < m; };
/** room for the bag at x, z? Firm, fairly level ground off the green, clear of trees and walls */
function room(site, x, z, y) {
  for (const [a, b] of [[0, 0], [.7, 0], [-.7, 0], [0, .7], [0, -.7]]) { const q = [x + a, z + b]; if (site.course && (q[0] < site.X0 + 2 || q[0] > site.X0 + site.W - 2 || q[1] < site.Z0 + 2 || q[1] > site.Z0 + site.D - 2) || BAD.has(site.ground(...q).type)) return false; }
  if (site.ground(x, z).ny < .955 || Math.abs(site.height(x, z) - y) > 1.6) return false;
  return !(site.trees || []).some(([a, b, h, k]) => Math.hypot(a - x, b - z) < (k === 2 ? Math.max(1, h * .55) : 1.2)) && !(site.buildings || []).some(b => inside(b.p, x, z, 1.2));
}
let bag = null, spot = null;
// Each stable club array has its own rack of heads and covers. Build on demand.
function model(cache) {
  if (!cache.has(clubs)) cache.set(clubs, build(clubs));
  return cache.get(clubs);
}
const courseBags = new Map(), displayBags = new Map();
/** Sets the bag down for the shot: behind Matt's back, clear of his swing and of the ball's way, or off the green when he putts. It rides in Matt's group, so it comes and goes with him.
    o: { matt, site, at (the ball), aim (degrees), club, putt, narrow (upright phone), title } */
function follow(o) {
  const { matt, site, at } = o;
  if (!bag) { bag = model(courseBags); bag.name = 'bag'; matt.group.add(bag); }
  bag.setInUse(o.club);
  const a = o.aim * rad, hx = Math.sin(a), hz = -Math.cos(a), P = (b, s) => [at.x + hx * b - hz * s, at.z + hz * b + hx * s], local = (x, z) => [(x - at.x) * hx + (z - at.z) * hz, (x - at.x) * -hz + (z - at.z) * hx];
  const free = (x, z) => { const [b, s] = local(x, z); return s < -1.7 && Math.hypot(b, s + .8) > 1.35; };
  if (o.title) spot = { x: o.narrow ? -.50 : -.34, z: -1.5, yaw: 195 * rad, key: 'title' };
  else {
    const key = [site.hole?.n, site.course, at.x.toFixed(1), at.z.toFixed(1), !!o.putt, !!o.narrow].join(); let p = spot?.key === key && (o.putt || free(spot.x, spot.z)) ? spot : null;
    if (!p) {
      // The portrait range camera sits closer than the course camera.
      const tries = [], [b, s] = o.narrow ? [site.course ? 1.7 : 3.4, -1.9] : [1.36, -2.41];
      if (!o.putt) for (const [db, ds] of [[0, 0], [.9, 0], [-.9, 0], [0, -.8], [1.6, -.4], [-1.6, -.4], [.8, -1.6], [-.8, -1.6], [2.4, -1.4], [-2.4, -1.4], [0, -3], [2, -3.2], [-2, -3.2], [0, -4.6], [3.4, -2.6], [-3.4, -2.6]]) tries.push([b + db, s + ds]);
      else for (let r = 2.4; r < 34; r += .8) for (const q of [-95, -112, -130, -146, 95, 112, 130]) tries.push([Math.cos(q * rad) * r, Math.sin(q * rad) * r]); // nearest ground off the green: his side first, then the other, never ahead of the ball
      const t = tries.find(t => { const [x, z] = P(...t); return room(site, x, z, at.y); });
      // Face the side pocket toward the camera behind the ball, with the legs pointing infield.
      if (t) { const [x, z] = P(...t); p = { x, z, yaw: (t[1] < 0 ? 0 : Math.PI) - a - (o.narrow ? 20 * rad : 0), key }; }
    }
    spot = p ? { ...p, key } : null;
  }
  bag.visible = !!spot; if (!spot) return; const { x, z, yaw } = spot, y = site.height(x, z), c = Math.cos(yaw), s = Math.sin(yaw), g = o.title ? { p: V(0, at.y, 0), r: .10 } : { p: matt.group.position, r: matt.group.rotation.y };
  bag.position.set(x, y, z).sub(g.p).applyAxisAngle(UP, -g.r); bag.rotation.y = yaw - g.r; bag.settle((u, w) => site.height(x + u * c + w * s, z - u * s + w * c) - y);
}
// Each ball has its own alignment stripe, model and number. The white base
// lets the player's identifying color show through on the course.
const markings = new Map();
function ballMap(id) {
  if (markings.has(id)) return markings.get(id);
  const ball = Players.balls[id], canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 256);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const x of [128, 384]) {
    g.fillStyle = '#1a2025'; g.font = 'italic 700 19px Georgia';
    g.fillText(ball.brand, x, 110, 104);
    g.fillStyle = ball.ink; g.font = '700 17px Arial';
    g.fillText('1', x, 132);
    g.font = 'bold 10px Arial';
    const text = ball.name.toUpperCase();
    g.fillText(text, x, 155);
    const gap = g.measureText(text).width / 2 + 5;
    for (const side of [-1, 1]) {
      g.fillRect(x + side * gap, 154, side * (65 - gap), 2);
      g.beginPath(); g.moveTo(x + side * 68, 155);
      g.lineTo(x + side * 59, 151); g.lineTo(x + side * 59, 159); g.fill();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  markings.set(id, map);
  return map;
}
function equip(gear, player) {
  const next = Golf.clubsFor(player, gear), name = player.name;
  const layoutChanged = next !== clubs;
  clubs = next;
  const repaint = selected.clubs !== gear.clubs || selected.bag !== gear.bag;
  const newOwner = owner !== name, newCovers = layoutChanged || selected.covers !== gear.covers;
  selected = { ...gear };
  owner = name;
  Golf.clubAtlas().brand(Players.clubSets[gear.clubs]);
  if (repaint && kit) kit.paint();
  else if (kit) {
    if (newOwner) kit.nameplate();
    if (newCovers) kit.covers();
  }
  if (layoutChanged && bag) {
    const old = bag;
    bag = model(courseBags);
    bag.name = 'bag';
    bag.position.copy(old.position);
    bag.quaternion.copy(old.quaternion);
    bag.visible = old.visible;
    old.parent?.add(bag);
    old.removeFromParent();
    bag.setInUse(old.inUse);
  }
  if (newCovers) {
    if (bag) bag.setInUse(bag.inUse);
    if (sample.mesh) sample();
  }
}
function gallery() {
  const set = Players.clubSets[selected.clubs], ball = Players.balls[selected.ball];
  const theme = coverStyle(), themed = theme !== 'match', style = Players.headcovers[theme];
  const bagBrand = teamBag(selected.bag) ? Players.headcovers[selected.bag] : set.name;
  return [
    selected.bag === 'titleistBlack' ? ['Bag', 'Titleist stand bag', 'Black · White script and piping'] :
      ['Bag', bagBrand + ' stand bag', (teamBag(selected.bag) ? set.name + ' ' + set.iron : Players.bagStyles[selected.bag][0])
        + ' · ' + (selected.covers === 'match' ? 'Matching' : style) + ' headcovers'],
    ['Covers', (themed ? style : set.name) + ' headcovers', clubs.some(c => c.id === '5W') ?
      'Driver, 5 wood, hybrids and putter' : clubs.some(c => c.id === '4i') ?
        'Driver, hybrid and putter' : 'Driver, 3 wood, 7 wood, 5 hybrid and putter'],
    ['Irons', set.name + ' ' + set.iron + (set.preset === 'david' ? ' (1994)' : ''), set.feel, '7i'],
    ['Putter', set.putter, clubs.at(-1).model === '7s' ? 'Twin-rail mallet · Short slant neck' :
      clubs.at(-1).model === 'ping' ? 'Rounded mallet · Milled face' : 'Blade putter', 'PT'],
    ['Ball', ball.brand + ' ' + ball.name, ball.feel]
  ];
}
/** Draw only when the view changes, using the game renderer and lighting. */
function inspect(canvas, renderer, environment, ballMaterial) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(29, 2, .004, 12);
  const lamp = new THREE.DirectionalLight(0xfff2db, 2.25), light = new THREE.HemisphereLight(0xfffcf1, 0xbdb6a0, .95);
  scene.add(lamp, light); scene.environment = environment; scene.environmentIntensity = .7;
  scene.background = new THREE.Color(0x183a33);
  const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height, pixels = ctx.createImageData(w, h);
  const rt = new THREE.WebGLRenderTarget(w, h, { samples: 2, colorSpace: THREE.SRGBColorSpace });
  const bytes = new Uint8Array(pixels.data.buffer), buttons = canvas.parentElement.querySelectorAll('button');
  let index, item, angle, frame, drag;
  const draw = () => {
    frame = 0;
    const close = index === 1, ball = index === 4, club = index === 2 || index === 3;
    const mallet = index === 3 && ['7s','ping'].includes(clubs.at(-1).model);
    const target = ball ? V() : mallet ? V(.004, .022, -.038) : club ? V(.004, .026, -.01) : close ? V(.34, 1.04, 0) : V(.17, .62, 0);
    const d = ball ? .108 : mallet ? .23 : club ? .185 : close ? 1.03 : 2.73, dy = ball ? .006 : mallet ? .135 : club ? (index === 2 ? .042 : .082) : close ? .34 : .45;
    const x = Math.sin(angle), z = Math.cos(angle);
    cam.position.set(target.x + d*x, target.y + dy, target.z + d*z); cam.lookAt(target);
    lamp.position.set(x*3-z*3, 4, z*3+x*3);
    const prior = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(rt); renderer.render(scene, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, w, h, bytes);
      ctx.putImageData(pixels, 0, 0);
    } finally { renderer.setRenderTarget(prior); }
  };
  function turn(a) { angle += a; if (!frame) frame = requestAnimationFrame(draw); }
  function remove() {
    if (!item) return;
    scene.remove(item);
    if (index === 4) { item.geometry.dispose(); item.material.dispose(); }
    else if (index > 1) item.children[0].geometry.dispose();
  }
  function show(i) {
    remove(); index = i;
    const [, name, detail, id] = gallery()[i];
    if (i === 4) {
      const material = ballMaterial.clone();
      material.map = ballMap(selected.ball);
      item = new THREE.Mesh(new THREE.SphereGeometry(.02135, 64, 48), material);
    } else if (id) {
      const c = clubs.find(c => c.id === id), l = c.lie * rad;
      const m = new THREE.Matrix4().makeBasis(V(-Math.cos(l),0,-Math.sin(l)), V(-Math.sin(l),0,Math.cos(l)), V(0,1)).invert();
      item = Golf.buildClub(c); item.applyMatrix4(m);
      item.position.sub(V(c.len).applyMatrix4(m)).add(V(c.m.heel,c.m.tip,c.m.z).multiplyScalar(.001));
    } else {
      // The displayed set is independent of the club in Matt's hands.
      item = model(displayBags);
      item.setInUse(null);
    }
    scene.add(item);
    buttons.forEach((b,n) => b.setAttribute('aria-pressed', n === i));
    const label = canvas.parentElement.querySelector('figcaption');
    label.firstElementChild.textContent = name; label.lastElementChild.textContent = detail;
    canvas.setAttribute('aria-label', name + '. Drag or use the arrow keys to rotate.');
    angle = [3.65, 3.5, 3.37, 2.92, 0][i]; turn(0);
  }
  buttons.forEach((b,i) => { b.onclick = () => show(i); });
  canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); drag = e.clientX; };
  canvas.onlostpointercapture = () => { drag = null; };
  canvas.onpointermove = e => { if (drag != null) { turn((drag-e.clientX)*.016); drag = e.clientX; } };
  canvas.onkeydown = e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); turn(e.key === 'ArrowRight' ? .25 : -.25); } };
  show(0);
  return { show, dispose() { cancelAnimationFrame(frame); remove(); rt.dispose(); } };
}
function display() { return '<figure class="gear"><nav aria-label="Equipment">' + gallery().map(([label]) => '<button type="button">'+label+'</button>').join('') +
  '</nav><canvas id="gearView" tabindex="0" width="840" height="420"></canvas><figcaption><b></b><span></span></figcaption><small>Drag to rotate</small></figure>'; }
// The wardrobe magnifies the actual driver cover, including its knitted neck.
function sample() {
  if (!sample.mesh) {
    const f = new Golf.Forge(atlas());
    cover(f, 'D', 0);
    sample.shell = f.I.length;
    wings(f, 'D', 0);
    const geo = f.geometry().rotateZ(Math.PI / 2).translate(-.024, .10, -.018);
    sample.mesh = new THREE.Mesh(geo, atlas().mat);
    sample.mesh.name = 'Headcover preview';
  }
  const geo = sample.mesh.geometry;
  geo.setDrawRange(0, selected.covers === 'penguin' ? geo.index.count : sample.shell);
  return sample.mesh;
}
window.Bag = { build, sample, follow, teamBadge, teamBag, get display() { return display(); }, inspect, equip, ballMap, get group() { return bag; }, get spot() { return spot; } };
})();
