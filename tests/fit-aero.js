// Fits the drag / lift coefficients in js/physics.js to published PGA Tour launch-monitor averages.
const P = require('../js/physics.js');
// ball speed mph, launch deg, spin rpm -> carry yd, apex yd, landing angle deg
const T = [['D', 167, 10.9, 2686, 275, 32, 38], ['3W', 158, 9.2, 3655, 243, 30, 43], ['5W', 152, 9.4, 4350, 230, 31, 47], ['4H', 146, 10.2, 4437, 225, 29, 47], ['4i', 137, 11, 4836, 203, 28, 48], ['5i', 132, 12.1, 5361, 194, 31, 49],
  ['6i', 127, 14.1, 6231, 183, 30, 50], ['7i', 120, 16.3, 7097, 172, 32, 50], ['8i', 115, 18.1, 7998, 160, 31, 50], ['9i', 109, 20.4, 8647, 148, 30, 51], ['PW', 102, 24.2, 9304, 136, 29, 52]];
const run = r => P.simulate({ ballSpeed: r[1], launch: r[2], spin: r[3], axis: 0, dir: 0 });
const keys = ['cd0', 'cd1', 'cd2', 'cl0', 'cl1'], cost = () => T.reduce((s, r) => { const o = run(r); return s + ((o.carry - r[4]) / 2) ** 2 + ((o.apex - r[5]) / 1.5) ** 2 + ((o.land - r[6]) / 5) ** 2; }, 0);
if (process.argv[2] === 'fit') { if (process.argv[3]) Object.assign(P.AERO, JSON.parse(process.argv[3])); let best = cost(), step = .25; for (let it = 0; it < 1500; it++) { const old = { ...P.AERO }; for (const k of keys) P.AERO[k] *= 1 + (Math.random() - .5) * step; const c = cost(); if (c < best) best = c; else Object.assign(P.AERO, old); if (it % 200 === 199) step *= .55; } console.log('cost', best.toFixed(2), JSON.stringify(P.AERO)); }
for (const r of T) { const o = run(r); console.log(r[0].padEnd(3), `carry ${o.carry.toFixed(0)} (${r[4]})  apex ${o.apex.toFixed(0)} (${r[5]})  land ${o.land.toFixed(0)} (${r[6]})  total ${o.total.toFixed(0)}`); }
