/* Passing traffic and players on the next hole. Distances are in metres. */
(() => {
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const up = V(0, 1, 0), slope = V(), { clamp, smoothstep } = THREE.MathUtils;
const sq = (x, z) => x * x + z * z;

// Test the entire playing line, including doglegs and forward tee boxes.
// Bucket the trunks by depth so the route scan only visits trees nearby.
function clearance(s) {
  const { line, green, tees } = s.hole, pads = Object.values(tees);
  const bands = new Map();
  for (const [x, z, h, kind, width] of s.trees) {
    const r = 2.1 + (kind === 2 || kind === 5 || h < 8 ? width || 2.5 : .025 * h);
    for (let i = Math.floor((z - r) / 8); i <= Math.floor((z + r) / 8); i++) {
      if (!bands.has(i)) bands.set(i, []);
      bands.get(i).push({ x, z, rr: r * r });
    }
  }
  const boxes = [...s.buildings, ...s.bridges.map(b => ({ p: [b.a, b.b] }))].map(({ p }) => {
    const xs = p.map(q => q[0]), zs = p.map(q => q[1]);
    return [Math.min(...xs) - 4, Math.max(...xs) + 4, Math.min(...zs) - 4, Math.max(...zs) + 4];
  });
  return (x, z) => {
    if (Math.abs(x) < 16 || sq(x - green.cx, z - green.cz) < 38 ** 2) return false;
    for (let i = 1; i < line.length; i++) {
      const [u, v] = line[i - 1], dx = line[i][0] - u, dz = line[i][1] - v;
      const t = clamp(((x - u) * dx + (z - v) * dz) / (sq(dx, dz) || 1), 0, 1);
      if (sq(x - u - dx * t, z - v - dz * t) < 23 ** 2) return false;
    }
    return !pads.some(p => sq(x - p[0], z - p[1]) < 38 ** 2)
      && !bands.get(Math.floor(z / 8))?.some(t => sq(t.x - x, t.z - z) < t.rr)
      && !boxes.some(b => x > b[0] && x < b[1] && z > b[2] && z < b[3]);
  };
}

// The map stores half-metre surface cells, without a vector centreline.
// Follow narrow runs down the hole. Intersections, wide roads, sharp turns
// and gaps all end a run. Smooth out the raster steps before testing tyres.
function cartRoute(s, clear) {
  const { codes, tw, res, X0, Z0 } = s, runs = [];
  let prev = [];
  for (let j = Math.floor((-66 - Z0) / res); j >= 0; j--) {
    const z = Z0 + (j + .5) * res, row = j * tw, now = [];
    if (z < Math.max(-270, s.hole.green.cz - 5)) break;
    for (let i = 0; i < tw;) {
      if (codes[row + i] !== 5) { i++; continue; }
      const a = i;
      while (i < tw && codes[row + i] === 5) i++;
      const x = X0 + (i + a) * .5 * res, w = (i - a) * res;
      if (w < 1.5 || w > 4 || Math.abs(x) > 96) continue;
      let run = prev.find(r => Math.abs(x - r[r.length - 1].x) <= 2 * res);
      if (!run) runs.push(run = []);
      run.push({ x, z, w });
      now.push(run);
    }
    prev = now;
  }
  let best, score = -Infinity;
  for (const row of runs) {
    if (row.length * res < 20) continue;
    let path = [];
    for (let i = 4; i < row.length - 4; i++) {
      const p = row[i], z = p.z;
      let x = 0;
      for (let k = -4; k <= 4; k++) x += row[i + k].x * (5 - Math.abs(k)) / 25;
      const dx = (row[i + 2].x - row[i - 2].x) / (4 * res);
      const width = p.w / Math.hypot(1, dx);
      if (width > 3.5 || width < 1.48 || Math.abs(x - p.x) + .68 > p.w / 2
        || !clear(x, z) || s.ground(x, z).ny < .975) { path = []; continue; }
      const last = path[path.length - 1];
      const d = last ? last.d + Math.hypot(x - last.x, res) : 0;
      path.push({ x, z, d });
      const rank = d - .42 * Math.abs(x) - .23 * Math.abs(z + 155);
      if (d > 26 && rank > score) { score = rank; best = path; }
    }
  }
  // Look a wheelbase ahead and behind, then interpolate steering on the
  // way between samples. A single raster edge mustn't jerk the whole cab.
  best?.forEach((p, i) => {
    const a = best[Math.max(0, i - 4)], b = best[Math.min(best.length - 1, i + 4)];
    p.yaw = Math.atan2(a.x - b.x, a.z - b.z);
  });
  return best;
}

// A level patch of short rough with room for a stand bag, separated from
// the passing cart. Prefer a clear view across the grass from the back tee.
function lookout(s, clear, route, rng) {
  const end = Math.min(207, -s.hole.green.cz), line = s.hole.line;
  const y0 = s.height(0, 0) + 1.8;
  for (let i = 0; i < 72; i++) {
    const z = -82 - rng() * (end - 82);
    let j = 1;
    while (j < line.length - 1 && line[j][1] > z) j++;
    const a = line[j - 1], b = line[j], t = (z - a[1]) / (b[1] - a[1] || 1);
    const x = a[0] + t * (b[0] - a[0]) + (i % 2 ? 1 : -1) * (27 + rng() * 21);
    if (!clear(x, z) || s.type(x, z) !== 'rough' || route?.some(p => sq(p.x - x, p.z - z) < 18 ** 2)) continue;
    const h = s.height(x, z);
    let ok = true;
    for (let j = 0; j < 8; j++) {
      const u = x + 1.55 * Math.cos(j * Math.PI / 4), v = z + 1.55 * Math.sin(j * Math.PI / 4);
      if (s.type(u, v) !== 'rough' || Math.abs(s.height(u, v) - h) > .12) ok = false;
    }
    for (let t = .05; ok && t < 1; t += .05) {
      if (s.height(t * x, t * z) > y0 + t * (h + 1 - y0)) ok = false;
    }
    if (ok) return V(x, h, z);
  }
}

// Bake each rigid part, including its clothing and trim, into one draw.
const white = 0xf3f0dc, ink = 0x252829, metal = 0xacb3b1;
const shirts = [0x487696, 0xad4d3b, 0x337665, 0xe3cf97, 0x446087];
function model() {
  const pieces = [];
  function add(g, color, x, y, z, shadow = false) {
    const c = new THREE.Color(color), n = g.attributes.position.count;
    const rgba = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      c.toArray(rgba, i * 4);
      rgba[i * 4 + 3] = shadow ? i === 0 ? .67 : 0 : 1;
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
    pieces.push(g.translate(x, y, z));
  }
  return {
    // The sun's moving shadow map only covers the nearby playing area.
    contact(x, z, w, d) {
      add(new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2).scale(w, 1, d), 0x111710, x, .038, z, true);
    },
    box(c, x, y, z, w, h, d, tilt = 0) {
      add(new THREE.BoxGeometry(w, h, d).rotateX(tilt), c, x, y, z);
    },
    oval(c, x, y, z, a, b, d) {
      add(new THREE.SphereGeometry(1, 8, 5).scale(a, b, d), c, x, y, z);
    },
    rod(c, r, a, b, tip = r, sides = 7) {
      const v = V(...b).sub(V(...a)), g = new THREE.CylinderGeometry(tip, r, v.length(), sides);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, v.normalize()));
      add(g, c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    },
    build(parent, mat) {
      const g = THREE.BufferGeometryUtils.mergeGeometries(pieces);
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }
  };
}

