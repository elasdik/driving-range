/* Matt's wardrobe: what he can wear, putting it on him, and the panel to choose it. Loaded only when an outfit other than his
   classic one is saved, or the panel opens. Body garments come from js/data/wardrobe.js (tools/build_wardrobe.py); hats are built here,
   round the head that is in js/data/matt.js, whatever its shape. The lettering and marks are drawn here too. */
(() => {
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rad = Math.PI / 180, { clamp, lerp, smoothstep: smooth } = THREE.MathUtils, COL = c => new THREE.Color(c), DATA = 'js/data/wardrobe.js', D2 = THREE.DoubleSide;
const RED = '#cc0000', INK = '#141518', WHITE = '#ffffff', NAVY = '#15233f';
const { blue: BLUE, silver: SILVER, black: BLACK } = Players.PANTHERS;

/* ------------------------------------------------------------------ what there is */
const LOGOS = { none: 'None', mono: 'Monogram', state: 'NC State', pack: 'Wolfpack', block: 'Block S', wolf: 'Wolf',
  packGolf: 'NC State Golf', panthers: 'Panther', carolina: 'Panthers', title: 'Titleist', fsu: 'FSU', admirals: 'Admirals' };
const TEAM = ['none', 'state', 'pack', 'block', 'wolf', 'packGolf', 'panthers', 'carolina', 'title', 'fsu'];
const KINDS = {
  hat: { name: 'Hat', styles: { none: 'No hat', cap: 'Cap', visor: 'Visor', bucket: 'Bucket hat', beanie: 'Beanie' }, logos: [...TEAM, 'admirals'], two: { cap: 'Brim', visor: 'Brim', beanie: 'Fold' } },
  shirt: { name: 'Shirt', styles: { polo: 'Polo', zip: 'Quarter zip', tee: 'T-shirt' }, prints: ['stripe', 'azalea'], logos: ['none', 'mono', ...TEAM.slice(1)], two: { polo: 'Collar', zip: 'Collar and cuffs', tee: 'Neck' } },
  jacket: { name: 'Jacket', styles: { none: 'No jacket', puff: 'Puffy jacket', vest: 'Puffy vest', wind: 'Windbreaker' }, logos: TEAM, two: { puff: 'Trim', vest: 'Trim', wind: 'Collar and cuffs' } },
  legs: { name: 'Bottoms', styles: { shorts: 'Shorts', pants: 'Pants', jog: 'Joggers' }, prints: ['argyle', 'hibiscus', 'stars', 'zebra', 'plaid', 'flamingo'], two: { jog: 'Cuffs' } },
  shoes: { name: 'Shoes', styles: {}, two: { '': 'Accents' } },
  glove: { name: 'Glove', styles: {} } };
const CLASSIC = { hat: { k: 'none', c: RED, d: RED, l: 'block' }, shirt: { k: 'polo', c: WHITE, d: WHITE, l: 'mono' }, jacket: { k: 'none', c: INK, d: INK, l: 'none' }, legs: { k: 'shorts', c: NAVY, d: NAVY }, shoes: { c: WHITE, d: INK }, glove: { c: WHITE } };
const SWATCH = [['Black', INK], ['White', WHITE], ['NC State red', RED], ['Panthers blue', BLUE], ['Panthers silver', SILVER], ['Navy', NAVY], ['Gray', '#8b8f94'], ['Khaki', '#b59f78'], ['Light blue', '#8db7dc'], ['Royal blue', '#1f4aa0'], ['Dark green', '#1d4a35'], ['FSU garnet', Players.FSU.garnet], ['FSU gold', Players.FSU.gold]];
const LOOKS = [
  ['Classic', {}],
  ['NC State game day', { hat: { k: 'cap', c: RED, d: RED, l: 'block' }, shirt: { k: 'polo', c: RED, d: RED, l: 'state' }, legs: { k: 'pants', c: INK, d: INK }, shoes: { c: WHITE, d: RED } }, 'packGolf'],
  ['Titleist tour', { hat: { k: 'cap', c: WHITE, d: WHITE, l: 'title' }, shirt: { k: 'polo', c: WHITE, d: INK, l: 'title' }, legs: { k: 'pants', c: INK, d: INK }, shoes: { c: WHITE, d: INK } }],
  ['Winter', { hat: { k: 'beanie', c: INK, d: INK, l: 'none' }, shirt: { k: 'zip', c: '#8b8f94', d: '#8b8f94', l: 'none' }, jacket: { k: 'puff', c: INK, d: INK, l: 'none' }, legs: { k: 'pants', c: INK, d: INK }, shoes: { c: INK, d: '#8b8f94' } }],
  ['Blue pants', { hat: { k: 'cap', c: NAVY, d: NAVY, l: 'title' }, shirt: { k: 'polo', c: WHITE, d: WHITE, l: 'mono' }, legs: { k: 'pants', c: '#24457c', d: '#24457c' }, shoes: { c: WHITE, d: NAVY } }],
  ['Wolfpack fan', { hat: { k: 'beanie', c: RED, d: WHITE, l: 'none' }, shirt: { k: 'zip', c: WHITE, d: WHITE, l: 'none' }, jacket: { k: 'vest', c: RED, d: INK, l: 'block' }, legs: { k: 'jog', c: '#8b8f94', d: '#8b8f94' }, shoes: { c: RED, d: WHITE } }, 'packGolf'],
  ['FSU game day', Players.fsuOutfit()],
  ['David’s sky blue', Players.davidOutfit()],
  ['John’s white polo', Players.johnOutfit()],
  ['Eddie at the coast', { hat: { k: 'cap', c: '#293342', d: INK, l: 'admirals' },
    shirt: { k: 'polo', c: WHITE, d: WHITE, l: 'none' },
    legs: { k: 'shorts', c: NAVY }, shoes: { c: WHITE, d: WHITE } }],
  ['NC State Golf', {
    hat: { k: 'cap', c: WHITE, d: RED, l: 'packGolf' }, shirt: { k: 'polo', c: INK, d: RED, l: 'packGolf' },
    legs: { k: 'shorts', c: '#dadbdc' }, shoes: { c: WHITE, d: RED } }, 'packGolf'],
  ['Wolfpack quarter zip', {
    hat: { k: 'visor', c: INK, d: RED, l: 'pack' }, shirt: { k: 'zip', c: WHITE, d: RED, l: 'wolf' },
    legs: { k: 'pants', c: '#55575c' }, shoes: { c: INK, d: WHITE }, glove: { c: INK } }, 'packGolf'],
  ['NC State windbreaker', {
    hat: { k: 'bucket', c: INK, l: 'block' }, shirt: { k: 'polo', c: WHITE, l: 'packGolf' },
    jacket: { k: 'wind', c: RED, d: INK, l: 'packGolf' }, legs: { k: 'jog', c: INK, d: RED }, shoes: { c: INK, d: RED } }, 'packGolf'],
  ['Wolfpack tee', {
    hat: { k: 'cap', c: RED, d: INK, l: 'state' }, shirt: { k: 'tee', c: WHITE, d: INK, l: 'packGolf' },
    legs: { k: 'shorts', c: RED }, shoes: { c: WHITE, d: INK } }, 'packGolf'],
  ['Panthers home', {
    hat: { k: 'cap', c: BLACK, d: BLUE, l: 'panthers' }, shirt: { k: 'polo', c: BLACK, d: BLUE, l: 'panthers' },
    legs: { k: 'pants', c: SILVER }, shoes: { c: BLACK, d: BLUE }, glove: { c: SILVER } }, 'panthers'],
  ['Panthers away', {
    hat: { k: 'visor', c: WHITE, d: BLACK, l: 'carolina' }, shirt: { k: 'polo', c: WHITE, d: BLUE, l: 'panthers' },
    legs: { k: 'shorts', c: BLACK }, shoes: { c: WHITE, d: BLUE } }, 'panthers'],
  ['Panthers blue', {
    hat: { k: 'cap', c: SILVER, d: BLACK, l: 'panthers' }, shirt: { k: 'tee', c: BLUE, d: BLACK, l: 'carolina' },
    legs: { k: 'shorts', c: '#252930' }, shoes: { c: BLACK, d: SILVER }, glove: { c: BLACK } }, 'panthers'],
  ['Panthers sideline', {
    hat: { k: 'beanie', c: BLACK, d: BLUE, l: 'panthers' }, shirt: { k: 'zip', c: SILVER, d: BLACK, l: 'carolina' },
    jacket: { k: 'vest', c: BLUE, d: BLACK, l: 'panthers' }, legs: { k: 'jog', c: BLACK, d: BLUE }, shoes: { c: WHITE, d: BLUE } }, 'panthers'],
  ['Electric argyle', {
    hat: { k: 'cap', c: INK, d: '#ff2786', l: 'title' }, shirt: { k: 'polo', c: INK, l: 'title' },
    legs: { k: 'pants', c: '#22153c', print: 'argyle' }, shoes: { c: WHITE, d: '#ff2786' } }, 'daly'],
  ['Island time', {
    hat: { k: 'visor', c: WHITE, l: 'title' }, shirt: { k: 'polo', c: '#00bcb6', d: WHITE, l: 'none' },
    legs: { k: 'pants', c: NAVY, print: 'hibiscus' }, shoes: { c: WHITE, d: '#00bcb6' } }, 'daly'],
  ['Stars & stripes', {
    hat: { k: 'cap', c: RED, d: NAVY, l: 'title' }, shirt: { k: 'polo', c: WHITE, d: NAVY, l: 'title' },
    legs: { k: 'pants', c: '#123271', print: 'stars' }, shoes: { c: WHITE, d: RED } }, 'daly'],
  ['Pink zebra', {
    hat: { k: 'cap', c: INK, l: 'title' }, shirt: { k: 'polo', c: '#ff1687', d: INK, l: 'none' },
    legs: { k: 'pants', c: WHITE, print: 'zebra' }, shoes: { c: INK, d: '#ff1687' } }, 'daly'],
  ['Citrus plaid', {
    hat: { k: 'cap', c: WHITE, d: '#ff8019', l: 'title' }, shirt: { k: 'polo', c: '#ffe52c', l: 'title' },
    legs: { k: 'pants', c: '#ff8316', print: 'plaid' }, shoes: { c: WHITE, d: '#ff8316' } }, 'daly'],
  ['Flamingo bay', {
    hat: { k: 'bucket', c: WHITE, l: 'none' }, shirt: { k: 'polo', c: '#ff656f', l: 'none' },
    legs: { k: 'pants', c: '#48e4df', print: 'flamingo' }, shoes: { c: WHITE, d: '#ff656f' } }, 'daly'],
  ['Sunday red', {
    hat: { k: 'cap', c: INK, l: 'title' }, shirt: { k: 'polo', c: '#cc1126', l: 'none' },
    legs: { k: 'pants', c: INK }, shoes: { c: INK, d: '#414247' } }, 'tour'],
  ['Orange crush', {
    hat: { k: 'cap', c: '#ff6512', l: 'none' }, shirt: { k: 'polo', c: '#ff6512', l: 'none' },
    legs: { k: 'pants', c: '#ff6512' }, shoes: { c: WHITE, d: '#ff6512' } }, 'tour'],
  ['Harbor stripes', {
    hat: { k: 'visor', c: WHITE, l: 'title' }, shirt: { k: 'polo', c: '#669fce', d: WHITE, l: 'none', print: 'stripe' },
    legs: { k: 'pants', c: NAVY }, shoes: { c: WHITE, d: NAVY } }, 'tour'],
  ['Azalea Sunday', {
    hat: { k: 'cap', c: WHITE, l: 'title' }, shirt: { k: 'polo', c: '#f1a4b6', l: 'none', print: 'azalea' },
    legs: { k: 'pants', c: WHITE }, shoes: { c: WHITE, d: '#a36a47' } }, 'tour'],
  ['Pine quarter zip', {
    hat: { k: 'cap', c: '#0c4430', l: 'title' }, shirt: { k: 'zip', c: '#155441', d: '#f6f1d9', l: 'none' },
    legs: { k: 'pants', c: '#d6c79d' }, shoes: { c: '#fff9ea', d: '#815234' } }, 'tour'],
  ['Links layers', {
    hat: { k: 'beanie', c: NAVY, d: '#3d546f', l: 'none' }, shirt: { k: 'zip', c: '#a1c8e5', l: 'none' },
    jacket: { k: 'vest', c: NAVY, d: '#8199b0', l: 'title' }, legs: { k: 'pants', c: '#a7acb3' }, shoes: { c: WHITE, d: NAVY } }, 'tour']
];
const HEX = /^#[0-9a-f]{6}$/i;
/** a whole outfit from whatever was saved: unknown pieces, colours and logos fall back to his classic ones */
function whole(o) {
  const out = {};
  for (const k in CLASSIC) {
    const a = CLASSIC[k], b = o && typeof o[k] === 'object' && o[k] || {}, K = KINDS[k], r = out[k] = { ...a };
    if (Object.hasOwn(K.styles, b.k)) r.k = b.k;
    for (const c of 'cd') if (a[c] && HEX.test(b[c])) r[c] = b[c].toLowerCase(); else if (c === 'd' && a.d && HEX.test(b.c) && k !== 'shoes') r.d = r.c;
    if (K.logos?.includes(b.l)) r.l = b.l;
    if (K.prints?.includes(b.print)) r.print = b.print;
  }
  return out;
}
const same = (a, b) => JSON.stringify(whole(a)) === JSON.stringify(whole(b)), classic = o => same(o, null);
/** does this outfit need the big file? hats, colours and the clothes he already has do not */
const needs = o => { o = whole(o); return o.shirt.k !== 'polo' || o.jacket.k !== 'none' || o.legs.k !== 'shorts'; };
const fetchFor = o => needs(o) && !window.WARDROBE_DATA ? Boot.load(DATA) : Promise.resolve();

/* ------------------------------------------------------------------ cloth */
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d', { willReadFrequently: true }), w, h); return c; };
const lum = hex => { const c = COL(hex); return .3 * c.r ** .45 + .59 * c.g ** .45 + .11 * c.b ** .45; };
/** height (0..1) as a function of place in the tile -> a normal map that repeats every `size` metres; blue holds the height itself, for thread shadows */
function weave(n, size, depth, f) {
  const h = new Float32Array(n * n), a = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = f(x / n, y / n);
  const at = (x, y) => h[((y + n) % n) * n + (x + n) % n], k = depth * n / size / 2; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (at(x + 1, y) - at(x - 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = 1 / Math.hypot(dx, dy, 1), i = (y * n + x) * 4; a[i] = 127.5 - dx * l * 127.5; a[i + 1] = 127.5 - dy * l * 127.5; a[i + 2] = 127.5 + l * 127.5; a[i + 3] = 255; }
  const t = new THREE.DataTexture(a, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.repeat.set(1 / size, 1 / size); t.size = size; t.needsUpdate = true; return t;
}
const S2 = x => Math.sin(x * 2 * Math.PI), fold = x => Math.abs((x % 1 + 1) % 1 - .5) * 2, TILES = {}, TILE = {
  knit: () => weave(64, .0096, .00030, (u, v) => { const c = u * 6, k = fold(c), r = v * 8 + (1 - k) * .5; return .25 + .75 * (1 - k * k * .75) * (.65 + .35 * S2(r)); }), // little v's of jersey
  twill: () => weave(64, .0064, .00014, (u, v) => .5 + .5 * S2(u * 8 + v * 8) * (.8 + .2 * S2(v * 32))), // fine diagonal
  nylon: () => weave(64, .0050, .00005, (u, v) => { const a = u * 12, b = v * 12, o = (Math.floor(a) + Math.floor(b)) & 1; return .5 + .4 * (o ? 1 - fold(a) ** 2 : 1 - fold(b) ** 2) + (u < .06 || v < .06 ? .5 : 0); }), // plain weave with a ripstop grid
  rib: () => weave(64, .0128, .0011, (u, v) => Math.max(0, S2(u * 4)) ** .6 * (.88 + .12 * S2(v * 8))),
  ribbig: () => weave(64, .0240, .0020, (u, v) => Math.max(0, S2(u * 4)) ** .6 * (.86 + .14 * S2(v * 10 + fold(u * 4) * .6))),
  teeth: () => weave(32, .0052, .0009, (u, v) => .5 + .5 * Math.max(-.6, S2(v * 2))) };
const tile = k => TILES[k] ??= TILE[k]();
/** the garment's own folds come from its normal map; this adds the threads, close up, and their tiny shadows */
function threads(m, kind, metres, k = 1) {
  const t = tile(kind), u = { threadT: { value: t }, threadS: { value: new THREE.Vector3(metres[0] / t.size, metres[1] / t.size, k) } }; m.userData.threads = u;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D threadT; uniform vec3 threadS;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 thread = texture2D( threadT, vMapUv * threadS.xy ).xyz * 2. - 1.; diffuseColor.rgb *= 1. - ( 1. - thread.z ) * .8 * threadS.z;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef USE_NORMALMAP_TANGENTSPACE\nnormal = normalize( normal + tbn * vec3( thread.xy * threadS.z, 0. ) );\n#endif');
  };
  m.customProgramCacheKey = () => 'mattCloth1'; return m;
}

/* Fabric prints. One repeating tile per design, shared by the mirror, course and swatches.
   Clear areas let the golfer choose the ground colour. Sizes are in metres on the cut cloth. */
function repeatMotif(g, x, y, draw) {
  for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {
    g.save(); g.translate(x + dx, y + dy); draw(g); g.restore();
  }
}
function flower(g, petals, center) {
  g.fillStyle = petals;
  for (let i = 0; i < 5; i++) {
    g.fill(new Path2D('M0 0 Q-37 -25 -21 -44 Q-9 -57 0 -50 Q13 -61 23 -43 Q30 -26 0 0'));
    g.rotate(Math.PI * .4);
  }
  g.fillStyle = center; g.beginPath(); g.arc(0, 0, 12, 0, 2 * Math.PI); g.fill();
}
const PRINTS = {
  argyle: { name: 'Argyle', size: .215, draw(g) {
    const diamond = new Path2D('M0 -64 L64 0 0 64 -64 0Z');
    for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
      const ink = [['#ff1b87', '#00d9fc'], [null, '#ffe226'], ['#8ade16', '#ff1b87'], ['#00d9fc', null]][r][c];
      if (ink) repeatMotif(g, c * 128 + (r % 2) * 64, r * 64, () => { g.fillStyle = ink; g.fill(diamond); });
    }
    for (const [color, width] of [[INK, 5], [WHITE, 2]]) {
      g.strokeStyle = color; g.lineWidth = width;
      for (let x = -256; x <= 512; x += 128) {
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 256, 256); g.moveTo(x, 0); g.lineTo(x - 256, 256); g.stroke();
      }
    }
  } },
  hibiscus: { name: 'Hibiscus', size: .25, draw(g) {
    for (const [x, y, a] of [[105, 113, 1.2], [212, 8, -1.3], [42, 212, .2], [166, 80, -.46]]) {
      repeatMotif(g, x, y, () => {
        g.rotate(a);
        for (let i = 0; i < 6; i++) {
          g.fillStyle = i % 2 ? '#01a491' : '#58dbb2';
          g.fill(new Path2D('M0 0 Q-29 -38 7 -75 Q22 -39 0 0'));
          g.rotate(.53);
        }
      });
    }
    for (const [x, y, scale, color] of [[32, 48, .98, '#ff315b'], [159, 182, 1.12, '#ff7a23'], [160, 45, .62, '#ff508c'], [37, 165, .68, '#ffe8ac']]) {
      repeatMotif(g, x, y, () => {
        g.scale(scale, scale); g.rotate(x); flower(g, color, '#ba1344');
        g.strokeStyle = '#ffdb36'; g.lineWidth = 6; g.stroke(new Path2D('M0 0 Q24 3 28 -16'));
        g.fillStyle = '#fff8a7'; g.beginPath(); g.arc(28, -16, 7, 0, 2 * Math.PI); g.fill();
      });
    }
  } },
  stars: { name: 'Stars', size: .265, draw(g) {
    // A diagonal ribbon crosses the edge at exactly the height of the next repeat.
    for (let i = -1; i <= 1; i++) {
      g.save(); g.translate(0, i * 256); g.transform(1, -1, 0, 1, 0, 0);
      g.fillStyle = WHITE; g.fillRect(0, 0, 256, 136);
      g.fillStyle = '#eb173a'; g.fillRect(0, 6, 256, 42); g.fillRect(0, 88, 256, 42);
      g.restore();
    }
    const star = new Path2D('M0 -36 L8 -11 34 -11 13 4 21 29 0 14 -21 29 -13 4 -34 -11 -8 -11Z');
    g.fillStyle = WHITE;
    for (let i = 0; i < 4; i++) repeatMotif(g, i * 64, 196 - i * 64, () => g.fill(star));
  } },
  zebra: { name: 'Zebra', size: .255, draw(g) {
    g.fillStyle = '#0f0d1c';
    g.fill(new Path2D('M0 0 C63 0 74 42 167 18 Q210 0 256 0 V16 C196 16 184 74 117 55 Q82 44 77 56 C39 20 31 16 0 16Z'));
    g.fill(new Path2D('M0 34 C44 34 108 107 165 74 C131 129 80 48 0 77Z M256 44 C171 44 173 146 77 100 C167 173 199 69 256 77Z'));
    g.fill(new Path2D('M0 100 C63 100 84 171 173 132 C91 203 60 119 0 131Z M256 100 Q210 99 178 151 Q229 131 256 131Z'));
    g.fill(new Path2D('M0 149 C37 149 80 213 174 162 Q113 215 79 200 Q35 180 0 185Z M256 149 C208 149 189 194 137 211 Q172 215 192 201 Q230 185 256 185Z'));
    g.fill(new Path2D('M0 211 C78 211 79 265 205 210 Q229 204 256 211 V239 C159 228 173 274 93 247 Q44 227 0 239Z'));
  } },
  plaid: { name: 'Plaid', size: .154, draw(g) {
    for (let i = 0; i < 2; i++) {
      for (const [x, w, ink] of [[0, 96, '#ffd927ad'], [98, 47, '#c32921ac'], [12, 17, '#14233cdd'], [69, 17, '#14233cdd'], [42, 9, WHITE], [192, 9, WHITE], [212, 4, NAVY], [176, 4, NAVY]]) {
        g.fillStyle = ink; g.fillRect(x, 0, w, 256);
      }
      g.transform(0, 1, 1, 0, 0, 0);
    }
  } },
  flamingo: { name: 'Flamingos', size: .265, draw(g) {
    for (const [x, y, flip] of [[63, 66, 1], [191, 194, -1]]) {
      repeatMotif(g, x, y, () => {
        g.scale(flip, 1);
        g.lineCap = 'round'; g.strokeStyle = NAVY; g.lineWidth = 5;
        g.stroke(new Path2D('M-11 8 L-8 76 M1 9 L-32 40 L10 50'));
        g.strokeStyle = '#ef1160'; g.lineWidth = 15;
        g.stroke(new Path2D('M11 2 C44 -20 -22 -52 26 -76 Q44 -82 48 -66'));
        g.fillStyle = '#fc226d'; g.fill(new Path2D('M23 -5 C3 -55 -42 -10 -59 10 Q-4 33 19 10Z'));
        g.fillStyle = '#ff98a6'; g.fill(new Path2D('M8 -9 Q-6 -34 -46 2 Q-6 13 8 -9Z'));
        g.fillStyle = '#ff4c71'; g.beginPath(); g.arc(40, -72, 15, 0, Math.PI * 2); g.fill();
        g.fillStyle = NAVY; g.beginPath(); g.arc(44, -77, 3.5, 0, Math.PI * 2); g.fill();
        g.fill(new Path2D('M47 -72 Q75 -69 63 -43 L45 -58Z'));
        g.strokeStyle = WHITE; g.lineWidth = 6; g.stroke(new Path2D('M-35 78 H21 M-20 92 H5 M65 4 H95 M79 18 H108'));
      });
    }
  } },
  stripe: { name: 'Stripes', size: .043, draw(g) {
    g.fillStyle = WHITE; g.fillRect(0, 21, 256, 40); g.fillRect(0, 78, 256, 10);
    g.fillStyle = NAVY; g.fillRect(0, 106, 256, 17);
  } },
  azalea: { name: 'Azaleas', size: .085, draw(g) {
    for (const [x, y] of [[64, 64], [192, 192]]) {
      g.save(); g.translate(x, y); g.rotate(x);
      g.fillStyle = '#873347'; g.fill(new Path2D('M8 0 Q20 45 72 27 Q43 -2 8 0 M8 0 Q-43 -14 -57 -47 Q-12 -47 8 0'));
      g.scale(.73, .73); flower(g, '#fff8e8', '#bd335d'); g.restore();
    }
  } }
};
function printTile(id) {
  const p = PRINTS[id];
  return p.tile ??= canvas(256, 256, p.draw);
}
function printTexture(id) {
  const p = PRINTS[id];
  if (!p.texture) {
    const t = p.texture = new THREE.CanvasTexture(printTile(id));
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  }
  return p.texture;
}
// Print before applying folds and lighting. Garment UVs move with the swing.
// Horizontal bands follow the unposed shirt height so they meet at the side seams.
function printable(m, metres) {
  const previous = m.onBeforeCompile, key = m.customProgramCacheKey();
  const ink = { value: null }, scale = { value: new THREE.Vector2() }, bands = { value: false };
  m.customProgramCacheKey = () => key + '-print';
  m.onBeforeCompile = function (s) {
    previous.call(this, s);
    Object.assign(s.uniforms, { printInk: ink, printScale: scale, printBands: bands });
    s.vertexShader = 'varying float shirtHeight;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nshirtHeight = position.y;');
    s.fragmentShader = `uniform sampler2D printInk;
      uniform vec2 printScale;
      uniform bool printBands;
      varying float shirtHeight;
    ` + s.fragmentShader.replace('#include <logdepthbuf_fragment>', `#include <logdepthbuf_fragment>
      if (printScale.x > 0.) {
        vec2 clothUV = printBands ? vec2(0.5, shirtHeight) : vMapUv;
        vec4 ink = texture2D(printInk, clothUV * printScale);
        diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb, ink.a);
      }`);
  };
  return id => {
    ink.value = id ? printTexture(id) : null;
    bands.value = id === 'stripe';
    if (id) scale.value.set(...(bands.value ? [1, 1] : metres)).divideScalar(PRINTS[id].size);
    else scale.value.set(0, 0);
  };
}

