// Solves the club speeds in js/physics.js so that a full swing carries exactly Matt's distances, Phys.CARRY (calm, level); roll comes on top.
// node tests/calibrate.js        shows the table        node tests/calibrate.js bake   writes the speeds into js/physics.js
// Run it again after any change to the flight, bounce or roll.
const fs = require('fs'), path = require('path'), P = require('../js/physics.js'), file = path.join(__dirname, '../js/physics.js'); let src = fs.readFileSync(file, 'utf8');
for (const [id, want] of Object.entries(P.CARRY).sort((a, b) => b[1] - a[1])) {
  const D = P.DELIVERY[id], run = () => P.simulate(P.launch(id, {})); let lo = 30, hi = 130;
  if (process.argv[2] === 'bake') { for (let i = 0; i < 30; i++) { D[0] = (lo + hi) / 2; run().carry < want ? lo = D[0] : hi = D[0]; } D[0] = Math.ceil(hi * 1000) / 1000; src = src.replace(new RegExp(`(\\n  '?${id}'?: \\[)[\\d.]+`), `$1${D[0]}`); }
  const L = P.launch(id, {}), r = run(); console.log(id.padEnd(4), `club ${L.clubSpeed.toFixed(1)} mph  ball ${L.ballSpeed.toFixed(0)}  launch ${L.launch}  spin ${L.spin}  carry ${r.carry.toFixed(1)} (${want})  roll ${(r.total - r.carry).toFixed(1)}  total ${r.total.toFixed(1)}  apex ${r.apex.toFixed(0)}  land ${r.land.toFixed(0)}`);
}
if (process.argv[2] === 'bake') fs.writeFileSync(file, src);
