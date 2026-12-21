/* Seasons: what spring, summer, fall and winter do to the trees, turf, ground and air of each place. Summer is the look everything else is built for and
   needs nothing extra. Season.look(season, region) is plain data; js/world.js reads it (search for "season"). The seasonal tree sprites
   (js/data/season-broad.js for fall and winter, season-spring.js for spring) load on demand on the range and in North Carolina. */
(() => {
const lin = v => Math.pow(v / 255, 2.2), rgb = (r, g, b) => [lin(r), lin(g), lin(b)], lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11, mixC = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const KEYS = ['spring', 'summer', 'fall', 'winter'], NAMES = { spring: 'Spring', summer: 'Summer', fall: 'Fall', winter: 'Winter' };
/* Broadleaves of the Carolina Piedmont. Each kind: share of the woods, sprite cells it may use, two leaf colours (sRGB) the crown is mixed from, what it drops: litter amount and 0 brown .. 1 bright.
   The mix is early November in Greensboro: maples and sweetgums at their peak, hickories gold, oaks turning russet, a fifth still green */
const FALL = [
  { p: .15, cells: [1, 1, 3], a: [196, 92, 30], b: [168, 32, 22], litter: 1, hue: 1 },        // red maple
  { p: .11, cells: [1, 0], a: [222, 152, 42], b: [206, 88, 28], litter: 1, hue: .75 },         // sugar maple, orange over gold
  { p: .12, cells: [2, 1], a: [150, 142, 48], b: [218, 166, 46], litter: .9, hue: .5 },       // tulip poplar and hickory, gold
  { p: .09, cells: [2, 1], a: [156, 96, 36], b: [122, 34, 34], litter: .8, hue: .9 },          // sweetgum, wine and amber in one crown
  { p: .19, cells: [0, 0, 3], a: [120, 92, 40], b: [156, 74, 36], litter: .8, hue: .15 },      // red oak, russet
  { p: .13, cells: [0, 3], a: [128, 112, 52], b: [150, 98, 46], litter: .7, hue: .05 },        // white oak, tan over olive
  { p: .13, cells: [0, 1], a: [78, 100, 36], b: [150, 132, 44], litter: .4, hue: .4 },         // turning: green low down, yellow on top
  { p: .08, cells: [0, 2], a: [64, 92, 36], b: [92, 112, 42], litter: .15, hue: .3 } ];         // still green
const WINTER = [{ p: .34, cells: [0], litter: .5 }, { p: .34, cells: [1], litter: .45 }, { p: .21, cells: [2], litter: .4 }, { p: .11, cells: [3], a: [138, 106, 74], b: [160, 122, 84], litter: .6, hold: .42 }]; // beeches and young oaks hold their dead leaves
const SPRING = { small: [ // under 11 m: the flowering trees at the edge of the woods
  { p: .24, cells: [0], a: [226, 224, 206], b: [244, 242, 232], litter: .5, hue: 0 },          // dogwood
  { p: .20, cells: [1], a: [156, 74, 128], b: [196, 104, 162], litter: .45, hue: 1 },          // redbud
  { p: .16, cells: [2], a: [222, 172, 184], b: [244, 212, 218], litter: .9, hue: .5 },         // cherry
  { p: .40, cells: [3], a: [100, 134, 44], b: [146, 172, 62] } ],
  tall: [{ p: .30, cells: [3], a: [104, 130, 44], b: [156, 174, 66] }, { p: .24, cells: [3], a: [92, 132, 48], b: [128, 164, 64] }, { p: .05, cells: [3], a: [138, 84, 58], b: [168, 122, 74] }, { p: .41, tint: [1.60, 1.38, .80] }] }; // new leaves, red maple keys, and summer crowns in a lighter green
/* turf: target colour in sRGB and how far towards it (0..1). ref is the summer colour in js/world.js, so light and dark patches keep their contrast */
const REF = { coast: { rough: [68, 92, 45], fairway: [90, 120, 50], green: [112, 145, 70], tee: [88, 124, 52], fringe: [94, 128, 54], heavy: [146, 130, 70], ob: [112, 110, 60] },
  piedmont: { rough: [62, 92, 40], fairway: [86, 123, 48], green: [112, 145, 70], tee: [88, 124, 52], fringe: [94, 128, 54], heavy: [98, 110, 50], ob: [78, 92, 42] },
  range: { rough: [62, 86, 44], fairway: [84, 117, 50], green: [98, 138, 64], tee: [84, 120, 49] } };
const TURF = {
  coast: { // the rye and poa stay green all year; the native grass is green after the winter rains and gold from May to November
    spring: { rough: [74, 104, 44, .5], fairway: [92, 128, 50, .5], heavy: [104, 124, 52, .82], ob: [98, 116, 52, .7], patch: .5 },
    fall: { rough: [92, 98, 50, .4], fairway: [98, 118, 52, .3], heavy: [158, 134, 80, .6], ob: [134, 118, 68, .5], patch: .6 },
    winter: { rough: [70, 98, 46, .4], fairway: [86, 116, 50, .35], heavy: [108, 116, 58, .72], ob: [98, 108, 54, .6], patch: .6 } },
  piedmont: { // bermuda: bright in spring, pale in fall, straw all winter while the overseeded greens and tees stay green
    spring: { rough: [76, 116, 40, .75], fairway: [98, 140, 48, .75], green: [120, 156, 72, .5], tee: [100, 140, 54, .6], fringe: [104, 142, 56, .6], heavy: [108, 130, 54, .6], ob: [92, 114, 46, .5], patch: .25 },
    fall: { rough: [100, 104, 52, .62], fairway: [108, 122, 56, .55], tee: [98, 124, 54, .4], fringe: [106, 124, 58, .4], heavy: [146, 120, 68, .72], ob: [112, 98, 56, .5], patch: .75 },
    winter: { rough: [146, 132, 94, .90], fairway: [168, 152, 108, .92], green: [98, 134, 66, .6], tee: [100, 132, 62, .7], fringe: [138, 138, 84, .75], heavy: [142, 120, 84, .92], ob: [128, 112, 82, .8], patch: .30 } },
  range: { spring: { rough: [70, 100, 44, .5], fairway: [92, 128, 50, .5], patch: .2 }, fall: { rough: [70, 90, 46, .4], fairway: [90, 116, 54, .35], patch: .4 }, winter: { rough: [104, 104, 62, .6], fairway: [120, 126, 72, .55], tee: [100, 124, 58, .4], patch: .6 } } };
const SURF = ['rough', 'fairway', 'green', 'tee', 'heavy', 'fringe', 'ob'];
/* everything else, by region and season. trees/tint: multiplies the leaves of evergreens. woods: multiplies the solid tree lines behind the sprites, floor: the ground under them, hills: the far land.
   litter: three leaf colours from dull to bright, amount (in fall both this and the leaves left on the trees are the player's, Season.leaves), straw (pine needles under the pines); fall: leaves in the air; flowers in the native grass; air: multipliers on the sky look; density: share of
   the summer crown the ball meets, by tree kind */
const ALL = {
  piedmont: {
    spring: { file: 'spring', trees: 1, pines: [1.06, 1.08, .95], woods: [1.7, 1.55, 1.1], floor: [1.15, 1.25, .95], litter: { a: [236, 232, 218], m: [236, 200, 208], b: [206, 128, 168], amount: .34, straw: 0, open: 0 }, drift: { n: 90, size: .022, speed: .55, a: [240, 226, 226], b: [226, 176, 198] }, flowers: .35, air: { sat: 1.02, fog: 1.25, tint: [1.02, 1.01, .97] }, density: [1, 1, 1, .7], bark: [[124, 108, 92], [150, 136, 120]] },
    fall: { file: 'broad', trees: 1, pines: [1.02, .98, .92], woods: [4.0, 1.25, .75], floor: [2.1, 1.05, .8], litter: { a: [132, 88, 48], m: [204, 148, 52], b: [178, 62, 32], amount: 1, straw: .4, open: 1 }, drift: { n: 240, size: .055, speed: .9, a: [196, 140, 48], b: [176, 62, 30] }, air: { sat: 1.03, power: 1.02, tint: [1.02, 1, .97] }, density: [1, 1, 1, .75], bark: [[122, 104, 86], [150, 134, 116]] },
    winter: { file: 'broad', trees: 0, pines: [.92, .92, .92], woods: [2.9, 1.65, 3.2], floor: [2.7, 1.7, 2.4], litter: { a: [122, 94, 64], m: [138, 106, 72], b: [140, 98, 66], amount: .30, straw: .5, open: .35 }, air: { sat: .84, power: .9, env: 1.08, tint: [.98, 1, 1.03], con: -.05 }, density: [1, 1, 1, .22], bark: [[112, 98, 84], [142, 128, 112]] } },
  coast: {
    spring: { pines: [1.06, 1.08, .95], shrub: [.92, 1.15, .85], hills: [.62, 1.04, .72], flowers: 1, air: { sat: 1.03 } },
    fall: { pines: [1, .97, .92], shrub: [1.12, .98, .85], hills: [1.08, .98, .86] },
    winter: { pines: [.95, .98, .96], shrub: [.95, 1.08, .9], hills: [.66, .98, .72], air: { sat: .95, power: .95, tint: [.99, 1, 1.02] } } },
  range: { spring: { pines: [1.05, 1.09, .95] }, fall: { pines: [1.05, .98, .88] }, winter: { pines: [1.02, .94, .86], air: { sat: .96, power: .96 } } } };
/** colours for the overhead map (js/holemap.js), by surface code, and two tones for each tree kind */
const MAP = { piedmont: {
    spring: { surf: { 0: [98, 140, 54], 1: [130, 180, 74], 7: [122, 142, 68], 11: [96, 122, 56] }, tree: { 3: ['#5d8a3a', '#8cb552'], 4: ['#c9a3b4', '#efdfe4'] } },
    fall: { surf: { 0: [122, 126, 66], 1: [140, 156, 78], 7: [152, 122, 72], 11: [128, 106, 64] }, tree: { 3: ['#a4562a', '#d08a3a'], 4: ['#a8842e', '#dcb450'] } },
    winter: { surf: { 0: [166, 150, 110], 1: [190, 174, 128], 7: [150, 128, 94], 10: [160, 162, 104], 11: [140, 124, 94] }, tree: { 3: ['#7d6f62', '#a09182'], 4: ['#85766a', '#ab9d90'] } } },
  coast: { spring: { surf: { 7: [122, 146, 74], 11: [104, 128, 68] } }, fall: { surf: { 7: [158, 142, 88] } }, winter: { surf: { 7: [124, 138, 78], 11: [104, 122, 70] } } } };

for (const k of ['fall','winter','spring']) {
  const {file, trees, litter, drift, bark} = ALL.piedmont[k];
  Object.assign(ALL.range[k], {file, trees, litter, drift, bark});
}
ALL.coast.fall.litter = { ...ALL.piedmont.fall.litter, straw: .65 };
const hash = (x, z, k) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
const pick = (T, u) => { for (const t of T) if ((u -= t.p) < 0) return t; return T[T.length - 1]; };
function turf(region, season) { const T = TURF[region]?.[season], R = REF[region]; return { patch: T?.patch || 0, surf: SURF.map(k => { const t = T?.[k], c = t && rgb(...t); return t ? [...c.map(v => v / lum(rgb(...R[k]))), t[3]] : [0, 0, 0, 0]; }) }; } // colour per unit of summer brightness, strength

// Keep the overhead map in step with the tree slider. Only hardwoods change.
function mapPalette(region, season) {
  const palette = MAP[region]?.[season];
  if (!palette) return null;
  if (season !== 'fall' || !palette.tree) return { key: season, ...palette };
  const steps = Math.round(Season.leaves.trees * 10), tree = {};
  for (const [kind, colours] of Object.entries(palette.tree)) {
    tree[kind] = colours.map((colour, i) => {
      const bare = MAP[region].winter.tree[kind][i];
      const channels = hex => hex.slice(1).match(/../g).map(v => parseInt(v, 16));
      return 'rgb(' + mixC(channels(bare), channels(colour), steps / 10).map(Math.round).join(',') + ')';
    });
  }
  return { ...palette, key: 'fall-' + steps, tree };
}
/** all a renderer needs to know. region: 'range' | 'coast' | 'piedmont' */
function look(season, region) {
  const D = ALL[region]?.[season] || {}, L = D.litter; return { key: season, region, file: D.file || null, trees: season === 'fall' ? Season.leaves.trees : D.trees ?? 1, turf: turf(region, season), pines: D.pines || [1, 1, 1], shrub: D.shrub || D.pines || [1, 1, 1], woods: D.woods || [1, 1, 1], floor: D.floor || [1, 1, 1], hills: D.hills || [1, 1, 1], flowers: D.flowers || 0,
    litter: L ? { a: rgb(...L.a), m: rgb(...L.m), b: rgb(...L.b), amount: season === 'fall' ? Season.leaves.ground : L.amount, straw: L.straw, open: L.open } : { a: [0, 0, 0], m: [0, 0, 0], b: [0, 0, 0], amount: 0, straw: 0, open: 0 }, drift: D.drift ? { ...D.drift, a: rgb(...D.drift.a), b: rgb(...D.drift.b) } : null, bark: (D.bark || [[112, 102, 92], [140, 130, 118]]).map(c => rgb(...c)), air: D.air || {}, density: season === 'fall' && D.density ? [1, 1, 1, .22 + .6 * Season.leaves.trees] : D.density || [1, 1, 1, 1], map: mapPalette(region, season) };
}
/** one broadleaf (h its height): which sprite cell and colours it wears. The same tree is always the same species. null: keep the summer sprite */
function broadleaf(L, x, z, h) {
  const T = L.key === 'fall' ? FALL : L.key === 'winter' ? WINTER : L.key === 'spring' ? h < 11 ? SPRING.small : SPRING.tall : null; if (!T) return null;
  const s = pick(T, hash(x, z, 1)), j = hash(x, z, 2), q = hash(x, z, 3), o = { litter: s.litter || 0, hue: s.hue || 0, late: (hash(x, z, 4) - .5) * 2, hold: s.hold || 0 }; // late: how far ahead of or behind the others it sheds. hold: leaves it keeps all winter
  if (s.tint) return { ...o, tint: s.tint.map((v, i) => v * (i ? 1 : .9 + .25 * j)) };
  let a = rgb(...(s.a || [90, 74, 58])), b = rgb(...(s.b || [90, 74, 58])); if (L.key === 'fall') { const g = Math.max(0, j - .72) * 1.5; a = mixC(a, rgb(92, 104, 40), g); b = mixC(b, a, q * .45); } const v = .86 + .30 * q; // some trees are only part way through turning
  return { ...o, cell: s.cells[Math.min(s.cells.length - 1, j * s.cells.length | 0)], a: a.map(c => c * v), b: b.map(c => c * v) };
}

/** The sprite sheet of a season: {col, nor, fit, ready}, fetched and decoded once. Resolves to null if the place needs none or the download failed. */
const sheets = {}, waiting = {};
const load = (season, region) => { const f = ALL[region]?.[season]?.file; if (!f) return Promise.resolve(null); return waiting[f] ??= (async () => {
  await (window.Boot ? Boot.load(`js/data/season-${f}.js`) : loadScript(`js/data/season-${f}.js`)); const D = window.SEASON_TEX[f], t = { fit: D.fit, bare: blank() }; for (const k of ['col', 'aux', 'bare']) { if (!D[k]) continue; const x = t[k] = Golf.tex(D[k], false, false, Golf.texMax); x.anisotropy = 4; } await Promise.all([t.col.ready, t.aux.ready, t.bare.ready]); delete window.SEASON_TEX[f]; return sheets[f] = t; })().catch(e => { delete waiting[f]; console.warn('no season sprites', e); return null; }); };
const blank = () => shared.blank ??= (() => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; })(), shared = {};
const sheet = L => L.file && sheets[L.file] || null;

/* reads the season sheets (tools/bake_season.py says how they are packed). a, b: the tree's two leaf colours; lev: the share of its leaves still on, 0..1 */
const SHADE = `const vec3 LUMA = vec3(.299, .587, .114); uniform sampler2D auxT, bareT; float seasonLev(float k, float late, float hold){ return max(clamp(k + late * min(k, 1. - k) * .55, 0., 1.), hold); }
  vec3 seasonPaint(float shade, float which, float leaf, vec3 a, vec3 b, vec3 bark){ return mix(bark, mix(a, b, smoothstep(.12, .88, which)), leaf) * shade; }
  /** which leaves are still there: each has its place in the order of falling. Far away, where leaves blur together, the crown thins evenly instead */
  float seasonKeep(vec2 uv, float order, float lev){ vec2 d = max(abs(dFdx(uv)), abs(dFdy(uv))) * vec2(1024., 256.); float w = mix(.05, .5, smoothstep(.8, 3.5, max(d.x, d.y))); return lev > .995 ? 1. : clamp((mix(-.06, 1.06, lev) - order) / (2. * w) + .5, 0., 1.); }
  vec4 seasonTree(sampler2D map, vec2 uv, float bias, vec3 a, vec3 b, vec3 bark, float lev, out float leaf){ vec4 t = texture2D(map, uv, bias), n = texture2D(bareT, uv, bias); float y = dot(t.rgb, LUMA), l = smoothstep(.30, .70, (t.r - y) / .20 + .5), keep = 1. - max(smoothstep(.12, .40, (t.r - y) / .20 + .5), step(lev, .02)) * (1. - seasonKeep(uv, (dot(texture2D(auxT, uv).rgb, LUMA) - .25) * 2., lev));
    vec3 c = seasonPaint((y - .10) * 1.6, (t.b - y) / .20 + .5, l, a, b, bark); float on = smoothstep(.06, .80, t.a) * keep, near = smoothstep(1.1, .35, max(length(dFdx(uv)), length(dFdy(uv))) * 2048.), under = mix(min(n.a * 1.25, 1.), smoothstep(.24, .40, n.a), near) * (1. - on), al = on + under; leaf = l * on / max(al, .01); return vec4(mix(bark * (dot(n.rgb, LUMA) - .10) * 1.6, c, on / max(al, .01)), al); }
  vec3 seasonNormal(vec2 uv){ vec3 t = texture2D(auxT, uv).rgb; vec2 n = (t.rb - dot(t, LUMA)) / .22; return vec3(n, sqrt(max(1. - dot(n, n), .05))); }`;

/* How thickly leaves lie at a spot, 0..1, for the ground shader and the loose leaves alike. gb: the shade map's green and blue (what the trees above and the banks near by drop there, see World.paintShade), pr: the prop map (grass height, sand, path), putt: 1 on a green */
const LIE = `float litterAt(vec2 p, vec2 gb, vec4 pr, float putt, float amt){ if (amt <= 0.) return 0.; vec4 n = textureLod(noiseT, p / 900., 0.), m = textureLod(noiseT, p / 5200. + .2, 0.); float gh = pr.r * 1.275, drift = smoothstep(.25, .75, n.r * .55 + m.g * .45), edge = smoothstep(.16, .34, gh) * (1. - smoothstep(.55, .85, gh)) * (1. - pr.g);
    float d = (1. - gb.x) * min(1., amt * 1.7) * mix(.45, 1.25, drift) + litB.a * (max(0., amt - .22) * mix(.12, .85, drift) + edge * amt * .45 * drift + smoothstep(.60, 1., amt) * smoothstep(.45, .86, gh) * .40); // under the trees first, then drifts in the open and along the edge of the rough
    float cut = mix(.22, .85, amt * amt), on = mix(cut, 1., smoothstep(.40, .75, gh)); on = mix(on, .30 + .55 * smoothstep(.98, .55, pr.g) + .3 * amt * amt, smoothstep(.3, .6, pr.g)); on = mix(on, mix(.18, .7, amt), smoothstep(.3, .7, pr.b)); on *= mix(1., smoothstep(.80, 1., amt) * .55, smoothstep(.15, .5, putt)); // mown turf is blown clean, bunkers catch them along the lip, greens are clear until the very end
    vec2 b = p - ball.xz; return clamp(d * on, 0., 1.) * smoothstep(.16, .62, length(b)); } // room round the ball
  vec3 litterHue(float h){ return h < .5 ? mix(litA.rgb, litM, h * 2.) : mix(litM, litB.rgb, h * 2. - 1.); }`;
/* Fallen leaves and flowers drawn into the ground: layers of scattered leaf shapes near the camera, their average further off. noiseT gives the random numbers */
const GROUND = `uniform vec4 litA, litB; uniform vec3 litM; uniform float flowers; ${LIE}
  vec4 leafLayer(vec2 p, float d, float k){ vec2 id = floor(p), f = p - id - .5; vec4 h = texelFetch(noiseT, ivec2(mod(id, 256.)), 0), g = texelFetch(noiseT, ivec2(mod(id + 91., 256.)), 0); f -= (h.yz - .5) * .5; float a = h.w * 6.283, u = f.x * cos(a) + f.y * sin(a), v = f.y * cos(a) - f.x * sin(a), w = (.24 + .10 * g.x) * (1. - u * u / .16) * (.8 + .2 * cos(u * 22.)); // a pointed, slightly lobed leaf
    return vec4(step(h.x, d) * smoothstep(-k, k + .015, w - abs(v)), g.y, .62 + .60 * g.z - .22 * smoothstep(.035, 0., abs(v)), 0.); }
  /** d: how thickly it lies, hue: 0 dull .. 1 bright, gd: metres from the eye */
  vec3 litterOn(vec3 c, vec2 p, float d, float hue, float gd){ if (d < .004) return c; float near = smoothstep(30., 10., gd), aa = gd * .007, cov = 1. - pow(1. - d * .34, 5.); vec3 far = mix(c, litterHue(hue) * (.74 + .22 * d), cov);
    if (near < .004) return far; vec3 o = mix(c, litterHue(hue * .6) * .45, d * d * .85); for (int i = 0; i < 5; i++) { float a = float(i) * 1.9 + .4; vec4 l = leafLayer(mat2(cos(a), sin(a), -sin(a), cos(a)) * p * (8. + float(i) * .9) + float(i) * 37., d, aa); o = mix(o, litterHue(clamp(hue + (l.y - .5) * .8, 0., 1.)) * l.z, l.x); } return mix(far, o, near); }
  /** drifts of wildflowers in long grass: poppies, lupins and mustard by the sea, buttercups and clover inland */
  vec3 bloomOn(vec3 c, vec2 p, float nat, float gd){ float n = texture2D(noiseT, p / 2300.).r * .6 + texture2D(noiseT, p / 800. + .4).g * .4, m = texture2D(noiseT, p / 3100. + .3).b, d = flowers * nat * smoothstep(.44, .70, n); if (d < .01) return c; vec3 a = coast > .5 ? m < .46 ? vec3(.80, .22, .015) : m < .58 ? vec3(.14, .075, .32) : vec3(.72, .50, .02) : m < .5 ? vec3(.70, .52, .03) : vec3(.62, .60, .52);
    float near = smoothstep(34., 12., gd), cov = d * .26; vec3 far = mix(c, a, cov), o = c; for (int i = 0; i < 2; i++) { vec2 q = p * (11. + float(i) * 3.7) + float(i) * 51., id = floor(q), f = q - id - .5; vec4 h = texelFetch(noiseT, ivec2(mod(id, 256.)), 0); o = mix(o, a * (.75 + .5 * h.w), step(h.x, d * .8) * smoothstep(.26 + gd * .012, .20, length(f - (h.yz - .5) * .5))); } return mix(far, o, near); }`;

/* The loose leaves that stand proud of the grass round the camera, and the ones still on their way down. Both live in the vertex shader; how many there are only depends on uniforms, so the sliders are free */
class Leaves {
  constructor(world, L) {
    const D = L.drift, q = world.q, U = world.uni, r = Flora.rng(6), group = this.group = new THREE.Group(), fall = L.key === 'fall', n0 = L.key === 'spring' ? 0 : q.grass > 30000 ? 9000 : q.grass > 12000 ? 5000 : q.grass ? 1800 : 0, n1 = D ? Math.round(D.n * (q.grass > 12000 ? 1 : .5)) : 0;
    const quad = n => { const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = r(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, .18, -.62, 1, .10, -.62, 1, .18, .62, -1, .06, .62], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('inst', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g; };
    const v4 = (c, w) => ({ value: new THREE.Vector4(...(c || [0, 0, 0]), w || 0) }); this.uni = { ...Object.fromEntries('hMap hx ext shade prop kind noiseT ball time wind sunDir sunCol litA litB litM leafK'.split(' ').map(k => [k, U[k] || { value: null }])), putt: { value: world.course ? 1 : 0 }, cen: { value: new THREE.Vector3() }, dA: v4(D?.a, D?.size), dB: v4(D?.b, D?.speed), sky: { value: new THREE.Color() }, thick: { value: fall ? 1 : 0 } };
    const add = (n, body) => { if (!n) return; const m = new THREE.Mesh(quad(n), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.uni, vertexShader: `attribute vec4 inst; uniform float time, putt, leafK, thick; uniform vec2 wind; uniform vec3 cen, sunDir, sunCol, sky, litM, ball; uniform vec4 ext, litA, litB, dA, dB; uniform sampler2D shade, prop, kind, noiseT; varying vec3 col; varying vec2 q; ${world.HEIGHT} ${LIE}
      mat3 spin(vec3 a){ vec3 s = sin(a), c = cos(a); return mat3(c.z, s.z, 0., -s.z, c.z, 0., 0., 0., 1.) * mat3(1., 0., 0., 0., c.x, s.x, 0., -s.x, c.x) * mat3(c.y, 0., -s.y, 0., 1., 0., s.y, 0., c.y); }
      void main(){ q = position.xz; ${body} vec3 n = normalize(R * vec3(0., 1., 0.)); float s1 = dot(n, sunDir), thru = s1 * dot(n, normalize(cameraPosition - wp)) < 0. ? .65 : 1.; col *= sky + sunCol * abs(s1) * thru * .32 * lit; gl_Position = on > 0. ? projectionMatrix * viewMatrix * vec4(wp, 1.) : vec4(2., 2., 2., 1.); }`, fragmentShader: `varying vec3 col; varying vec2 q; void main(){ float u = q.x, v = abs(q.y), stem = step(u, -.62) * step(v, .05), w = .60 * pow(max(1. - pow(abs(u + .02) / .82, 2.2), 0.), .8) * (.74 + .26 * cos(u * 15. + 1.)); if (v > w && stem < .5) discard; gl_FragColor = vec4(col * (1. - .18 * smoothstep(.07, .02, v)) * (.9 + .2 * smoothstep(0., .5, v)), 1.); }` })); m.frustumCulled = false; group.add(m); return m; };
    add(n0, `float B = 20.; vec2 p = mod(inst.xy * B - cen.xz + B * .5, B) - B * .5 + cen.xz, uv2 = (p - ext.xy) * ext.zw; vec4 sh = textureLod(shade, uv2, 0.), pr = textureLod(prop, uv2, 0.); float d = litterAt(p, sh.gb, pr, putt > .5 ? textureLod(kind, uv2, 0.).a : smoothstep(.09, .06, pr.r) * (1. - pr.g) * (1. - pr.b), litA.a), hue = (1. - sh.b) / max(1. - sh.g, .02); vec2 e = abs(p - cen.xz) / (B * .5); float on = step(fract(inst.z * 7.7), d) * step(max(e.x, e.y), .98 - .3 * fract(inst.w * 5.3)), lit = sh.r;
        float w = inst.w * 6.283; mat3 R = spin(vec3((fract(inst.w * 17.) - .5) * 1.2, w, (fract(inst.w * 31.) - .5) * 1.2)); vec3 wp = R * position * .044 * (.65 + .75 * inst.z) + vec3(p.x, hAt(p) + pr.r * .045 * (.3 + .7 * fract(inst.w * 53.)) + .005, p.y); col = litterHue(clamp((sh.g > .99 ? .35 : hue) + (fract(inst.z * 41.) - .5) * .8, 0., 1.)) * (.65 + .6 * fract(inst.w * 97.));`);
    add(n1, `vec3 B = vec3(46., 15., 46.); float sp = dB.a * (.7 + .6 * inst.w), t = time * sp; vec2 o = inst.xz * B.xz + wind * time * 3., p = mod(o - cen.xz + B.xz * .5, B.xz) - B.xz * .5 + cen.xz; p += vec2(sin(t * 1.7 + inst.w * 40.), cos(t * 1.3 + inst.x * 40.)) * .55; vec2 uv2 = (p - ext.xy) * ext.zw; vec4 sh = textureLod(shade, uv2, 3.); float y = B.y * (1. - fract(inst.y + t / B.y)), many = mix(1., smoothstep(0., .35, leafK) * (.25 + 1.3 * litA.a), thick), on = step(fract(inst.w * 13.7), clamp((1. - sh.g) * 2.6, 0., 1.) * many), lit = mix(1., sh.r, .7);
        mat3 R = spin(vec3(t * 2.3 + inst.x * 6., t * 1.1 + inst.y * 6., sin(t * 2.9 + inst.z * 6.) * 1.2)); vec3 wp = R * position * dA.a * (.75 + .5 * inst.x) + vec3(p.x, hAt(p) + y, p.y); if (length(wp - cameraPosition) < 1.1) on = 0.; col = mix(dA.rgb, dB.rgb, step(.5, fract(inst.w * 71. + (1. - sh.b) * .4)));`);
    world.scene.add(group);
  }
  update(cam) { this.uni.cen.value.copy(cam.position).addScaledVector(cam.getWorldDirection(this.f ??= new THREE.Vector3()), 8); }
  light(T) { this.uni.sky.value.setRGB(.42 * T.env, .47 * T.env, .52 * T.env); }
  dispose() { this.group.removeFromParent(); for (const m of this.group.children) { m.geometry.dispose(); m.material.dispose(); } }
}
window.Season = { KEYS, NAMES, current: 'summer', leaves: { trees: .7, ground: .4 }, look, broadleaf, load, sheet, blank, SHADE, LIE, GROUND, Leaves }; // current and leaves (fall: share left on the trees, how much lies on the ground) are the player's choice, set by js/game.js
})();