/* ------------------------------------------------------------------ garments from js/data/wardrobe.js */
const u8 = s => Golf.decode(s, Uint8Array), u16 = s => Golf.decode(s, Uint16Array), i16 = ([k, s]) => { const a = Golf.decode(s, Int16Array), f = new Float32Array(a.length); for (let i = 0; i < f.length; i++) f[i] = a[i] / 32767 * k; return f; };
const mesh4 = (J, W, set) => { const m = new Map(); for (const v of set) for (let k = 0; k < 4; k++) if (W[v * 4 + k]) m.set(J[v * 4 + k], (m.get(J[v * 4 + k]) || 0) + W[v * 4 + k]); const l = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), s = l.reduce((t, x) => t + x[1], 0); return l.map(x => [x[0], x[1] / s * 255]); };
/** one round of subdivision of a sewing pattern; numbers the new points exactly as tools/build_wardrobe.py does */
function finer(P) {
  const { q, src, uv, J, W, ns, arm } = P, n = src.length, nq = q.length / 4, E = new Map(), ES = new Map(), ea = [], es = [], of = new Uint32Array(nq * 4); let ne = 0, nse = 0;
  for (let i = 0; i < nq * 4; i++) { const a = q[i], b = q[i - i % 4 + (i + 1) % 4], k = a < b ? a * 65536 + b : b * 65536 + a; let e = E.get(k); if (e === undefined) { E.set(k, e = ne++); ea.push(a, b); } of[i] = e; const c = src[a], d = src[b], kk = c < d ? c * 65536 + d : d * 65536 + c; let f = ES.get(kk); if (f === undefined) ES.set(kk, f = nse++); es[e] = f; }
  const N = n + ne + nq, Q = new Uint32Array(nq * 16), S = new Uint32Array(N), U = new Float32Array(N * 2), J2 = new Uint8Array(N * 4), W2 = new Float32Array(N * 4), A = arm && new Uint8Array(nq * 4); S.set(src); U.set(uv); J2.set(J); W2.set(W);
  const put = (v, set) => { for (const a of set) { U[v * 2] += uv[a * 2] / set.length; U[v * 2 + 1] += uv[a * 2 + 1] / set.length; } mesh4(J, W, set).forEach(([j, w], k) => { J2[v * 4 + k] = j; W2[v * 4 + k] = w; }); };
  for (let e = 0; e < ne; e++) { S[n + e] = ns + es[e]; put(n + e, [ea[e * 2], ea[e * 2 + 1]]); }
  for (let f = 0; f < nq; f++) { const c = n + ne + f; S[c] = ns + nse + f; put(c, [q[f * 4], q[f * 4 + 1], q[f * 4 + 2], q[f * 4 + 3]]); for (let i = 0; i < 4; i++) { Q.set([q[f * 4 + i], n + of[f * 4 + i], c, n + of[f * 4 + (i + 3) % 4]], (f * 4 + i) * 4); if (A) A[f * 4 + i] = arm[f]; } }
  return { q: Q, src: S, uv: U, J: J2, W: W2, ns: ns + nse + nq, arm: A };
}
/** smooth normals of a quad mesh, points at the same place sharing one */
function normals(p, q, src, ns) {
  const n = new Float32Array(ns * 3); for (let f = 0; f < q.length; f += 4) { const [a, b, c, d] = [q[f], q[f + 1], q[f + 2], q[f + 3]].map(i => src[i] * 3), ux = p[c] - p[a], uy = p[c + 1] - p[a + 1], uz = p[c + 2] - p[a + 2], vx = p[d] - p[b], vy = p[d + 1] - p[b + 1], vz = p[d + 2] - p[b + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const i of [a, b, c, d]) { n[i] += x; n[i + 1] += y; n[i + 2] += z; } }
  for (let i = 0; i < n.length; i += 3) { const l = 1 / (Math.hypot(n[i], n[i + 1], n[i + 2]) || 1); n[i] *= l; n[i + 1] *= l; n[i + 2] *= l; } return n;
}
const tris = q => { const I = new Uint32Array(q.length / 4 * 6); for (let f = 0, t = 0; f < q.length; f += 4) { I[t++] = q[f]; I[t++] = q[f + 1]; I[t++] = q[f + 2]; I[t++] = q[f]; I[t++] = q[f + 2]; I[t++] = q[f + 3]; } return I; };
const bytes = W => { const o = new Uint8Array(W.length); for (let v = 0; v < W.length; v += 4) { let left = 255; for (let k = 3; k > 0; k--) left -= o[v + k] = Math.round(W[v + k]); o[v] = left; } return o; };
function geometry(p, n, uv, J, W, I, names, matt) {
  const g = new THREE.BufferGeometry(), A = (k, a, s, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, s, norm)), at = names.map(b => matt.idx[b]); A('position', p, 3); A('normal', n, 3); A('uv', uv, 2); A('skinIndex', J.map(j => at[j]), 4); A('skinWeight', bytes(W), 4, true); g.setIndex(new THREE.BufferAttribute(p.length / 3 > 65535 ? I : Uint16Array.from(I), 1)); return g;
}
const cache = {}, LOOK = { puff: ['nylon', .5, { roughness: .40, sheen: .35, sheenRoughness: .4, specularIntensity: .75 }], wind: ['nylon', .6, { roughness: .46, sheen: .3, sheenRoughness: .4, specularIntensity: .7 }], zip: ['knit', .5, { roughness: .82, sheen: .5, sheenRoughness: .55 }], tee: ['knit', .6, { roughness: .9, sheen: .3, sheenRoughness: .6 }], pants: ['twill', .8, { roughness: .78, sheen: .25, sheenRoughness: .5 }], jog: ['knit', .5, { roughness: .9, sheen: .45, sheenRoughness: .6 }] };
/** a garment's meshes: the cloth, and its trims (collar, cuffs, hems) and zip */
function garment(matt, id) {
  if (cache[id]) return cache[id]; const D = window.WARDROBE_DATA, vest = id === 'vest', from = vest ? 'puff' : id, d = D.pieces[from], c = D.cuts[d.cut], [t, k, look] = LOOK[from], max = Golf.texMax;
  let P = { q: Uint32Array.from(u16(c.q)), src: u16(c.src), uv: Float32Array.from(u16(c.uv), x => x / 65535), arm: c.arm && u8(c.arm) }; { const j = u8(c.j), w = u8(c.w), n = P.src.length; P.J = new Uint8Array(n * 4); P.W = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) { const k = P.src[i >> 2] * 4 + i % 4; P.J[i] = j[k]; P.W[i] = w[k]; } } P.ns = P.src.reduce((a, b) => Math.max(a, b), 0) + 1; for (let i = 0; i < d.lvl; i++) P = finer(P);
  const low = i16(d.p); if (vest) { const at = u16(D.vest.i), v = i16(D.vest.p); at.forEach((s, i) => { for (let x = 0; x < 3; x++) low[s * 3 + x] = v[i * 3 + x]; }); } const N = normals(low, P.q, P.src, P.ns), n = P.src.length, p = new Float32Array(n * 3), nn = new Float32Array(n * 3); for (let v = 0; v < n; v++) for (let x = 0; x < 3; x++) { p[v * 3 + x] = low[P.src[v] * 3 + x]; nn[v * 3 + x] = N[P.src[v] * 3 + x]; }
  // The base arms already end under the polo. Keep all of them under the
  // similarly short tee sleeves, including the triangles spanning the elbow.
  const q = vest ? P.q.filter((_, i) => !P.arm[i >> 2]) : P.q, nmap = cache['n' + from] ??= Golf.tex(d.n, false, false, max), shade = cache['s' + from] ??= Golf.tex(d.s, true, false, max), out = { id, neck: d.neck, meshes: [], ready: [nmap.ready, shade.ready], hem: Infinity, end: { puff: .99, wind: .99, zip: .865, tee: 0, vest: 0 }[id] };
  for (let v = 1; v < low.length; v += 3) out.hem = Math.min(out.hem, low[v]);
  const main = threads(new THREE.MeshPhysicalMaterial({ map: shade, normalMap: nmap, side: D2, ...look }), t, d.m, k), add = (g, m, name) => { const o = new THREE.SkinnedMesh(g, m); o.name = 'wear-' + id + name; o.morphNames = []; o.bind(matt.mesh.skin.skeleton, new THREE.Matrix4()); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.visible = false; o.full = g.index.array; matt.group.add(o); out.meshes.push(o); return o; };
  if (['tee', 'zip', 'wind'].includes(id)) matt.fabric(main);
  if (['pants', 'jog'].includes(id)) matt.legFolds(main);
  matt.bodyLight(main);
  if (['tee', 'zip', 'pants', 'jog'].includes(id)) out.print = printable(main, d.m);
  out.main = add(geometry(p, nn, P.uv, P.J, P.W, tris(q), D.bones, matt), main, '');
  // trims: every point knows its part: 0 second colour, 1 main colour, 2 lining, 3 zip tape, 4 zip
  const T = [d.trim, ...(vest ? [D.armhole] : [])].map(t => { const p = i16(t.p), f = u16(t.f), uv3 = i16(t.uv); return { p, f: vest && t === d.trim ? f.filter((_, i) => Math.abs(p[f[i - i % 4] * 3]) < .3) : f, uv: Float32Array.from({ length: p.length / 3 * 2 }, (_, i) => uv3[(i >> 1) * 3 + i % 2]), part: u8(t.part), J: u8(t.j), W: Float32Array.from(u8(t.w)) }; });
  T.forEach((t, k) => {
    const nv = t.p.length / 3, src = Uint32Array.from({ length: nv }, (_, i) => i); { const seen = new Map(); for (let i = 0; i < nv; i++) { const key = [0, 1, 2].map(x => Math.round(t.p[i * 3 + x] * 2e4)).join() + (t.part[i] === 3 ? 'a' : t.part[i] === 4 ? 'b' : ''); if (seen.has(key)) src[i] = seen.get(key); else seen.set(key, i); } }
    const raw = normals(t.p, t.f, src, nv), nr = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) nr.set(raw.subarray(src[i] * 3, src[i] * 3 + 3), i * 3); const metal = t.f.filter((_, i) => t.part[t.f[i - i % 4]] === 4), soft = t.f.filter((_, i) => t.part[t.f[i - i % 4]] !== 4), g = geometry(t.p, nr, t.uv, t.J, t.W, tris(soft), D.bones, matt); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3).fill(1), 3));
    const rib = { tee: 'rib', jog: 'rib', zip: 'knit' }[from] || 'nylon', m = add(g, new THREE.MeshPhysicalMaterial({ normalMap: tile(rib), normalScale: new THREE.Vector2(1, 1).multiplyScalar(rib === 'rib' ? .8 : .5), vertexColors: true, side: D2, ...look, ...(from === 'puff' || from === 'wind' ? { roughness: .62 } : {}) }), '-trim' + k); m.part = t.part;
    if (metal.length) { const z = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) z.setAttribute(a, g.attributes[a]); z.setIndex(new THREE.BufferAttribute(Uint16Array.from(tris(metal)), 1)); add(z, new THREE.MeshPhysicalMaterial({ color: 0x8d9196, metalness: .9, roughness: .34, normalMap: tile('teeth'), side: D2 }), '-zip' + k); }
  });
  out.paint = (a, b) => { const A = COL(a).multiplyScalar(.92), B = COL(b).multiplyScalar(.92); main.color.copy(A); const dark = A.clone().multiplyScalar(.30), tape = COL(lum(a) > .5 ? '#3a3c40' : '#0d0e10'); for (const m of out.meshes) if (m.part) { const c = m.geometry.attributes.color, part = m.part; for (let i = 0; i < part.length; i++) { const x = [B, A, dark, tape, A][part[i]]; c.setXYZ(i, x.r, x.g, x.b); } c.needsUpdate = true; } };
  return cache[id] = out;
}

