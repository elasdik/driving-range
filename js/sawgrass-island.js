/* Stadium Course 17. Build against this hole's survey in metres. All the
   timber, including the narrow return along the walk-off, is one draw. */
window.SawgrassIsland = function (w) {
  const s = w.site, lake = s.ponds[0], water = lake.y, rng = Flora.rng(17141);
  const V = (x, y, z) => new THREE.Vector3(x, y, z), C = hex => new THREE.Color(hex);
  const fine = w.q.shadow >= 4096, clamp = THREE.MathUtils.clamp;

  class Batch {
    constructor() {
      this.positions = []; this.colors = []; this.uv = []; this.indices = [];
    }
    vertex(p, color, u, v) {
      this.positions.push(p.x, p.y, p.z);
      this.colors.push(color.r, color.g, color.b);
      this.uv.push(u, v);
    }
    face(a, b, c, d, low, high = low, u = 0, v = 0, width = 1, height = 1) {
      const i = this.positions.length / 3;
      this.vertex(a, low, u, v); this.vertex(b, low, u + width, v);
      this.vertex(c, high, u + width, v + height);
      this.indices.push(i, i + 1, i + 2);
      if (d) {
        this.vertex(d, high, u, v + height);
        this.indices.push(i, i + 2, i + 3);
      }
    }
    add(name, maps = {}) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
      g.setIndex(this.indices); g.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: .82, ...maps });
      const mesh = new THREE.Mesh(g, mat);
      mesh.name = name;
      mesh.castShadow = mesh.receiveShadow = true;
      w.scene.add(mesh); w.gone.push(mat);
      return mesh;
    }
  }

  // The two sides of the causeway bookend the green on the lake polygon.
  // The polygon extends under the bank. Trace the submerged toe for
  // each plank, smoothing out the 1 m survey grid.
  const shore = new THREE.CatmullRomCurve3(lake.p.slice(67, 100).map(([x, z]) => V(x, 0, z)));
  const length = shore.getLength(), n = Math.round(length / .265);
  const edge = Array.from({ length: n + 1 }, (_, i) => {
    const p = shore.getPointAt(i / n), t = shore.getTangentAt(i / n), out = V(t.z, 0, -t.x);
    const h = d => s.height(p.x + out.x * d, p.z + out.z * d) - water;
    let lo = -.32, hi = 1.7;
    for (let j = 0; j < 7; j++) {
      const d = (lo + hi) / 2;
      if (h(d) > -.085) lo = d; else hi = d;
    }
    const top = clamp(h(hi - .94) - .08, .35, 1.2);
    // Tuck the two ends into the bank rather than leaving an exposed seam.
    const corner = Math.max(0, 1 - Math.min(i, n - i) / 9);
    return p.addScaledVector(out, hi - 1.4 * corner * corner).setY(top);
  });
  const crest = edge.map((p, i) => {
    const q = V();
    for (let j = -5; j <= 5; j++) q.addScaledVector(edge[clamp(i + j, 0, n)], (6 - Math.abs(j)) / 36);
    return q;
  });
  const wood = new Batch(), iron = new Batch();
  const rail = crest.map((p, i) => {
    const t = crest[Math.min(i + 1, n)].clone().sub(crest[Math.max(i - 1, 0)]).setY(0).normalize();
    return (y, out, a = 0) => V(p.x + t.z * out + t.x * a, water + y, p.z - t.x * out + t.z * a);
  });
  const sun = C(0xfffaf1).multiplyScalar(2.2), damp = C(0xbeb7ac).multiplyScalar(.89);
  const metal = C(0x4b4137), stud = C(0x9a8c78);
  for (let i = 0; i < n; i++) {
    const a = rail[i], b = rail[i + 1], height = crest[i].y, next = crest[i + 1].y;
    const t = rng() * .032, u = rng(), v = rng(), stain = .14 + .055 * rng();
    const tint = C(0xf9f4e9).multiplyScalar(1.67 + rng() * .83);
    // Rough-cut boards with a recessed seam, bleaching at the top and
    // water staining down to the submerged toe. Extend caps into dry soil.
    const A = a(height - t, 0, .008), B = b(next - t, 0, -.008);
    wood.face(a(-.15, 0, .008), b(-.15, 0, -.008), b(stain, 0, -.008), a(stain, 0, .008),
      damp, damp, u, v - .15, .1, .15);
    wood.face(a(stain, 0, .008), b(stain, 0, -.008), B, A,
      damp, tint, u, v, .1, (height - stain) * .49);
    wood.face(a(-.15, -.03), a(-.15, 0, .008), A, a(height - t, -.03), damp, tint, u, v, .02, .5);
    wood.face(a(-.15, -.03, -.038), a(-.15, -.03, .025), a(height - t, -.03, .025), a(height - t, -.03, -.038),
      damp, damp, u, v, .02, .5);
    wood.face(A, B, b(next - t - .055, -1.26, -.008), a(height - t - .055, -1.26, .008),
      sun, tint, u, v, .1, .42);
    // A continuous band of horizontal wales, bolted to round piles.
    const ha = height * .69, hb = next * .69;
    wood.face(a(ha, .078), b(hb, .078), b(hb + .126, .078), a(ha + .126, .078),
      tint, tint, i * .121, .47, .121, .06);
    wood.face(a(ha + .126, .078), b(hb + .126, .078), b(hb + .126, -.01), a(ha + .126, -.01),
      sun, sun, i * .121, .53, .121, .04);
    if (i % 8) continue;
    const h = height + .015 + .041 * rng(), sides = fine ? 12 : 8;
    for (let j = 0; j < sides; j++) {
      const angle = j * 2 * Math.PI / sides, end = (j + 1) * 2 * Math.PI / sides;
      const round = (f, y) => a(y, .146 + .144 * Math.cos(f), .144 * Math.sin(f));
      wood.face(round(angle, -.15), round(end, -.15), round(end, h), round(angle, h),
        damp, sun, j / sides, v, 1 / sides, h * .49);
      wood.face(round(angle, h), round(end, h), a(h, .146), null, sun, tint, u, v, .06, .08);
    }
    const bolt = (h, width, depth) => iron.face(a(h - width, depth, -width), a(h - width, depth, width),
      a(h + width, depth, width), a(h + width, depth, -width), depth > .295 ? stud : metal);
    bolt(ha + .062, .044, .292); bolt(ha + .062, .019, .301);
  }
  wood.add('Sawgrass • island bulkhead', { map: w.t.planks, normalMap: w.t.planksN });

  // The little oak hummock off the right side of the carry is almost
  // level with the lake. Layer short rushes over its surveyed dry cells.
  const shrubs = [], reeds = new Batch();
  for (let i = 0; i < (fine ? 230 : 122); i++) {
    const angle = i * 2.4, r = Math.sqrt(rng());
    const x = 34 + Math.cos(angle) * r * 6.25, z = -90 + Math.sin(angle) * r * 7;
    if (s.type(x, z) === 'water') continue;
    const y = s.height(x, z);
    if (r < .68 && i % 3 === 0) {
      shrubs.push([x, y + .14, z, .54 + .64 * rng(), i % 2 ? 0x45642e : 0x526e32]);
      continue;
    }
    const tip = C(i % 4 ? 0x8a9d43 : 0xbab256), root = C(0x343b18);
    const size = (.7 + .65 * rng()) * (1.3 - r * .78);
    for (let j = 0; j < 11; j++) {
      const th = j * 2.4 + angle, dx = Math.cos(th), dz = Math.sin(th);
      const d = .16 + .39 * rng(), h = size * (1.16 - d);
      const leaf = (l, w, a) => V(x + dx * l - dz * w, y + a, z + dz * l + dx * w);
      const A = leaf(d * .55, -.045, h * .76), B = leaf(d * .55, .045, h * .76);
      reeds.face(leaf(d * .3, -.05, -.08), leaf(d * .3, .05, -.08), B, A, root, tip);
      reeds.face(A, B, leaf(d, 0, h), null, tip);
    }
  }
  reeds.add('Sawgrass • oak island rushes');

  // Turn the two surveyed buildings beyond the green into viewing
  // pavilions. Their long faces follow the different bearings of the bank.
  const white = C(0xf4f1df), trim = C(0xb6b9b1), navy = C(0x173442), gold = C(0xe4b33e);
  const glass = C(0x586f79), shade = C(0x141f25), woodwork = C(0x9c805c);
  const masts = [];
  for (const { p } of s.buildings.slice(0, 2)) {
    const [x, z] = p[3], dx = p[0][0] - x, dz = p[0][1] - z;
    const length = Math.hypot(dx, dz), tx = dx / length, tz = dz / length;
    const at = (u, y, d) => V(x + tx * u - tz * d, y, z + tz * u + tx * d);
    const floor = Math.max(...p.map(([x, z]) => s.height(x, z))) + .51;
    const bays = Math.round(length / 7.65), span = length / bays;
    const panel = (l, r, b, t, d, color, top) =>
      iron.face(at(l, b, d), at(r, b, d), at(r, t, d), at(l, t, d), color, top);
    const ledge = (y, start, end, color) =>
      iron.face(at(0, y, start), at(length, y, start), at(length, y, end), at(0, y, end), color);
    const eave = floor + 3.33;
    panel(0, length, floor - 2.5, floor - .17, 2.54, shade, C(0x394341));
    panel(0, length, floor - .17, floor, 2.8, trim);
    ledge(floor, -.05, 2.8, trim);
    panel(0, length, eave - .28, eave, 3.18, navy);
    panel(0, length, eave - .34, eave - .28, 3.18, gold);
    // Split the shaded glazing into transoms and slightly different
    // reflections. Recessed doors interrupt the long run of windows.
    const width = span / 6;
    for (let j = 0; j < bays * 6; j++) {
      const u = j * width, door = j % 6 === 2 || j % 6 === 3;
      const pane = glass.clone().multiplyScalar(.68 + rng() * .83);
      const d = door ? .64 : .89;
      panel(u, u + width, floor, floor + 1.22, d, shade, door ? shade : C(0x405343));
      panel(u, u + width, floor + 1.22, floor + 2.51, d, door ? C(0x273537) : pane, shade);
      panel(u, u + width, floor + 2.51, eave, d, C(0x38454b), shade);
      panel(u, u + width, floor + 2.45, floor + 2.54, 1.07, C(0x828880));
      // Framed decking with clipped shrubs following the hillside.
      panel(u, u + .105, floor - 2.5, floor - .17, 2.7, C(0x515648), C(0x6c7568));
      if (j % 6 !== 2) {
        const q = at(u + .4 + .37 * rng(), 0, 3.28 + .57 * rng());
        shrubs.push([q.x, s.height(q.x, q.z) + .21, q.z, .56 + rng() * .57, j % 3 ? 0x40532b : 0x607536]);
      }
    }
    ledge(eave - .025, -1.8, 3.18, trim);
    for (const d of [0, length]) {
      iron.face(at(d, floor - 2.5, -.1), at(d, floor - 2.5, 2.8), at(d, floor, 2.8), at(d, floor, -.1), navy);
      iron.face(at(d, floor, -.1), at(d, floor, .79), at(d, eave, .79), at(d, eave, -.1), glass);
    }
    for (let j = 0; j <= bays * 6; j++) {
      const u = span * j / 6;
      panel(u - .036, u + .036, floor, eave, 1.12, trim);
      panel(u - .026, u + .026, floor, floor + .94, 2.75, white);
      if (!(j % 3)) panel(u - .066, u + .066, floor, eave, 2.58, white);
    }
    for (let k = 1; k <= 3; k++) panel(0, length, floor + .31 * k, floor + .31 * k + .042, 2.78, white);
    panel(0, length, floor + .97, floor + 1.07, 2.78, woodwork);
    for (let j = 0; j < bays; j++) {
      const a = j * span, b = a + span;
      // Two high-top tables and pairs of staggered chairs.
      for (const side of [1, 5]) {
        const u = a + side * width, y = floor + 1.17;
        panel(u - .065, u + .065, floor, y, 1.75, shade);
        panel(u - .43, u + .43, y - .09, y, 2.15, white);
        iron.face(at(u - .43, y, 2.15), at(u + .43, y, 2.15),
          at(u + .43, y, 1.35), at(u - .43, y, 1.35), trim);
        for (const side of [-1, 1]) {
          const l = u + .68 * side, d = 1.83 + .49 * rng();
          panel(l - .25, l + .25, floor + .72, floor + 1.22, d, C(0x877968), trim);
          for (const x of [l - .21, l + .21]) panel(x - .034, x + .034, floor, floor + 1.24, d + .08, woodwork);
        }
      }
      const corners = [at(a, eave, 3.18), at(b, eave, 3.18), at(b, eave, -6.4), at(a, eave, -6.4)];
      const mid = (a + b) * .5, peak = at(mid, eave + 2.22, -1.61);
      masts.push(at(mid, peak.y + 1.89, -1.61));
      panel(mid - .032, mid + .032, peak.y - .08, peak.y + 2, -1.61, white);
      iron.face(at(mid, peak.y - .08, -1.64), at(mid, peak.y - .08, -1.58),
        at(mid, peak.y + 2, -1.58), at(mid, peak.y + 2, -1.64), trim);
      for (let k = 0; k < 4; k++) {
        const u = corners[k], v = corners[(k + 1) % 4];
        const l = u.clone().lerp(peak, .64).add(V(0, -.38, 0)), r = v.clone().lerp(peak, .64).add(V(0, -.38, 0));
        iron.face(u, v, r, l, white, trim); iron.face(l, r, peak, null, trim, white);
      }
    }
  }
  w.grounds.azaleas(shrubs, [], rng);
  iron.add('Sawgrass • lake pavilions and hardware');
  // The coloured pennants are small wind indicators from the tee. Keep
  // them on the same wind as the pin, with the leading edge tied down.
  const cloth = new Batch(), steps = 9;
  for (let j = 0; j < masts.length; j++) {
    const p = masts[j], base = cloth.positions.length / 3;
    for (let k = 0; k <= steps; k++) {
      const u = k / steps, color = k < 2 ? white : j % 2 ? navy : gold;
      cloth.vertex(p, color, u, 0); cloth.vertex(p, color, u, 1);
      const i = base + 2 * k;
      if (k) cloth.indices.push(i - 2, i, i + 1, i - 2, i + 1, i - 1);
    }
  }
  const flags = cloth.add('Sawgrass • pavilion pennants');
  flags.castShadow = false;
  const g = flags.geometry, points = g.attributes.position;
  points.setUsage(THREE.DynamicDrawUsage);
  function update(dt, time) {
    const wind = w.uni.wind.value, angle = Math.atan2(wind.y, wind.x);
    const dx = Math.cos(angle), dz = Math.sin(angle), taut = Math.min(1, wind.length() * .74);
    let i = 0;
    for (const p of masts) {
      for (let k = 0; k <= steps; k++) {
        const u = k / steps, wave = u * 8 - time * (2 + 5 * taut) + p.x;
        const run = u * (.77 + .95 * taut), bend = .145 * u * Math.sin(wave);
        const x = p.x + dx * run - dz * bend, z = p.z + dz * run + dx * bend;
        const y = p.y - .41 - u * u * (1.25 - 1.07 * taut) + .052 * u * Math.cos(wave);
        const half = .41 - .34 * u;
        points.setXYZ(i++, x, y - half, z); points.setXYZ(i++, x, y + half, z);
      }
    }
    points.needsUpdate = true;
    g.computeVertexNormals();
  }
  update(0, 0);
  g.computeBoundingSphere(); g.boundingSphere.radius += 3;
  return { update };
};
