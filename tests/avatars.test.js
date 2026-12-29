const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const Players = require('../js/players.js'), Scores = require('../js/scores.js'), Phys = require('../js/physics.js');

test('old profiles retain stats, standard clubs and appearance without accepting asset paths', () => {
  const roster = Players.roster(() => ({ getItem: () => JSON.stringify([{ name: 'Alex', stats: { shots: 123 } }]) }), Scores, {});
  const p = roster.find('Alex');
  assert.equal(p.stats.shots, 123);
  assert.deepEqual(p.equipment, { clubs: 'titleist', bag: 'tour', covers: 'match', ball: 'prov1' });
  assert.deepEqual(Players.equipment({ clubs: '__proto__', bag: 'invalid', covers: 'toString', ball: 123 }), p.equipment);
  assert.deepEqual(Players.appearance({ hair: '../other', color: 'toString', face: ['oval'] }), p.appearance);
  assert.equal(Players.appearance({ body: 'female', face: 'matt' }).face, 'classic');
  assert.equal(Players.controls({ mouseSensitivity: 0 }).mouseSensitivity, 0);
  assert.equal(Players.controls({ mouseSensitivity: 300 }).mouseSensitivity, 200);
  assert.equal(Players.controls({ mouseSensitivity: 'invalid' }).mouseSensitivity, 100);
});

test('new golfers default to Unforgiving independently of saved difficulty choices', () => {
  assert.equal(Players.controls().assist, 'pro');
  assert.equal(Players.controls({ assist: 'invalid' }).assist, 'pro');
  const stored = [{ name: 'Alex', controls: { assist: 'normal' } }, { name: 'Jo', controls: { assist: 'easy' } }];
  const roster = Players.roster(() => ({ getItem: () => JSON.stringify(stored) }), Scores, { assist: 'easy' });
  assert.equal(roster.matt.controls.assist, 'easy');
  for (const name of [Players.EDDIE, Players.DAVID, Players.JOHN, 'New golfer'])
    assert.equal(roster.add(name).controls.assist, 'pro', name);
  for (const p of stored) assert.equal(roster.find(p.name).controls.assist, p.controls.assist);
});

test('swing meter speed defaults to normal and stays on a usable slider step', () => {
  assert.equal(Players.controls().meterSpeed, 100);
  for (const [meterSpeed, expected] of [[0, 25], [50, 50], [71, 70], [125, 100], [null, 100], ['bad', 100]])
    assert.equal(Players.controls({ meterSpeed }).meterSpeed, expected);
});

test('every appearance option has a skinned model and a WebP texture', () => {
  const names = [];
  for (const body of Object.keys(Players.looks.body)) {
    for (const face of Object.keys(Players.looks.face)) if (face !== 'matt' && Players.appearance({ body, face }).face === face) names.push(body + '-' + face);
  }
  names.push(...Object.keys(Players.looks.hair).filter(k => !['swept', 'sweptback', 'none'].includes(k)));
  for (const name of names) {
    const file = fs.readFileSync(path.join(__dirname, '../js/data/avatars', name + '.js'), 'utf8').trim();
    const start = 'Golf.avatars.register("' + name + '",';
    assert.ok(file.startsWith(start) && file.endsWith(');'));
    const part = JSON.parse(file.slice(start.length, -2));
    assert.match(part.texture, /^data:image\/webp;base64,/);
    const expected = name.includes('-') ? ['brows', 'eyes', 'face', 'lashes'] : ['hair'];
    if (['male-eddie','male-david','male-john'].includes(name)) expected.push('teeth');
    assert.deepEqual(Object.keys(part.geo).sort(), expected);
    for (const mesh of Object.values(part.geo)) {
      const bytes = data => Buffer.byteLength(data, 'base64');
      const vertices = bytes(mesh.p[1]) / 6;
      assert.ok(Number.isInteger(vertices) && vertices > 3);
      assert.equal(bytes(mesh.j), 4 * vertices);
      assert.equal(bytes(mesh.w), 4 * vertices);
      assert.equal(bytes(mesh.uv), 4 * vertices);
      assert.equal(bytes(mesh.i) % 6, 0);
    }
  }
});

test('each new player starts on Ball Follow even when the host uses the tee camera', () => {
  const roster = Players.roster(() => ({ getItem: () => null }), Scores, { follow: false, units: 'm' });
  const p = roster.add('Alex');
  assert.equal(p.controls.follow, true);
  assert.equal(p.controls.units, 'm');
});

test('each player keeps their own equipment, look and control settings', () => {
  let data;
  const restore = () => Players.roster(() => ({ setItem(k, s) { data = s; }, getItem() { return data; } }), Scores, {});
  const r = restore(), p = r.add('Alex');
  p.appearance = Players.appearance({ body: 'female', face: 'strong', hair: 'short02' });
  p.equipment = { clubs: 'callaway', bag: 'orange', covers: 'wolfpack', ball: 'chrome' };
  p.controls = Players.controls({ mouseSensitivity: 65, meterSpeed: 50, assist: 'easy', units: 'm', follow: false });
  assert.ok(r.persist());
  const saved = restore();
  assert.deepEqual(saved.find('Alex'), p);
  assert.deepEqual(saved.matt.equipment, Players.equipment());
  assert.equal(saved.matt.controls.mouseSensitivity, 100);
  assert.equal(saved.matt.controls.meterSpeed, 100);
  assert.equal(saved.find('Alex').controls.meterSpeed, 50);
});

test('standard gear preserves launch physics and all gear combinations produce finite shots', () => {
  const hit = (clubs = 'titleist', ball = 'prov1', toe = 0) =>
    Phys.launch('7i', { toe, gear: Players.tuning({ clubs, ball }) });
  assert.deepEqual(hit(), Phys.launch('7i', {}));
  assert.ok(hit('callaway', 'prov1', .7).ballSpeed > hit('titleist', 'prov1', .7).ballSpeed);
  assert.ok(hit('taylormade').launch > hit().launch);
  assert.ok(hit('titleist', 'prov1x').spin > hit().spin);
  for (const clubs of Object.keys(Players.clubSets)) for (const ball of Object.keys(Players.balls)) {
    const shot = Phys.simulate(hit(clubs, ball));
    assert.ok(shot.carry > 120 && shot.carry < 190);
  }
});