/* ------------------------------------------------------------------ marks, drawn as strokes */
// block capitals on a unit square: strokes with cut corners
const c1 = .2, GLYPH = { U: [[[0, 0], [0, .80], [.20, 1], [.80, 1], [1, .80], [1, 0]]], N: [[[0, 1], [0, 0], [1, 1], [1, 0]]], C: [[[1, .3], [1, c1], [1 - c1, 0], [c1, 0], [0, c1], [0, 1 - c1], [c1, 1], [1 - c1, 1], [1, 1 - c1], [1, .7]]], S: [[[1, .28], [1, c1], [1 - c1, 0], [c1, 0], [0, c1], [0, .5 - c1 / 2], [c1, .5], [1 - c1, .5], [1, .5 + c1 / 2], [1, 1 - c1], [1 - c1, 1], [c1, 1], [0, 1 - c1], [0, .72]]], T: [[[0, 0], [1, 0]], [[.5, 0], [.5, 1]]], A: [[[0, 1], [0, .26], [.26, 0], [.74, 0], [1, .26], [1, 1]], [[0, .62], [1, .62]]], E: [[[1, 0], [0, 0], [0, 1], [1, 1]], [[0, .5], [.8, .5]]], W: [[[0, 0], [.2, 1], [.5, .3], [.8, 1], [1, 0]]], O: [[[c1, 0], [1 - c1, 0], [1, c1], [1, 1 - c1], [1 - c1, 1], [c1, 1], [0, 1 - c1], [0, c1], [c1, 0], [1 - c1, 0]]], L: [[[0, 0], [0, 1], [1, 1]]], F: [[[1, 0], [0, 0], [0, 1]], [[0, .5], [.8, .5]]], P: [[[0, 1], [0, 0], [1 - c1, 0], [1, c1], [1, .56 - c1], [1 - c1, .56], [0, .56]]], K: [[[0, 0], [0, 1]], [[1, 0], [.12, .54]], [[.34, .42], [1, 1]]] };
/** one letter with its strokes inside the box x, y, w, h; drawn once per [width, colour] so outlines sit behind */
function letter(g, ch, x, y, w, h, t, passes) { const S = GLYPH[ch]; g.lineJoin = 'miter'; g.miterLimit = 3; g.lineCap = 'butt'; for (const [more, col] of passes) { g.strokeStyle = col; g.lineWidth = t + more * 2; for (const l of S) { g.beginPath(); l.forEach(([a, b], i) => { const px = x + t / 2 + a * (w - t), py = y + t / 2 + b * (h - t), e = i && i < l.length - 1 ? 0 : (more + (S.length > 1 && !(ch === 'K') ? t / 2 - .5 : 0) * (i === 0 || i === l.length - 1 ? 1 : 0)), o = l[i ? i - 1 : 1], dx = a - o[0], dy = b - o[1], n = Math.hypot(dx * (w - t), dy * (h - t)) || 1, qx = px + dx * (w - t) / n * e, qy = py + dy * (h - t) / n * e; i ? g.lineTo(qx, qy) : g.moveTo(qx, qy); }); g.stroke(); } } }
function word(g, s, cx, cy, h, w, t, gap, passes) { const L = [...s], u = ch => ch === ' ' ? .55 : ch === 'W' ? 1.3 : 1, tot = L.reduce((a, c) => a + u(c) * w + gap, -gap); for (const p of passes) { let x = cx - tot / 2; for (const ch of L) { if (ch !== ' ') letter(g, ch, x, cy - h / 2, u(ch) * w, h, t, [p]); x += u(ch) * w + gap; } } }
const WOLF = { // head seen from the side, facing right: points on a 100 x 80 board
  back: [[4, 74], [10, 50], [6, 34], [18, 26], [16, 4], [34, 18], [44, 2], [52, 22], [66, 28], [80, 40], [97, 46], [96, 54], [84, 58], [88, 63], [72, 66], [58, 64], [48, 74], [38, 67], [27, 75], [19, 67]],
  face: [[24, 28], [23, 13], [35, 24], [44, 11], [49, 26], [64, 32], [78, 44], [92, 49], [80, 53], [62, 52], [52, 58], [40, 52], [30, 62], [18, 58], [16, 38]],
  mark: [[[30, 27], [27, 20], [35, 27]], [[43, 26], [44, 19], [47, 28]], [[50, 38], [62, 40], [56, 44]], [[89, 46], [97, 47], [92, 51]], [[62, 57], [84, 55], [80, 60], [64, 61]]], teeth: [[[66, 57], [69, 62], [71, 57]], [[74, 57], [77, 61], [79, 56]]] };
