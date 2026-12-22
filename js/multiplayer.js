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
  if (order === 'scramble' && names.length !== 4) throw Error('A 2v2 scramble needs four players');
  const players = names.map(name => ({ name, scores: Array(base.count).fill(null), putts: Array(base.count).fill(null) }));
  return { ...base, players, order, progress: {} };
}
// Ties on the tee retain the previous order. After teeing off the away
// player can take consecutive turns, e.g. after a short recovery shot.
function honors(r, n) {
  return r.players.map((_, i) => i).sort((a, b) => {
    for (let k = n - 2; k >= 0; k--) {
      const x = r.players[a].scores[k], y = r.players[b].scores[k];
      if (x != null && y != null && x !== y) return x - y;
    }
    return a - b;
  });
}
const first = (r, n) => r.order === 'traditional' ? honors(r, n)[0] : 0;
function away(r, n, hole, pin) {
  const order = honors(r, n).filter(i => r.players[i].scores[n - 1] == null);
  const tee = order.find(i => !hole.balls[i]);
  if (tee != null) return tee;
  const distance = i => {
    const p = hole.balls[i].next;
    return Math.hypot(p.x - pin.x, p.z - pin.z);
  };
  return order.reduce((a, b) => distance(b) > distance(a) ? b : a);
}
const team = i => i < 2 ? 'A' : 'B';
function cards(r) {
  if (r.order !== 'scramble') return r.players;
  return [0, 2].map(i => ({ ...r.players[i], name: r.players[i].name + ' & ' + r.players[i + 1].name }));
}
function copyBall({ stroke, putts, next }) {
  const saved = { x: next.x, z: next.z, lie: next.lie };
  if (next.lie === 'sand' && next.buried) saved.buried = next.buried;
  return { stroke, putts, next: saved };
}
function advance(r, n) {
  delete r.progress[n];
  r.n = nextHole(r, n) || nextHole(r) || n;
}
// Both partners start from the same saved spot and stroke count. Only the
// selected shot (including its own penalty, if any) counts for the team.
function commitPair(r, n, index, choice) {
  const hole = r.progress[n], base = index - index % 2, other = 2 - base;
  delete hole.choices;
  for (const i of [base, base + 1]) {
    if (choice.score != null) {
      r.players[i].scores[n - 1] = choice.score;
      r.players[i].putts[n - 1] = choice.putts;
      hole.balls[i] = null;
    } else hole.balls[i] = copyBall(choice);
  }
  if (complete(r, n)) return advance(r, n);
  hole.turn = r.players[other].scores[n - 1] == null ? other : base;
}
function choose(r, n, which) {
  const hole = r.progress[n];
  if (hole?.choices?.length !== 2 || !hole.choices[which]) return false;
  commitPair(r, n, hole.turn, hole.choices[which]);
  return true;
}
function pairShot(r, n, index, state, score) {
  const hole = r.progress[n];
  if (score != null && !state.pickup) return commitPair(r, n, index, { score, putts: state.putts });
  const choices = hole.choices ??= [];
  choices.push(score != null ? { score, putts: state.putts } : { ...copyBall(state), penalty: !!state.penalty });
  if (choices.length === 1) hole.turn = index + 1;
  else if (choices.some(c => c.score != null)) choose(r, n, choices[0].score != null && choices[1].score == null ? 1 : 0);
}
function restart(r, n) {
  delete r.progress[n];
  for (const p of r.players) p.scores[n - 1] = p.putts[n - 1] = null;
  r.n = n;
}
function settle(r, n, index, state, score) {
  const hole = r.progress[n] ??= { turn: 0, balls: [] };
  // Save the shared wind vector. The shelter map belongs to the loaded hole.
  const { factor, ...wind } = state.wind || {};
  hole.wind = wind;
  if (r.order === 'scramble') return pairShot(r, n, index, state, score);
  const player = r.players[index];
  if (score != null) {
    player.scores[n - 1] = score;
    player.putts[n - 1] = state.putts;
    hole.balls[index] = null;
  } else {
    hole.balls[index] = copyBall(state);
  }
  if (complete(r, n)) return advance(r, n);
  if (r.order === 'traditional') {
    hole.turn = away(r, n, hole, state.pin);
    return;
  }
  // A penalty costs strokes but never costs another player's turn.
  let i = index;
  if (r.order === 'shot' || score != null) {
    do { i = (i + 1) % r.players.length; } while (r.players[i].scores[n - 1] != null);
  }
  hole.turn = i;
}

const total = p => p.scores.reduce((s, v) => s + (v ?? 0), 0);
function winners(r) {
  const list = cards(r), low = Math.min(...list.map(total));
  return list.filter(p => total(p) === low).map(p => p.name);
}
const api = { slot, create, complete, nextHole, restart, settle, total, winners, cards, team, choose, first };
if (typeof module !== 'undefined') module.exports = api; else root.Multiplayer = api;
})(globalThis);
