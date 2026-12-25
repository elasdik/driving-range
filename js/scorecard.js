/* The card, as printed at the course: circles for birdies, squares for bogeys; 18 holes are two nines, one under the other. Plain strings, so node can test it. */
(root => {
const YD = .9144, OVER = ['Par', 'Bogey', 'Double bogey', 'Triple bogey'], UNDER = ['', 'Birdie', 'Eagle', 'Albatross'];
/** what a score is called; strokes of 1 is always a hole in one */
const name = (n, par) => { const d = n - par; return n === 1 ? 'Hole in one' : d < 0 ? UNDER[-d] || String(d) : OVER[d] || '+' + d; };
const diff = (scores, holes) => scores.reduce((s, n, i) => n == null ? s : s + n - holes[i].par, 0);
/** running score against par over the holes played so far */
const vs = (scores, holes) => { const d = diff(scores, holes); return d ? (d > 0 ? '+' : '') + d : 'E'; };

const MARK = d => d <= -2 ? 'c2' : d === -1 ? 'c1' : d === 1 ? 's1' : d >= 2 ? 's2' : '';
/** o: course {name, holes, tees?}, scores and putts (null = not played), tee = a key of the holes' yards, units 'yd'|'m', hole = number being played (default: the first without a score) */
function html({ course, scores = [], putts = [], tee = Object.keys(course.holes[0].yards)[0], units = 'yd', hole }) {
  const H = course.holes.map((h, i) => ({ ...h, par: course.parByTee?.[tee]?.[i] ?? h.par, hcp: course.hcpByTee?.[tee]?.[i] ?? h.hcp, len: h.yards[tee] == null ? null : Math.round(h.yards[tee] * (units === 'm' ? YD : 1)), score: scores[i], putts: putts[i] })), now = hole == null ? H.find(h => h.score == null)?.n : hole, T = course.tees?.find(t => t.key === tee)?.name || tee[0].toUpperCase() + tee.slice(1), long = H.length > 9;
  const sum = (a, k) => { const p = a.filter(h => h[k] != null); return p.length ? p.reduce((s, h) => s + h[k], 0) : ''; }, two = (l, s) => `<span class="sc-l">${l}</span><span class="sc-s">${s}</span>`;
  const mark = h => h.score == null ? '' : `<span class="sc-mark sc-${MARK(h.score - h.par)}">${h.score}</span><span class="sc-hide"> ${name(h.score, h.par)}</span>`, played = H.filter(h => h.score != null).length, done = played ? `${vs(scores, H)} after ${played} ${played === 1 ? 'hole' : 'holes'}` : 'Not started';
  const nine = (a, back) => { // the front nine's Out spans the back nine's In and Total, so the holes line up
    const wide = long && !back ? ' colspan="2"' : '', end = (tag, f) => `<${tag} class="sc-out"${wide}>${f(a)}</${tag}>${back ? `<${tag} class="sc-out sc-tot">${f(H)}</${tag}>` : ''}`;
    const row = (cls, label, k, cell = h => h[k] ?? '') => `<tr class="sc-${cls}"><th scope="row">${label}</th>${a.map(h => `<td${h.n === now ? ' class="sc-now"' : ''}>${cell(h)}</td>`).join('')}${end('td', l => k === 'hcp' ? '' : sum(l, k))}</tr>`;
    return `<div class="sc-wrap"><table class="sc-card${long ? ' sc-long' : ''}"><caption class="sc-hide">${course.name}, ${long ? `holes ${a[0].n} to ${a.at(-1).n}, ` : ''}${T} tees. ${done}</caption>
<thead><tr class="sc-hole"><th scope="col">Hole</th>${a.map(h => `<th scope="col"${h.n === now ? ' class="sc-now" aria-current="true"' : ''}>${h.n}</th>`).join('')}<th scope="col" class="sc-out"${wide}>${back ? 'In' : 'Out'}</th>${back ? `<th scope="col" class="sc-out sc-tot">${two('Total', 'Tot')}</th>` : ''}</tr></thead>
<tbody>${row('len', `<i class="sc-tee sc-${tee}"></i>${two(`${T}, ${units === 'm' ? 'm' : 'yd'}`, T)}`, 'len')}${row('hcp', two('Handicap', 'Hcp'), 'hcp')}${row('par', 'Par', 'par')}${row('score', 'Score', 'score', mark)}${row('putts', 'Putts', 'putts')}</tbody></table></div>`; };
  return long ? `<div class="sc-set">${nine(H.slice(0, 9))}${nine(H.slice(9), true)}</div>` : nine(H);
}
/* Sized by its own container, so it fits a 300 px phone panel and fills a wide one; the selectors outrank the page's general table rules */
const css = `
.sc-wrap{container-type:inline-size;overflow-x:auto;border:1px solid var(--line);border-radius:8px;background:#fff}
.sc-wrap .sc-card{--m:20px;width:100%;min-width:296px;table-layout:fixed;border-collapse:collapse;font-variant-numeric:tabular-nums}
.sc-card :is(th,td){padding:0;height:30px;text-align:center;vertical-align:middle;font:600 15px/1 var(--num);color:var(--ink);border:0;border-left:1px solid var(--line)}
.sc-card tr>:first-child{width:17.5%;text-align:left;padding-left:6px;border-left:0;white-space:nowrap}.sc-card tr>.sc-out{width:11%;font-weight:700}
.sc-card.sc-long{--m:18px}.sc-long tr>:first-child{width:15.5%;padding-left:5px;overflow:hidden}.sc-card.sc-long .sc-len td{font-size:13px}.sc-long tr>.sc-out{width:10%}.sc-long tr>.sc-out[colspan]{width:21%}.sc-long tr>.sc-tot{width:11%}.sc-set{display:grid;gap:8px}
.sc-card tbody tr{border-top:1px solid var(--line)}.sc-card .sc-out{background:rgba(16,35,27,.06)}
.sc-card .sc-hole th{background:var(--green);color:#fff;font-weight:700;border-left-color:rgba(255,255,255,.22)}
.sc-card :is(.sc-len,.sc-hcp,.sc-putts) :is(th,td){height:25px;font-size:14px;color:var(--soft)}.sc-card .sc-len td{letter-spacing:-.01em}
.sc-card .sc-par :is(th,td){font-weight:700}.sc-card .sc-score :is(th,td){height:36px;font:700 17px/1 var(--num)}.sc-card .sc-score th{font-size:15px}
.sc-card td.sc-now{background:rgba(255,216,74,.30)}.sc-card .sc-hole .sc-now{background:var(--ball);color:var(--ink)}
.sc-mark{display:inline-grid;place-content:center;width:var(--m);height:var(--m);border:1.5px solid transparent}
.sc-c1,.sc-c2{border-radius:50%;border-color:var(--flag);color:var(--flag)}.sc-s1,.sc-s2{border-color:var(--ink)}
.sc-c2{box-shadow:0 0 0 1.5px #fff,0 0 0 3px var(--flag)}.sc-s2{box-shadow:0 0 0 1.5px #fff,0 0 0 3px var(--ink)}.sc-c2,.sc-s2{width:calc(var(--m) - 5px);height:calc(var(--m) - 5px);font-size:.86em}
.sc-tee{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px;background:#2f6fd0}.sc-gold{background:#d9a521}.sc-white{background:#fff;box-shadow:inset 0 0 0 1px var(--soft)}.sc-green{background:#2f8a4e}.sc-red{background:var(--flag)}.sc-black{background:#1a1d1f;box-shadow:0 0 0 1px #fff7}.sc-yellow{background:#ffde32}.sc-gray{background:#969a9c}.sc-orange{background:#ee6919}.sc-ross{background:#c89a4b}.sc-burgundy{background:#80203c}.sc-astor{background:#138572}
.sc-usopen{background:#182640}.sc-tufts,.sc-putterboy,.sc-centennial{background:#a99158}.sc-lad,.sc-fazio,.sc-jones{background:#587889}.sc-cardinal,.sc-fairlady{background:#b22132}.sc-fairwoods,.sc-national{background:#296046}.sc-goldenbear{background:#d9a520}
.sc-bluewhite{background:linear-gradient(135deg,#2f6fd0 50%,white 50%)}.sc-whitegreen{background:linear-gradient(135deg,white 50%,#2f8a4e 50%)}.sc-greenred,.sc-greenredw{background:linear-gradient(135deg,#2f8a4e 50%,var(--flag) 50%)}
.sc-blackwhite{background:linear-gradient(135deg,#1a1d1f 50%,white 50%)}.sc-whitegold{background:linear-gradient(135deg,white 50%,#d9a521 50%)}.sc-goldred{background:linear-gradient(135deg,#d9a521 50%,var(--flag) 50%)}
.sc-l{display:none}.sc-hide{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@container (min-width:500px){.sc-wrap .sc-card{--m:32px}.sc-wrap .sc-long{--m:30px}.sc-card.sc-long .sc-len td{font-size:17px}.sc-card :is(th,td){height:38px;font-size:19px}.sc-card :is(.sc-len,.sc-hcp,.sc-putts) :is(th,td){height:32px;font-size:17px}.sc-card .sc-score :is(th,td){height:52px;font-size:25px}.sc-card .sc-score th{font-size:19px}
.sc-card tr>:first-child{padding-left:12px}.sc-l{display:inline}.sc-s{display:none}.sc-c2,.sc-s2{width:calc(var(--m) - 6px);height:calc(var(--m) - 6px)}}
`;
const api = { html, name, vs, css };
if (typeof module !== 'undefined') module.exports = api; else root.Scorecard = api;
})(globalThis);
