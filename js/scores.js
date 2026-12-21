/* The score book: finished rounds that somebody chose to record, each under the name they gave. It lives in this browser's localStorage, and every
   card carries its own pars, stroke index and yards, so it stays readable whatever happens to the course list later.
   First the logic, plain functions that node can test; ui() at the end is the part that needs the page. */
(root => {
const KEY = 'lojko-scores-v1', MATT = 'Matt Lojko', LONG = 24;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---- names */
/** a name as typed, tidied: no invisible characters, single spaces, at most 24 letters. Plain "Matt" is Matt Lojko */
const tidy = s => { const n = [...String(s ?? '').normalize('NFC').replace(/[\p{Cf}\p{Cs}]/gu, '').replace(/[\p{Cc}\s]+/gu, ' ').trim()].slice(0, LONG).join('').trim(); return /^matt( lojko)?$/i.test(n) ? MATT : n; };
const key = s => tidy(s).toLowerCase(), isMatt = c => key(c.who) === key(MATT);

/* ---- cards. holes: a row for each hole: number, par, stroke index, yards, score, putts */
/** what is kept of a finished round, or null if a hole has no score. info: the course's entry in Course.list, cut to the holes of this round; round: the game's own record of it, with at = when it ended */
const card = (info, round) => round.scores.length !== info.holes.length || round.scores.some(v => v == null) ? null : { id: `${round.id}-${round.at}`, at: round.at, course: round.id, name: info.short || info.name, tee: round.tee,
  tees: info.tees?.find(t => t.key === round.tee)?.name || round.tee[0].toUpperCase() + round.tee.slice(1), holes: info.holes.map((h, i) => [h.n, h.par, h.hcp ?? null, h.yards[round.tee] ?? null, round.scores[i], round.putts[i] ?? null]) };
const num = (v, a, b) => Number.isFinite(v) && v >= a && v <= b, opt = (v, a, b) => v == null || num(v, a, b);
/** is a stored card whole? Everything the pages below rely on */
const sound = c => !!c && ['id', 'course', 'name', 'tee', 'tees'].every(k => typeof c[k] === 'string') && num(c.at, 0, 8e15) && Array.isArray(c.holes) && c.holes.length > 0 &&
  c.holes.every(h => Array.isArray(h) && num(h[0], 1, 99) && num(h[1], 1, 9) && opt(h[2], 0, 99) && opt(h[3], 0, 2000) && num(h[4], 1, 99) && opt(h[5], 0, 99));
const sum = (c, i) => c.holes.reduce((s, h) => s + h[i], 0), total = c => sum(c, 4), putts = c => c.holes.every(h => h[5] != null) ? sum(c, 5) : null;
const score = c => { const d = total(c) - sum(c, 1); return `${total(c)}, ${d ? (d > 0 ? '+' : '') + d : 'E'}`; }, length = c => c.holes.length === 9 ? 'nine holes' : `${c.holes.length} holes`;
const when = c => new Date(c.at).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
/** the same card as Scorecard.html wants it */
const sheet = c => { const t = c.tee.replace(/[^\w-]/g, '') || 'tee'; return { course: { name: esc(c.name), tees: [{ key: t, name: esc(c.tees) }], holes: c.holes.map(([n, par, hcp, yd]) => ({ n, par, hcp, yards: { [t]: yd } })) }, scores: c.holes.map(h => h[4]), putts: c.holes.map(h => h[5]), tee: t }; };

/* ---- looking things up */
/** the best of some cards: more holes before fewer (18 and nine are never compared), then fewer strokes, then whoever got there first */
const best = cards => cards.reduce((b, c) => !b || (c.holes.length - b.holes.length || total(b) - total(c) || b.at - c.at) > 0 ? c : b, null);
/** each player with cards: Matt first, then whoever played last */
const players = cards => { const m = new Map(); for (const c of cards) { const k = key(c.who); if (!m.has(k)) m.set(k, { key: k, name: c.who, cards: [] }); m.get(k).cards.push(c); } return [...m.values()].sort((a, b) => (b.name === MATT) - (a.name === MATT)); };
/** the best card for each course and number of holes, by course name */
const bests = cards => { const m = new Map(); for (const c of cards) { const k = c.holes.length + ' ' + c.course; m.set(k, [...(m.get(k) || []), c]); } return [...m.values()].map(best).sort((a, b) => a.name.localeCompare(b.name) || b.holes.length - a.holes.length); };
/** one line for a course (as HTML): Matt's best, or anyone's where he has none; n: only rounds of so many holes */
function bestLine(cards, course, n) {
  const all = cards.filter(c => !c.team && c.course === course && (!n || c.holes.length === n)), his = all.filter(isMatt), c = best(his.length ? his : all);
  return c ? `${his.length ? 'Matt’s best' : 'Best'} ${score(c)}${c.holes.length < 18 ? ', ' + length(c) : ''}${his.length ? '' : `, by ${esc(c.who)}`}` : '';
}

/* ---- the store */
/** what the browser had kept, newest first, without anything damaged; bad: there was some */
function parse(raw) {
  let d, bad = false; try { d = raw == null ? { cards: [] } : JSON.parse(raw); } catch { } if (!Array.isArray(d?.cards)) { bad = true; d = { last: d?.last, cards: [] }; }
  const cards = d.cards.filter(c => sound(c) && typeof c.who === 'string' && tidy(c.who)).map(c => ({ ...c, who: tidy(c.who) })).sort((a, b) => b.at - a.at); return { cards, last: sound(d.last) ? d.last : null, bad: bad || cards.length < d.cards.length };
}
/** storage is a function, because only touching localStorage throws where it is turned off. The book is read afresh every time, so two open tabs never undo each other */
function book(storage) {
  let last = null; // the last finished round, recorded or not; held here too, for a browser that won't store it
  const read = () => { let raw = null, off = false; try { raw = storage().getItem(KEY); } catch { off = true; } const b = parse(raw); return { ...b, last: last || b.last, raw, off }; };
  const write = b => { if (b.off) return false; try { const s = storage(); if (b.bad) try { s.setItem(KEY + '-damaged', b.raw); } catch { } /* what couldn't be read is put aside, not thrown away */ s.setItem(KEY, JSON.stringify({ v: 1, cards: b.cards, last: b.last })); return true; } catch { return false; } };
  return {
    read,
    finish(c) { last = c; write(read()); },
    /** puts the last finished round in the book. Gives back the recorded card, or null if there is no name or no round, or the browser won't store it; a round goes in only once */
    record(name, card) {
      const b = read(), k = key(name), source = card || b.last;
      if (!k || !sound(source)) return null;
      const had = b.cards.find(c => c.id === source.id);
      if (had) return had;
      const c = { ...source, who: b.cards.find(c => key(c.who) === k)?.who || tidy(name) };
      return write({ ...b, cards: [c, ...b.cards] }) ? c : null;
    },
    remove(id) { const b = read(); return write({ ...b, cards: b.cards.filter(c => c.id !== id) }); },
  };
}

/* ---- the pages. body: the panel; open(html, lock) fills it; kit() loads the course files, Scorecard among them; done: the Done button; units() 'yd' or 'm' */
const FULL = 'This browser won’t save it: its storage is full or turned off, as in some private windows.';
function ui({ body, open, kit, done, units }) {
  const B = book(() => localStorage), $ = s => body.querySelector(s), of = c => `${esc(c.name)}, ${score(c)}`, names = (list, on) => `<div class="names">${list.map(p => `<button type="button" data-score="${on == null ? 'name' : 'player'}" data-name="${esc(p.name)}"${on == null ? '' : ` aria-pressed="${p.key === on}"`}>${esc(p.name)}</button>`).join('')}</div>`;
  let back, who = null, sure = null; // where Back leads; whose rounds are open; the Remove button pressed once
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
  const recorded = b => b.cards.find(c => c.id === b.last?.id);

  const line = (course, n) => bestLine(B.read().cards, course, n);
  /** for the final card: the button, and a line that says where the round went. view draws that panel again */
  const button = view => { back = view; const c = recorded(B.read()); return c ? `<button class="mine" disabled>Recorded for ${esc(c.who)}</button>` : '<button class="go" data-score="ask">Record this scorecard</button>'; };
  function note() {
    const b = B.read(), c = recorded(b); if (!c) return 'You can also record it later, from Scores on the main menu.';
    const old = best(b.cards.filter(x => x.id !== c.id && x.course === c.course && x.holes.length === c.holes.length && key(x.who) === key(c.who))); return `Recorded. It’s under Scores on the main menu.${old && total(c) < total(old) ? ` New best here for ${esc(c.who)}: it was ${total(old)}.` : ''}`;
  }

  function ask() {
    const b = B.read(), P = players(b.cards); if (!b.last) return;
    open(`<h2>Who played this round?</h2><p class="which">${of(b.last)}, ${when(b.last)}.</p><form id="whoForm"><input id="player" value="${esc(b.last.suggested || '')}" type="text" maxlength="${LONG}" aria-label="Name" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done"><button class="go">Record</button></form><p id="whoNote" role="alert" hidden></p>${P.length ? `<p>Or choose a name from the book, then press Record.</p>${names(P)}` : ''}<footer><button data-score="back">Back</button></footer>`, true);
    if (!document.body.classList.contains('touch')) $('#player').focus(); // on a phone the keyboard would cover the names
  }
  body.addEventListener('submit', e => {
    if (e.target.id !== 'whoForm') return; e.preventDefault(); const typed = $('#player').value, say = t => { $('#whoNote').textContent = t; $('#whoNote').hidden = false; }; if (!tidy(typed)) { say('Type a name first.'); return $('#player').focus(); }
    const first = !B.read().cards.length, c = B.record(typed); if (!c) return say(`${FULL} The round stays here until you close the page.`);
    if (first) try { navigator.storage?.persist?.().catch(() => { }); } catch { } // ask the browser not to clear it when space runs low
    who = key(c.who); back();
  });

  function page() {
    const b = B.read(), P = players(b.cards), me = P.find(p => p.key === who) || P[0], late = b.last && !recorded(b); who = me?.key;
    return `${late ? `<div class="late"><p>The last round played isn’t recorded: ${of(b.last)}, ${when(b.last)}.</p><button class="go" data-score="ask">Record it</button></div>` : ''}${b.bad ? '<p>Some saved scores were damaged and can’t be shown.</p>' : ''}${!me ? '<p>No rounds yet. Finish every hole of a round, then press “Record this scorecard”.</p>' : `${names(P, me.key)}
      <h3>Best on each course</h3><table><tr><th>Course</th><th>Holes</th><th>Best</th></tr>${bests(me.cards).map(c => `<tr><td>${esc(c.name)}</td><td>${c.holes.length}</td><td>${score(c)}</td></tr>`).join('')}</table>
      <h3>${me.cards.length === 1 ? 'One round' : `${me.cards.length} rounds, newest first`}</h3><div class="rounds">${me.cards.map(c => `<div><button data-score="card" data-id="${esc(c.id)}" aria-expanded="false"><b>${esc(c.name)}</b><em>${score(c)}</em><span>${when(c)}. ${esc(c.tees)} tees, ${length(c)}${putts(c) == null ? '' : `, ${putts(c)} putts`}</span></button><div hidden></div></div>`).join('')}</div>`}
      <p id="bookNote" role="alert" hidden></p><p class="fine">Scores are kept on this device, in this browser only.</p>`;
  }
  const show = () => { back = show; sure = null; open(`<h2>Scores</h2><div id="book">${page()}</div>${done}`); kit().catch(() => { }); }, paint = () => { sure = null; $('#book').innerHTML = page(); $('#book [aria-pressed=true]')?.focus({ preventScroll: true }); };

  body.addEventListener('click', e => {
    const b = e.target.closest('[data-score]'), a = b?.dataset.score, id = b?.dataset.id; if (sure && sure !== b) { sure.textContent = 'Remove this round'; sure.classList.remove('sure'); sure = null; } if (!b) return;
    if (a === 'ask') ask(); if (a === 'back') back(); if (a === 'name') $('#player').value = b.dataset.name; if (a === 'player') { who = key(b.dataset.name); paint(); }
    if (a === 'card') { // the whole card opens under its line
      const box = b.nextElementSibling, on = box.hidden, c = B.read().cards.find(c => c.id === id); box.hidden = !on; b.setAttribute('aria-expanded', on); if (!on || !c) return;
      kit().then(() => { box.innerHTML = `${root.Scorecard.html({ ...sheet(c), units: units() })}<button data-score="remove" data-id="${esc(id)}">Remove this round</button>`; }, () => { box.textContent = 'The card didn’t load. Check the connection and try again.'; });
    }
    if (a === 'remove') { if (sure !== b) { sure = b; b.textContent = 'Press again to remove it'; b.classList.add('sure'); } else if (B.remove(id)) paint(); else { $('#bookNote').textContent = 'This browser won’t save the change, so the round is still there.'; $('#bookNote').hidden = false; } }
  });
  return { show: () => { who = null; show(); }, button, note, finish: B.finish, recordFor: B.record, best: line, tag: course => { const t = line(course); return t && `<span class="best">${t}</span>`; } };
}
const css = `
#book{display:grid;gap:16px}#book h3{font:700 23px/1 var(--num);margin:6px 0 -8px}#book td{overflow-wrap:anywhere}#book td:nth-child(n+2){white-space:nowrap}
.late{display:grid;gap:10px;justify-items:start;background:#fff;border:1px solid var(--line);border-radius:8px;padding:14px 16px}
.names{display:flex;flex-wrap:wrap;gap:6px}.names button{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#panelBody .names [aria-pressed=true]{background:var(--ball)}
.rounds{display:grid;gap:6px}#panelBody .rounds [data-score=card]{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 16px;align-items:baseline;width:100%;min-height:60px;padding:10px 14px;text-align:left}.rounds>div>button b{font:700 23px/1 var(--num)}.rounds>div>button em{font:700 23px/1 var(--num);color:var(--green)}.rounds>div>button span{grid-column:1/3;font-weight:400;font-size:15px;line-height:1.3;color:var(--soft)}
.rounds>div>div{padding:8px 0 10px;display:grid;gap:8px;justify-items:start}.rounds :is(.sc-wrap,.sc-set){width:100%}#panelBody .sure{background:var(--flag);color:#fff}#panelBody .sure:hover{background:#b92c21}
#whoForm{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}#player{font:600 18px Barlow,system-ui,sans-serif;min-height:48px;width:100%;padding:0 12px;border:1px solid #bdbcae;border-radius:6px;background:#fff;color:var(--ink);-webkit-user-select:text;user-select:text}
#whoNote,#bookNote{color:#a5251b;font-weight:600}#panelBody .mine:disabled{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:default;background:none;box-shadow:inset 0 0 0 1px var(--line)}
@media(max-height:520px){#panelBody:has(#whoForm){gap:10px;padding:14px 18px}#panelBody .which{display:none}}
#courses label{align-content:start}#courses .best{font-weight:600;color:var(--green);overflow-wrap:anywhere}
`;
const api = { KEY, MATT, tidy, key, card, total, putts, score, length, sheet, best, bests, players, bestLine, parse, book, ui };
if (typeof module !== 'undefined') module.exports = api; else root.Scores = api;
})(globalThis);
