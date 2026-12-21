/* Local stroke play. One course, pin and wind per hole. Each player owns their
   card and ball. Store the next turn as soon as the previous ball settles. */
(root => {
const slot = id => id + '-group';
const complete = (r, n) => r.players.every(p => p.scores[n - 1] != null);
const nextHole = (r, after = 0) => {
  for (let n = after + 1; n <= r.count; n++) if (!complete(r, n)) return n;
  return null;
};
function create(base, names, order) {
  const players = names.map(name => ({ name, scores: Array(base.count).fill(null), putts: Array(base.count).fill(null) }));
  return { ...base, players, order, progress: {} };
}
function restart(r, n) {
  delete r.progress[n];
  for (const p of r.players) p.scores[n - 1] = p.putts[n - 1] = null;
  r.n = n;
}
function settle(r, n, index, { stroke, putts, next, wind }, score) {
  const hole = r.progress[n] ??= { turn: 0, balls: [] };
  const player = r.players[index];
  if (score != null) {
    player.scores[n - 1] = score;
    player.putts[n - 1] = putts;
    hole.balls[index] = null;
  } else {
    hole.balls[index] = { stroke, putts, next: { x: next.x, z: next.z, lie: next.lie } };
  }
  if (complete(r, n)) {
    delete r.progress[n];
    r.n = nextHole(r, n) || nextHole(r) || n;
    return;
  }
  hole.wind = { ...wind };
  // A penalty costs strokes but never costs another player's turn.
  let i = index;
  if (r.order === 'shot' || score != null) {
    do { i = (i + 1) % r.players.length; } while (r.players[i].scores[n - 1] != null);
  }
  hole.turn = i;
}

const total = p => p.scores.reduce((s, v) => s + (v ?? 0), 0);
function winners(r) {
  const low = Math.min(...r.players.map(total));
  return r.players.filter(p => total(p) === low).map(p => p.name);
}
const api = { slot, create, complete, nextHole, restart, settle, total, winners };
if (typeof module !== 'undefined') module.exports = api; else root.Multiplayer = api;
})(globalThis);
