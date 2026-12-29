// Solves the club speeds in js/physics.js so that a full swing carries each player's standard distance (calm, level); roll comes on top.
// node tests/calibrate.js        shows the table        node tests/calibrate.js bake   writes the speeds into js/physics.js
// Run it again after any change to the flight, bounce or roll.
const fs = require('node:fs'), path = require('node:path');
const P = require('../js/physics.js'), Players = require('../js/players.js');
const file = path.join(__dirname, '../js/physics.js');
const bake = process.argv[2] === 'bake';
let src = fs.readFileSync(file, 'utf8');
const eddie = Players.tuning(Players.hayesGear, { preset: 'eddie' });
const david = Players.tuning(Players.davidGear, { preset: 'david' });

for (const [table, carries, gear] of [['DELIVERY', P.CARRY], ['EDDIE_DELIVERY', P.EDDIE_CARRY, eddie], ['DAVID_DELIVERY', P.DAVID_CARRY, david]]) {
  console.log(table);
  for (const [id, want] of Object.entries(carries).sort((a, b) => b[1] - a[1])) {
    const delivery = P[table][id];
    if (bake) {
      let lo = 30, hi = 130;
      for (let i = 0; i < 30; i++) {
        delivery[0] = (lo + hi) / 2;
        if (P.simulate(P.launch(id, { gear })).carry < want) lo = delivery[0];
        else hi = delivery[0];
      }
      delivery[0] = Math.ceil(hi * 1000) / 1000;
      // The same club ID can occur in multiple tables.
      const at = src.indexOf(`const ${table} =`), end = src.indexOf('\n};', at);
      const block = src.slice(at, end), speed = new RegExp(`(\\n  '?${id}'?: \\[)[\\d.]+`);
      if (at < 0 || end < 0 || !speed.test(block)) throw Error(`Missing ${table} entry for ${id}`);
      src = src.slice(0, at) + block.replace(speed, (_, prefix) => prefix + delivery[0]) + src.slice(end);
    }
    const L = P.launch(id, { gear }), r = P.simulate(L);
    console.log(id.padEnd(4), `club ${L.clubSpeed.toFixed(1)} mph  ball ${L.ballSpeed.toFixed(0)}  launch ${L.launch}  spin ${L.spin}`,
      `carry ${r.carry.toFixed(1)} (${want})  roll ${(r.total - r.carry).toFixed(1)}  total ${r.total.toFixed(1)}`,
      `apex ${r.apex.toFixed(0)}  land ${r.land.toFixed(0)}`);
  }
}
if (bake) fs.writeFileSync(file, src);