const poly = (g, pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
/** what each mark looks like on cloth of this colour, [width : height, drawing]; the lines behind first */
const MARK = {
  packGolf: [1, g => Bag.teamBadge(g, 'packGolf', 128, 128, 244)],
  panthers: [1, g => Bag.teamBadge(g, 'panthers', 128, 128, 246)],
  carolina: [3.2, (g, c) => {
    // Two lines of contrasting varsity type, sized for the visor as well as the tee.
    const dark = lum(c) < .5;
    g.textAlign = 'center'; g.lineJoin = 'round';
    g.font = '900 72px Arial, sans-serif';
    g.fillStyle = dark ? WHITE : BLACK;
    g.fillText('C A R O L I N A', 410, 72, 564);
    g.font = 'italic 900 184px Arial, sans-serif';
    g.lineWidth = 21; g.strokeStyle = dark ? BLACK : BLUE; g.strokeText('PANTHERS', 403, 222, 761);
    g.lineWidth = 10; g.strokeStyle = dark ? BLUE : WHITE; g.strokeText('PANTHERS', 403, 222, 761);
    g.fillText('PANTHERS', 403, 222, 761);
  }],
  admirals: [3.36, (g, c) => {
    g.fillStyle = lum(c) < .5 ? WHITE : NAVY;
    g.font = '900 182px Arial, sans-serif';
    g.textAlign = 'center';
    for (const [i, ch] of Array.from('ADMIRALS').entries()) {
      const u = i - 3.5;
      g.fillText(ch, 430 + u*103, 174 + 4*u*u, 92);
    }
  }],
  fsu: [2.6, (g, c) => {
    const { garnet, gold } = Players.FSU;
    const dark = lum(c) < .5;
    word(g, 'FSU', 333, 128, 179, 145, 41, 55, [[15, dark ? '#421521' : gold], [8, '#fff9e9'], [0, dark ? gold : garnet]]);
  }],
  mono: [1, (g, c) => { const ink = lum(c) > .5 ? '#21404f' : '#eef1f2'; g.fillStyle = g.strokeStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [s, y, px] of [['S', 76, 75], ['I', 122, 91], ['1930', 196, 40]]) { g.font = `700 ${px}px Georgia, "Times New Roman", serif`; g.fillText(s, 128, y); } g.fillRect(108, 126, 40, 6); }],
  state: [3.2, (g, c) => { const [a, b] = team(c); word(g, 'NC STATE', 410, 128, 128, 86, 25, 14, [[13, b], [0, a]]); }],
  pack: [3.6, (g, c) => { const [a, b] = team(c); word(g, 'WOLFPACK', 461, 128, 128, 90, 24, 13, [[13, b], [0, a]]); }],
  block: [.9, (g, c) => { const [a, b, i] = team(c), k = [[14, b], [0, a]]; letter(g, 'S', 22, 20, 186, 216, 46, [[13, b], [0, a]]); letter(g, 'N', 88, 72, 74, 62, 17, [[7, i], [0, b === i ? a : b]]); letter(g, 'C', 72, 128, 70, 62, 17, [[7, i], [0, b === i ? a : b]]); }],
  wolf: [1.25, (g, c) => { const [a, b] = team(c), s = 3.05; g.save(); g.translate(8, 8); g.scale(s, s); g.lineJoin = 'round'; g.strokeStyle = b; g.lineWidth = 4; g.beginPath(); WOLF.back.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.stroke(); const dark = lum(c) < .3 ? '#6e7276' : INK; poly(g, WOLF.back, dark); poly(g, WOLF.face, a === WHITE || lum(c) < .3 ? WHITE : RED); for (const m of WOLF.mark) poly(g, m, a === WHITE || lum(c) < .3 ? RED : INK); for (const m of WOLF.teeth) poly(g, m, WHITE); g.restore(); }],
  title: [2.9, (g, c) => { g.fillStyle = lum(c) > .62 ? INK : WHITE; Golf.titleistMark(g, 371, 133, 636, 212); }] };
/** main and outline colour for the team's marks: red on light cloth, white on red, red with a white edge on dark */
const team = c => { const k = COL(c), red = k.r > .35 && k.g < .12 && k.b < .15; return red ? [WHITE, INK, INK] : lum(c) > .55 ? [RED, INK, WHITE] : [RED, WHITE, WHITE]; };
const marks = {};
/** embroidery: the mark in slanting satin stitch, a little raised */
function patch(id, cloth) {
  // Many different fabric colors use exactly the same embroidery.
  const ink = Bag.teamBag(id) ? 'fixed' : ['fsu','admirals','carolina'].includes(id) ? lum(cloth) < .5 : id === 'title' ? lum(cloth) > .62 : id === 'mono' ? lum(cloth) > .5 : team(cloth).join();
  const key = id + ink; if (marks[key]) return marks[key]; const [ratio, draw] = MARK[id], h = 256, w = Math.round(h * ratio), c = canvas(w, h, g => { draw(g, cloth); const d = g.getImageData(0, 0, w, h), a = d.data; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const s = .86 + .14 * Math.abs(Math.sin((x * .55 + y * .95) * .62)) + ((x * 7 + y * 13) % 5) * .008; a[i] *= s; a[i + 1] *= s; a[i + 2] *= s; } g.putImageData(d, 0, 0); });
  const b = canvas(w, h, (g, W, H) => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.filter = 'blur(1.2px)'; g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, W, H), src = c.getContext('2d').getImageData(0, 0, W, H).data, a = d.data; for (let i = 0; i < a.length; i += 4) { const v = src[i + 3] / 255 * (190 + 60 * Math.abs(Math.sin(((i / 4 % W) * .55 + (i / 4 / W | 0) * .95) * .62))); a[i] = a[i + 1] = a[i + 2] = v; } g.putImageData(d, 0, 0); });
  const map = new THREE.CanvasTexture(c), bump = new THREE.CanvasTexture(b); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = bump.anisotropy = 8; return marks[key] = { map, bump, ratio };
}
const stitched = () => new THREE.MeshPhysicalMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, roughness: .55, sheen: .4, sheenRoughness: .4, bumpScale: 1.2, side: THREE.FrontSide });
/** the triangles of a garment round a spot on its front, with the mark laid flat over them. at: { x, y, w } in metres, rest pose */
const originalPosition = g => g.attributes.position.rest || g.attributes.position;
function decal(matt, host, id, cloth, at) {
  const m = patch(id, cloth), h = at.w / m.ratio, g0 = host.geometry, P = originalPosition(g0), N = g0.attributes.normal, I = host.full, idx = [], pad = .02; const near = i => Math.abs(P.getX(i) - at.x) < at.w / 2 + pad && Math.abs(P.getY(i) - at.y) < h / 2 + pad && P.getZ(i) > (at.z ?? .02) && N.getZ(i) > .15; for (let t = 0; t < I.length; t += 3) if (near(I[t]) && near(I[t + 1]) && near(I[t + 2])) idx.push(I[t], I[t + 1], I[t + 2]);
  const uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = (P.getX(i) - at.x) / at.w + .5; uv[i * 2 + 1] = (P.getY(i) - at.y) / h + .5; } const g = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'skinIndex', 'skinWeight']) if (g0.attributes[a]) g.setAttribute(a, g0.attributes[a]); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  const mat = stitched(); mat.map = m.map; mat.bumpMap = m.bump; let o; if (host.isSkinnedMesh) { o = new THREE.SkinnedMesh(g, mat); o.bind(matt.mesh.skin.skeleton, new THREE.Matrix4()); matt.group.add(o); } else { o = new THREE.Mesh(g, mat); host.add(o); } o.name = 'wear-mark'; o.morphNames = []; o.frustumCulled = false; o.receiveShadow = true; o.renderOrder = 1; return o;
}

/* ------------------------------------------------------------------ hats */
const BIN = 72, TILT = 9 * rad;
/** his head as distances from its axis, measured on the mesh itself: r(angle, height), angle 0 = nose. Heights run up the axis of the hat, from the line where it sits */
function skull(matt) {
  if (cache.skull) return cache.skull; const R = matt.R, eye = R('eye.L').y, head = R('head'), hi = matt.idx.head, tri = []; let top = 0, zf = -1;
  const parts = [matt.mesh.face, matt.mesh.skin].filter(Boolean), pts = parts.map(m => { const g = m.geometry, p = g.attributes.position, j = g.attributes.skinIndex, w = g.attributes.skinWeight, ok = new Uint8Array(p.count); for (let i = 0; i < p.count; i++) { let s = 0; for (let k = 0; k < 4; k++) if (j.array[i * 4 + k] === hi) s += w.array[i * 4 + k]; ok[i] = s > 100 && p.getY(i) > eye - .03 ? 1 : 0; if (ok[i]) { top = Math.max(top, p.getY(i)); if (Math.abs(p.getX(i)) < .02 && p.getY(i) > eye + .034 && p.getY(i) < eye + .05) zf = Math.max(zf, p.getZ(i)); } } return ok; });
  const o = V(0, eye + .043, zf), q = new THREE.Quaternion().setFromAxisAngle(V(1), -TILT), inv = q.clone().invert(), v = V(); // origin: middle of the forehead; the hat leans back a little
  parts.forEach((m, k) => { const g = m.geometry, p = g.attributes.position, I = g.index.array, ok = pts[k], l = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) if (ok[i]) { v.fromBufferAttribute(p, i).sub(o).applyQuaternion(inv); l.set([v.x, v.y, v.z], i * 3); } for (let t = 0; t < I.length; t += 3) if (ok[I[t]] && ok[I[t + 1]] && ok[I[t + 2]]) tri.push([0, 1, 2].map(c => l.subarray(I[t + c] * 3, I[t + c] * 3 + 3))); });
  let H = 0, back = 0; for (const t of tri) for (const p of t) { H = Math.max(H, p[1]); if (Math.abs(p[1]) < .02) back = Math.min(back, p[2]); } const zc = back / 2, dv = .005, V0 = -.05, rows = Math.ceil((H - V0) / dv) + 1, r = Array.from({ length: rows }, () => new Float32Array(BIN));
  for (const t of tri) { const a = Math.min(t[0][1], t[1][1], t[2][1]), b = Math.max(t[0][1], t[1][1], t[2][1]); for (let i = Math.max(0, Math.ceil((a - V0) / dv)); i < rows && V0 + i * dv <= b; i++) { const y = V0 + i * dv, c = []; for (let e = 0; e < 3; e++) { const p = t[e], s = t[(e + 1) % 3]; if ((p[1] - y) * (s[1] - y) <= 0 && p[1] !== s[1]) { const u = (y - p[1]) / (s[1] - p[1]); c.push([p[0] + (s[0] - p[0]) * u, p[2] + (s[2] - p[2]) * u - zc]); } } if (c.length < 2) continue; for (let u = 0; u <= 1; u += .25) { const x = lerp(c[0][0], c[1][0], u), z = lerp(c[0][1], c[1][1], u), n = ((Math.round(Math.atan2(x, z) / (2 * Math.PI) * BIN) % BIN) + BIN) % BIN; r[i][n] = Math.max(r[i][n], Math.hypot(x, z)); } } }
  for (const l of r) { if (!l.some(x => x)) continue; for (let i = 0; i < BIN; i++) if (!l[i]) { let a = 1, b = 1; while (!l[(i - a + BIN) % BIN]) a++; while (!l[(i + b) % BIN]) b++; l[i] = lerp(l[(i - a + BIN) % BIN], l[(i + b) % BIN], a / (a + b)); } for (let k = 0; k < 3; k++) { const c = l.slice(); for (let i = 0; i < BIN; i++) l[i] = (c[(i + BIN - 1) % BIN] + 2 * c[i] + c[(i + 1) % BIN]) / 4; } }
  const at = (th, y) => { const a = ((th / (2 * Math.PI)) % 1 + 1) % 1 * BIN, i = Math.floor(a) % BIN, f = a - Math.floor(a), b = clamp((y - V0) / dv, 0, rows - 1.001), j = Math.floor(b), g = b - j, R_ = k => lerp(r[k][i], r[k][(i + 1) % BIN], f); return y > H ? 0 : lerp(R_(j), R_(j + 1), g); };
  const S = cache.skull = { r: at, H, zc, o, q, inv, head }; S.out = (th, y, d) => V(Math.sin(th) * d, y, Math.cos(th) * d + zc).applyQuaternion(q).add(o).sub(head); return S; // out: hat coordinates -> head bone
}
/** rows of points -> geometry, sharing the seam where the ring closes */
function skinOf(rows, uvs, flip) {
  const h = rows.length, w = rows[0].length, p = new Float32Array(h * w * 3), uv = new Float32Array(h * w * 2), I = []; rows.forEach((r, j) => r.forEach((v, i) => { p.set([v.x, v.y, v.z], (j * w + i) * 3); uv.set(uvs(i / (w - 1), j / (h - 1), i, j), (j * w + i) * 2); }));
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; flip ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(I); g.computeVertexNormals();
  const n = g.attributes.normal; if (rows[0][0].distanceTo(rows[0][w - 1]) < 1e-5) for (let j = 0; j < h; j++) { const a = j * w, b = a + w - 1, v = V().fromBufferAttribute(n, a).add(V().fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } return g;
}
/* seams, rows of stitching and eyelets, drawn once for all hats: a height picture and a shade picture */
function sewing(name, w, h, draw) { return cache['sew' + name] ??= (() => { const A = canvas(w, h, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }), B = canvas(w, h, g => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); const d = g.getImageData(0, 0, w, h), a = d.data; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) a[i] = a[i + 1] = a[i + 2] = 128 + 9 * Math.sin((x + y) * 1.7) + (Math.random() - .5) * 8; g.putImageData(d, 0, 0); }), a = A.getContext('2d'), b = B.getContext('2d');
  const seam = (...p) => { for (const [g, c, l] of [[a, 'rgba(0,0,0,.35)', 2.5], [b, '#303030', 3]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); } }, run = (...p) => { for (const [g, c, l] of [[a, 'rgba(0,0,0,.16)', 2.5], [b, '#c4c4c4', 2.5]]) { g.setLineDash([6, 4]); g.strokeStyle = c; g.lineWidth = l; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); g.setLineDash([]); } }, hole = (x, y, r) => { for (const [g, c, l] of [[a, 'rgba(0,0,0,.25)', 3], [b, '#d8d8d8', 4]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.ellipse(x, y, r, r * 1.2, 0, 0, 7); g.stroke(); } a.fillStyle = 'rgba(0,0,0,.8)'; b.fillStyle = '#101010'; for (const g of [a, b]) { g.beginPath(); g.ellipse(x, y, r * .6, r * .75, 0, 0, 7); g.fill(); } };
  draw(seam, run, hole, w, h); const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }; return { map: T(A, true), bumpMap: T(B) }; })(); }
