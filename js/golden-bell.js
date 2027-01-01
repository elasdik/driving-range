/* Augusta 12. The creek and the bunkers use the same metre coordinates as
   the playable hole. All detail stays local to this World. */
(() => {
const V = (x, y, z) => new THREE.Vector3(x, y, z), up = V(0, 1, 0);
const color = (hex, gain = 1) => new THREE.Color(hex).multiplyScalar(gain).toArray();
function finish(w, geo, name, params, casts = true) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, ...params });
  const mesh = new THREE.Mesh(geo.build(), m);
  mesh.name = name;
  mesh.castShadow = casts && !w.q.flat;
  mesh.receiveShadow = true;
  w.gone.push(m);
  w.scene.add(mesh);
  return mesh;
}

// Swept blocks follow both the crown of the walkway and the underside of
// the arch. The sill depth is referenced to the surface of Rae's Creek.
function masonry(w) {
  const g = new Flora.Geo(), r = Flora.rng(121958);
  const stone = [0x938a7e, 0x9b968a, 0xa4a099, 0xb9ad99, 0x837d74, 0xaeaaa0];
  const granite = () => stone[Math.floor(r() * stone.length)];
  for (const bridge of w.site.bridges) {
    const { a, b } = bridge, width = bridge.w / 2;
    const dz = b[1] - a[1], dx = b[0] - a[0], length = Math.hypot(dx, dz);
    const along = V(dx / length, 0, dz / length), across = V(along.z, 0, -along.x);
    const world = (x, y, z) => V(a[0], y, a[1]).addScaledVector(across, x).addScaledVector(along, z);
    const water = w.site.waterY(...a);
    const top = z => Course.deckHeight(bridge, z / length);
    const arch = z => Math.max(water - .55, top(z) - .48 - 2.43 * Math.pow(2 * z / length - 1, 2));
    const offset = (curve, d) => z => curve(z) + d;
    function block(x0, x1, z0, z1, floor, roof, tint, intensity = 1) {
      const lo = floor(z0), hi = floor(z1), u = roof(z0), v = roof(z1);
      const points = [world(x0, lo, z0), world(x1, lo, z0), world(x1, u, z0), world(x0, u, z0),
        world(x0, hi, z1), world(x1, hi, z1), world(x1, v, z1), world(x0, v, z1)];
      const light = color(tint, intensity), edge = color(tint, intensity * .75);
      function face(i, j, k, l) {
        const p = points[i], a = points[j].clone().sub(p), b = points[l].clone().sub(p);
        const nx = a.length() * .87, ny = b.length() * .87, norm = a.cross(b).normalize();
        const n = g.v(p, norm, edge);
        g.v(points[j], norm, light, nx, 0);
        g.v(points[k], norm, light, nx, ny);
        g.v(points[l], norm, edge, 0, ny);
        g.tri(n, n + 1, n + 2); g.tri(n, n + 2, n + 3);
      }
      face(0, 4, 7, 3); face(1, 2, 6, 5);
      face(3, 7, 6, 2); face(0, 1, 5, 4);
      face(0, 3, 2, 1); face(4, 5, 6, 7);
    }
    const n = Math.floor(length / (w.q.shadow <= 1024 ? 1.26 : .84)) * 2 + 1;
    for (let i = 0; i < n; i++) {
      const z0 = length * i / n, z1 = length * (i + 1) / n;
      const key = i === (n - 1) / 2, abutment = i === 0 || i === n - 1;
      block(-width, width, z0, z1, arch, offset(top, -.017), 0x685f56);
      block(-width + .21, width - .21, z0 + .005, z1 - .005, offset(top, -.023), top, 0xc6bfb0, .8 + .23 * r());
      for (const side of [-1, 1]) {
        const x = side * width;
        function slab(start, end, inset, outset, floor, roof, tint, gain) {
          const p = x - side * inset, q = x + side * outset;
          block(Math.min(p, q), Math.max(p, q), start, end, floor, roof, tint, gain);
        }
        // Pale ring stones and a proud keystone above the darker soffit.
        const z = (z0 + z1) / 2, gap = top(z) - arch(z);
        const band = key ? .40 : .29;
        slab(z0 + .005, z1 - .005, .055, key ? .09 : .054, offset(arch, -.025), offset(arch, band),
          key ? 0xe9d9b7 : 0xc1b9a9, arch(z) < water ? .60 : .86 + .20 * r());
        const rows = Math.max(1, Math.round((gap - band) / .21));
        const course = t => u => (1 - t) * (arch(u) + band) + t * (top(u) - .018);
        for (let j = 0; j < rows; j++) {
          const base = course(j / rows);
          slab(z0 + .006, z1 - .006, .01, .019 + .02 * r(), offset(base, .009), course((j + 1) / rows),
            granite(), base(z) < water + .11 ? .54 : .96);
        }
        const h = abutment ? .42 : .22, inset = abutment ? .38 : .245;
        slab(z0, z1, inset, .012, offset(top, -.024), offset(top, h), granite());
        slab(z0 + .004, z1 - .004, inset + .03, .05, offset(top, h), offset(top, h + .09), 0xd7cdbc, .88 + .18 * r());
      }
    }
    // Close the small step between each surveyed deck end and the path.
    for (const t of [0, 1]) {
      const end = t * length, lip = end + (t ? 1 : -1), p = world(0, 0, lip);
      const delta = w.site.height(p.x, p.z) - top(end) - .04;
      const slope = z => top(end) + Math.abs(z - end) * delta;
      block(-width, width, Math.min(end, lip), Math.max(end, lip), offset(slope, -1), slope, 0x948b7b);
    }
  }
  finish(w, g, 'Rae’s Creek stone arches', { normalMap: w.t.rockN, normalScale: new THREE.Vector2(.36, .36) });
}

