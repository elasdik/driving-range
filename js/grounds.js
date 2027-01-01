/* Small, bounded, per-hole effects. All dimensions in metres. */
(() => {
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const up = V(0, 1, 0), clamp = THREE.MathUtils.clamp;
function batch(world, geometry, count) {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ roughness: .89 }), count);
  // Compile the colored instancing shader before the first divot.
  if (count) mesh.setColorAt(0, new THREE.Color());
  mesh.receiveShadow = true;
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.visible = false;
  world.scene.add(mesh);
  world.gone.push(mesh.material);
  return mesh;
}
const object = new THREE.Object3D(), tint = new THREE.Color();
function place(mesh, p, angle, w, h, d, color, normal, spin = 0) {
  const i = mesh.count++;
  object.position.copy(p);
  object.scale.set(w, h, d);
  object.quaternion.setFromUnitVectors(up, normal || up);
  object.rotateY(angle);
  if (spin) object.rotateX(spin);
  object.updateMatrix();
  mesh.setMatrixAt(i, object.matrix);
  mesh.setColorAt(i, tint.set(color));
}
function flush(mesh) {
  mesh.visible = mesh.count > 0;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}
// Small meshes shared by every instance of a species. Dapple the leaves and
// darken roots in vertex colors so the clusters still read from the tee.
function sprig(kind, fine) {
  const r = Flora.rng(812), vertices = [], colors = [], indices = [];
  const vertex = (x, y, z, light, warm = 0) => {
    vertices.push(x, y, z);
    colors.push(light * (1 + warm), light, light * (1 - warm * .6));
    return vertices.length / 3 - 1;
  };
  const leaf = (x, y, z, a, length, height, width, light, arch, warm) => {
    const c = Math.cos(a), s = Math.sin(a);
    const add = (t, v, h, l) => vertex(x + length * t * c - width * v * s, y + height * t + h,
      z + length * t * s + width * v * c, light * l, warm);
    const k = add(0, 0, 0, .31);
    add(.42, -1, arch, .86); add(.49, 1, arch, .75); add(1, .12, 0, 1.37);
    indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  };
  if (kind === 'bloom') {
    // Several flared, five-lobed corollas per flower head.
    const n = fine ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, d = Math.sqrt(i / n) * .84;
      const x = Math.cos(a) * d, z = Math.sin(a) * d, y = .48 - d * .57;
      const size = .32 + r() * .18, k = vertex(x, y - size * .62, z, .24);
      for (let j = 0; j < 10; j++) {
        const b = j * Math.PI / 5 + a, len = j % 2 ? size * .61 : size;
        vertex(x + Math.sin(b) * len, y - .32 * d * Math.cos(a - b) + r() * .14, z + Math.cos(b) * len, 1.1 + r() * .85);
        indices.push(k, k + j + 1, k + (j + 1) % 10 + 1);
      }
    }
  } else if (kind === 'shrub') {
    // Interleaved fans of foliage. No solid ellipsoid at the outside edge.
    const n = fine ? 145 : 66;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, y = r() * 1.38 - .47, rim = Math.sqrt(1 - y * y);
      const d = rim * (.61 + .24 * r() + .075 * Math.sin(5 * a));
      const x = Math.cos(a) * d, z = Math.sin(a) * d, l = (.65 + .52 * y) * (.7 + r() * .72);
      const size = fine ? .21 : .29;
      for (let j = -1; j <= 1; j++) {
        leaf(x * .86, y * .84, z * .86, a + j * .88, size * (.72 + r()), size * (r() + y * .67),
          size * (.22 + .36 * r()), l, r() * .09, .18 * r());
      }
    }
  } else {
    for (let i = 0; i < (fine ? 46 : 23); i++) {
      const a = i * 2.4, d = Math.sqrt(r()), h = (1 - d * .78) * (.68 + .54 * r());
      leaf(.2 * d * Math.cos(a), -.05, .2 * d * Math.sin(a), a, .71 * d, h, .021 + r() * .038,
        .64 + r() * .94, d * .23, r() * .43);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

function planting(w, kind, points, r) {
  if (!points.length) return;
  const stone = kind === 'stone', fine = w.q.shadow >= 4096;
  const g = stone ? new THREE.IcosahedronGeometry(1, 1) : sprig(kind, fine);
  if (stone) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 1 + .19 * Math.sin(x * 9 + z * 11) * Math.cos(y * 14);
      p.setXYZ(i, x * k, Math.min(.75, y * k), z * k);
    }
    g.computeVertexNormals();
  }
  const mesh = batch(w, g, points.length);
  mesh.frustumCulled = true;
  mesh.material.side = stone ? THREE.FrontSide : THREE.DoubleSide;
  mesh.material.vertexColors = !stone;
  if (!stone && kind !== 'bloom') w.dye(mesh.material, 'floor');
  const pos = V(), col = new THREE.Color();
  for (const [x, y, z, a, c] of points) {
    const h = stone ? .7 : kind === 'shrub' ? .86 : 1;
    place(mesh, pos.set(x, y, z), r() * 6.28, a, a * h, a * (.75 + r() * .4), col.set(c).multiplyScalar(.8 + r() * .55));
  }
  mesh.castShadow = !w.q.flat && kind === 'shrub';
  flush(mesh);
  return mesh;
}

