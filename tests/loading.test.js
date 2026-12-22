// Browser data files execute on every insertion. Simulate that behavior in
// Node so a cached require cannot hide a missed reload or a stale payload.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

function courseLoader() {
  const reads = [];
  const env = vm.createContext({
    document: {}, Blob, DecompressionStream, Response, atob,
    loadScript: async file => {
      reads.push(file);
      const source = readFileSync(path.join(__dirname, '..', file), 'utf8');
      vm.runInContext(source, env);
    }
  });
  vm.runInContext(readFileSync(path.join(__dirname, '../js/course.js'), 'utf8'), env);
  return { env, reads, load: n => env.Course.load('augusta', n) };
}

test('a round reuses pending and recent holes, then evicts the least recently used', async () => {
  const { load, reads } = courseLoader();
  const [first, same] = await Promise.all([load(1), load(1)]);
  assert.equal(first, same);
  for (const n of [2, 3, 4]) await load(n);
  assert.equal(first, await load(1));
  await load(5);
  assert.equal(first, await load(1));
  assert.equal(reads.length, 5);
  const second = await load(2);
  assert.equal(second.id, 'augusta-2');
  assert.equal(reads.length, 6);
  assert.equal(reads[1], reads[5]);
});

test('an interrupted download does not poison retries', async () => {
  const { env, load } = courseLoader();
  const serve = env.loadScript;
  env.loadScript = async () => { throw Error('offline'); };
  await assert.rejects(load(12), /offline/);
  env.loadScript = serve;
  assert.equal((await load(12)).id, 'augusta-12');
});

test('terrain height matches the ball surface at vertices, edges and normal samples', async () => {
  const { load } = courseLoader();
  for (const n of [1, 12, 15]) {
    const s = await load(n);
    let checks = 0;
    for (let i = -1; i <= s.hw; i += 13) for (let j = -1; j <= s.hh; j += 15) {
      for (const [a,b] of [[0,0],[.7,0],[0,-.7],[.5,.5],[.5,-.2],[1.23,1.67]]) {
        const x = s.X0 + i * s.hres + a, z = s.Z0 + j * s.hres + b, g = s.ground(x, z);
        if (g.type === 'water' || g.type === 'path') continue;
        assert.ok(Math.abs(s.height(x,z) - g.h) < 1e-9);
        checks++;
      }
    }
    assert.ok(checks > 500);
  }
});