const HATCLOTH = { roughness: .88, sheen: .35, sheenRoughness: .6, bumpScale: 1.1, side: D2 };
/** a hat on the head bone. inside(angle, height) = how far out hair may come there; line: hair above this height is under the hat */
function hat(matt, kind) {
  if (cache['hat' + kind]) return cache['hat' + kind]; const S = skull(matt), { r, H } = S, N = BIN, ang = i => (i / N - .5) * 2 * Math.PI, g = new THREE.Group(), base = th => r(th, 0) + .0065, P = o => new THREE.MeshPhysicalMaterial(o), add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.full = geo.index.array; g.add(o); return o; }, ring = f => Array.from({ length: N + 1 }, (_, i) => f(ang(i), i)); let front, inside, line = 0, open = 1e9, low = () => 0, A, B; g.name = 'hat-' + kind;
  const brim = (len, mat, drop = .30) => { // curved peak: top, rounded edge, underside
    const w = 62 * rad, C = 40, D = 12, L = (s, d, side) => { const th = s * w, b = V(Math.sin(th) * (base(th) + .001), .004, Math.cos(th) * (base(th) + .001) + S.zc), reach = len * (1 - Math.abs(s) ** 2.8) ** .55, k = b.x / .085, y = -reach * d * drop - .020 * k * k * (.35 + .65 * d) * (.4 + .6 * Math.abs(d)); return V(b.x * (1 + .10 * d * (1 - s * s)), b.y + y + side, b.z + reach * d).applyQuaternion(S.q).add(S.o).sub(S.head); };
    const rows = []; for (let j = 0; j <= D; j++) rows.push(Array.from({ length: C + 1 }, (_, i) => L(i / C * 2 - 1, j / D, .0014))); for (const [d, y] of [[1.012, .0004], [1.012, -.0010]]) rows.push(Array.from({ length: C + 1 }, (_, i) => L(i / C * 2 - 1, d, y))); for (let j = D; j >= 0; j--) rows.push(Array.from({ length: C + 1 }, (_, i) => L(i / C * 2 - 1, j / D, -.0020))); return add(skinOf(rows, (u, v, i, j) => [u, j <= D ? j / D * .5 : .5 + (j - D) / (D + 3) * .5]), mat);
  }, peak = () => sewing('peak', 512, 512, (seam, run, hole, w, h) => { for (let k = 1; k <= 7; k++) run([0, h - k * h * .5 / 7.6], [w, h - k * h * .5 / 7.6]); });
  if (kind === 'cap') {
    const Hh = H + .021, prof = (th, t) => { const F = ((1 + Math.cos(th)) / 2) ** 1.4, a = t * Math.PI / 2, y = Hh * Math.sin(a) ** lerp(1.02, .88, F), d = base(th) * Math.cos(a) ** lerp(.74, .46, F) * (1 + .020 * F * Math.sin(Math.min(1, t * 2.2) * Math.PI)); return [y, t > .995 ? 0 : Math.max(d + .0011 * Math.abs(Math.sin(th * 3)) ** .5 * Math.sin(t * Math.PI), y < H ? r(th, y) + .0045 : 0)]; };
    const M = 26, rows = [ring(th => S.out(th, .012, base(th) - .0024)), ring(th => S.out(th, -.0004, base(th) - .0022)), ring(th => S.out(th, -.0010, base(th) - .0008))]; for (let j = 0; j <= M; j++) rows.push(ring(th => { const [y, d] = prof(th, j / M); return S.out(th, y, d); }));
    const sew = sewing('crown', 1024, 512, (seam, run, hole, w, h) => { for (let k = 0; k <= 6; k++) { const x = k / 6 * w; seam([x, 0], [x, h]); run([x - 8, 0], [x - 8, h]); run([x + 8, 0], [x + 8, h]); if (k < 6) hole(x + w / 12, h * .30, 6); } run([0, h - 26], [w, h - 26]); });
    A = P({ ...HATCLOTH, ...sew }); B = P({ ...HATCLOTH, ...peak() }); front = add(skinOf(rows, (u, v, i, j) => [u, clamp((j - 3) / M, 0, 1)]), A); brim(.071, B); { const b = new THREE.SphereGeometry(.0068, 16, 10); b.scale(1, .55, 1); const o = add(b, A); o.position.copy(S.out(0, Hh + .0008, 0)); o.quaternion.copy(S.q); }
    inside = (th, y) => { let t = clamp(y / Hh, 0, 1); for (let k = 0; k < 4; k++) { const [a] = prof(th, t); t = clamp(t + (y - a) / Hh, 0, 1); } return prof(th, t)[1] - .0035; }; front.spot = { y: .047, w: { admirals: .108, fsu: .098, title: .098, state: .096, pack: .102, block: .046, wolf: .060 } };
  } else if (kind === 'visor') {
    const top = th => lerp(.026, .052, ((1 + Math.cos(th)) / 2) ** 1.3), d = (th, y) => Math.max(base(th) - .0012, r(th, y) + .0055), rows = [[.010, -.003], [-.0006, -.0024], [-.0010, 0], [.004, .0004], [.35, .0006], [.7, .0004], [.985, 0], [1.0, -.0012], [.97, -.003]].map(([a, o], j) => ring(th => { const y = j > 3 ? a * top(th) : a; return S.out(th, y, d(th, y) + o); }));
    A = P({ ...HATCLOTH, ...sewing('band', 1024, 128, (seam, run, hole, w, h) => { run([0, 14], [w, 14]); run([0, h - 14], [w, h - 14]); }) }); B = P({ ...HATCLOTH, ...peak() }); front = add(skinOf(rows, (u, v, i, j) => [u, clamp((j - 2) / 5, 0, 1)]), A); brim(.071, B); inside = (th, y) => d(th, y) - .004; open = .024; front.spot = { y: .027, w: { admirals: .084, fsu: .073, title: .078, state: .082, pack: .090, block: .026, wolf: .036 } };
  } else if (kind === 'bucket') {
    const Hh = H + .007, Y0 = -.016, body = (th, t) => { const y = Y0 + (Hh - Y0) * Math.min(1, t / .72), k = t < .72 ? 1 - .15 * (t / .72) ** 2 : .85 * Math.sqrt(Math.max(0, 1 - ((t - .72) / .28) ** 2)) ** .9; return [t < .72 ? y - .004 * smooth(t, .6, .72) : Hh - .004 + .006 * smooth(t, .72, 1), t > .999 ? 0 : Math.max((base(th) + .004) * k, y < H ? r(th, y) + .0045 : 0)]; }, M = 24;
    const rows = []; for (const [d, y] of [[.052, -.0350], [.054, -.0338], [.053, -.0322]]) rows.push(ring(th => S.out(th, Y0 + y - .004 * Math.cos(th * 2), base(th) + .003 + d))); for (let k = 5; k >= 1; k--) rows.push(ring(th => S.out(th, Y0 - .0322 * (k / 6) - .004 * Math.cos(th * 2) * k / 6 - .0012, base(th) + .003 + .053 * (k / 6) ** .92))); for (let j = 0; j <= M; j++) rows.push(ring(th => { const [y, d] = body(th, j / M); return S.out(th, y, d); }));
    A = P({ ...HATCLOTH, ...sewing('bucket', 1024, 512, (seam, run, hole, w, h) => { const f = 8 / 32; for (let k = 0; k < 5; k++) run([0, h - h * f * (k + .6) / 5.2], [w, h - h * f * (k + .6) / 5.2]); seam([0, h * (1 - f)], [w, h * (1 - f)]); run([0, h * (1 - f) - 8], [w, h * (1 - f) - 8]); const y = h * (1 - f - (1 - f) * .72); seam([0, y], [w, y]); run([0, y + 8], [w, y + 8]); for (const x of [.25, .75]) { seam([x * w, y], [x * w, h * (1 - f)]); hole(x * w + 40, y + 60, 6); hole(x * w - 40, y + 60, 6); } }) }); B = A; front = add(skinOf(rows, (u, v) => [u, v]), A);
    line = Y0; inside = (th, y) => body(th, clamp((y - Y0) / (Hh - Y0) * .72, 0, .74))[1] - .0035; front.spot = { y: .036, w: { admirals: .088, fsu: .084, title: .080, state: .080, pack: .088, block: .038, wolf: .048 } };
  } else {
    const Hh = H + .022, body = (th, t) => { const a = t * Math.PI / 2, y = Hh * Math.sin(a), d = base(th) * Math.cos(a) ** .66; return [y, t > .995 ? 0 : Math.max(d + .002 + .0022 * Math.sin(th * 5 + 1) * Math.sin(t * Math.PI) * t, y < H ? r(th, y) + .0075 : 0)]; }, M = 24, rows = []; for (let j = 0; j <= M; j++) rows.push(ring(th => { const [y, d] = body(th, j / M); return S.out(th, y, d); }));
    const rib = k => { const t = tile('ribbig').clone(); t.repeat.set(k, 6); t.needsUpdate = true; return t; }, knit = { roughness: .95, sheen: .6, sheenRoughness: .6, side: D2, normalScale: new THREE.Vector2(.9, .9) }; A = P({ ...knit, normalMap: rib(22) }); B = P({ ...knit, normalMap: rib(22) }); add(skinOf(rows, (u, v) => [u, v]), A); low = th => .034 * ((1 - Math.cos(th)) / 2) ** 1.2; // pulled down at the back
    const cuff = [[.006, .000], [-.010, .0006], [-.0125, .0040], [-.009, .0066], [.006, .0074], [.022, .0076], [.038, .0074], [.0445, .0062], [.0455, .0030], [.041, .0014]].map(([y, d]) => ring(th => { const h = y - low(th); return S.out(th, h, Math.max(base(th) - low(th) * .45, r(th, Math.max(h, -.048)) + .0065) + d + .001); })); front = add(skinOf(cuff, (u, v) => [u, v * .4]), B); line = -.010; inside = (th, y) => y < 0 ? Math.max(base(th) - low(th) * .45, r(th, Math.max(y, -.048)) + .0065) - .002 : body(th, Math.asin(clamp(y / Hh, 0, 1)) / (Math.PI / 2))[1] - .003; front.spot = { y: .018, w: { admirals: .084, fsu: .076, title: .072, state: .076, pack: .084, block: .032, wolf: .040 }, cloth: 'd' };
  }
  const widths = front.spot.w;
  widths.packGolf = widths.panthers = widths.block * 1.18;
  widths.carolina = widths.pack;
  const out = cache['hat' + kind] = { g, A, B, front, inside, line, low, open }; front.at = { y: front.spot.y * Math.cos(TILT) + S.o.y - S.head.y }; matt.bones[matt.idx.head].add(g); g.visible = false; return out;
}
/** Hair under a hat: strands that never come out below it are left out, the rest are pressed flat where it covers them and spring back below its edge. null = as it grows */
function comb(matt, h, style = matt.style) {
  if (style) {
    // Press short hair under a hat, keeping the long ends free below the band.
    const g = style.geometry, p = g.attributes.position;
    if (g.combed === h || (!g.combed && !h)) return;
    g.combed = h;
    const original = g.loose ??= p.array.slice();
    p.array.set(original);
    if (h) {
      const S = skull(matt), v = V();
      for (let j = 0; j < original.length; j += 3) {
        v.fromArray(original, j).sub(S.o).applyQuaternion(S.inv);
        const z = v.z - S.zc, th = Math.atan2(v.x, z), line = h.line - h.low(th);
        if (v.y < line - .07 || v.y >= h.open) continue;
        if (h.open > S.H) v.y = Math.min(v.y, S.H);
        const limit = Math.max(.001, h.inside(th, Math.max(line, v.y))) + Math.max(0, line - v.y) * .65;
        const t = Math.min(1, limit / Math.max(.001, Math.hypot(v.x, z)));
        v.set(v.x * t, v.y, z * t + S.zc).applyQuaternion(S.q).add(S.o).toArray(p.array, j);
      }
    }
    p.needsUpdate = true;
    return;
  }
  const m = matt.mesh.hair, g = m.geometry, own = m.own ??= { p: g.attributes.position, i: g.index, n: g.drawRange.count }; if (!h) { g.setAttribute('position', own.p); g.setIndex(own.i); return; } if (h.hair) { g.setAttribute('position', h.hair.p); g.setIndex(h.hair.i); return; }
  const S = skull(matt), src = own.p.array, p = src.slice(), [n, seg] = window.MATT_DATA.geo.hair.strands, K = (seg + 1) * 2, I = own.i.array.slice(), v = V(), per = seg * 6;
  for (let s = 0; s < n; s++) {
    let out = false; for (let k = 0; k < K; k++) { const i = (s * K + k) * 3; v.set(src[i], src[i + 1], src[i + 2]).sub(S.o).applyQuaternion(S.inv); const y = v.y, z = v.z - S.zc, d = Math.hypot(v.x, z), th = Math.atan2(v.x, z), line = h.line - h.low(th), under = y > line - .002 && y < h.open; if (!under) out = true;
      const lim = y >= line ? y < h.open ? Math.max(h.inside(th, y), S.r(th, y) + .0008) : 1 : Math.max(h.inside(th, line), S.r(th, y) + .001) + (line - y) * .34; if (d > lim) { const f = lim / d; v.set(v.x * f, y, z * f + S.zc).applyQuaternion(S.q).add(S.o); p[i] = v.x; p[i + 1] = v.y; p[i + 2] = v.z; } }
    if (!out) I.fill(0, s * per, (s + 1) * per);
  }
  h.hair = { p: new THREE.BufferAttribute(p, 3), i: new THREE.BufferAttribute(I, 1) }; g.setAttribute('position', h.hair.p); g.setIndex(h.hair.i);
}