class Grounds {
  constructor(world) {
    this.world = world;
    this.site = world.site;
    this.scars = [];
    this.stampCount = 0;
    this.marks = batch(world, new THREE.IcosahedronGeometry(1, 1), 160);
    this.turf = batch(world, new THREE.IcosahedronGeometry(1, 0), 48);
    this.turf.castShadow = !world.q.flat;
    this.chips = [];
    this.timer = 0;
  }
  azaleas(bushes, blooms, r) {
    planting(this.world, 'shrub', bushes, r);
    return planting(this.world, 'bloom', blooms, r);
  }
  landscape() {
    const w = this.world, s = this.site;
    if (w.q.flat) return;
    const r = Flora.rng(7851), reeds = [], stones = [], scrub = [];
    const amount = w.q.shadow >= 4096 ? w.q.ultra ? 1 : .72 : w.q.msaa ? .43 : .22;
    // Keep the playable surfaces open. Ground plants stay low, in patches
    // around existing trunks rather than a uniform distribution over the hole.
    for (const [x, z, height] of s.trees || []) {
      if (height < 5 || r() > .69 * amount || s.type(x, z) !== 'heavy') continue;
      if (scrub.length > amount * 550) break;
      const tall = r() < .23, start = r() * 6.28;
      for (let i = 0; i < 6; i++) {
        const a = start + r() * 3.2, d = .55 + r() * 2.2;
        const u = x + Math.cos(a) * d, v = z + Math.sin(a) * d;
        if (s.type(u, v) !== 'heavy') continue;
        const size = (.32 + .62 * r()) * (tall ? 1.28 : .74);
        if (i < 3) scrub.push([u, s.height(u, v) + .15 * size, v, size, r() > .5 ? 0x405526 : 0x527031]);
        else reeds.push([u, s.height(u, v), v, size * .72, 0x6d853f]);
      }
    }
    // Sample cross-sections of the actual water line. Polygon edges can be
    // inland or internal seams between water levels, especially in creeks.
    const pond = s.POND;
    const areas = pond ? [{ y: pond.y, p: Array.from({ length: 48 }, (_, i) => [
      pond.x + Math.sin(i * Math.PI / 24) * pond.rx,
      pond.z + Math.cos(i * Math.PI / 24) * pond.rz]) }] : s.ponds;
    for (const { p, y } of areas || []) {
      if (stones.length > amount * 1320 || reeds.length > amount * 1750) break;
      for (let i = 0; i < p.length; i++) {
        const [x, z] = p[i], [u, v] = p[(i + 1) % p.length];
        const len = Math.hypot(u - x, v - z);
        if (len < .01) continue;
        const nx = (v - z) / len, nz = (x - u) / len;
        for (let t = r() * .68; t < len; t += .42 + r() * .83) {
          if (r() > amount) continue;
          const a = x + (u - x) * t / len, b = z + (v - z) * t / len;
          const wet = d => s.height(a + nx * d, b + nz * d) < y;
          let lo = -2.6, hi = 2.6;
          if (wet(lo) === wet(hi)) continue;
          if (wet(hi)) [lo, hi] = [hi, lo];
          for (let j = 0; j < 6; j++) {
            const m = (lo + hi) * .5;
            if (wet(m)) lo = m; else hi = m;
          }
          const sign = Math.sign(hi - lo);
          const px = a + nx * hi, pz = b + nz * hi;
          if (s.ground(px, pz).type === 'path') continue;
          const grass = Math.sin(px * .49 + pz * .34) + Math.cos(pz * 1.2) > -.22;
          for (let j = 0; j < 3; j++) {
            const d = sign * (grass ? r() * .41 : r() * .25 - .11), e = r() * .76 - .38;
            const cx = px + nx * d + nz * e, cz = pz + nz * d - nx * e;
            const h = s.height(cx, cz), surface = s.type(cx, cz);
            if (!['rough', 'heavy', 'water', 'rock'].includes(surface) || Math.abs(h - y) > .38) continue;
            if (grass && h > y - .04) reeds.push([cx, h - .025, cz, .24 + r() * .53, r() < .6 ? 0x859044 : 0x607334]);
            else stones.push([cx, h - .04, cz, .12 + r() * .32, r() < .5 ? 0x8b826b : 0x776951]);
          }
        }
      }
    }
    planting(w, 'shrub', scrub, r);
    planting(w, 'grass', reeds, r);
    planting(w, 'stone', stones, r);
  }
  veranda(poly, lo, eave) {
    const trim = batch(this.world, new THREE.BoxGeometry(), poly.length * 26);
    const shrubs = batch(this.world, new THREE.IcosahedronGeometry(1, 1), poly.length * 22);
    const rng = Flora.rng(45), augusta = this.site.id.startsWith('augusta');
    const paint = augusta ? 0xfffefa : 0xe8ded1, roof = augusta ? 0x264539 : 0x45413e;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], length = a.distanceTo(b);
      if (length < 6) continue;
      const t = b.clone().sub(a).normalize(), angle = Math.atan2(-t.y, t.x);
      const point = (s,y,z) => V(a.x + s * t.x + z * t.y, y, a.y + s * t.y - z * t.x);
      const mid = length / 2, porch = lo + Math.min(3.35, eave - lo - .46);
      place(trim, point(mid, porch, 1.05), angle, length, .23, 2.38, roof);
      place(trim, point(mid, porch - .14, 2.17), angle, length, .16, .18, paint);
      place(trim, point(mid, lo, 1.06), angle, length, .35, 2.35, 0xb0a89b);
      place(trim, point(mid, lo + 1, 1.98), angle, length, .085, .14, paint);
      const bays = clamp(Math.round(length / 3.2), 2, 17);
      for (let j = 0; j <= bays; j++) {
        const p = point(.22 + j * (length - .44) / bays, (lo + porch) / 2, 1.98);
        place(trim, p, angle, .27, porch - lo, .27, paint);
        const plant = point(j * length / bays, 0, 2.9);
        plant.y = this.site.height(plant.x, plant.z) + .38;
        place(shrubs, plant, angle, 1.6, .74 + rng() * .35, .92, rng() < .5 ? 0x435e2e : 0x294622);
      }
    }
    trim.castShadow = shrubs.castShadow = true;
    flush(trim); flush(shrubs);
  }
  stamp(x, z, a, w, h, d, color, lift = 0) {
    const g = this.site.ground(x, z);
    this.stampCount++;
    this.scars.push([V(x, g.h + lift, z), a, w, h, d, color, V(g.nx, g.ny, g.nz)]);
    if (this.scars.length > 160) this.scars.shift();
    this.dirty = true;
  }
  strike(at, heading, lie, type, power, golfer, high) {
    const a = Math.atan2(heading.x, heading.z), sand = lie === 'sand';
    if (!sand && (!['fairway', 'rough', 'heavy', 'tee', 'fringe'].includes(lie) ||
        !['iron', 'wedge'].includes(type) || high > .38)) return;
    const dig = clamp(power * (1 - high), .18, 1.2), length = (sand ? .23 : .15) * Math.sqrt(dig);
    const rng = Flora.rng(911 + this.scars.length);
    // A heavy contact cuts turf before the ball. A clean iron cuts past it.
    const off = sand ? -.065 : .028 + Math.min(0, high) * .13;
    if (!this.world.wearLayer) for (let i = 0; i < 9; i++) {
      const s = off + i / 9 * length, j = (rng() - .5) * .021;
      const x = at.x + Math.sin(a) * s + Math.cos(a) * j, z = at.z + Math.cos(a) * s - Math.sin(a) * j;
      this.stamp(x, z, a, (.027 + .016 * rng()) * (sand ? 1.6 : 1), .005, .031, sand ? 0xba9a70 : rng() > .55 ? 0x715139 : 0x49321b, .003);
    }
    if (sand && !this.world.wearLayer) {
      for (const f of Object.values(golfer.feet())) {
        const q = V(f[0], 0, f[1]).applyQuaternion(golfer.group.quaternion).add(golfer.group.position);
        for (let i = -1; i <= 1; i++) this.stamp(q.x - heading.z * i * .081, q.z + heading.x * i * .081,
          a, i === -1 ? .055 : .07, .004, .048, 0xbfa981);
      }
    }
    this.chips.length = 0;
    for (let i = 0; i < (sand ? 24 : 7); i++) {
      const dir = a + (rng() - .5) * (sand ? 1.65 : .93);
      const speed = (1 + rng() * 4) * Math.sqrt(dig);
      const size = sand ? .004 + rng() * .008 : i || this.world.wearLayer ? .005 + .012 * rng() : .031;
      this.chips.push({
        p: V(at.x + heading.x * (off + .04), at.y + .025, at.z + heading.z * (off + .04)),
        v: V(Math.sin(dir) * speed, (1.4 + rng() * (sand ? 3 : 1.9)) * Math.sqrt(dig), Math.cos(dir) * speed),
        size, dir, spin: 0, sand
      });
    }
  }
  land(e) {
    const { x, z } = e.p;
    if (e.lie === 'water') {
      const u = this.world.uni;
      u.splash.value.set(x, z, u.time.value, clamp(e.speed / 11, .25, 1));
    } else if (e.lie === 'green' && e.speed > 5) {
      if (this.world.pins.some(p => Math.hypot(x-p.pos.x, z-p.pos.z) < Phys.HOLE + .032)) return;
      // Compressed turf, with a broken crescent raised on the leading side.
      const r = clamp(e.speed * .00115, .009, .019) * (1 + this.world.uni.wet.value * .17);
      const dir = e.direction || 0, rng = Flora.rng(Math.round(x * 187 + z * 391));
      if (this.world.wearLayer) this.stamp(x + Math.sin(dir)*r, z + Math.cos(dir)*r, dir, r*.4, .0015, r*.21, 0x607a28);
      else this.stamp(x, z, dir, r * .83, .0014, r, 0x455620);
      for (let i = 0; i < 9; i++) {
        const a = dir - 1.6 + i * .4 + .24 * rng(), size = .18 + rng() * .25;
        const d = r * (this.world.wearLayer ? .88 + rng()*.36 : .47 + rng() * .62);
        this.stamp(x + Math.sin(a)*d, z + Math.cos(a)*d, a, r*size, .0013,
          r*size*.69, d < r*.77 ? 0x6d542d : rng() < .5 ? 0x79933c : 0x5b7527, .0008);
      }
    } else if (!this.world.wearLayer && e.lie === 'sand' && e.speed > 2) {
      this.stamp(x, z, 0, .052, .004, .066, 0xb8996f);
    }
  }
  flushMarks() {
    if (this.dirty) {
      this.marks.count = 0;
      for (const args of this.scars) place(this.marks, ...args);
      flush(this.marks); this.dirty = false;
    }
  }
  update(dt, cam) {
    this.flushMarks();
    if (this.chips.length || this.turf.visible) {
      this.turf.count = 0;
      for (let i = this.chips.length - 1; i >= 0; i--) {
        const c = this.chips[i], r = c.size;
        c.p.addScaledVector(c.v, dt); c.p.y -= 4.905 * dt * dt;
        c.v.y -= 9.81 * dt; c.spin += 17 * dt;
        if (c.p.y < this.site.height(c.p.x, c.p.z)) { this.chips.splice(i, 1); continue; }
        place(this.turf, c.p, c.dir, r, r * .43, r * 1.6, c.sand ? 0xe2d2a7 : 0x684225, up, c.spin);
        if (!c.sand) {
          const leaf = V(0, r * .4, 0).applyQuaternion(object.quaternion).add(c.p);
          place(this.turf, leaf, c.dir, r * 1.07, r * .21, r * 1.58, 0x638532, up, c.spin);
        }
      }
      flush(this.turf);
    }
    if (this.crowd?.visible) {
      this.timer = Math.max(0, this.timer - dt);
      this.crowd.userData.cheer.value = Math.min(1, this.timer) * Math.min(1, (3 - this.timer) * 4);
      const b = this.world.uni.ball.value;
      this.crowd.userData.focus.value.set(b.x, b.z, cam.position.x, cam.position.z);
    }
  }
  // A small offscreen camera for the nearest visible inland water level. Use
  // oblique near-plane clipping so the mirror never shows submerged terrain.
  mirror(cam, dpr) {
    const w = this.world, water = w.waterMesh;
    if (!water || !w.q.reflect) return;
    const u = w.uni, t = u.time.value;
    if (dpr < .95) { u.waterHeight.value = -1e4; return; }
    if (t < (this.refresh || 0)) return;
    this.refresh = t + (w.q.smallMirror ? .20 : w.q.ultra && w.q.msaa ? .05 : .11);
    // Test full pond bounds, including wide water with both banks offscreen.
    this.waterFrustum.setFromProjectionMatrix(this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const a = cam.position;
    let height = -1e4, best = w.q.ultra ? 240 : w.q.smallMirror ? 108 : 155;
    for (const box of this.bounds) {
      if (!this.waterFrustum.intersectsBox(box)) continue;
      const dist = box.distanceToPoint(a), y = (box.min.y + box.max.y) * .5;
      if (dist < best && a.y > y + .15) { best = dist; height = y; }
    }
    u.waterHeight.value = height;
    if (height < -9000) return;
    const dir = cam.getWorldDirection(V());
    const mirror = this.camera ??= new THREE.PerspectiveCamera();
    mirror.copy(cam, false);
    mirror.position.y = 2 * height - a.y;
    dir.y *= -1;
    mirror.up.set(0, -1, 0);
    mirror.lookAt(mirror.position.clone().add(dir));
    mirror.updateMatrixWorld();
    const plane = new THREE.Plane(up, -height + .025).clone().applyMatrix4(mirror.matrixWorldInverse);
    const clip = new THREE.Vector4(...plane.normal.toArray(), plane.constant);
    const m = mirror.projectionMatrix.elements;
    const far = new THREE.Vector4((Math.sign(clip.x) + m[8]) / m[0], (Math.sign(clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
    const s = clip.dot(far);
    if (s < .001) { u.waterHeight.value = -1e4; return; }
    clip.multiplyScalar(2 / s);
    m[2] = clip.x; m[6] = clip.y; m[10] = clip.z + 1; m[14] = clip.w;
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    u.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    const r = w.r, prev = r.getRenderTarget(), shadows = r.shadowMap.autoUpdate;
    try {
      water.visible = false;
      r.shadowMap.autoUpdate = false;
      r.setRenderTarget(this.rt);
      r.clear(); r.render(w.scene, mirror);
    } finally {
      r.setRenderTarget(prev);
      water.visible = true; r.shadowMap.autoUpdate = shadows;
    }
  }
  water() {
    const w = this.world, s = w.site;
    if (!w.q.reflect) return;
    const hd = w.q.ultra && w.q.msaa;
    const [width, height] = hd ? [960, 540] : w.q.smallMirror ? [320, 180] : [512, 320];
    this.rt = new THREE.WebGLRenderTarget(width, height, {
      type: hd ? THREE.HalfFloatType : THREE.UnsignedByteType,
      generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter
    });
    w.gone.push(this.rt);
    w.uni.mirrorMap = { value: this.rt.texture };
    w.uni.mirrorVP = { value: new THREE.Matrix4() };
    w.uni.waterHeight = { value: -1e4 };
    this.waterFrustum = new THREE.Frustum();
    this.vp = new THREE.Matrix4();
    const p = s.POND;
    this.bounds = p ? [new THREE.Box3(V(p.x - 1.35*p.rx, p.y - 1, p.z - 1.35*p.rz),
      V(p.x + 1.35*p.rx, p.y + 1, p.z + 1.35*p.rz))] : s.ponds.map(({ p, y }) => {
      const box = new THREE.Box3(), point = V();
      for (const [x, z] of p) box.expandByPoint(point.set(x, y, z));
      return box.expandByScalar(1);
    });
  }
  gallery(on) {
    if (!this.site.course) return;
    if (on && !this.crowd) this.crowd = spectators(this.world);
    if (this.crowd) this.crowd.visible = on;
  }
  cheer() { this.timer = 3; }
}

// A rigged spectator template with separate sleeves, caps, shoes and hands.
// A single instanced draw per green. Keep the approach and the playing area clear.
function spectators(w) {
  const s = w.site, { cx, cz } = s.hole.green, rng = Flora.rng(s.hole.n * 93);
  const pos = [], norm = [], shade = [], arm = [], indices = [];
  const ball = new THREE.SphereGeometry(1, 8, 6), tube = new THREE.CylinderGeometry(.85, 1, 1, 8);
  function part(a, b, width, depth, color, hand = 0) {
    const oval = typeof b === 'number', shape = oval ? ball : tube;
    const first = pos.length / 3;
    if (oval) { object.position.copy(a); object.scale.set(width, b, depth); object.quaternion.identity(); }
    else {
      object.position.lerpVectors(a, b, .5); object.scale.set(width, a.distanceTo(b), depth);
      object.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    }
    object.updateMatrix();
    const normal = new THREE.Matrix3().getNormalMatrix(object.matrix);
    for (let i = 0; i < shape.attributes.position.count; i++) {
      pos.push(...V().fromBufferAttribute(shape.attributes.position, i).applyMatrix4(object.matrix).toArray());
      norm.push(...V().fromBufferAttribute(shape.attributes.normal, i).applyMatrix3(normal).normalize().toArray());
      shade.push(...new THREE.Color(color).toArray()); arm.push(hand);
    }
    for (const i of shape.index.array) indices.push(first + i);
  }
  const skin = 0xd09872, pant = 0x443f39;
  for (const side of [-1, 1]) {
    part(V(side * .137, .055, .048), .06, .063, .133, 0xebebe3);
    part(V(side * .137, .08, 0), V(side * .098, .91, 0), .079, .088, pant);
    part(V(side * .177, 1.39, 0), V(side * .237, 1.18, .047), .083, .088, 0xffffff, side);
    part(V(side * .234, 1.2, .047), V(side * .22, 1.09, .084), .048, .05, skin, side);
    part(V(side * .22, 1.09, .084), V(side * .084, 1.16, .245), .044, .041, skin, side);
    part(V(side * .071, 1.17, .24), .066, .047, .049, skin, side);
  }
  part(V(0, .87, 0), .154, .194, .13, pant);
  part(V(0, 1.417, 0), V(0, .946, 0), .199, .126, 0xffffff);
  part(V(0, 1.39, 0), .081, .21, .118, 0xffffff);
  part(V(0, 1.39, 0), V(0, 1.55, 0), .065, .062, skin);
  part(V(0, 1.596, .015), .142, .102, .109, skin);
  part(V(0, 1.647, -.035), .117, .115, .11, 0x392519);
  part(V(0, 1.695, .016), .079, .121, .134, 0xf8f4ec);
  part(V(0, 1.669, .151), .014, .106, .092, 0xf8f4ec);
  ball.dispose(); tube.dispose();
  const geo = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries({ position: pos, normal: norm, color: shade, arm }))
    geo.setAttribute(name, new THREE.Float32BufferAttribute(a, name === 'arm' ? 1 : 3));
  geo.setIndex(indices);
  const time = w.uni.time, cheer = { value: 0 }, focus = { value: new THREE.Vector4() };
  const mat = new THREE.MeshStandardMaterial({ roughness: .88, vertexColors: true });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { clock: time, cheer, focus });
    sh.vertexShader = 'attribute float arm; uniform float clock, cheer; uniform vec4 focus;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec2 anchor = instanceMatrix[3].xz;
        float ph = dot(anchor, vec2(13.21, 29.63));
        float clap = .5 + .5 * cos(clock * 19. + ph);
        float raise = cheer * (.27 + .09 * sin(ph));
        transformed.x += .016 * sin(ph + clock) * position.y;
        if (arm != 0.) {
          float grip = smoothstep(.05, .23, position.z);
          transformed.x -= arm * .048 * grip * clap * cheer;
          transformed.y += raise * grip;
        }
        transformed.y += cheer * .029 * sin(ph + clock * 6.3);
        if (min(distance(anchor, focus.xy), distance(anchor, focus.zw)) < 4.) transformed *= 0.;
      `).replace('#include <color_vertex>', `
        #include <color_vertex>
        if (color.b < .80) vColor.rgb = color.rgb * (.56 + .44 * fract(instanceMatrix[3].x * 5.7));
      `);
  };
  const cap = w.q.flat ? 16 : w.q.ultra ? 74 : 42;
  const group = new THREE.InstancedMesh(geo, mat, cap);
  const shirts = [0x266448, 0x97c2d3, 0xfff5e2, 0xb84129, 0xd2ad48, 0x253759, 0xe9eaea, 0x52689f];
  let n = 0;
  for (let i = 0; i < cap * 4 && n < cap; i++) {
    const a = ((i % 3) - 1) * 1.34 + (rng() - .5) * .84;
    const r = 21 + Math.floor(i / cap) * 2 + rng() * 3;
    const x = cx + Math.sin(a) * r, z = cz - Math.cos(a) * r;
    if (!['rough', 'heavy'].includes(s.type(x, z)) || s.ground(x, z).ny < .958) continue;
    if (s.trees.some(([u, v]) => Math.hypot(x - u, z - v) < 1.1)) continue;
    let ok = true;
    for (let j = 0; j < n; j++) {
      const m = group.instanceMatrix.array;
      if (Math.hypot(x - m[16 * j + 12], z - m[16 * j + 14]) < .78) ok = false;
    }
    if (!ok) continue;
    object.position.set(x, s.height(x, z) - .04, z);
    object.rotation.set(0, -a + rng() * .56 - .28, 0);
    const width = .87 + rng() * .38;
    object.scale.set(width, .88 + .19 * rng(), width);
    object.updateMatrix(); group.setMatrixAt(n, object.matrix);
    group.setColorAt(n++, tint.set(shirts[Math.floor(rng() * shirts.length)]));
  }
  group.count = n;
  group.receiveShadow = true;
  group.userData = { cheer, focus };
  w.scene.add(group);
  w.gone.push(mat);
  return group;
}
window.Grounds = Grounds;
})();
