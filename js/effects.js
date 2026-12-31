/* Camera and impact effects shared by the range, courses and online rounds. */
(() => {
'use strict';

// Reproject the current depth into the previous camera. No frame history
// texture, so a moving ball cannot leave a ghost behind after a camera cut.
class Shutter {
  uniforms = {
    previousClip: { value: new THREE.Matrix4() },
    exposureTime: { value: 0 },
    keepBall: { value: new THREE.Vector3() }
  };
  previous = new THREE.Matrix4();
  eye = new THREE.Vector3();
  rotation = new THREE.Quaternion();
  reduced = matchMedia('(prefers-reduced-motion: reduce)');
  update(cam, mode, setting, ball, dt) {
    const { previousClip, exposureTime, keepBall } = this.uniforms;
    const amount = setting === 'off' || (setting === 'auto' && this.reduced.matches)
      ? 0 : setting === 'light' ? .0035 : .0075;
    const travel = this.eye.distanceToSquared(cam.position);
    const angle = Math.abs(this.rotation.dot(cam.quaternion));
    const continuous = mode && this.mode === mode && dt > 0 && dt < .1 &&
      this.aspect === cam.aspect && travel < Math.min(100, (210 * dt) ** 2) &&
      angle > .993 && Math.abs(this.fov - cam.fov) < 7;
    const moving = travel > 1e-7 || angle < .999999999 || this.fov !== cam.fov;
    exposureTime.value = continuous && moving ? Math.min(1.1, amount / dt) : 0;
    if (exposureTime.value > 0) {
      previousClip.value.multiplyMatrices(this.previous, cam.matrixWorld);
      const guard = keepBall.value.set(-2, -2, 0);
      if (ball.visible) {
        guard.copy(ball.position).applyMatrix4(cam.matrixWorldInverse);
        const depth = -guard.z;
        if (depth > cam.near) {
          guard.applyMatrix4(cam.projectionMatrix);
          const radius = ball.geometry.parameters.radius * ball.scale.x * cam.projectionMatrix.elements[5] * .5 / depth;
          guard.set(.5 + guard.x * .5, .5 + guard.y * .5, radius);
        } else guard.set(-2, -2, 0);
      }
    }
    this.mode = mode;
    if (mode) {
      this.previous.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      this.eye.copy(cam.position); this.rotation.copy(cam.quaternion);
      this.fov = cam.fov; this.aspect = cam.aspect;
    }
  }
}

const motion = `
  uniform mat4 previousClip;
  uniform vec3 keepBall;
  uniform float exposureTime;
  vec3 expose(vec3 color, vec3 p) {
    if (exposureTime <= 0.) return color;
    vec4 last = previousClip * vec4(p, 1.);
    if (last.w <= .001) return color;
    vec2 delta = (last.xy / last.w * .5 + .5 - v) * exposureTime;
    float speed = length(delta / px);
    if (speed < .7) return color;
    // Bound shutter length in screen space. Keep the ball and bright orange
    // shot tracer legible, including in slow motion and at telephoto zoom.
    float span = min(speed, .014 / px.y);
    float clearance = length((v - keepBall.xy) / px) - keepBall.z / px.y;
    float mask = smoothstep(1., 4. + .5 * span, clearance);
    if (mask <= 0. || (color.r > .97 && color.r - color.b > .52)) return color;
    vec2 stepUV = delta * (.5 * span / (speed * float(MOTION_TAPS)));
    vec3 sum = color;
    float weight = 1.;
    for (int j = -MOTION_TAPS; j <= MOTION_TAPS; ++j) {
      if (j == 0) continue;
      vec2 q = v + float(j) * stepUV;
      float dz = abs(lz(q) + p.z) / max(.1, -p.z);
      float w = (1. - smoothstep(.045, .23, dz)) * (1. - .4 * abs(float(j)) / float(MOTION_TAPS));
      sum += w * textureLod(tDiffuse, q, 0.).rgb;
      weight += w;
    }
    return mix(color, sum / weight, mask * smoothstep(.7, 2., speed));
  }
`;

// Each half-size AO texel carries its logarithmic view depth in blue.
// Reject taps across silhouettes instead of spreading shadow onto the sky.
const occlusion = `
  vec2 occlusionAt(vec2 uv, float z) {
    #ifdef JOINT_UPSAMPLE
      ivec2 size = textureSize(tAO, 0);
      vec2 grid = uv * vec2(size) - .5, f = fract(grid);
      float depth = log2(1. + z) * .125;
      vec3 sum = vec3(0.);
      for (int j = 0; j < 4; ++j) {
        ivec2 off = ivec2(j % 2, j / 2);
        vec3 sampleAO = texelFetch(tAO, clamp(ivec2(floor(grid)) + off, ivec2(0), size - 1), 0).rgb;
        vec2 bilinear = mix(1. - f, f, vec2(off));
        float w = bilinear.x * bilinear.y * (1. - smoothstep(.003, .013, abs(sampleAO.b - depth)));
        sum += vec3(sampleAO.rg, 1.) * w;
      }
      return mix(vec2(1.), sum.rg / max(sum.b, .0001), smoothstep(.0, .22, sum.b));
    #else
      return texture2D(tAO, uv).rg;
    #endif
  }
`;

// Integrate sunlight up to the nearest visible surface at quarter resolution.
// The directional shadow map resolves nearby occluders. Farther away, project
// each sample along the light onto the tree and terrain shadow atlas.
const shafts = `
  #include <packing>
  varying vec2 v;
  uniform vec3 sunUV, sunW;
  uniform float aspect;
  uniform mat4 camW, lightMatrix;
  uniform sampler2D tLight, tLand, tCanopy, tMist;
  uniform vec4 landExtent;
  uniform vec2 drift;
  float sunThrough(vec3 p) {
    vec2 uv = (p.xz - landExtent.xy) * landExtent.zw;
    float elevation = p.y - textureLod(tLand, uv, 0.).r;
    vec2 groundUV = uv - sunW.xz * (max(0., elevation) / max(sunW.y, .09)) * landExtent.zw;
    float visibility = 1.;
    if (all(greaterThan(groundUV, vec2(0.))) && all(lessThan(groundUV, vec2(1.)))) {
      float cover = textureLod(tCanopy, groundUV, 1.).r;
      visibility = mix(cover, 1., smoothstep(8., 24., elevation));
    }
    vec3 sc = (lightMatrix * vec4(p, 1.)).xyz;
    vec3 rim = min(sc, 1. - sc);
    float edge = min(min(rim.x, rim.y), rim.z);
    if (edge > 0.) {
      float lit = step(sc.z - .00035, unpackRGBAToDepth(textureLod(tLight, sc.xy, 0.)));
      visibility *= mix(1., lit, smoothstep(.0, .055, edge));
    }
    float density = .66 + .68 * textureLod(tMist, (p.xz + p.y * .42 - drift) / 1850., 0.).g;
    return visibility * density * exp2(-max(0., elevation) * .073);
  }
  void main() {
    vec3 view = at(v), ray = normalize(mat3(camW) * view);
    float alignment = max(0., dot(ray, sunW));
    float n = ign(), air = 0., sky = 0.;
    float distanceM = min(84., length(view));
    if (alignment > .53 && distanceM > 1.) {
      for (int i = 0; i < AIR_STEPS; ++i) {
        float t = (float(i) + n) / float(AIR_STEPS);
        air += sunThrough(camW[3].xyz + ray * (distanceM * t)) * (1. - .48 * t);
      }
      air *= (1. - exp(-distanceM * .034)) * smoothstep(.53, 1., alignment) / float(AIR_STEPS);
    }
    // Distant light through gaps in the canopy. Do not stretch the last
    // visible pixel into a streak when the sun leaves the screen.
    vec2 d = sunUV.xy - v;
    for (int i = 0; i < 14; ++i) {
      vec2 q = v + d * ((float(i) + n) / 14.);
      if (any(lessThan(q, vec2(0.))) || any(greaterThan(q, vec2(1.)))) break;
      vec2 e = (q - sunUV.xy) * vec2(aspect, 1.);
      sky += step(.9999999, dAt(q)) * exp(-dot(e, e) * 4.);
    }
    gl_FragColor = vec4(vec3(air * .64 + sky * (.72 / 14.)), 1.);
  }
`;

// A single bounded draw for clippings, bunker dust and water spray. Compact
// live particles into the buffer so an idle scene uploads nothing.
const GRASS = 0, SAND = 1, WATER = 2, DUST = 3;
const colors = [[.15, .21, .044], [.74, .61, .41], [.70, .86, 1.04], [.68, .55, .36]];
class Impacts {
  constructor(stage, capacity) {
    this.pool = Array.from({ length: capacity }, () => ({
      p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0
    }));
    this.next = 0;
    this.active = false;
    const geo = new THREE.BufferGeometry();
    for (const [key, size] of [['position', 3], ['shape', 4], ['color', 3], ['velocity', 3]]) {
      geo.setAttribute(key, new THREE.BufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage));
    }
    geo.setDrawRange(0, 0);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, vertexColors: true,
      uniforms: { pixels: { value: 1 } },
      vertexShader: `
        attribute vec4 shape;
        attribute vec3 velocity;
        uniform float pixels;
        varying vec2 axis;
        varying vec4 tint;
        varying float kind;
        void main() {
          vec4 eye = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * eye;
          gl_PointSize = clamp(pixels * projectionMatrix[1][1] * .5 * shape.x / max(.05, -eye.z), 1., 68.);
          kind = shape.y;
          tint = vec4(color, smoothstep(.0, .4, shape.z));
          vec2 speed = (mat3(modelViewMatrix) * velocity).xy;
          axis = kind == 2. ? normalize(vec2(speed.x, -speed.y) + .0001) : vec2(cos(shape.w), sin(shape.w));
        }`,
      fragmentShader: `
        varying vec2 axis;
        varying vec4 tint;
        varying float kind;
        void main() {
          vec2 q = 2. * gl_PointCoord - 1.;
          vec2 p = vec2(dot(q, axis), dot(q, vec2(-axis.y, axis.x)));
          vec4 c = tint;
          if (kind == 0.) {
            // Taper each turning blade and light one side of the fold.
            p.y = (p.y + .12 * p.x * p.x) * (3.3 + p.x);
            c.rgb *= .76 + .6 * smoothstep(-.15, .15, p.y);
          } else if (kind == 2.) {
            p.y *= 2.;
            c.rgb += .86 * exp(-12. * dot(p + .25, p + .25));
            c.a *= .8;
          } else if (kind == 3.) {
            c.a *= .14 * exp(-3. * dot(p,p));
          } else p.y *= 1.4;
          c.a *= 1. - smoothstep(.43, 1., dot(p, p));
          gl_FragColor = c;
        }`
    });
    this.points = new THREE.Points(geo, material);
    this.points.name = 'Impact particles'; this.points.frustumCulled = false;
    stage.add(this.points);
  }
  clear() {
    this.active = false;
    for (const q of this.pool) q.life = 0;
    this.points.geometry.setDrawRange(0, 0);
    this.points.visible = false;
  }
  burst(p, surface, count, spread, lift, size, direction) {
    for (let i = 0; i < count; ++i) {
      const q = this.pool[this.next++ % this.pool.length];
      const kind = q.kind = surface === 'water' ? WATER : surface === 'sand' || surface === 'beach'
        ? (i % 4 ? SAND : DUST) : GRASS;
      const a = Math.random() * Math.PI * 2, speed = spread * (.24 + Math.random());
      q.p.copy(p); q.p.y += .014;
      q.v.set(Math.cos(a) * speed, lift * (.36 + Math.random()), Math.sin(a) * speed);
      if (direction) q.v.addScaledVector(direction, spread * (.55 + Math.random()));
      if (kind === DUST) q.v.multiplyScalar(.58);
      q.life = q.duration = (kind === WATER ? 1.14 : .56) + Math.random() * .41;
      q.size = size * (.55 + Math.random());
      q.shade = .67 + Math.random() * .63;
      q.angle = a; q.spin = (Math.random() - .5) * 38;
    }
    this.active = true;
  }
  update(dt, pixels, wind, height) {
    if (!this.active) return;
    const { geometry, material } = this.points;
    const { position, shape, color, velocity } = geometry.attributes;
    let n = 0;
    for (const q of this.pool) {
      if (q.life <= 0 || (q.life -= dt) <= 0) continue;
      const { kind, v, p } = q, dust = kind === DUST;
      const drag = 1 - Math.exp(-dt * (dust ? 3.4 : kind === GRASS ? 1.8 : .75));
      v.multiplyScalar(1 - drag);
      const drift = drag * (dust ? .26 : kind === GRASS ? .11 : .02);
      v.x += drift * wind.x; v.z += drift * wind.z;
      const gravity = dust ? .93 : 9.81;
      p.addScaledVector(v, dt); p.y -= .5 * gravity * dt * dt;
      v.y -= gravity * dt; q.angle += q.spin * dt;
      if (v.y < 0 && p.y < height(p.x, p.z)) { q.life = 0; continue; }
      const life = q.life / q.duration, size = q.size * (dust ? 2 + 8 * (1 - life) : 1);
      const c = colors[kind];
      position.setXYZ(n, p.x, p.y, p.z); velocity.setXYZ(n, v.x, v.y, v.z);
      shape.setXYZW(n, size, kind, life, q.angle);
      color.setXYZ(n, c[0] * q.shade, c[1] * q.shade, c[2] * q.shade);
      ++n;
    }
    this.active = this.points.visible = n !== 0;
    geometry.setDrawRange(0, n);
    material.uniforms.pixels.value = pixels;
    for (const a of Object.values(geometry.attributes)) a.needsUpdate = true;
  }
}

window.GolfFX = { Shutter, motion, occlusion, shafts, Impacts };
})();