// Portraits share the hat shape, but have their own colours, badge and hair.
function portraitHat(matt, outfit, hair) {
  const choice = whole(outfit).hat;
  const h = choice.k === 'none' ? null : hat(matt, choice.k);
  if (hair) comb(matt, h, hair);
  if (!h) return null;
  if (!h.portrait) {
    const group = new THREE.Group();
    group.position.copy(matt.R('head'));
    if (choice.k === 'bucket') group.position.y += .024; // keep the wide brim clear of the eyes
    for (const part of h.g.children) {
      const copy = part.clone(false);
      copy.material = new THREE.MeshLambertMaterial({ side: D2 });
      group.add(copy);
    }
    const front = group.children[h.g.children.indexOf(h.front)];
    front.full = h.front.full;
    h.portrait = { group, front, badges: new Map() };
  }
  const { group, front, badges } = h.portrait;
  group.children.forEach((m, i) => m.material.color.set(h.g.children[i].material === h.A ? choice.c : choice.d));
  for (const badge of badges.values()) badge.visible = false;
  const logo = choice.l;
  if (logo !== 'none') {
    const cloth = choice[h.front.spot.cloth || 'c'];
    if (!badges.has(logo)) badges.set(logo, decal(matt, front, logo, cloth, { x: 0, y: h.front.at.y, w: h.front.spot.w[logo], z: 0 }));
    const badge = badges.get(logo);
    const { map, bump } = patch(logo, cloth);
    badge.material.map = map; badge.material.bumpMap = bump;
    badge.visible = true;
  }
  return group;
}
/* ------------------------------------------------------------------ his own clothes in other colours */
function own(matt) {
  return matt.own ??= (() => {
    const o = { shirt: matt.mats.shirt, shorts: matt.mats.shorts, shoes: matt.mats.shoes, glove: matt.mats.glove, tint: matt.mats.shirt.color.clone(), gl: matt.mats.glove.color.clone() }, t = matt.textures, R = matt.R;
    // the stitched monogram is part of the shirt picture: a recoloured or re-lettered shirt samples plain cloth from beside it instead
    const g = matt.mesh.shirt.geometry, P = originalPosition(g), U = g.attributes.uv, I = g.index.array, spot = { x: .0829, y: R('spine01').y + .0707 }, box = [9, 9, -9, -9]; for (let i = 0; i < P.count; i++) if (P.getZ(i) > .05 && Math.hypot(P.getX(i) - spot.x, P.getY(i) - spot.y) < .030) { box[0] = Math.min(box[0], U.getX(i)); box[1] = Math.min(box[1], U.getY(i)); box[2] = Math.max(box[2], U.getX(i)); box[3] = Math.max(box[3], U.getY(i)); } o.spot = spot;
    const plain = m => { const b = new THREE.Vector4(...box); m.onBeforeCompile = s => { s.uniforms.monoB = { value: b }; s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform vec4 monoB;').replace('#include <map_fragment>', 'vec2 mq = min( vMapUv - monoB.xy, monoB.zw - vMapUv ) / ( monoB.zw - monoB.xy ); float mk = smoothstep( 0., .12, min( mq.x, mq.y ) ); diffuseColor *= mix( texture2D( map, vMapUv ), textureLod( map, vMapUv + vec2( 0., ( monoB.w - monoB.y ) * 1.1 ), 3. ), mk );'); }; m.customProgramCacheKey = () => 'mattPlain1'; return m; };
    o.A = plain(o.shirt.clone()); o.B = plain(o.shirt.clone()); o.M = o.shirt.clone(); o.legs = o.shorts.clone(); o.legs.map = t.shirt; o.legs.sheen = .2; o.legs.sheenColor.set(0xffffff); // the shirt picture has the same folds for the legs, in plain white
    for (const m of [o.A, o.B, o.M]) { matt.fabric(m); Golf.tailored(m, false); }
    Golf.tailored(o.legs, true);
    matt.legFolds(o.legs);
    for (const m of [o.A, o.B, o.M, o.legs]) matt.bodyLight(m);
    o.printShirt = printable(o.A, [1.9, 1.9]);
    o.printShorts = printable(o.legs, [2.2, 2.2]);
    // the collar is its own piece of the pattern
    const col = [], rest = []; for (let k = 0; k < I.length; k += 3) { const u = (U.getX(I[k]) + U.getX(I[k + 1]) + U.getX(I[k + 2])) / 3, v = (U.getY(I[k]) + U.getY(I[k + 1]) + U.getY(I[k + 2])) / 3; (u > .715 && u < .80 && v > .28 && v < .49 ? col : rest).push(I[k], I[k + 1], I[k + 2]); } o.index = g.index; o.split = new THREE.BufferAttribute(Uint16Array.from([...rest, ...col]), 1); o.nRest = rest.length; o.nCol = col.length;
    o.C = o.shoes.clone(); o.C.userData.u = { main: { value: COL(WHITE) }, second: { value: COL(INK) } }; const u = o.C.userData.u; o.C.onBeforeCompile = s => { Object.assign(s.uniforms, { shoeA: u.main, shoeB: u.second }); s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform vec3 shoeA, shoeB;').replace('#include <map_fragment>', 'vec3 sc = texture2D( map, vMapUv ).rgb; float sl = dot( sc, vec3( .333 ) ), sock = step( .925, vMapUv.x ) * step( vMapUv.y, .155 ); diffuseColor.rgb *= sock > .5 ? sc * mix( vec3( 1. ), shoeA * 1.2, step( dot( shoeA, vec3( .333 ) ), .12 ) ) : mix( ( shoeB + .006 ) * clamp( sl / .032, .25, 2.2 ), ( shoeA + .004 ) * sl / .72, smoothstep( .10, .34, sl ) );'); }; o.C.customProgramCacheKey = () => 'mattShoe1'; return o;
  })();
}

/* ------------------------------------------------------------------ getting dressed */
/** draws only the triangles for which keep(corner) says yes at every corner; null = all */
function only(m, keep) {
  const a = m.whole ??= m.geometry.index; if (!keep) { if (m.geometry.index !== a) m.geometry.setIndex(a); return; } const P = originalPosition(m.geometry), ok = new Uint8Array(P.count), v = V(); for (let i = 0; i < P.count; i++) ok[i] = keep(v.fromBufferAttribute(P, i), i) ? 1 : 0;
  const I = a.array, out = []; for (let t = 0; t < I.length; t += 3) if (ok[I[t]] && ok[I[t + 1]] && ok[I[t + 2]]) out.push(I[t], I[t + 1], I[t + 2]); m.geometry.setIndex(new THREE.BufferAttribute(I.constructor.from(out), 1));
}
/** share of the way from shoulder to wrist */
function armAt(matt) { const R = matt.R, J = Object.fromEntries([...'LR'].map(s => { const a = R('upperarm01.' + s), b = R('lowerarm01.' + s), c = R('wrist.' + s), lu = a.distanceTo(b), lf = b.distanceTo(c); return [s, { a, b, u: b.clone().sub(a).divideScalar(lu), f: c.clone().sub(b).divideScalar(lf), lu, L: lu + lf }]; })); for (const s of 'LR') J[s].m = J[s].u.clone().add(J[s].f).normalize(); const d = V(); return p => { const q = J[p.x > 0 ? 'L' : 'R'], k = clamp(d.copy(p).sub(q.b).dot(q.m) / .04 + .5, 0, 1), y = d.dot(q.f); return ((d.copy(p).sub(q.a).dot(q.u)) * (1 - k) + (q.lu + y) * k) / q.L; }; }
const weightOf = (matt, m, re) => { const at = new Set(matt.rest.map((b, i) => re.test(b.name) ? i : -1).filter(i => i >= 0)), j = m.geometry.attributes.skinIndex.array, w = m.geometry.attributes.skinWeight.array; return i => { let s = 0; for (let k = 0; k < 4; k++) if (at.has(j[i * 4 + k])) s += w[i * 4 + k]; return s / 255; }; };
let worn = null;
/** Puts an outfit on him. The pieces that need js/data/wardrobe.js must be loaded (Wardrobe.fetch). prep(mesh) may compile what is new first */
function fitNeck(matt) {
  const { neck, inset } = matt.collar || {};
  only(matt.alt?.face || matt.mesh.face, neck ? p => p.y > neck[1] + neck[0] * p.z + inset : null);
}
async function wear(matt, outfit, prep) {
  try { await putOn(matt, outfit, prep); }
  finally { Golf.avatars.fit(matt); }
}
// Decals share the garment's skin buffers. Keep one mesh per placement and
// logo, and change the thread color without recompiling on each player's turn.
const badges = new WeakMap();
async function putOn(matt, outfit, prep) {
  const o = whole(outfit), my = wear.n = (wear.n || 0) + 1, M = matt.mesh; if (!worn && classic(o)) return; const w = own(matt), top = o.jacket.k !== 'none' ? garment(matt, o.jacket.k) : null, shirt = o.shirt.k !== 'polo' ? garment(matt, o.shirt.k) : null, legs = o.legs.k !== 'shorts' ? garment(matt, o.legs.k) : null, h = o.hat.k !== 'none' ? hat(matt, o.hat.k) : null, used = [top, shirt, legs].filter(Boolean), full = top && top.id !== 'vest', arm = armAt(matt);
  await Promise.all(used.flatMap(g => g.ready));
  if (my !== wear.n) return;
  // colours
  (shirt ? shirt.print : w.printShirt)(o.shirt.print);
  (legs ? legs.print : w.printShorts)(o.legs.print);
  top?.paint(o.jacket.c, o.jacket.d); shirt?.paint(o.shirt.c, o.shirt.d); legs?.paint(o.legs.c, o.legs.d); if (h) { h.A.color.set(o.hat.c); h.B.color.set(o.hat.k === 'bucket' ? o.hat.c : o.hat.d); }
  // new meshes: marks, and shaders built before anything is swapped, so the picture never stops
  const fresh = [], mark = (host, id, cloth, at) => {
    let set = badges.get(host);
    if (!set) badges.set(host, set = new Map());
    if (!set.has(id)) {
      const mesh = decal(matt, host, id, cloth, at);
      mesh.visible = false; set.set(id, mesh);
    }
    const d = set.get(id), thread = patch(id, cloth);
    d.material.map = thread.map; d.material.bumpMap = thread.bump;
    fresh.push(d); return d;
  }, chest = { ...w.spot, x: w.spot.x }, size = { packGolf: .062, panthers: .069, carolina: .097, fsu: .092, state: .078, pack: .086, block: .042, wolf: .068, title: .082, mono: .043 };
  if (h && o.hat.l !== 'none') { const c = o.hat[h.front.spot.cloth || 'c'], d = mark(h.front, o.hat.l, c, { x: 0, y: h.front.at.y, w: h.front.spot.w[o.hat.l], z: 0 }); d.hat = true; }
  if (top && o.jacket.l !== 'none') mark(top.main, o.jacket.l, o.jacket.c, { ...chest, y: chest.y + .004, w: size[o.jacket.l] });
  const plain = !shirt && !top && !o.shirt.print && o.shirt.l === 'mono' && lum(o.shirt.c) > .5;
  if (!top && o.shirt.l !== 'none' && !plain) {
    const host = shirt ? shirt.main : M.shirt, big = o.shirt.k === 'tee' && o.shirt.l !== 'mono';
    const tee = { packGolf: .168, panthers: .19, carolina: .264, fsu: .222, state: .235, pack: .25, block: .13, wolf: .165, title: .22 };
    host.full ??= M.shirt.geometry.index.array;
    mark(host, o.shirt.l, o.shirt.c, big ? { x: 0, y: chest.y - .012, w: tee[o.shirt.l] } : { ...chest, w: size[o.shirt.l] });
  }
  if (prep) await prep([...fresh, ...used.flatMap(g => g.meshes), ...(h ? h.g.children : [])]);
  if (my !== wear.n) return;
  for (const m of wear.marks || []) m.visible = false;
  wear.marks = fresh; fresh.forEach(m => { m.visible = true; });
  for (const k in cache) if (cache[k].meshes) for (const m of cache[k].meshes) m.visible = used.includes(cache[k]) && !(full && cache[k] === shirt); for (const k of ['cap', 'visor', 'bucket', 'beanie']) if (cache['hat' + k]) cache['hat' + k].g.visible = cache['hat' + k] === h; comb(matt, h);
  // his own shirt, shorts, shoes and glove
  const polo = !shirt && !full, base = w.tint; M.shirt.visible = polo; M.shorts.visible = !legs;
  if (polo) { const a = o.shirt.c, b = o.shirt.d; w.A.color.copy(base).multiply(COL(a)); w.B.color.copy(base).multiply(COL(b)); const g = M.shirt.geometry; g.clearGroups(); M.shirt.whole = null; g.setIndex(w.index); if (a === WHITE && b === WHITE && plain) M.shirt.material = w.shirt; else { const main = plain ? w.M : w.A; main.color.copy(base).multiply(COL(a)); g.setIndex(w.split); g.addGroup(0, w.nRest, 0); g.addGroup(w.nRest, w.nCol, 1); M.shirt.material = [main, w.B]; } }
  if (!legs) { const k = o.legs.c === NAVY && !o.legs.print; M.shorts.material = k ? w.shorts : w.legs; if (!k) w.legs.color.set(o.legs.c); }
  const sh = o.shoes.c === WHITE && o.shoes.d === INK; M.shoes.material = sh ? w.shoes : w.C; w.C.userData.u.main.value.set(o.shoes.c); w.C.userData.u.second.value.set(o.shoes.d); w.glove.color.copy(w.gl).multiply(COL(o.glove.c));
  // nothing covered is drawn, so nothing can come through
  const end = Math.max(full ? top.end : 0, shirt ? shirt.end : 0), hemY = Math.min(top ? top.hem : 9, shirt ? shirt.hem : 9), under = hemY < 9 ? hemY + (top ? .080 : .052) : 9, aw = weightOf(matt, M.skin, /^(shoulder01|upperarm|lowerarm|wrist|finger)/), lw = weightOf(matt, M.skin, /^(pelvis|upperleg|lowerleg|foot|toe)/), hw = weightOf(matt, M.skin, /^(neck03|head|jaw)/), cut = end || legs;
  only(M.skin, cut || matt.alt ? (p, i) => matt.alt && p.y > 1.62 ? false : lw(i) > .5 ? !legs : !end ? true : aw(i) > .5 ? arm(p) > end - .035 : hw(i) > .5 : null); // under a closed top only the hands, bare legs and the lining of his mouth are left
  matt.collar = { neck: (top || shirt)?.neck, inset: !top && o.shirt.k === 'tee' ? .003 : .016 };
  fitNeck(matt);
  if (legs) only(M.shoes, p => p.y < .118); else only(M.shoes, null);
  for (const m of legs ? legs.meshes : [M.shorts]) only(m, under < 9 ? p => p.y < under : null);
  if (top && !full) { for (const m of shirt ? shirt.meshes : [M.shirt]) { const on = weightOf(matt, m, /^(shoulder01|upperarm|lowerarm|wrist)/), sleeve = (p, i) => on(i) > .42 && arm(p) > -.07; if (m === M.shirt) { const g = m.geometry; g.clearGroups(); m.whole = null; g.setIndex(w.index); m.material = w.A; only(m, sleeve); } else only(m, sleeve); } } else if (shirt) for (const m of shirt.meshes) only(m, null);
  for (const s of 'LR') for (const c of matt.bones[matt.idx['lowerarm02.' + s]].children) if (!c.isBone) c.visible = end < .95; // watch and bracelet: under a long cuff
  worn = o;
}

/* ------------------------------------------------------------------ the panel: the game's own picture is the mirror, the choices sit beside it */
const css = `#panel.mirror{width:100vw;height:100dvh;max-width:none;max-height:none;background:none;border-radius:0;overflow:hidden}#panel.mirror::backdrop{background:none}.dressing #title,.dressing #soft{visibility:hidden}
#panel.mirror #panelBody{padding:0;height:100%;display:block}.wear{height:100%;display:grid;grid-template-columns:minmax(0,1fr) min(440px,46vw)}.wear .glass{position:relative;cursor:grab;touch-action:none}.wear .glass:active{cursor:grabbing}.wear .glass:focus-visible{outline:3px solid var(--ball);outline-offset:-6px}
.wear .glass small{position:absolute;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);background:rgba(16,35,27,.78);color:#fff;border-radius:6px;padding:4px 12px;font-size:14px;white-space:nowrap;pointer-events:none;transition:opacity .4s}.wear .glass.turned small{opacity:0}
.wear .rail{background:var(--paper);display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;gap:14px;padding:22px 22px 0;overflow:hidden}.wear nav{display:flex;flex-wrap:wrap;gap:4px;overflow-x:auto;scrollbar-width:none;margin:0 -22px;padding:3px 22px}.wear nav button{flex:1 0 auto;padding:0 12px}
#panelBody .wear button[aria-pressed=true]{background:var(--ball)}.wear .ways.covers{grid-template-columns:1fr}.wear .ways.covers button{min-height:44px}
.wear .rail{container-type:inline-size}
.wear .teamFilters{display:grid;grid-template-columns:repeat(5,auto);gap:4px}
.wear .teamFilters button{display:flex;gap:4px;align-items:center;justify-content:center;padding:0 4px;font-size:15px;line-height:1.1}
.wear .teamFilters canvas{width:20px;height:20px}
.wear .opts{overflow:auto;overscroll-behavior:contain;display:grid;gap:16px;align-content:start;margin:0 -22px;padding:3px 22px 14px}.wear h3{font:600 16px/1.2 Barlow,sans-serif;margin:0 0 8px}.wear .ways{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:6px}.wear .ways button{padding:0 10px;line-height:1.15}
.wear .looks{grid-template-columns:1fr 1fr}
.wear .looks button,.wear .prints button{display:flex;align-items:center;text-align:left;gap:9px;padding:6px 9px}
.wear .looks canvas{width:65px;height:auto;flex:none}
.wear .prints button{font-size:15px;gap:7px;padding:5px 7px}
.wear .prints canvas{width:32px;height:32px;flex:none;border-radius:4px;box-shadow:0 0 0 1px rgba(16,35,27,.23)}
@container(max-width:355px){.wear .teamFilters canvas{display:none}.wear .teamFilters button{font-size:14px;padding:0 3px}.wear .looks button{padding:6px;gap:6px;font-size:15px}.wear .looks canvas{width:50px}}
@container(max-width:295px){.wear .looks button{min-height:54px;font-size:14px;gap:4px;padding:4px}.wear .looks canvas{width:43px}.wear .teamFilters{gap:3px}}
.wear .cols{display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:6px}#panelBody .wear .cols button,.wear .cols label{min-height:44px;padding:0;border-radius:6px;box-shadow:inset 0 0 0 1px rgba(16,35,27,.28);position:relative;overflow:hidden}#panelBody .wear .cols button{background:var(--c)}#panelBody .wear .cols [aria-pressed=true]{box-shadow:inset 0 0 0 1px rgba(16,35,27,.28),0 0 0 2px var(--paper),0 0 0 5px var(--green);overflow:visible}
.wear .cols label{grid-column:span 2;display:grid;place-content:center;font-weight:600;font-size:15px;background:conic-gradient(from 90deg,#f2c9c4,#f4ecc2,#cfe8cb,#c6e4ec,#cfcdf0,#efc9e4,#f2c9c4);cursor:pointer}.wear .cols label:focus-within{outline:3px solid var(--green);outline-offset:2px}.wear .cols input{position:absolute;inset:0;width:100%;height:100%;min-height:0;opacity:0;cursor:pointer;padding:0;border:0}
#panelBody .wear footer{margin:0 -22px;padding:12px 22px max(12px,env(safe-area-inset-bottom));border-top:1px solid var(--line);position:static}
@media(max-width:700px),(max-height:520px){.wear nav{flex-wrap:nowrap}}@media(orientation:portrait),(max-height:520px){.wear .glass small{left:10px;transform:none}}@media(orientation:portrait){.wear{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) minmax(0,54%)}.wear .rail{padding:12px 16px 0;gap:10px;border-radius:10px 10px 0 0}#panelBody .wear h2{font-size:28px}.wear nav,.wear .opts,#panelBody .wear footer{margin:0 -16px;padding-left:16px;padding-right:16px}#panelBody .wear footer{padding-top:8px;padding-bottom:max(8px,env(safe-area-inset-bottom))}}
@media(orientation:portrait) and (max-height:600px){.wear .rail{grid-template-rows:auto minmax(0,1fr) auto;padding-top:8px;gap:6px}.wear .rail h2,.wear .fine{display:none}.wear .glass small{bottom:6px;font-size:13px;padding:2px 10px}#panelBody .wear footer{padding-top:6px;padding-bottom:max(6px,env(safe-area-inset-bottom))}}
@media(max-height:520px) and (orientation:landscape){.wear{grid-template-columns:minmax(0,1fr) minmax(280px,54vw)}.wear .rail{padding:8px 14px 0;gap:6px;grid-template-rows:auto minmax(0,1fr) auto}.wear .rail h2{display:none}.wear nav,.wear .opts,#panelBody .wear footer{margin:0 -14px;padding-left:14px;padding-right:14px}.wear nav button{padding:0 9px}#panelBody .wear footer{padding-top:6px;padding-bottom:6px}}`;
const VIEW = { body: [.94, 2.10], face: [1.728, .40], hair: [1.676, .55], looks: [.93, 2.16], covers: [1.15, .49], hat: [1.66, .50], shirt: [1.27, .92], jacket: [1.27, .92], legs: [.62, 1.36], shoes: [.12, .56], glove: [.88, .62] }; // middle height and how much height to show, metres
let mirror = null;
/** g: { open(html), matt, save, store, sound, prep }. Opens the panel and returns what to do when it closes */
function openMirror(g, TABS, tab, title, footer) {
  if (!cache.css) { cache.css = 1; document.head.append(Object.assign(document.createElement('style'), { textContent: css })); }
  g.open(`<div class="wear"><div class="glass" tabindex="0" role="img" aria-label="Golfer preview. Drag or use the arrow keys to turn."><small>Drag to turn</small></div><div class="rail"><h2>${title}</h2><nav aria-label="${title}">${TABS.map(([k, n]) => `<button type="button" data-tab="${k}">${n}</button>`).join('')}</nav><div class="opts"></div><footer>${footer}</footer></div></div>`);
  const dlg = document.getElementById('panel'), box = dlg.querySelector('.wear'), glass = box.querySelector('.glass'); dlg.classList.add('mirror'); document.body.classList.add('dressing'); mirror = { turn: 0, glass, tab, want: 0 };
  const spin = a => { mirror.want += a; glass.classList.add('turned'); }; let x0 = null; glass.onpointerdown = e => { glass.setPointerCapture(e.pointerId); x0 = e.clientX; }; glass.onpointermove = e => { if (x0 == null) return; spin((e.clientX - x0) * .011); x0 = e.clientX; }; glass.onpointerup = glass.onpointercancel = () => { x0 = null; }; glass.onkeydown = e => { const k = { ArrowLeft: -.3, ArrowRight: .3 }[e.key]; if (k) { e.preventDefault(); spin(k); } };
  return () => { dlg.classList.remove('mirror'); document.body.classList.remove('dressing'); mirror = null; };
}

/** The profile editor uses the same live camera, touch gestures and wardrobe as play. */
function appearance(g) {
  const tabs = [['body', 'Body'], ['face', 'Face'], ['hair', 'Hair']];
  const hide = openMirror(g, tabs, 'body', 'Appearance', '<button class="go" data-save-look>Save</button><button data-reset-look>Reset</button><button data-act="profileBack">Cancel</button>');
  const box = document.querySelector('.wear'), opts = box.querySelector('.opts'), save = box.querySelector('[data-save-look]');
  box.querySelector('h2').textContent = g.name;
  const glass = box.querySelector('.glass');
  glass.setAttribute('aria-label', 'Preview of ' + g.name + '. Drag or use the arrow keys to turn.');
  glass.querySelector('small').textContent = 'Drag to turn';
  box.classList.add('appearance');
  let pick = Players.appearance(g.current), tab = 'body', revision = 0, styled = false;
  function choices(key, title) {
    const list = Object.entries(Players.looks[key]).filter(([v]) => !Players.namedFaces.includes(v) || pick.body === 'male');
    return `<div><h3>${title}</h3><div class="ways ${key}">${list.map(([v, label]) =>
      `<button data-field="${key}" data-pick="${v}" aria-pressed="${pick[key] === v}">${key === 'color' ? `<i style="background:${Golf.avatars.colors[v]}"></i>` : ''}${label}</button>`).join('')}</div></div>`;
  }
  function draw() {
    mirror.tab = tab;
    for (const b of box.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === tab);
    opts.innerHTML = tab === 'body' ? choices('body', 'Body type') + choices('build', 'Build')
      : tab === 'face' ? choices('face', 'Face') + choices('eyewear', 'Eyewear') : choices('hair', 'Hairstyle') + (pick.hair === 'none' ? '' : choices('color', 'Hair color'));
  }
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  box.querySelector('footer').append(status);
  async function preview() {
    const id = ++revision;
    save.disabled = true;
    status.textContent = '';
    const timer = setTimeout(() => { if (revision === id) status.textContent = 'Loading…'; }, 200);
    try {
      await Golf.avatars.prepare(g.matt, pick);
      if (revision !== id) return;
      const oldFace = g.matt.alt;
      Golf.avatars.apply(g.matt, pick);
      if (g.matt.alt !== oldFace) fitNeck(g.matt);
      comb(g.matt, null);
      save.disabled = false;
      status.textContent = '';
    } catch {
      if (revision === id) status.textContent = 'Couldn’t load. Tap the option to retry.';
    } finally { clearTimeout(timer); }
  }
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if ('saveLook' in d) return g.saveLook(pick);
    if (d.tab) { tab = d.tab; draw(); opts.scrollTop = 0; return; }
    if ('resetLook' in d) { pick = Players.appearance(); styled = false; }
    else if (d.pick) {
      pick[d.field] = d.pick;
      if (d.field === 'hair' || d.field === 'color') styled = true;
      if (pick.body === 'female' && Players.namedFaces.includes(pick.face)) {
        pick.face = 'classic';
        if (!styled && pick.hair === 'swept' && pick.color === 'silver') { pick.hair = 'ponytail01'; pick.color = 'brown'; }
      }
    } else return;
    const scroll = opts.scrollTop;
    draw(); opts.scrollTop = scroll;
    if (d.pick) opts.querySelector('[data-pick="' + d.pick + '"]')?.focus({ preventScroll: true });
    preview();
  });
  draw();
  return () => { revision++; hide(); };
}
// A small outfit laid out flat, using the same prints as the 3D clothes.
function swatch(g, part, path, size) {
  g.fillStyle = part.c; g.fill(path);
  if (part.print) {
    const fabric = g.createPattern(printTile(part.print), 'repeat');
    fabric.setTransform(new DOMMatrix().scale(size / 256));
    g.fillStyle = fabric; g.fill(path);
  }
}
const miniatures = [];
function miniature(i) {
  return miniatures[i] ??= canvas(216, 168, g => {
    const { hat, shirt, jacket, legs, shoes } = whole(LOOKS[i][1]);
    g.scale(3, 3); g.lineWidth = .85; g.lineJoin = 'round'; g.strokeStyle = 'rgba(12,32,38,.36)';
    function piece(d, part, size = 10) {
      const path = new Path2D(d);
      swatch(g, part, path, size); g.stroke(path);
    }
    if (hat.k === 'beanie') {
      piece('M11 12 Q10 1 20 1 Q30 1 29 12Z', hat);
      piece('M10 10 H30 V14 H10Z', { c: hat.d });
    } else if (hat.k !== 'none') {
      if (hat.k !== 'visor') piece('M10 12 Q10 2 20 2 Q30 2 30 12Z', hat);
      piece(hat.k === 'bucket' ? 'M10 10 H30 L34 14 H6Z' : 'M10 9 H30 L35 13 H10Z', { c: hat.d });
    }
    const top = jacket.k === 'none' ? shirt : jacket, arms = jacket.k === 'vest' ? shirt : top;
    const long = arms.k === 'zip' || arms !== shirt;
    piece(long ? 'M12 19 L5 23 1 46 8 47 13 32 H27 L32 47 39 46 35 23 28 19Z'
      : 'M12 19 L5 23 1 33 8 36 13 29 H27 L32 36 39 33 35 23 28 19Z', arms);
    piece('M10 20 L16 17 H24 L30 20 V51 H10Z', top);
    if (top.k !== 'tee') piece('M14 17 L17 16 20 22 23 16 26 17 25 24 20 22 15 24Z', { c: top.d });
    g.beginPath(); g.moveTo(20, 22); g.lineTo(20, top === jacket ? 51 : 29); g.stroke();
    if (top === jacket && jacket.k !== 'wind') for (let y = 26; y < 49; y += 6) g.strokeRect(10, y, 20, .1);
    piece(legs.k === 'shorts' ? 'M44 3 H68 L70 29 H58 L56 18 54 29 H42Z'
      : 'M44 3 H68 L69 45 H59 L56 18 53 45 H43Z', legs, 19);
    g.strokeRect(44, 3, 24, 3);
    for (const x of [41, 57]) {
      g.save(); g.translate(x, 48);
      piece('M1 0 H7 Q9 2 14 3 V6 H1Z', shoes);
      g.fillStyle = shoes.d; g.fillRect(1, 4, 13, 1.5); g.restore();
    }
  });
}
function prints(ids, p, btn) {
  return `<div><h3>Pattern</h3><div class="ways prints">${['solid', ...ids].map(id =>
    btn('print', id, PRINTS[id]?.name || 'Solid', id === (p.print || 'solid'))).join('')}</div></div>`;
}

function show(g) {
  let filter = 'all';
  let tab = 'looks', o = whole(g.save.outfit), busy = 0; const TABS = [['looks', 'Outfits'], ['covers', 'Headcovers'], ...Object.keys(KINDS).map(k => [k, KINDS[k].name])];
  const hide = openMirror(g, TABS, 'looks', 'Wardrobe', '<button type="button" class="go" data-act="close">Done</button><button type="button" data-reset>Classic look</button>');
  const box = document.querySelector('.wear'), opts = box.querySelector('.opts');
  const btn = (attr, v, name, on, extra = '') => `<button type="button" data-${attr}="${v}" aria-pressed="${on}"${extra}>${name}</button>`, colours = (key, title, v) => `<div><h3>${title}</h3><div class="cols" data-key="${key}">${SWATCH.map(([n, c]) => btn('col', c, '', c === v, ` style="--c:${c}" aria-label="${n}" title="${n}"`)).join('')}<label title="Any color"${SWATCH.some(s => s[1] === v) ? '' : ' aria-pressed="true"'}>Any color<input type="color" value="${v}" aria-label="${title}: any color"></label></div></div>`;
  const glass = box.querySelector('.glass'), label = glass.getAttribute('aria-label');
  function showCover(on) {
    if (on === !!mirror.cover) return;
    if (on) {
      mirror.cover = Bag.sample();
      g.matt.group.parent.add(mirror.cover);
      mirror.prevTurn = mirror.want; mirror.turn = mirror.want = 0;
      glass.setAttribute('aria-label', 'Driver headcover. Drag or use the arrow keys to turn.');
    } else {
      mirror.cover.removeFromParent(); mirror.cover = null;
      mirror.turn = mirror.want = mirror.prevTurn;
      glass.setAttribute('aria-label', label);
    }
    g.matt.group.visible = !on;
  }
  function draw() {
    showCover(tab === 'covers');
    box.querySelector('[data-reset]').hidden = tab === 'covers';
    box.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === tab)); mirror.tab = tab; const keep = opts.scrollTop, K = KINDS[tab], p = o[tab];
    if (tab === 'covers') {
      const choices = Object.entries(Players.headcovers).map(([id, name]) =>
        btn('cover', id, name, id === g.gear.covers)).join('');
      opts.innerHTML = `<div class="ways covers">${choices}</div>
        <p class="fine">Covers your woods, hybrids and putter. Choose Match bag to use the design from your bag.</p>
        <p role="status" class="fine"></p>`;
    } else if (!K) {
      const filters = [['all', 'All'], ['daly', 'Daly style'], ['tour', 'Tour'], ['packGolf', 'NC State'], ['panthers', 'Panthers']].map(([id, name]) =>
        btn('team', id, (id === 'packGolf' || id === 'panthers' ? '<canvas aria-hidden="true" width="96" height="96"></canvas>' : '') + name, filter === id));
      const looks = LOOKS.map(([n, l, team], i) => {
        if (filter !== 'all' && team !== filter) return '';
        return btn('look', i, n, same(l, o));
      });
      opts.innerHTML = `<div role="group" aria-label="Filter outfits" class="teamFilters">${filters.join('')}</div>
        <div class="ways looks">${looks.join('')}</div><p class="fine">Pick an outfit, then change any piece. Your outfit is kept on this device.</p>`;
      for (const icon of opts.querySelectorAll('[data-team] canvas'))
        Bag.teamBadge(icon.getContext('2d'), icon.parentElement.dataset.team, 48, 48, 94);
      for (const b of opts.querySelectorAll('[data-look]')) b.prepend(miniature(b.dataset.look));
    } else {
      const names = Object.entries(K.styles), bare = p.k === 'none', second = K.two?.[p.k ?? ''];
      const styles = names.length ? `<div class="ways">${names.map(([k, n]) => btn('style', k, n, k === p.k)).join('')}</div>` : '';
      const logos = K.logos ? `<div><h3>Logo</h3><div class="ways">${K.logos.map(k => btn('logo', k, LOGOS[k], k === p.l)).join('')}</div>
        ${tab === 'shirt' && o.jacket.k !== 'none' && o.jacket.k !== 'vest' ? '<p class="fine">Under the jacket for now. Take the jacket off to see it.</p>' : ''}</div>` : '';
      opts.innerHTML = styles + (bare ? '' : (K.prints ? prints(K.prints, p, btn) : '') +
        colours('c', p.print ? 'Base color' : 'Color', p.c) + logos + (second ? colours('d', second, p.d) : ''));
      for (const b of opts.querySelectorAll('[data-print]')) {
        const print = b.dataset.print === 'solid' ? null : b.dataset.print;
        b.prepend(canvas(96, 96, g => swatch(g, { c: p.c, print }, new Path2D('M0 0 H96 V96 H0Z'), print === 'stripe' ? 30 : 92)));
      }
    }
    opts.scrollTop = draw.last === tab ? keep : 0; draw.last = tab;
  }
  async function put() { const my = ++busy; g.save.outfit = classic(o) ? null : o; g.store(); box.classList.add('busy'); try { await fetchFor(o); if (my === busy) await wear(g.matt, o, g.prep); } catch (e) { console.warn(e); if (my === busy) opts.insertAdjacentHTML('afterbegin', '<p>Those clothes didn’t load. Check your connection and pick them again.</p>'); } if (my === busy) box.classList.remove('busy'); }
  const set = (k, v) => {
    const p = o[tab];
    if (k === 'c' && p.d === p.c) p.d = v; // the second colour follows the first until it is chosen itself
    if (k === 'print' && v === 'solid') delete p.print;
    else p[k] = v;
    draw(); put();
  };
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.tab) { tab = d.tab; draw(); b.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } else if (d.cover) {
      if (g.setCover(d.cover)) {
        for (const button of opts.querySelectorAll('[data-cover]')) button.setAttribute('aria-pressed', button === b);
        opts.querySelector('[role=status]').textContent = '';
      } else opts.querySelector('[role=status]').textContent = 'Could not save this selection. Check your device storage.';
    } else if (d.team) {
      filter = d.team; draw(); opts.scrollTop = 0;
      opts.querySelector('[data-team][aria-pressed=true]').focus({ preventScroll:true });
    } else if (d.look) { o = whole(LOOKS[d.look][1]); draw(); put(); } else if ('reset' in d) { filter = 'all'; o = whole(null); draw(); put(); } else if (d.style) set('k', d.style); else if (d.print) set('print', d.print); else if (d.logo) set('l', d.logo); else if (d.col) set(b.closest('[data-key]').dataset.key, d.col); });
  box.addEventListener('input', e => { if (e.target.type !== 'color') return; e.stopPropagation(); const key = e.target.closest('[data-key]').dataset.key, p = o[tab], v = e.target.value; if (key === 'c' && p.d === p.c) p.d = v; p[key] = v; clearTimeout(show.t); show.t = setTimeout(put, 60); }); box.addEventListener('change', e => { if (e.target.type === 'color') { e.stopPropagation(); draw(); } });
  draw(); fetchFor(LOOKS[3][1]).catch(() => { }); // the clothes come in while he looks at the ready-made outfits
  return () => { showCover(false); hide(); };
}
/** where the camera stands so that he fills the glass, not the part under the choices. Returns [position, target, field of view] or null */
function camera(teeH) {
  if (!mirror) return null;
  if (mirror.cover) {
    mirror.cover.position.set(0, teeH + VIEW.covers[0], 0);
    mirror.cover.rotation.y = mirror.turn;
  }
  const r = mirror.glass.getBoundingClientRect(), W = innerWidth, H = innerHeight, f = 24, [mid, tall] = VIEW[mirror.tab], share = clamp(r.height / H, .1, 1), wide = clamp(r.width / r.height, .2, 4), show = Math.max(tall, { body: .95, face: .34, hair: .48, looks: .95, covers: .24, shirt: .86, jacket: .86, legs: .75, glove: .5, shoes: .56, hat: .36 }[mirror.tab] / wide), full = show / share, d = full / 2 / Math.tan(f * rad / 2), nx = (r.left + r.width / 2) / W * 2 - 1, ny = 1 - (r.top + r.height / 2) / H * 2, dx = -nx * full / 2 * W / H, dy = -ny * full / 2;
  return [V(dx, teeH + mid + dy + d * .045, d), V(dx, teeH + mid + dy, 0), f];
}
/** how far he has been turned */
function turn(dt) { if (!mirror) return 0; mirror.turn += (mirror.want - mirror.turn) * (1 - Math.exp(-14 * dt)); return mirror.turn; }
/** he looks at you as long as he can do so without breaking his neck, else straight ahead. v: you, in his own frame */
function look(v) { if (!mirror) return; const k = 1 - smooth(Math.abs(Math.atan2(v.x, v.z)), 50 * rad, 95 * rad); v.lerp(V(0, 1.62, 3), 1 - k); }
/** a gloved hand to look at while the glove is being chosen */
function after(matt) { if (mirror?.tab === 'glove') { matt.mesh.glove.visible = true; matt.mesh.bare.visible = false; } }
window.Wardrobe = { wear, fetch: fetchFor, show, appearance, camera, turn, look, after, whole, classic, needs, portraitHat, LOOKS, KINDS, get worn() { return worn; }, get open() { return !!mirror; } };
})();
