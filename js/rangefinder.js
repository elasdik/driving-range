/* A laser sight for both the range and the course. The golfer's aim never
   changes. Only pressing the trigger reads a pixel back from the GPU. */
(() => {
const $ = id => document.getElementById(id);
const rad = Math.PI / 180, clamp = THREE.MathUtils.clamp;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Sample the visible surface, including cutouts in the leaves, bridges over
// water, signs and flagsticks. The colour passes reuse the scene target, so
// take this reading immediately after the scene pass. WebGL2 can read RGBA8
// portably. Store all 24 depth bits in RGB to keep the far bank accurate.
function laser(composer, camera, touch, onHit) {
  // A narrow strip across the reticle also catches a flagstick only a pixel
  // wide. Never accept a flag behind the centre sample.
  const radius = touch ? 12 : 6, width = radius * 2 + 1;
  const pixels = new Uint8Array(width * 4);
  const target = new THREE.WebGLRenderTarget(width, 1, { depthBuffer: false });
  const sample = new THREE.ShaderPass({
    uniforms: { sceneDepth: { value: null }, cell: { value: new THREE.Vector2() } },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform highp sampler2D sceneDepth;
      uniform ivec2 cell;
      void main(){
        ivec2 p = cell;
        p.x = clamp(p.x + int(gl_FragCoord.x) - ${radius}, 0, textureSize(sceneDepth, 0).x - 1);
        uint d = uint(texelFetch(sceneDepth, p, 0).r * 16777215.);
        gl_FragColor = vec4(float(d >> 16u), float((d >> 8u) & 255u), float(d & 255u), 255.) / 255.;
      }`
  });
  const pass = {
    enabled: false, needsSwap: false, setSize() {},
    render(renderer, write, scene) {
      this.enabled = false;
      const x = clamp(Math.floor(this.u * scene.width), 0, scene.width - 1);
      const y = clamp(scene.height - 1 - Math.floor(this.v * scene.height), 0, scene.height - 1);
      sample.uniforms.sceneDepth.value = scene.depthTexture;
      sample.uniforms.cell.value.set(x, y);
      const previous = renderer.getRenderTarget();
      try {
        sample.render(renderer, target, scene);
        renderer.readRenderTargetPixels(target, 0, 0, width, 1, pixels);
      } finally {
        renderer.setRenderTarget(previous);
      }
      const sampleAt = dx => {
        const i = 4 * (radius + dx);
        const depth = (pixels[i] * 65536 + pixels[i + 1] * 256 + pixels[i + 2]) / 16777215;
        return V(2 * (x + dx + .5) / scene.width - 1, 2 * (y + .5) / scene.height - 1, depth * 2 - 1).unproject(camera);
      };
      const n = Math.min(radius, Math.ceil((touch ? 6 : 3) * scene.width / innerWidth));
      onHit(sampleAt(0), sampleAt, n);
    }
  };
  composer.insertPass(pass, 1);
  return pass;
}

// Depth determines the measurement. These checks only identify the object,
// except a hit on the flag itself which reports the distance to its cup.
function pinAt(world, p) {
  for (const pin of world.pins) {
    const base = pin.g.position, h = p.y - base.y;
    const cloth = pin.stick.visible && h > .95 && h < 2.3;
    if (flat(p, base) < (cloth ? .82 * pin.flag.scale.x : .11) && h > -.1 && h < 2.3)
      return { name: pin.stick.visible ? 'Flag' : 'Cup', target: base, mark: p };
  }
}

function identify(world, at, p, sampleAt, n) {
  const pin = pinAt(world, p);
  if (pin) return pin;
  const distance = flat(at, p);
  for (let dx = 1; dx <= n; dx++) {
    for (const offset of [dx, -dx]) {
      const q = sampleAt(offset);
      if (flat(at, q) > distance + .12) continue;
      const nearby = pinAt(world, q);
      if (nearby) return nearby;
    }
  }
  if (!(p.distanceTo(at) <= 1200)) return null;
  const site = world.site, lie = site.ground(p.x, p.z);
  const height = site.POND && lie.type === 'water' ? site.POND.y : lie.h;
  if (p.y > height + .16) {
    for (const group of world.grove.sprites || []) {
      for (const t of group.userData.T) {
        if (Math.abs(t.x - p.x) > t.r || Math.abs(t.z - p.z) > t.r) continue;
        if (p.y >= t.y && p.y <= t.y + t.h * 1.1 && flat(p, t) <= t.r)
          return { name: t.S.name === 'shr1' ? 'Shrub' : 'Tree', target: p };
      }
    }
    return { name: 'Target', target: p };
  }
  const names = { sand: 'Bunker', water: 'Water', path: 'Cart path', green: 'Green', fringe: 'Fringe', fairway: 'Fairway',
    rough: 'Rough', heavy: 'Deep rough', tee: 'Tee', beach: 'Beach', rock: 'Rock', ob: 'Out of bounds' };
  return { name: names[lie.type] || 'Ground', target: p };
}

// Trace just the stretch of water containing the laser dot, along the line
// from the ball. Never invent a far bank at the edge of the map or at sea.
function banks(site, at, target) {
  const d = flat(at, target);
  const ux = (target.x - at.x) / d, uz = (target.z - at.z) / d;
  function edge(dir) {
    for (let t = d + dir * .25; t > 0 && t < 1200; t += dir * .25) {
      const x = at.x + ux * t, z = at.z + uz * t;
      if (x < site.X0 || x >= site.X0 + site.W || z < site.Z0 || z >= site.Z0 + site.D) return null;
      if (site.type(x, z) !== 'water') return t - dir * .125;
    }
    return null;
  }
  return { near: edge(-1), far: edge(1) };
}

function position(el, x, y) { el.style.transform = `translate(${x}px,${y}px)`; }

window.Rangefinder = class Rangefinder {
  constructor(composer, camera, touch, format, back) {
    this.camera = camera;
    this.composer = composer;
    this.format = format;
    this.touch = touch;
    this.view = $('scopeView');
    this.reticle = $('reticle');
    this.mark = $('rangeMark');
    this.panel = $('rangePanel');
    $('rangeBack').onclick = back;
    $('zoomOut').onclick = () => this.zoomBy(-1);
    $('zoomIn').onclick = () => this.zoomBy(1);
    $('rangeHint').textContent = touch ? 'Tap to measure  ·  Drag to pan' : 'Click to measure  ·  Drag to pan  ·  Scroll to zoom';
    this.view.oncontextmenu = e => e.preventDefault();
    this.view.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0 && e.button !== 2) return;
      this.view.setPointerCapture(e.pointerId);
      this.view.focus({ preventScroll: true });
      this.down = { id: e.pointerId, x: e.clientX, y: e.clientY, pan: e.button === 2 };
      this.point(e.clientX, e.clientY);
    };
    this.view.onpointermove = e => {
      if (!e.isPrimary) return;
      const d = this.down, x = e.clientX, y = e.clientY;
      if (d && d.id === e.pointerId && (d.pan || Math.hypot(x - d.x, y - d.y) > (e.pointerType === 'touch' ? 8 : 4))) {
        d.pan = true;
        this.view.classList.add('panning');
        this.pan(d.x - x, d.y - y);
        d.x = x; d.y = y;
      }
      this.point(x, y);
    };
    this.view.onpointerup = e => {
      if (this.down?.id !== e.pointerId) return;
      const measure = !this.down.pan;
      this.cancelDrag();
      this.point(e.clientX, e.clientY);
      if (measure) this.shoot();
    };
    this.view.onpointercancel = this.view.onlostpointercapture = e => {
      if (this.down?.id === e.pointerId) this.cancelDrag();
    };
    this.view.addEventListener('wheel', e => {
      e.preventDefault();
      this.point(e.clientX, e.clientY);
      if (e.deltaY) this.zoomBy(-Math.sign(e.deltaY), this.x, this.y);
    }, { passive: false });
    addEventListener('blur', () => this.cancelDrag());
    addEventListener('resize', () => { if (this.world) this.resetSize(); });
  }
  show(world, at, aim, distance, green) {
    this.world = world;
    this.green = green;
    this.at = at.clone();
    this.eye = at.clone(); this.eye.y += 1.75;
    this.yaw = aim * rad;
    const d = Math.max(.05, distance);
    const y = world.surface(at.x + Math.sin(this.yaw) * d, at.z - Math.cos(this.yaw) * d);
    this.pitch = Math.atan2(y - this.eye.y, d);
    this.zoom = 2;
    this.lock = null;
    this.reading('', 'Rangefinder', '');
    $('rangefinder').hidden = false;
    this.resetSize();
    this.view.focus({ preventScroll: true });
  }
  hide() {
    this.cancelDrag();
    if (this.laser) this.laser.enabled = false;
    this.world = this.lock = null;
    $('rangefinder').hidden = true;
  }
  cancelDrag() {
    if (!this.down) return;
    this.down = null;
    this.view.classList.remove('panning');
  }
  resetSize() {
    this.cancelDrag();
    this.point(innerWidth / 2, innerHeight / 2);
    this.zoomBy(0);
  }
  point(x, y) {
    this.x = x; this.y = y;
    position(this.reticle, x, y);
    // Let the player measure the foreground even behind the readout.
    const lift = y > innerHeight - 138 && Math.abs(x - innerWidth / 2) < 200;
    if (lift !== this.lift) {
      this.lift = lift;
      this.panel.classList.toggle('lift', lift);
    }
  }
  zoomBy(delta, x, y) {
    this.zoom = clamp(this.zoom + delta, 1, 8);
    $('zoomLevel').textContent = this.zoom + '×';
    $('zoomOut').disabled = this.zoom === 1;
    $('zoomIn').disabled = this.zoom === 8;
    const old = this.scale;
    this.scale = (innerWidth < innerHeight ? .72 : .45) / this.zoom;
    // Keep the sight on the same ray. The wheel anchors at the cursor and
    // the buttons use the last visible measurement, or the centre on a new view.
    if (delta && old !== this.scale) {
      if (x == null && this.lock) {
        const v = this.lock.clone().project(this.camera);
        if (Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) <= 1) {
          x = (1 + v.x) * innerWidth / 2; y = (1 - v.y) * innerHeight / 2;
        }
      }
      if (x != null) this.anchorZoom(old, (2 * x - innerWidth) / innerHeight, 1 - 2 * y / innerHeight);
    }
    this.pan(0, 0);
  }
  anchorZoom(old, x, y) {
    // A screen ray is proportional to (x*scale, y*scale, -1). Solve for
    // pitch first to preserve its vertical component, then match its heading.
    const norm = s => Math.hypot(1, x * s, y * s);
    const azimuth = s => Math.atan2(x * s, Math.cos(this.pitch) - y * s * Math.sin(this.pitch));
    const up = (Math.sin(this.pitch) + y * old * Math.cos(this.pitch)) / norm(old);
    const heading = this.yaw + azimuth(old);
    const k = this.scale;
    this.pitch = Math.asin(clamp(up * norm(k) / Math.hypot(1, y * k), -1, 1)) - Math.atan(y * k);
    this.yaw = heading - azimuth(k);
  }
  pan(dx, dy) {
    const step = 2 * this.scale / innerHeight;
    this.yaw += dx * step / Math.max(.15, Math.cos(this.pitch));
    this.pitch = clamp(this.pitch - dy * step, -89.9 * rad, 85 * rad);
    const forward = V(Math.sin(this.yaw), Math.tan(this.pitch), -Math.cos(this.yaw));
    this.pose = [this.eye, forward.add(this.eye), 2 * Math.atan(this.scale) / rad, 1e9];
    this.dirty = true;
  }
  key(k) {
    if (k === '+' || k === '=') this.zoomBy(1);
    if (k === '-' || k === '_') this.zoomBy(-1);
    if (k === 'arrowleft') this.pan(-20, 0);
    if (k === 'arrowright') this.pan(20, 0);
    if (k === 'arrowup') this.pan(0, -20);
    if (k === 'arrowdown') this.pan(0, 20);
    if (k === ' ' || k === 'enter') this.shoot();
  }
  shoot() {
    this.laser ??= laser(this.composer, this.camera, this.touch, (p, sample, n) => this.result(p, sample, n));
    Object.assign(this.laser, { enabled: true, u: this.x / innerWidth, v: this.y / innerHeight });
    Sound.click();
  }
  reading(distance, name, detail) {
    $('rangeDistance').textContent = distance;
    $('rangeTarget').textContent = name;
    $('rangeDetail').textContent = detail;
  }
  waterPoint(hit) {
    // At a grazing angle, one pixel can span several yards of a flat pond.
    // Once the depth buffer confirms water, intersect the exact sight line
    // with that water level. Keep the visible hit at shorelines and bridges.
    if (this.world.site.sea) return hit;
    const h = this.world.surface(hit.x, hit.z);
    const ray = V(2 * this.laser.u - 1, 1 - 2 * this.laser.v, 0).unproject(this.camera).sub(this.eye);
    const t = (h - this.eye.y) / ray.y;
    if (!(t > 0 && Number.isFinite(t))) return hit;
    const p = ray.multiplyScalar(t).add(this.eye);
    if (p.distanceTo(hit) > this.eye.distanceTo(hit) * .1) return hit;
    return this.world.site.ground(p.x, p.z).type === 'water' && this.world.surface(p.x, p.z) === h ? p : hit;
  }
  result(hit, sample, n) {
    const reading = identify(this.world, this.at, hit, sample, n);
    if (!reading) {
      this.lock = null;
      this.reading('', 'No target', 'Aim at the course');
    } else {
      const { name, mark } = reading;
      const target = name === 'Water' ? this.waterPoint(hit) : reading.target;
      const water = name === 'Water' ? banks(this.world.site, this.at, target) : null;
      const { distance, detail } = this.format(flat(this.at, target), target.y - this.at.y, this.green, water);
      this.reading(distance, name, detail);
      this.lock = mark || target;
    }
    this.dirty = true;
    this.updateMark();
  }
  updateMark() {
    if (!this.dirty) return;
    this.dirty = false;
    const v = this.lock?.clone().project(this.camera);
    this.mark.style.visibility = v && Math.abs(v.z) <= 1 ? 'visible' : 'hidden';
    if (v) position(this.mark, (.5 + .5 * v.x) * innerWidth, (.5 - .5 * v.y) * innerHeight);
  }
};
})();
