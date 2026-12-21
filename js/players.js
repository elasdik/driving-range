/* Local players. Recorded scorecards are the source of personal bests.
   Actual shot counts are kept separately, including scramble attempts. */
(root => {
const KEY = 'lojko-players-v1';
const colors = [
  ['Yellow', '#ffda29'], ['Sky', '#5ce4ff'], ['Coral', '#ff8064'], ['Lime', '#a5f354'],
  ['Pink', '#ff8cd6'], ['White', '#fafaf6'], ['Lilac', '#c3a2ff'], ['Orange', '#ffa336']
];
const shirts = ['#1e6551', '#3578bd', '#c43539', '#689642', '#de6096', '#ffffff', '#8062ad', '#d16c2b'];
const required = id => id === 'PT' || id === '54';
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
function roster(storage, scores, main) {
  const list = [], find = name => list.find(p => scores.key(p.name) === scores.key(name));
  const persist = () => {
    try { storage().setItem(KEY, JSON.stringify(list)); return true; } catch { return false; }
  };
  function add(name, data = {}) {
    name = scores.tidy(name);
    if (!name || find(name)) return find(name);
    const color = valid(data.color) ? data.color : list.length % colors.length;
    const outfit = Object.hasOwn(data, 'outfit') ? data.outfit : { shirt: { c: shirts[color], l: 'none' } };
    const p = { name, color, outfit, omit: Array.isArray(data.omit) ? data.omit.filter(k => !required(k)) : [],
      stats: { shots: 0, putts: 0, longest: 0, clubs: {}, ...data.stats } };
    list.push(p); return p;
  }
  try { for (const data of JSON.parse(storage().getItem(KEY) || '[]')) add(data.name, data); } catch { }
  const matt = add(scores.MATT, { color: 0, outfit: null });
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
  return { add, find, list, persist, matt, clothing, hit, forRound };
}
const api = { roster, colors, distinct, required, KEY, outfits, top };
if (typeof module !== 'undefined') module.exports = api; else root.Players = api;
})(globalThis);