// A loose, tiered understory on the left bank, in the gaps below the tall
// pines. Forks bend upwards to separate the fans of leaves and white bracts.
function dogwoods(w) {
  const bark = new Flora.Geo(), leaves = new Flora.Geo(), blossoms = new Flora.Geo();
  const r = Flora.rng(4712), shape = Flora.rng(164), fine = w.q.shadow >= 4096;
  const limb = (points, width) => Flora.tube(bark, points, t => width * (1 - .84 * t),
    t => color(0x605241, .62 + t * .48), fine ? 6 : 4);
  const ray = (p, a, l, dy) => V(p.x + Math.cos(a) * l, p.y + dy, p.z + Math.sin(a) * l);
  function tuft(p, size) {
    const count = fine ? 23 : w.q.shadow <= 1024 ? 8 : 12;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4, d = Math.sqrt(r()), ratio = Math.sqrt(23 / count);
      const q = ray(p, a, d * size, size * (.27 * (1 - d * d) + .21 * r()));
      const len = (.13 + .17 * r()) * ratio, leaf = color(r() < .4 ? 0x668438 : 0x779045, .5 + r() * .6);
      const start = ray(q, a, -len, -.07);
      const k = leaves.v(start, up, leaf);
      leaves.v(ray(q, a + 1.57, len * .46, 0), up, leaf);
      leaves.v(ray(q, a - 1.57, len * .46, 0), up, leaf);
      leaves.v(ray(q, a, len * .68, r() * .11 - .03), up, leaf);
      leaves.tri(k, k + 1, k + 2); leaves.tri(k + 1, k + 3, k + 2);
      if (i % 2) continue;
      q.y += .09;
      const shade = .75 + r() * .45, bloom = color(r() < .85 ? 0xfff9e4 : 0xffebda, shade);
      const c = blossoms.v(q, up, color(0xd5cf78, shade));
      const radius = ratio * (.09 + .07 * r());
      for (let j = 0; j < 4; j++) {
        const b = a + j * Math.PI / 2;
        const u = blossoms.v(ray(q, b + .52, radius * .75, .06), up, bloom);
        blossoms.v(ray(q, b, radius, .04 + .026 * r()), up, bloom);
        blossoms.v(ray(q, b - .52, radius * .75, .06), up, bloom);
        blossoms.tri(c, u, u + 1); blossoms.tri(c, u + 1, u + 2);
      }
    }
  }
  for (const [x, z, h] of [[-34, -110, 5.5], [-28, -115, 4.3], [-24, -124, 6.3], [-25, -135, 5.2],
    [-19, -151, 5.6], [-11, -157, 4.1], [-6, -162, 6.9], [2.5, -166.8, 4.8]]) {
    const foot = V(x, w.site.height(x, z) - .15, z);
    const phase = shape() * 6.28, crook = ray(foot, phase, .24, h * .31);
    const crown = ray(crook, phase - 1, .39, h * .58);
    const bend = crook.clone().lerp(crown, .5).add(V(-.2, 0, .18));
    limb([foot, crook, bend, crown], h * .029);
    for (let i = 0; i < 14; i++) {
      const a = phase + 2.4 * i, t = i / 14, span = h * (.31 + .23 * shape()) * Math.sqrt(1 - t);
      const fork = t < .5 ? crook.clone().lerp(bend, t * 2) : bend.clone().lerp(crown, t * 2 - 1);
      const mid = ray(fork, a + .21, span * .52, h * (.06 + .1 * shape()));
      const end = ray(mid, a, span * .48, h * (.01 + .08 * shape()));
      limb([fork, mid, end], .048);
      tuft(end, .65);
      for (const side of [-1, 1]) {
        const tip = ray(mid, a + side * .94, .45 + .38 * shape(), .15 + .4 * shape());
        limb([mid, tip], .022);
        tuft(tip, .58);
      }
    }
  }
  // Flora.tube winds its rings inwards. Keep the outward normals for the
  // single-sided bark and give the front faces matching winding.
  bark.i.reverse();
  finish(w, bark, 'Dogwood branches');
  const foliage = finish(w, leaves, 'Dogwood leaves', { side: THREE.DoubleSide });
  const flowers = finish(w, blossoms, 'Dogwood flowers', { side: THREE.DoubleSide }, false);
  return () => {
    foliage.visible = w.season.key !== 'winter';
    foliage.material.color.set(w.season.key === 'fall' ? 0xff6848 : 0xffffff);
    flowers.visible = w.season.key === 'spring';
  };
}