function cap(m, skin, x, y, z) {
  m.oval(skin, x, y, z, .104, .137, .108);
  m.oval(0x49382a, x, y + .032, z + .046, .107, .104, .082);
  m.oval(white, x, y + .087, z, .122, .084, .129);
  m.oval(white, x, y + .059, z - .134, .102, .016, .093);
}
function bag(m, x, y, z, lean, color) {
  const point = t => [x, y + t, z + lean * t];
  m.rod(color, .115, point(0), point(.84), .14);
  m.rod(ink, .144, point(.78), point(.89));
  m.rod(white, .14, point(.68), point(.72));
  for (let i = -1; i <= 1; i++) {
    const top = 1.13 + i * .103, end = [x + i * .116, y + top, z + lean * top];
    m.rod(metal, .013, point(.77), end);
    m.oval(i === 1 ? ink : metal, ...end, .053, .045, .061);
  }
}

function cart(actor, rng, fine) {
  const { group, mat } = actor, m = model(), paint = rng() < .5 ? 0x305346 : 0xf2ead1;
  m.contact(0, 0, .93, 1.58);
  m.box(ink, 0, .31, 0, 1.17, .13, 2.42);
  m.box(paint, 0, .53, -.93, 1.18, .36, .61);
  m.box(paint, 0, .75, -.83, 1.14, .21, .56, -.22);
  m.box(paint, 0, .55, .56, 1.17, .41, .77);
  m.box(white, 0, .81, .39, 1.1, .13, .5);
  m.box(white, 0, 1.07, .685, 1.1, .42, .12, .15);
  m.box(ink, 0, .48, 1.07, 1.06, .1, .36);
  m.box(ink, 0, 1.85, .045, 1.26, .043, 1.98);
  m.box(white, 0, 1.908, .045, 1.32, .095, 2.05);
  for (const side of [-1, 1]) {
    const x = .54 * side;
    m.rod(ink, .03, [x, .78, -.81], [x, 1.86, -.66]);
    m.rod(ink, .03, [x, .73, .83], [x, 1.86, .92]);
    m.box(white, x * .78, .57, -1.24, .2, .088, .026);
    m.box(0x9d3220, x * .84, .66, .952, .11, .07, .03);
  }
  m.rod(ink, .029, [-.26, .74, -.69], [-.26, 1.07, -.28]);
  m.rod(ink, .155, [-.26, 1.06, -.29], [-.26, 1.085, -.27]);
  const riders = fine && rng() < .48 ? 2 : 1;
  for (let i = 0; i < riders; i++) {
    const x = i ? .26 : -.26, skin = i ? 0x9f6847 : 0xc58c68, polo = shirts[rng() * shirts.length | 0];
    bag(m, x, .53, 1.096, .106, i ? 0x294467 : 0x963b30);
    m.oval(polo, x, 1.20, .39, .222, .332, .161);
    m.rod(skin, .072, [x, 1.43, .374], [x, 1.57, .34]);
    cap(m, skin, x, 1.603, .322);
    for (const side of [-1, 1]) {
      const u = x + .103 * side;
      m.rod(0x494e54, .093, [u, .94, .394], [u, .88, -.117]);
      m.rod(0x494e54, .086, [u, .9, -.105], [u, .41, -.243], .065);
      const elbow = [x + side * .195, i ? 1.14 : 1.215, i ? .15 : .062];
      m.rod(polo, .083, [x + .164 * side, 1.37, .36], elbow);
      m.rod(skin, .054, elbow, [u, i ? .997 : 1.131, i ? -.042 : -.246], .042);
    }
  }
  m.build(group, mat);
  const axle = model();
  for (const side of [-1, 1]) {
    const point = x => [side * x, 0, 0];
    axle.rod(ink, .235, point(.447), point(.64), .235, 12);
    axle.rod(metal, .131, point(.64), point(.654), .131, 10);
    axle.box(0x666b6b, side * .655, 0, 0, .012, .23, .047);
  }
  const rear = axle.build(group, mat), front = rear.clone();
  group.add(front);
  rear.position.set(0, .231, .7);
  front.position.set(0, .231, -.83);
  return [front, rear];
}

