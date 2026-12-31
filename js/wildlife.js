/* Birds in flight and mallards on sheltered water. All distances in metres.
   The scene owns these meshes. They have no role in lies or collisions. */
(() => {
const { sin, cos, hypot, PI } = Math, TAU = 2 * PI;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = Range.smooth;

// Local +Z is the bill. A station describes its distance along the body,
// centre height, width and height radii, and plumage colour.
function bird(kind, fine) {
  const g = new Flora.Geo(), tint = new THREE.Color(), p = V(), n = V();
  let joint = 0;
  const vertex = (x, y, z, color, shade = 1) =>
    g.v(p.set(x, y, z), n, tint.set(color).multiplyScalar(shade).toArray(), joint);
  function loft(rows, offset = 0, sides = fine ? 12 : 8) {
    const start = g.p.length / 3;
    let first = start;
    for (const [z, y, w, h, color] of rows) {
      for (let i = 0; i < sides; i++) {
        const a = TAU * i / sides;
        vertex(offset + w * cos(a), y + h * sin(a), z, color, .88 + .12 * sin(a));
      }
      if (first !== start) {
        for (let i = 0; i < sides; i++) {
          const a = first + i, b = first + (i + 1) % sides;
          g.tri(a - sides, b - sides, a); g.tri(a, b - sides, b);
        }
      }
      first += sides;
    }
  }
  if (kind === 'drake' || kind === 'hen') {
    const male = kind === 'drake', chest = male ? 0x793b27 : 0x987048;
    const flank = male ? 0xccc9bc : 0xad8759, back = male ? 0x615f54 : 0x67472e;
    const head = male ? 0x155740 : 0xab8051, bill = male ? 0xeebc33 : 0xbc6f31;
    loft([[-.34,.136,0,0,0x262529],[-.29,.113,.078,.016,0x312c28],[-.24,.083,.091,.046,0xeae6dc],
      [-.205,.059,.108,.078,0x282627],[-.14,.045,.142,.11,flank],[.025,.026,.15,.134,flank],
      [.124,.041,.125,.122,chest],[.203,.06,.09,.096,chest],[.246,.071,0,0,chest]]);
    // Folded wing, with a narrow blue-violet patch between pale bars.
    for (const s of [-1, 1]) {
      loft([[-.264,.131,0,0,back],[-.19,.127,.047,.029,back],[-.096,.116,.062,.054,back],
        [.013,.1,.052,.061,back],[.109,.104,0,0,back]], s * .081);
      loft([[-.183,.112,0,0,0xeee7de],[-.145,.105,.018,.019,0xeee7de],[-.13,.105,.021,.022,0x31447e],
        [-.078,.104,.022,.018,0x394b8b],[-.064,.105,.02,.018,0xddd6be],[-.048,.112,0,0,back]], s * .123, 6);
    }
    loft([[.064,.142,0,0,chest],[.111,.148,.061,.059,chest],[.157,.152,.075,.071,chest],
      [.184,.149,.067,.058,chest],[.206,.136,.055,.052,chest],[.232,.119,0,0,chest]]);
    joint = 1;
    loft([[.082,.235,0,0,head],[.091,.235,.032,.04,head],[.107,.234,.053,.064,head],
      [.132,.235,.066,.081,head],[.164,.237,.075,.09,head],[.19,.24,.074,.088,head],
      [.214,.242,.068,.079,head],[.231,.242,.06,.064,head],[.248,.239,.046,.048,head],
      [.26,.232,.027,.03,head],[.267,.227,0,0,head]], 0, fine ? 20 : 10);
    if (male) loft([[.091,.187,0,0,0xf3f1df],[.105,.184,.049,.008,0xf3f1df],[.145,.18,.071,.009,0xf3f1df],
      [.175,.177,.068,.009,0xf3f1df],[.207,.173,.043,.008,0xf3f1df],[.222,.173,0,0,0xf3f1df]]);
    loft([[.218,.226,0,0,bill],[.244,.226,.039,.024,bill],[.317,.212,.03,.012,bill],
      [.338,.21,.019,.008,bill],[.345,.21,0,0,0x2f251d]]);
    for (const s of [-1,1]) {
      if (!male) loft([[.092,.255,0,0,back],[.163,.261,.013,.011,back],[.23,.26,0,0,back]], s * .064, 5);
      loft([[.182,.26,0,0,0x140f0b],[.187,.26,.007,.007,0x140f0b],[.192,.26,.008,.009,0x140f0b],
        [.198,.26,.006,.006,0x140f0b],[.202,.26,0,0,0x140f0b]], s * .07, 8);
    }
  } else {
    const gull = kind === 'gull', body = gull ? 0xe1e1da : 0x82786b;
    const neck = gull ? body : 0x252429, wing = gull ? 0x919ca8 : 0x544d49, tip = 0x29292f;
    loft([[-.46,.036,0,0,body],[-.41,.03,.14,.018,body],[-.26,.01,.09,.054,body],
      [-.05,0,.13,.115,body],[.147,0,.109,.105,body],[.233,.018,.064,.068,neck],
      [gull ? .26 : .41,.053,.049,.053,neck],[gull ? .305 : .48,.069,.074,.07,neck],
      [gull ? .36 : .54,.063,.051,.037,neck],[gull ? .46 : .63,.04,0,0,gull ? 0xebae41 : 0x18191b]]);
    // Camber across the chord, a bowed leading edge and swept primaries.
    for (const s of [-1, 1]) {
      joint = 2 * s;
      const row = (x, y, front, rear, col) => {
        const a = vertex(s*x, y, rear, col, .72);
        vertex(s*x, y + (front - rear) * .092, .7*front + .3*rear, col);
        vertex(s*x, y, front, col, 1.13);
        if (x > .06) for (let k = a; k < a + 2; k++) {
          g.tri(k - 3, k - 2, k); g.tri(k, k - 2, k + 1);
        }
      };
      row(.06, .03, .138, -.184, wing);
      row(.26, .062, .126, -.205, wing);
      row(.51, .086, .181, -.15, wing);
      row(.68, .063, .155, -.142, wing);
      row(.83, .04, .08, -.157, tip);
      row(.95, .044, -.026, -.174, tip);
      row(1.03, .057, -.135, -.16, tip);
      if (!gull) for (let j = 0; j < 3; j++) {
        const z = -.17 + .061 * j;
        const a = vertex(s * .80, .043, z, tip);
        vertex(s * .84, .041, z + .075, tip);
        vertex(s * (1 - .012 * j), .074, z - .084, tip);
        g.tri(a, a + 1, a + 2);
      }
    }
  }
  const geometry = g.build();
  geometry.computeVertexNormals();
  return geometry;
}

// The birds share one material. Rotate normals with each joint so that
// the outer wing catches the light as it trails the shoulder on a beat.
function plumage() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .86 });
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 motion;
        mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec3 moved = position;
        if (abs(uv.x) > 1.5) {
          float side = sign(uv.x);
          vec2 root = vec2(side * .06, .03), wrist = vec2(side * .51, .086);
          if (abs(position.x) > .51) {
            mat2 bend = turn(side * motion.y);
            moved.xy = wrist + bend * (moved.xy - wrist);
            objectNormal.xy = bend * objectNormal.xy;
          }
          mat2 beat = turn(side * motion.x);
          moved.xy = root + beat * (moved.xy - root);
          objectNormal.xy = beat * objectNormal.xy;
        } else if (uv.x > .5) {
          vec3 pivot = vec3(0., .145, .15);
          mat2 nod = turn(motion.x), glance = turn(motion.y);
          moved -= pivot;
          moved.yz = nod * moved.yz;
          moved.xz = glance * moved.xz;
          moved += pivot;
          objectNormal.yz = nod * objectNormal.yz;
          objectNormal.xz = glance * objectNormal.xz;
        }`)
      .replace('#include <begin_vertex>', 'vec3 transformed = moved;');
  };
  return m;
}

// The pond shader reflects these meshes when mirrors are available. Keep a
// soft contact shadow and taper two pairs of bow waves on the other tiers too.
function wake() {
  const p = [], colors = [], faces = [];
  function strip(rows, c) {
    let prev;
    for (const [x, z, width, a] of rows) {
      const k = p.length / 3;
      for (const side of [-1, 0, 1]) {
        p.push(x + side * width, 0, z);
        colors.push(...c, side ? 0 : a);
      }
      if (prev != null) for (let i = 0; i < 2; i++) {
        faces.push(prev+i, prev+i+1, k+i, k+i, prev+i+1, k+i+1);
      }
      prev = k;
    }
  }
  strip([[0,.32,.08,0],[0,.14,.22,.56],[0,0,.28,.88],[0,-.2,.225,.49],[0,-.44,.06,0]], [.003,.009,.015]);
  for (const s of [-1, 1]) for (let j = 0; j < 2; j++) {
    const rows = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      rows.push([s * (.065 + .13 * (1 - Math.exp(-12*t)) + t * (.65 - j * .25)),
        .235 - t * 2.08 - j * .32, .028 + t * .055, smooth(0, .12, t) * (1-t) ** 1.32 * (j ? .35 : .61)]);
    }
    strip(rows, [.78,.85,.89]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  g.setIndex(faces);
  return g;
}

// Find a patch of open water, leaving space for the pair and their wakes.
// The surface polygons are distinct from the water lie and can include
// high ground, or a bridge across a bend in a creek.
function pool(site, random) {
  const pond = site.POND, candidates = [];
  // Leave the western edge of the range pond clear of the ball picker.
  if (pond) candidates.push({ x: pond.x + 2, z: pond.z + 6, y: pond.y, radius: 11 });
  for (const { p, y } of site.ponds || []) {
    const xs = p.map(v => v[0]), zs = p.map(v => v[1]);
    const left = Math.min(...xs), top = Math.min(...zs);
    const w = Math.max(...xs) - left, d = Math.max(...zs) - top;
    if (Math.min(w, d) < 12) continue;
    // Use distance to the nearest polygon edge, including concave inlets.
    for (let k = 0; k < 36; k++) {
      const x = left + w * (k ? random() : .5), z = top + d * (k ? random() : .5);
      if (site.type(x, z) !== 'water' || site.height(x, z) > y - .2) continue;
      let inside = false, radius = 15;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [a, b] = p[j], dx = p[i][0] - a, dz = p[i][1] - b;
        const t = THREE.MathUtils.clamp(((x-a)*dx + (z-b)*dz) / (dx*dx + dz*dz || 1), 0, 1);
        radius = Math.min(radius, hypot(x-a-t*dx, z-b-t*dz));
        if ((b > z) !== (p[i][1] > z) && x < a + (z-b)*dx/dz) inside = !inside;
      }
      if (!inside || radius < 5.5) continue;
      const green = site.hole.green;
      const near = Math.min(hypot(x, z), hypot(x-green.cx, z-green.cz), Math.abs(x) + 28);
      candidates.push({ x, y, z, radius, score: Math.min(radius, 12) - near * .095 - Math.max(0, 13 - Math.abs(x)) * .5 });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  for (const q of candidates.slice(0, 32)) {
    const r = q.radius - 2.7;
    let ok = true;
    for (let i = 0; i < 64 && ok; i++) {
      const a = TAU * i / 64;
      for (const margin of [-1.3, 0, 1.9]) {
        const x = q.x + (.75 * r + margin) * cos(a), z = q.z + (r + margin) * sin(a);
        if (site.height(x,z) > q.y - .1 || site.ground(x,z).type !== 'water' ||
            (site.waterY && site.waterY(x,z) !== q.y)) { ok = false; break; }
      }
    }
    if (ok) return { ...q, r, phase: TAU * random() };
  }
}

const pose = new THREE.Object3D();
function place(mesh, i, x, y, z, yaw, pitch, bank, size, a, b) {
  pose.position.set(x, y, z);
  pose.rotation.set(pitch, yaw, bank, 'YXZ');
  pose.scale.setScalar(size);
  pose.updateMatrix();
  mesh.setMatrixAt(i, pose.matrix);
  mesh.geometry.attributes.motion?.setXY(i, a, b);
}
function flush(mesh) {
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.geometry.attributes.motion) mesh.geometry.attributes.motion.needsUpdate = true;
}

class CourseWildlife {
  constructor(world) {
    this.world = world;
    const { site, q } = world;
    let seed = 4139;
    for (const c of site.id) seed = Math.imul(seed, 31) + c.charCodeAt(0);
    this.random = Flora.rng(seed);
    this.t = 0;
    this.group = new THREE.Group();
    this.group.name = 'Course wildlife';
    world.scene.add(this.group);
    this.feathers = plumage();
    const add = (kind, count) => {
      const g = bird(kind, q.shadow >= 2048);
      g.setAttribute('motion', new THREE.InstancedBufferAttribute(new Float32Array(2 * count), 2).setUsage(THREE.DynamicDrawUsage));
      return this.batch(kind, g, this.feathers, count);
    };
    this.maxBirds = q.flat ? 2 : q.shadow < 2048 ? 3 : 5;
    this.flock = add(site.sea ? 'gull' : 'goose', this.maxBirds);
    this.flock.boundingSphere = new THREE.Sphere(V(), 21);
    this.pool = pool(site, Flora.rng(seed + 1));
    if (this.pool) {
      const { x, y, z, radius } = this.pool;
      this.drake = add('drake', 1);
      this.hens = add('hen', this.maxBirds > 3 ? 3 : 1);
      const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
      m.forceSinglePass = true;
      this.wakes = this.batch('wake', wake(), m, this.hens.count + 1);
      const bounds = new THREE.Sphere(V(x, y, z), radius + 1);
      this.drake.boundingSphere = this.hens.boundingSphere = this.wakes.boundingSphere = bounds;
    }
  }
  batch(name, g, material, count) {
    const mesh = new THREE.InstancedMesh(g, material, count);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.visible = false;
    this.group.add(mesh);
    return mesh;
  }
  // Set the track in world space for the entire crossing. Wind changes the
  // ground speed and heading, never the position of a bird already in view.
  crossing(first) {
    const { site, uni, season } = this.world, random = this.random;
    const { x, z } = first ? { x: 0, z: 0 } : uni.focus.value;
    const f = this.flight = {
      x, z, s: first ? -42 - random() * 62 : -280, sign: random() < .5 ? -1 : 1,
      reach: 219 + 24 * random(), drift: (random() < .5 ? 1 : -1) * (.31 + .2 * random()),
      curve: random() * TAU, speed: 11 + random() * 3, levels: [],
    };
    const group = season.key === 'fall' ? 4 : season.key === 'winter' && site.course ? 2 : 3;
    this.flock.count = Math.min(this.maxBirds, group + Math.floor(random() * 3));
    const floor = site.height(x, z) + 24 + 3 * random();
    // Climb gradually before a ridge or a stand of tall trees. Sample once
    // per pass, outside the animation loop.
    for (let i = 0; i <= 20; i++) {
      const s = 28 * (i - 10), u = x + f.sign * s, v = z - this.ahead(s);
      f.levels.push(Math.max(floor, site.height(u, v) + 24));
    }
    for (const [u, v, h] of site.trees || []) {
      const s = (u - x) * f.sign;
      if (Math.abs(s) > 280 || Math.abs(z - this.ahead(s) - v) > 23) continue;
      const i = Math.round(s / 28) + 10;
      f.levels[i] = Math.max(f.levels[i], site.height(u, v) + h + 7);
    }
    for (let i = 1; i <= 20; i++) f.levels[i] = Math.max(f.levels[i], f.levels[i-1] - 4);
    for (let i = 19; i >= 0; i--) f.levels[i] = Math.max(f.levels[i], f.levels[i+1] - 4);
  }
  ahead(s) {
    const f = this.flight;
    return f.reach + s * f.drift + 17 * cos(s * .024 + f.curve);
  }
  fly(dt, cam, wind) {
    const flock = this.flock;
    if (!this.flight || this.flight.s > 280) this.crossing(!this.flight);
    const f = this.flight, t = this.t;
    const bend = .024 * f.s + f.curve, dz = .408 * sin(bend) - f.drift;
    const speed = f.speed + .34 * (wind.x * f.sign + wind.z * dz);
    f.s += dt * Math.max(7, speed) / hypot(1, dz);
    const s = f.s;
    flock.visible = Math.abs(s) < 280 && !this.world.time?.rain;
    if (!flock.visible) return;
    const x = f.x + f.sign * s, z = f.z - this.ahead(s);
    const j = s / 28 + 10, k = Math.floor(j), dy = f.levels[k+1] - f.levels[k];
    const y = f.levels[k] + dy * smooth(0, 1, j-k) + 1.35 * sin(t * .47);
    const centre = flock.boundingSphere.center.set(x, y, z);
    const dist = cam.position.distanceTo(centre);
    if (dist < 18) { flock.visible = false; return; }
    const scale = smooth(280, 227, Math.abs(s)) * smooth(18, 40, dist);
    const yaw = Math.atan2(f.sign, dz), bank = f.sign * .21 * cos(bend);
    const heading = Math.atan2(f.sign - .034 * wind.x, dz - .034 * wind.z);
    for (let i = 0; i < flock.count; i++) {
      const row = Math.ceil(i / 2), a = t * (.74 + .03*i) + i * 4.1;
      const side = row * (i % 2 ? -3.7 : 3.7) + sin(a) * .51;
      const trail = row * 4.8 + (i % 2) * 1.4 + cos(a) * .6;
      const beat = t * (19.2 + .27*i) + i * 2.83;
      const power = smooth(-.24, .47, sin(t * 1.47 + i * .74) + .18 * cos(a));
      const flap = .68 * power * sin(beat), wrist = power * (.48 * sin(beat - 1.26) - .18);
      place(flock, i, x + side*cos(yaw) - trail*sin(yaw), y + .63*sin(a) - flap*.071,
        z - side*sin(yaw) - trail*cos(yaw), heading + sin(a)*.046, -.035*dy, bank + .12 * sin(a),
        scale * (1.08 + .057 * cos(i * 4)), .07 + flap, -.13 + wrist);
    }
    flush(flock);
  }
  swim(dt, cam, wind) {
    const q = this.pool, t = this.t, { season, time, uni } = this.world;
    // A splash close to the pair briefly quickens their strokes. Keep the
    // same vetted path and let the wider wakes stay inside its clearance.
    const splash = uni.splash.value, age = uni.time.value - splash.z;
    let hurry = 0;
    if (splash.w && age >= 0 && age < 4) {
      const mid = q.phase - .6 / q.r;
      const d = hypot(q.x + .75 * q.r * cos(mid) - splash.x, q.z + q.r * sin(mid) - splash.y);
      hurry = smooth(14, 2, d) * smooth(0, .23, age) * smooth(4, .9, age) * (.6 + .4 * splash.w);
    }
    const pace = (.54 + .105 * sin(t * .81) + .067 * cos(t * 1.37)) *
      (time?.rain ? .7 : season.key === 'winter' ? .84 : 1) + .84 * hurry;
    q.phase += dt * pace / q.r;
    q.stroke = (q.stroke || 0) + dt * (5.19 + 4.5 * hurry);
    const distance = cam.position.distanceTo(this.drake.boundingSphere.center);
    this.drake.visible = this.hens.visible = this.wakes.visible = distance < (cam.fov < 18 ? 400 : 240);
    if (!this.drake.visible) return;
    const ripple = Math.min(1, hypot(wind.x, wind.z) * .12);
    this.hens.count = this.maxBirds > 3 && season.key === 'spring' ? 3 : 1;
    this.wakes.count = this.hens.count + 1;
    this.wakes.material.opacity = Math.min(1, .62 + .43 * pace) * (time?.rain ? .57 : 1);
    for (let i = 0; i < this.wakes.count; i++) {
      const small = i > 1, size = small ? .48 : i ? .95 : 1.06;
      const r = i % 2 ? -.36 : .36, a = q.phase - (i * 1.21 + (small ? -.46 : 0)) / q.r;
      const rx = .75 * q.r + r, rz = q.r + r;
      const x = q.x + rx * cos(a), z = q.z + rz * sin(a);
      const yaw = Math.atan2(-rx * sin(a), rz * cos(a));
      const wave = sin(t * 3.15 + i * 1.67), paddle = sin(q.stroke + 1.75 * i);
      const glance = sin(t * 1.08 + 1.21 * i) * smooth(.15,.8,cos(t * .72 + 2.8 * i));
      place(i ? this.hens : this.drake, i ? i - 1 : 0, x, q.y + wave * (.005 + ripple * .005), z,
        yaw + paddle * .023, .03 * wave, paddle * .037, size, .069 * paddle - .15 * hurry, .66 * glance);
      place(this.wakes, i, x, q.y + .005, z, yaw, 0, 0, size * (.86 + .12 * hurry + .02 * wave));
    }
    flush(this.drake); flush(this.hens); flush(this.wakes);
  }
  update(dt, cam, wind) {
    this.t += dt;
    this.fly(dt, cam, wind);
    if (this.pool) this.swim(dt, cam, wind);
  }
  dispose() {
    this.group.removeFromParent();
    for (const mesh of this.group.children) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.feathers.dispose();
    this.wakes?.material.dispose();
  }
}
window.CourseWildlife = CourseWildlife;
})();