// Wrap the colour from behind the green around the wooded bend in the
// creek. Each cluster shares a hue, with a few lighter flowers above it.
function bank(w) {
  const r = Flora.rng(425), details = Flora.rng(181), bushes = [], blooms = [];
  const count = w.q.shadow <= 1024 ? 4 : 8;
  const heads = w.q.shadow >= 4096 ? 12 : 6;
  for (const [cx, cz, tint] of [[-31, -106, 0xb92747], [-29, -112, 0xffccd8], [-28, -117, 0xd5518b],
    [-25, -125, 0xf094a6], [-23, -131, 0xfce6d7], [-25, -138, 0xce366a], [-24, -143, 0xc26098],
    [-22, -148, 0xf26791], [-10, -155, 0xffaeae], [-6, -159, 0xc93758]]) {
    for (let i = 0; i < count; i++) {
      const x = cx + r() * 3.4 - 1.7, z = cz + r() * 5 - 2.5;
      if (w.site.type(x, z) !== 'heavy' || w.site.ground(x, z).type === 'path') continue;
      const radius = .63 + r() * .72, y = w.site.height(x, z) + radius * .36;
      bushes.push([x, y, z, radius, r() < .5 ? 0x385426 : 0x49612f]);
      for (let j = 0; j < heads; j++) {
        const a = j * 2.4 + details(), h = details(), d = radius * Math.sqrt(1 - h * h);
        blooms.push([x + Math.cos(a) * d, y + radius * h * .8, z + Math.sin(a) * d, .13 + .14 * details(), tint]);
      }
    }
  }
  const flowers = w.grounds.azaleas(bushes, blooms, r);
  return () => { flowers.visible = w.season.key === 'spring'; };
}

// Trace the half-coverage line of the filtered sand map, including the
// little notch behind the front trap. Keep the bevel low enough to see a
// resting ball at the seam.
function bunkers(w) {
  const g = new Flora.Geo(), r = Flora.rng(212);
  for (const outline of [
    [[6.31,-133.4],[5.6,-132.82],[3.37,-131.56],[2.42,-130.61],[1.14,-128.98],[-.85,-128.25],
      [-2.36,-128.78],[-3.36,-130.44],[-3.3,-132.15],[-2.34,-133.4],[-1.24,-134.37],[.5,-134.8],
      [.94,-135.28],[1.92,-136.99],[3.24,-137.48],[5.04,-137.2],[6.38,-136.14],[6.85,-134.71]],
    [[1.64,-153.64],[1.66,-152.71],[1.01,-151.89],[-2.37,-150.33],[-3.36,-150.08],[-4.37,-150.31],
      [-5.25,-151.24],[-5.44,-152.63],[-5.03,-153.64],[-2.98,-155.67],[-.62,-156.72],[.41,-156.15]],
    [[6.55,-157.37],[6.74,-156.15],[6.52,-155.41],[5.58,-154.57],[4.35,-154.16],[3.66,-154.3],[2.96,-154.84],
      [1.8,-156.52],[1.59,-157.37],[1.85,-158.2],[2.9,-159.09],[5.24,-159.89],[5.98,-159.72],[6.29,-159.38]]
  ]) {
    const curve = new THREE.CatmullRomCurve3(outline.map(([x, z]) => V(x, 0, z)), true);
    const count = Math.ceil(curve.getLength() / .104);
    let first;
    for (let i = 0; i <= count; i++) {
      const u = i / count, point = curve.getPointAt(u), t = curve.getTangentAt(u);
      const offset = V(t.z, 0, -t.x), light = .71 + r() * .42;
      const edge = (d, dy, hex) => {
        const p = point.clone().addScaledVector(offset, d);
        p.y = w.site.height(p.x, p.z) + dy;
        return g.v(p, up, color(hex, light));
      };
      const k = i === count ? first : edge(-.10, -.02, 0xa19376);
      if (i < count) {
        edge(-.03, .015, 0x766041);
        edge(.008, .027 + .011 * r(), 0x556a29);
        edge(.09 + .045 * r(), -.012, 0x829243);
      }
      if (!i) first = k;
      else for (let j = 0; j < 3; j++) {
        const p = first + (i - 1) * 4 + j;
        g.tri(p, k + j, p + 1); g.tri(p + 1, k + j, k + j + 1);
      }
    }
  }
  finish(w, g, 'Golden Bell bunker edging', { side: THREE.DoubleSide }, false);
}

window.GoldenBell = function(w) {
  masonry(w);
  bunkers(w);
  const trees = dogwoods(w), shrubs = bank(w);
  function season() { trees(); shrubs(); }
  season();
  return { season };
};
})();