// A player judging the yardage through a rangefinder. Pivot at the belt,
// keeping shoes, bag and stand planted as the shoulders turn.
function golfer(actor, position, rng, site) {
  const { group, mat } = actor, lower = model(), torso = model(), arms = model();
  const skin = rng() < .5 ? 0xc68e67 : 0x926141, polo = shirts[rng() * shirts.length | 0];
  const trousers = 0x5b554a;
  group.position.copy(position);
  group.rotation.y = Math.sign(position.x) * (.5 + rng() * .6);
  const c = Math.cos(group.rotation.y), s = Math.sin(group.rotation.y);
  const at = (x, z) => site.height(position.x + x * c + z * s, position.z - x * s + z * c) - position.y;
  const base = at(.92, .31);
  lower.contact(0, 0, .54, .34);
  lower.contact(.92, 0, .42, .61);
  bag(lower, .92, base, .31, -.41, 0x253e56);
  lower.oval(trousers, 0, .89, 0, .195, .146, .138);
  for (const side of [-1, 1]) {
    const stand = .92 + .24 * side, foot = at(.17 * side, -.05);
    lower.rod(ink, .016, [.92, base + .79, -.017], [stand, at(stand, -.51), -.51]);
    lower.oval(white, side * .169, foot + .052, -.05, .071, .065, .145);
    lower.rod(trousers, .075, [side * .17, foot + .071, 0], [side * .09, .91, 0], .098);
    arms.rod(polo, .078, [side * .169, 0, 0], [side * .242, -.142, -.194]);
    arms.rod(skin, .057, [side * .24, -.125, -.17], [side * .226, -.18, -.283]);
    arms.rod(skin, .054, [side * .226, -.18, -.283], [side * .062, .197, -.213], .041);
    arms.oval(skin, side * .067, .22, -.21, .049, .066, .057);
  }
  torso.oval(polo, 0, .226, 0, .218, .305, .135);
  torso.rod(skin, .068, [0, .448, 0], [0, .564, -.014]);
  cap(torso, skin, 0, .634, -.03);
  arms.box(ink, 0, .225, -.228, .134, .086, .175);
  lower.build(group, mat);
  const top = torso.build(group, mat);
  top.position.y = .959;
  actor.arms = arms.build(top, mat);
  actor.arms.position.y = .425;
  return top;
}

