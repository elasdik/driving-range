/* Local players. Recorded scorecards are the source of personal bests.
   Actual shot counts are kept separately, including scramble attempts. */
(root => {
const KEY = 'lojko-players-v1';
const colors = [
  ['Yellow', '#ffda29'], ['Sky', '#5ce4ff'], ['Coral', '#ff8064'], ['Lime', '#a5f354'],
  ['Pink', '#ff8cd6'], ['White', '#fafaf6'], ['Lilac', '#c3a2ff'], ['Orange', '#ffa336']
];
const shirts = ['#1e6551', '#3578bd', '#c43539', '#689642', '#de6096', '#ffffff', '#8062ad', '#d16c2b'];
const EDDIE = 'Eddie Hayes';
const DAVID = 'David Lojko';
const JOHN = 'John Lojko';
const namedFaces = ['matt', 'eddie', 'david', 'john'];
function johnOutfit() {
  return {
    hat: { k: 'none', l: 'none' },
    shirt: { k: 'polo', c: '#ffffff', d: '#ffffff', l: 'none' },
    legs: { k: 'pants', c: '#303844', d: '#303844' },
    shoes: { c: '#ffffff', d: '#70273c' }, glove: { c: '#ffffff' }
  };
}
function davidOutfit() {
  return {
    hat: { k: 'none', l: 'none' },
    shirt: { k: 'polo', c: '#98bbe3', d: '#98bbe3', l: 'none' },
    legs: { k: 'shorts', c: '#15233f', d: '#15233f' },
    shoes: { c: '#ffffff', d: '#15233f' }, glove: { c: '#ffffff' }
  };
}
const FSU = { garnet: '#782f40', gold: '#ceb888' };
const PANTHERS = { blue: '#0085ca', silver: '#bfc5ca', black: '#10151c' };
function fsuOutfit() {
  const { garnet, gold } = FSU;
  return {
    hat: { k: 'cap', c: garnet, d: garnet, l: 'fsu' },
    shirt: { k: 'polo', c: garnet, d: gold, l: 'fsu' },
    legs: { k: 'shorts', c: '#15233f', d: '#15233f' },
    shoes: { c: '#ffffff', d: garnet }, glove: { c: '#fbf6e9' }
  };
}
const recovery = p => p?.preset === 'eddie' ? '60' : p?.preset === 'david' ? '56' : '54';
const required = (id, p) => id === 'PT' || id === recovery(p);
const valid = i => Number.isInteger(i) && i >= 0 && i < colors.length;
function distinct(prefs) {
  const used = new Set();
  return prefs.map((preferred, i) => {
    let pick = valid(preferred) ? preferred : i;
    if (used.has(pick)) pick = colors.findIndex((_, j) => !used.has(j) && !prefs.includes(j));
    used.add(pick);
    return colors[pick][1];
  });
}
// Match the visible outer layer, including vests. Never recolor the saved profile.
const layer = o => o?.jacket?.k && o.jacket.k !== 'none' ? 'jacket' : 'shirt';
function top(o) {
  const c = o?.[layer(o)]?.c;
  return /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : '#ffffff';
}
function outfits(profiles, picks = []) {
  const looks = profiles.map((o, i) => i in picks ? picks[i] : o);
  const used = [];
  const rgb = c => c.slice(1).match(/../g).map(s => parseInt(s, 16));
  const different = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i])) >= 90;
  // Explicit round selections come first, followed by the other saved outfits.
  const order = looks.map((_, i) => i).sort((i, j) => (j in picks) - (i in picks));
  for (const i of order) {
    const o = looks[i], color = top(o);
    if (used.some(c => !different(c, color))) {
      const candidates = [...shirts, '#000000', '#ff0000', '#0000ff'].filter(c => used.every(other => different(c, other)));
      const c = candidates.find(c => looks.every(other => different(c, top(other)))) || candidates[0];
      const key = layer(o);
      looks[i] = { ...o, [key]: { ...o?.[key], c, d: c } };
    }
    used.push(top(looks[i]));
  }
  return looks;
}
// Persist only known keys. A saved appearance can never name an arbitrary asset.
const looks = {
  body: { male: 'Male', female: 'Female' },
  build: { regular: 'Regular', lean: 'Lean', athletic: 'Athletic', broad: 'Broad' },
  face: { matt: 'Matt Lojko', eddie: EDDIE, david: DAVID, john: JOHN, classic: 'Classic', oval: 'Oval', strong: 'Defined', mature: 'Mature' },
  eyewear: { none: 'No glasses', mirror: 'Mirrored shades', frames: 'Rectangular glasses' },
  hair: { swept: 'Side part', sweptback: 'Swept back', crew: 'Crew cut', temples: 'Short sides', short01: 'Brushed up', short02: 'Tousled', short03: 'Side fringe', short04: 'Cropped',
    afro01: 'Curls', bob01: 'Wavy bob', bob02: 'Straight bob', ponytail01: 'Ponytail', braid01: 'Braid', none: 'Bald' },
  color: { silver: 'Silver', black: 'Black', brown: 'Dark brown', chestnut: 'Chestnut', blond: 'Blond', copper: 'Copper', gray: 'Gray' }
};
function appearance(data) {
  const out = {};
  for (const [field, choices] of Object.entries(looks)) {
    const key = data?.[field];
    out[field] = typeof key === 'string' && Object.hasOwn(choices, key) ? key : Object.keys(choices)[0];
  }
  if (out.body === 'female' && namedFaces.includes(out.face)) out.face = 'classic';
  return out;
}
// Stable keys keep existing profiles readable. Launch and spin adjustments are
// deliberately small game settings, not manufacturer launch monitor data.
const clubSets = {
  titleist: { name: 'Titleist', iron: 'AP2', putter: 'Scotty Cameron Newport', stamp: 'Newport', accent: '#b5121b', feel: 'Balanced flight', miss: 1, lift: 0 },
  callaway: { name: 'Callaway', iron: 'Apex Ai200', putter: 'Odyssey Ai-ONE #1', stamp: 'Ai-ONE', accent: '#167c79', feel: 'Less speed lost on off-center hits', miss: .84, lift: 0 },
  taylormade: { name: 'TaylorMade', iron: 'P·790', putter: 'TP Soto', stamp: 'Soto', accent: '#257bbc', feel: 'Slightly higher iron shots', miss: 1, lift: .65 },
  mizuno: { name: 'Mizuno', iron: 'Pro 241', short: 'Pro 241', putter: 'Mizuno M.CRAFT I', stamp: 'M.CRAFT I', accent: '#195bb8',
    feel: 'Compact muscle back, best on center strikes', miss: 1.08, lift: 0 },
  wilson: { name: 'Wilson', iron: 'Staff Model CB', short: 'Staff CB', putter: 'Wilson Staff BL22', stamp: 'BL22', accent: '#cd1829',
    feel: 'Satin cavity back with a little extra forgiveness', miss: .93, lift: 0 },
  ping: { name: 'PING', iron: 'G430', short: 'G430', putter: 'PING Anser', stamp: 'Anser', accent: '#d3e235',
    feel: 'Wide sole, most forgiving on off-center hits', miss: .78, lift: 0 },
  cobra: { name: 'Cobra', iron: 'KING Tour Black', short: 'KING Tour', putter: 'Cobra Sport-45', stamp: 'Sport-45', accent: '#ff9f23',
    feel: 'Black cavity back with a balanced flight', miss: .97, lift: 0 },
  hayes: { preset: 'eddie', label: 'P790 + Odyssey 7S', name: 'TaylorMade', iron: 'P790', driver: 'SIM2 Max', putter: 'Odyssey Ai-ONE 7S', stamp: 'Ai-ONE 7S', accent: '#1679be',
    feel: 'SIM2 Max driver, TaylorMade 3 and 7 woods, P790 irons and Odyssey Ai-ONE 7S putter', miss: 1, lift: .65 },
  bigBertha: { preset: 'david', label: '1994 Big Bertha + PING', name: 'Callaway', iron: 'Big Bertha', driver: 'MAVRIK', putter: 'PING mallet', stamp: 'PING', accent: '#ec661c',
    feel: 'MAVRIK driver, Callaway hybrid, 1994 Big Bertha irons (4–PW), Callaway 56° wedge and PING mallet putter', miss: .84, lift: 0 }
};
const headcovers = { match: 'Match bag', penguin: 'Penguin', wolfpack: 'NC State Wolfpack', packGolf: 'NC State Golf', panthers: 'Carolina Panthers', fsu: 'FSU' };
const bagStyles = {
  tour: ['Tour white', '#e4e3de', '#16171a', '#b5121b'],
  titleistBlack: ['Titleist Black', '#141517', '#08090b', '#f4f4f2'],
  black: ['Black', '#1d2025', '#080a0c', '#a6acb5'],
  orange: ['Orange', '#f37724', '#162132', '#ffdab3'],
  navy: ['Navy', '#182f55', '#10182c', '#cb9741'],
  pine: ['Pine', '#126046', '#102b23', '#e4c691'],
  red: ['Red', '#b82135', '#231b24', '#f4f1eb'],
  sky: ['Sky', '#80c2eb', '#162e50', '#e8ece9'],
  sand: ['Sand', '#d3b890', '#48392e', '#992e22'],
  plum: ['Plum', '#613c77', '#2d1f3a', '#eda9d4'],
  carbon: ['Carbon', '#50585f', '#171c20', '#c9f049'],
  fsu: ['FSU garnet & gold', FSU.garnet, '#351420', FSU.gold],
  packGolf: ['NC State', '#cc0018', '#141518', '#fffaf5'],
  panthers: ['Panthers', PANTHERS.black, '#032e48', PANTHERS.blue]
};
const balls = {
  prov1: { brand: 'Titleist', name: 'Pro V1', feel: 'Mid flight', launch: 0, spin: 1, ink: '#19232a' },
  prov1x: { brand: 'Titleist', name: 'Pro V1x', feel: 'High flight, added spin', launch: .7, spin: 1.035, ink: '#b82127' },
  chrome: { brand: 'Callaway', name: 'Chrome Tour', feel: 'Mid flight, a little less spin', launch: .1, spin: .975, ink: '#126046' },
  tp5: { brand: 'TaylorMade', name: 'TP5', feel: 'More spin around the green', launch: .2, spin: 1.05, ink: '#19376a' },
  tp5x: { brand: 'TaylorMade', name: 'TP5x', feel: 'High flight, lower spin', launch: .5, spin: .955, ink: '#872133' }
};
function equipment(data) {
  const validKey = (choices, key, fallback) => typeof key === 'string' && Object.hasOwn(choices, key) ? key : fallback;
  return {
    clubs: validKey(clubSets, data?.clubs, 'titleist'),
    bag: validKey(bagStyles, data?.bag, 'tour'),
    covers: validKey(headcovers, data?.covers, 'match'),
    ball: validKey(balls, data?.ball, 'prov1')
  };
}
const hayesGear = { clubs: 'hayes', bag: 'fsu', covers: 'fsu', ball: 'tp5x' };
const davidGear = equipment({ clubs: 'bigBertha' });
function tuning(gear, player) {
  const set = clubSets[gear.clubs], ball = balls[gear.ball];
  const flight = { miss: set.miss, lift: set.lift, launch: ball.launch, spin: ball.spin };
  if (player?.preset) flight.preset = player.preset;
  return flight;
}
// Only these choices follow a golfer. Course conditions and device settings
// stay shared when the next player takes over.
const DEFAULT_ASSIST = 'pro';
function controls(input) {
  const sensitivity = input?.mouseSensitivity, speed = input?.meterSpeed;
  return {
    mouseSensitivity: Number.isFinite(sensitivity) ? Math.min(200, Math.max(0, sensitivity)) : 100,
    meterSpeed: Number.isFinite(speed) ? Math.min(100, Math.max(25, Math.round(speed / 5) * 5)) : 100,
    reach: [.9, 1, 1.1].includes(input?.reach) ? input.reach : 1,
    assist: ['easy', 'normal', 'pro'].includes(input?.assist) ? input.assist : DEFAULT_ASSIST,
    units: input?.units === 'm' ? 'm' : 'yd',
    follow: input?.follow !== false
  };
}
function roster(storage, scores, main) {
  const list = [], find = name => list.find(p => scores.key(p.name) === scores.key(name));
  const persist = () => {
    try { storage().setItem(KEY, JSON.stringify(list)); return true; } catch { return false; }
  };
  function add(name, data = {}) {
    name = scores.tidy(name);
    if (!name || find(name)) return find(name);
    // Upgrade pre-existing names in place. Subsequent edits, including
    // a change of outfit, ball or club set, belong to the saved profile.
    const key = scores.key(name), isMatt = key === scores.key(scores.MATT);
    // Matt uses the main save. New golfers start with their own difficulty.
    let prefs = data.controls || (isMatt ? main : { ...main, assist: DEFAULT_ASSIST, follow: true });
    const preset = namedFaces.find(id => id !== 'matt' && scores.key(looks.face[id]) === key);
    if (preset === 'eddie' && data.preset !== preset) {
      data = { ...data, outfit: fsuOutfit(), equipment: hayesGear, omit: [],
        appearance: { face: 'eddie', build: 'athletic', hair: 'sweptback', color: 'brown', eyewear: 'mirror' } };
      prefs = { ...prefs, reach: 1 };
    } else if (preset === 'david' && data.preset !== preset) {
      data = { ...data, outfit: davidOutfit(),
        appearance: { face: 'david', hair: 'crew', color: 'black', eyewear: 'frames' } };
    } else if (preset === 'john' && data.preset !== preset) {
      data = { ...data, outfit: johnOutfit(),
        appearance: { face: 'john', build: 'broad', hair: 'temples', color: 'silver' } };
    }
    const color = valid(data.color) ? data.color : list.length % colors.length;
    const outfit = Object.hasOwn(data, 'outfit') ? data.outfit : { shirt: { c: shirts[color], l: 'none' } };
    const p = { name: preset ? looks.face[preset] : name, color, outfit, appearance: appearance(data.appearance), equipment: equipment(data.equipment),
      controls: controls(prefs),
      stats: { shots: 0, putts: 0, longest: 0, clubs: {}, ...data.stats } };
    if (data.practice && typeof data.practice === 'object') p.practice = data.practice;
    if (preset) p.preset = preset;
    p.omit = Array.isArray(data.omit) ? data.omit.filter(k => !required(k, p)) : [];
    // Upgrade David's original shared bag once. Keep his actual shot records,
    // preferred ball and cosmetic choices, and respect subsequent bag edits.
    if (preset === 'david') {
      if (!data.bigBerthaFitted) {
        p.equipment.clubs = davidGear.clubs;
        p.controls.reach = 1;
        p.omit = [];
      }
      p.bigBerthaFitted = true;
    }
    // Older saved bags can hide Matt's stock hybrid. Restore it once, keeping later edits.
    if (isMatt) {
      if (!data.hybridRestored) p.omit = p.omit.filter(id => id !== '21H');
      p.hybridRestored = true;
    }
    list.push(p); return p;
  }
  try { for (const data of JSON.parse(storage().getItem(KEY) || '[]')) add(data.name, data); } catch { }
  const matt = add(scores.MATT, { color: 0, outfit: null });
  const builtins = [matt, add(EDDIE, { color: 5 }), add(DAVID, { color: 1 }), add(JOHN, { color: 2 })];
  // Keep built-in golfers in view on older, longer rosters.
  const rank = p => builtins.includes(p) ? builtins.indexOf(p) : builtins.length;
  list.sort((a, b) => rank(a) - rank(b));
  const clothing = p => p === matt ? main.outfit : p.outfit;
  function hit(p, shot) {
    const s = p.stats, id = shot.club.id;
    s.shots++;
    if (id === 'PT') s.putts++;
    else {
      const row = s.clubs[id] ??= { n: 0, carry: 0 };
      row.n++; row.carry += shot.carryYd;
      if (id === 'D') s.longest = Math.max(s.longest, shot.total);
    }
    persist();
  }
  const forRound = (names, picks) => outfits(names.map((name, i) => {
    const p = find(name);
    return p ? clothing(p) : { shirt: { c: shirts[i], l: 'none' } };
  }), picks);
  const byPreset = key => builtins.find(p => (p.preset || 'matt') === key);
  return { add, find, list, persist, matt, clothing, hit, forRound, byPreset };
}
const api = { controls, equipment, tuning, clubSets, bagStyles, headcovers, balls, appearance, looks, roster, colors, distinct, required, recovery, KEY, outfits, top,
  EDDIE, hayesGear, FSU, fsuOutfit, PANTHERS, DAVID, davidGear, davidOutfit, JOHN, johnOutfit, namedFaces };
if (typeof module !== 'undefined') module.exports = api; else root.Players = api;
})(globalThis);