function actor(scene) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, transparent: true });
  scene.add(group);
  return { group, mat };
}
function visible({ group, mat }, cam, ball, far) {
  const p = group.position, d = cam.position.distanceTo(p);
  mat.opacity = smoothstep(d, 32, 46) * (1 - smoothstep(d, far - 42, far))
    * smoothstep(ball.distanceTo(p), 15, 27);
  group.visible = mat.opacity > .01;
}

class CourseLife {
  constructor(world) {
    const { site: s, q, scene } = world;
    if (!world.course || s.putting || q.flat || s.hole.green.cz > -88) return;
    const rng = Flora.rng([...s.id].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 0));
    const clear = clearance(s), fine = q.shadow >= 2048;
    const path = rng() < (fine ? .76 : .55) ? cartRoute(s, clear) : null;
    const chance = !path ? .69 : fine ? .47 : 0;
    const spot = rng() < chance && lookout(s, clear, path, rng);
    this.site = s;
    this.ball = world.uni.ball.value;
    this.time = rng() * 5;
    this.far = fine ? 286 : 202;
    if (path) {
      const a = this.cart = actor(scene);
      a.axles = cart(a, rng, fine);
      a.path = path;
      a.index = 1;
      a.distance = 1.5;
      a.speed = 3 + 1.3 * rng();
      this.drive(0);
    }
    if (spot) {
      const a = this.golfer = actor(scene);
      a.top = golfer(a, spot, rng, s);
    }
  }
  drive(dt) {
    const a = this.cart, path = a.path, end = path[path.length - 1].d - 1.5;
    // Roll to a stop and park. Never teleport back to the start of the path.
    if (a.distance >= end) return;
    a.distance = Math.min(end, a.distance + dt * Math.min(a.speed, Math.sqrt(3 * (end - a.distance))));
    while (path[a.index].d < a.distance) a.index++;
    const i = a.index, p = path[i - 1], q = path[i], t = (a.distance - p.d) / (q.d - p.d);
    const x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t;
    const ground = this.site.ground(x, z), group = a.group;
    group.position.set(x, ground.h, z);
    group.quaternion.setFromUnitVectors(up, slope.set(ground.nx, ground.ny, ground.nz));
    group.rotateY(p.yaw + (q.yaw - p.yaw) * t);
    for (const axle of a.axles) axle.rotation.x = -a.distance / .235;
  }
  update(dt, cam, wind) {
    if (this.cart) {
      this.drive(dt);
      visible(this.cart, cam, this.ball, this.far);
    }
    if (this.golfer) {
      const t = this.time += dt;
      const sway = Math.sin(t * .71) + .27 * Math.sin(t * 1.8);
      const rest = smoothstep(Math.cos(t * .55), .13, .54);
      this.golfer.arms.rotation.x = -1.22 * rest;
      this.golfer.top.rotation.set(.044 * Math.cos(t * 1.14) - .09 * rest, .37 * sway, .028 * sway);
      visible(this.golfer, cam, this.ball, this.far);
    }
  }
  dispose() {
    const geometries = new Set();
    for (const a of [this.cart, this.golfer]) if (a) {
      a.group.removeFromParent();
      a.group.traverse(o => { if (o.geometry) geometries.add(o.geometry); });
      a.mat.dispose();
    }
    for (const g of geometries) g.dispose();
    this.cart = this.golfer = null;
  }
}
window.CourseLife = CourseLife;
})();
