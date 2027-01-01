/* Carmel Bay from the seventh tee. Coordinates in the hole's surveyed frame
 * (metres, sea level at zero). Keep all scenery clear of the playing surfaces. */
(() => {
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rgb = hex => new THREE.Color(hex).toArray();
const tone = (c, gain) => [c[0] * gain, c[1] * gain, c[2] * gain];
const tau = 2 * Math.PI;

// The two reefs beyond the green, the cleft on the left and the shelves
// below the long right-hand drop. Most of these are seen from the flyover.
function granite(w, mount) {
  const s = w.site, r = Flora.rng(7170), g = new Flora.Geo();
  const palette = [0xb1a393, 0x988776, 0x877e73, 0x9e9483, 0x776f64, 0x9d876f].map(rgb);
  const safe = (x, z) => ['rock', 'water'].includes(s.type(x, z));
  function slab(x, z, a, b, h, yaw) {
    if (s.type(x, z) !== 'rock') return;
    const y = s.height(x, z), c = Math.cos(yaw), d = Math.sin(yaw);
    const points = [], sides = 8, tilt = (r() - .5) * .68;
    // A broken crown with a shared bedding angle and a beveled, chipped rim.
    // Sink the bottom on the seaward side even on the near-vertical cliffs.
    for (let i = 0; i < sides; i++) {
      const angle = (i + r() * .46) * tau / sides, radius = .82 + r() * .32;
      const u = Math.cos(angle), v = Math.sin(angle);
      const p = Math.sign(u) * Math.sqrt(Math.abs(u)) * radius;
      const q = Math.sign(v) * Math.sqrt(Math.abs(v)) * radius;
      const dx = p * a * c - q * b * d, dz = p * a * d + q * b * c;
      if (!safe(x + dx, z + dz)) return;
      const lid = h * (.8 + p * .16 + q * tilt + r() * .19);
      const rim = .48 + .42 * r();
      if (!safe(x + dx * rim, z + dz * rim) || !safe(x + dx * .92, z + dz * .92)) return;
      points.push({ dx, dz, lid, rim, heel: Math.min(s.height(x + dx, z + dz), y) - h * .55 });
    }
    const col = palette[Math.floor(r() * palette.length)], off = g.p.length / 3;
    const mid = g.v(V(x, y + h, z), V(0, 1, 0), tone(col, 1.18 / .149), x * .23, z * .23);
    for (let i = 0; i < sides; i++) {
      const { dx, dz, lid, rim, heel } = points[i];
      const j = off + 1 + i * 3, k = off + 1 + ((i + 1) % sides) * 3;
      const edge = (dist, yy, light) => {
        const px = x + dx * dist, pz = z + dz * dist;
        g.v(V(px, yy, pz), V(), tone(col, light / .149), (px + yy * .74) * .23, (pz - yy * .37) * .23);
      };
      edge(rim, y + lid, .96 + r() * .22);
      edge(1, y + lid * (.28 + r() * .47), .60 + r() * .25);
      edge(.92, heel, .25);
      g.tri(mid, k, j);
      for (let n = 0; n < 2; n++) {
        g.tri(j + n, k + n, j + n + 1);
        g.tri(j + n + 1, k + n, k + n + 1);
      }
    }
  }
  // x, z, length, cross-shore radius, bearing, relief
  const shelves = [
    [43, -152, 18, 2.9, -1.31, 1.8], [5, -141, 16, 5, -.33, 1.4],
    [-12, -135, 19, 4.5, -.92, .97], [22, -127, 15, 3.3, .56, 1.3],
    [-25, -117, 11, 2.9, -.62, 1.2], [-44, -110, 23, 2.7, -.14, 1.3],
    [-53, -115, 8, 2.2, -1.4, 1.1], [9, -121, 22, 3, .13, .84],
    [21, -108, 28, 4.6, 1.64, 1.5], [17, -92, 11, 3.7, 1.19, .96],
    [13, -78, 15, 1.8, 1.6, .92], [15, -64, 12, 2, -.24, 1.3],
    [17, -52, 22, 3.6, 1.38, 1.5], [52, -51, 14, 2.6, -1.01, 1.35],
    [21, -34, 16, 4, 1.48, 1.52], [15, -18, 19, 3, 1.41, 1.22]
  ];
  for (const [x, z, len, span, yaw, relief] of shelves) {
    const c = Math.cos(yaw), d = Math.sin(yaw);
    for (let i = 0; i < len * (w.q.flat ? .5 : w.q.msaa ? 1.65 : 1); i++) {
      const u = (r() - .5) * len, v = (r() * 2 - 1) * span;
      const size = i < len * .27 ? .68 + .48 * r() : .15 + r() * .54;
      slab(x + c * u - d * v, z + d * u + c * v, size * 2.36, size * (1 + r() * .54),
        size * relief, yaw + r() * .85 - .425);
    }
  }
  const geometry = g.build();
  geometry.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map: w.t.rock, vertexColors: true, roughness: .92,
    normalMap: w.q.flat ? null : w.t.rockN, normalScale: new THREE.Vector2(.72, .72) });
  m.onBeforeCompile = shader => {
    shader.vertexShader = 'varying float reefY;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n reefY = position.y;');
    shader.fragmentShader = 'varying float reefY;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float tide = reefY + .68 * (diffuseColor.g - .15);
        float spray = 1. - smoothstep(.27, 1.46, tide);
        diffuseColor.rgb *= mix(vec3(1.), vec3(.36, .42, .43), spray);
        diffuseColor.rgb *= .75 + .25 * smoothstep(.18, .53, tide);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor -= .58 * spray;');
  };
  mount('Fractured granite shelves', geometry, m);
}

// White water kicks up as the rollers reach exposed ledges. Billboards
// follow short ballistic arcs and break up into windblown spindrift.
function breakers(w, mount) {
  const r = Flora.rng(7664), surf = w.seaMat.uniforms;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const start = [], drift = [];
  for (const [x, z, az, height] of [
    [46, -163, .4, 2.9], [8, -149, .2, 1.5], [-19, -137, -.5, 2.2],
    [-54, -120, .3, 2.8], [28, -130, .84, 1.8], [27, -110, 1.54, 1.6],
    [23, -91, 1.22, 1.8], [16, -79, 1.52, 1.3], [25, -65, 1.18, 2.2],
    [58, -54, 1.24, 2.5], [30, -28, 1.5, 1.7], [21, -18, 1.2, 1.1]
  ]) {
    const dx = Math.sin(az), dz = -Math.cos(az), phase = (x * .11 + z * .055) / tau + r() * .18;
    for (let i = 0; i < (w.q.msaa ? 40 : 23); i++) {
      const u = r() * 2 - 1, speed = .4 + r() * .9;
      start.push(x + dz * u * 2, z - dx * u * 2, phase - r() * .042 - Math.abs(u) * .034, r());
      drift.push(dx * speed + dz * u, dz * speed - dx * u, height * (.2 + .8 * r()) * (1 - .58 * u * u), .13 + r() * .61);
    }
  }
  g.setAttribute('start', new THREE.InstancedBufferAttribute(new Float32Array(start), 4));
  g.setAttribute('drift', new THREE.InstancedBufferAttribute(new Float32Array(drift), 4));
  g.instanceCount = start.length / 4;
  g.boundingSphere = new THREE.Sphere(V(2, 0, -90), 102);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: w.uni.time, wind: w.uni.wind, sunDir: w.uni.sunDir, sunCol: w.uni.sunCol,
      foamT: surf.foamT, sky: surf.sky, fogC: surf.fogC, fogD: surf.fogD },
    vertexShader: `
      attribute vec4 start, drift;
      uniform float time;
      uniform vec2 wind;
      varying vec4 puff;
      void main() {
        float t = time / 6.8 + start.z, peak = drift.z * (.68 + .31 * sin(floor(t) * 2.48 + start.z * 3.));
        float age = min(1., fract(t) * 6.8 / (.64 + .7 * sqrt(peak)));
        vec2 p = start.xy + age * drift.xy + wind * age * age * .64;
        vec4 view = viewMatrix * vec4(p.x, 4. * peak * age * (1. - age) - .08, p.y, 1.);
        float size = drift.w * (1. + age * .95);
        view.xy += position.xy * size;
        puff = vec4(position.xy, start.w + age * .13, smoothstep(.0, .18, age) * (1. - smoothstep(.24, 1., age)));
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 sunDir, sunCol, fogC;
      uniform float fogD;
      uniform sampler2D foamT, sky;
      varying vec4 puff;
      void main() {
        vec3 f = texture2D(foamT, puff.xy * .25 + puff.z).rgb;
        float mist = 1. - smoothstep(.04, 1., dot(puff.xy, puff.xy));
        float a = mist * puff.w * (.06 + .22 * f.x + .42 * f.y * f.y + .17 * f.z);
        vec3 foam = textureLod(sky, vec2(.5, 1.), 7.).rgb * .72 + sunCol * (.05 + max(0., sunDir.y) * .31);
        float d = fogD / gl_FragCoord.w;
        gl_FragColor = vec4(mix(fogC, foam, exp(-d*d)), a);
      }`
  });
  mount('Reef spray', g, m).renderOrder = 1;
}

// Tussocks of bent wild rye, with low clumps of fleshy coastal rosettes.
// The UV components here are flower tint strength and free stem
// length, so the same gusts bend the seed heads but leave the roots still.
function bluff(w, mount) {
  const s = w.site, r = Flora.rng(702), g = new Flora.Geo(), up = V(0, 1, 0);
  const straw = [0xb19456, 0xd7be81, 0xb7b067, 0x828739].map(rgb);
  const succulent = [0x557543, 0x748b50, 0x799259, 0x677745, 0xa66a46].map(rgb);
  const flowers = [0xf7d1d8, 0xf36bb6, 0xf0a926].map(rgb);
  function tuft(x, z, y, h, mat, flower) {
    const palette = mat ? succulent : straw, leaf = palette[Math.floor(r() * palette.length)];
    const count = w.q.msaa ? 14 : 9;
    const base = tone(leaf, .28), tip = tone(leaf, 1.26);
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + x, u = Math.cos(a), v = Math.sin(a);
      const l = h * (.66 + r() * .44), k = i / count;
      const width = mat ? .026 : .012, spread = (.12 + k) * l, rise = l * (1 - k * .57);
      const mid = tone(leaf, .62 + .42 * r()), normal = V(u, .64, v).normalize();
      const point = (t, side, color) => g.v(V(
        x + u * spread * (.1 + .9 * t * t) + side * width * v - (mat ? 0 : .38 * l * t * t),
        y + t * rise + .11 * l * Math.sin(Math.PI * t) - (t ? 0 : .058),
        z + v * spread * (.1 + .9 * t * t) - side * width * u), normal, color, 0, t * t * rise);
      const b = point(0, -1, base);
      point(0, 1, base); point(.58, -1, mid); point(.58, 1, mid); point(1, 0, tip);
      g.tri(b, b + 1, b + 2); g.tri(b + 2, b + 1, b + 3); g.tri(b + 2, b + 3, b + 4);
    }
    if (flower) {
      const head = y + h * .93;
      const b = g.v(V(x, head, z), up, rgb(0xffc63c), 1, h);
      for (let i = 0; i < 8; i++) {
        const a = i * tau / 8, width = i % 2 ? .048 : .029;
        g.v(V(x + Math.cos(a) * width, head + width * .56, z + Math.sin(a) * width), up, flower, 1, h);
        g.tri(b, b + 1 + (i + 1) % 8, b + 1 + i);
      }
    }
  }
  const sites = [
    // Facing edges of both tee decks
    [9.6, -7, 1.5, 6], [8.3, -15.4, 1.4, 4.3], [-6.8, -15, 1.3, 5], [-7.6, -22, 1.8, 4.8],
    // Descending bank and cliff walk
    [8.5, -23, 1.6, 4.4], [12, -32, 1.5, 5], [10.4, -47, 1.8, 7], [9.7, -54, 1.7, 5],
    [-6.6, -34, 4, 6], [-11, -48, 6, 7], [-3.5, -58, 3.3, 6.5], [-10, -67, 6, 4],
    // Around the edge behind the putting surface
    [13.2, -104.6, 1.3, 4], [10, -112.6, 2.3, 2], [3.8, -116.3, 2, 1.3],
    [-14.8, -114.5, 2.7, 2.1], [-19.6, -109.4, 3.2, 2.1], [-26.4, -105.7, 3.1, 1.6]
  ];
  for (const [cx, cz, rx, rz] of sites) {
    for (let i = 0; i < (w.q.msaa ? 15 : 8); i++) {
      const x = cx + rx * (2 * r() - 1), z = cz + rz * (2 * r() - 1), mat = r() < .56;
      const flower = flowers[Math.floor(r() * flowers.length)];
      for (let j = 0; j < 5; j++) {
        const a = x + r() - .5, b = z + r() - .5;
        if (s.type(a, b) !== 'heavy' || s.ground(a, b).ny < .81) continue;
        // Allow for the longest blades bending across the path in a gust.
        if (['path','tee'].some(type => s.type(a - .72, b) === type || s.type(a + .72, b) === type ||
          s.type(a, b - .72) === type || s.type(a, b + .72) === type)) continue;
        tuft(a, b, s.height(a, b), (mat ? .18 : .44) * (.55 + .65 * r()), mat, mat && r() < .65 && flower);
      }
    }
  }
  // Fine overhang of fescue on the lobes of the front and back bunkers.
  // Sample only the turf side of each cut. Leave the raked face clear.
  const roots = rgb(0x474a22), tip = rgb(0x9b9c4c), bleached = rgb(0xc2ae6b);
  const sand = (x, z) => s.type(x, z) === 'sand';
  for (const [cx, cz, rx, rz] of [
    [-1, -78, 6, 4.8], [8, -83, 4, 10], [-13, -91, 7, 8], [-6, -114, 5, 4], [7, -108, 5, 5]
  ]) {
    for (let i = 0; i < rx * rz * (w.q.msaa ? 15 : 6); i++) {
      const x = cx + rx * (2 * r() - 1), z = cz + rz * (2 * r() - 1);
      if (s.type(x, z) !== 'rough') continue;
      const u = +sand(x + .22, z) - sand(x - .22, z), v = +sand(x, z + .22) - sand(x, z - .22);
      if (!u && !v) continue;
      const end = r() < .18 ? bleached : tip;
      for (let j = 0; j < 11; j++) {
        const a = x + (r() - .5) * .19, b = z + (r() - .5) * .19;
        if (s.type(a, b) !== 'rough') continue;
        const h = .034 + .056 * r(), y = s.height(a, b), d = .007;
        const k = g.v(V(a - d * v, y - .032, b + d * u), up, roots);
        g.v(V(a + d * v, y - .032, b - d * u), up, roots);
        g.v(V(a + h * (u + r() - .5), y + h, b + h * (v + r() - .5)), up, end, 0, h);
        g.tri(k, k + 1, k + 2);
      }
    }
  }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .92 });
  const bloom = { value: 0 };
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { time: w.uni.time, wind: w.uni.wind, ball: w.uni.ball, bloom });
    shader.vertexShader = 'uniform vec2 wind; uniform vec3 ball; uniform float time, bloom;\n' + shader.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        vColor.rgb = mix(vColor.rgb, vec3(.145, .165, .061), uv.x * (1. - bloom));`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float gust = sin(time * 3.1 + dot(position.xz, vec2(.97, .49))) + .32 * sin(time * 7.2 - position.z * 2.2);
        transformed.xz += wind * (.086 + .068 * gust) * uv.y;
        float bend = (1. - smoothstep(.06, .22, distance(ball.xz, transformed.xz))) *
                     (1. - smoothstep(.45, .72, abs(ball.y - position.y)));
        transformed.y -= uv.y * bend;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  mount('Bluff wild rye and ice flowers', g.build(), m);
  return () => {
    const season = w.season.key;
    bloom.value = season === 'spring' ? 1 : season === 'summer' ? .86 : 0;
    m.color.setHex(season === 'winter' ? 0xd2caba : season === 'fall' ? 0xffd399 : 0xffffff);
  };
}

// One small sloop gives a distant scale reference where the Pacific meets
// the sky behind the green. The entire course of the boat is offshore.
function sail(w, mount) {
  const g = new Flora.Geo(), hull = rgb(0x18354a), cream = rgb(0xf4f2dc), stripe = rgb(0xae4831);
  const panel = (a, b, c, d, col) => {
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const i = g.v(a, n, col);
    g.v(b, n, col); g.v(c, n, col); g.v(d, n, col);
    g.tri(i, i + 1, i + 2); g.tri(i + 2, i + 3, i);
  };
  const edge = (t, dir, row) => {
    const bow = Math.pow(t, 3), height = -.62 + row * (1.56 + .42 * bow);
    return V(-5.6 + 11.2 * t + .8 * bow * row, height,
      dir * (1.01 - bow) * (1.32 + .54 * Math.sin(t * Math.PI)) * (.71 + .29 * row));
  };
  for (let i = 0; i < 10; i++) {
    const a = i / 10, b = (i + 1) / 10;
    for (const dir of [-1, 1]) {
      panel(edge(a, dir, 0), edge(b, dir, 0), edge(b, dir, .81), edge(a, dir, .81), hull);
      panel(edge(a, dir, .81), edge(b, dir, .81), edge(b, dir, 1), edge(a, dir, 1), cream);
    }
    panel(edge(a, 1, 1), edge(b, 1, 1), edge(b, -1, 1), edge(a, -1, 1), cream);
  }
  panel(edge(0, 1, 0), edge(0, -1, 0), edge(0, -1, 1), edge(0, 1, 1), hull);
  panel(V(-3, .9, 0), V(2, .9, 0), V(1.1, 1.73, 0), V(-2.6, 1.73, 0), cream);
  panel(V(.32, .9, 0), V(.47, .9, 0), V(.47, 15.1, 0), V(.32, 15.1, 0), hull);
  for (const main of [true, false]) {
    const point = (u, v) => {
      const x = main ? .26 - u * 5.26 * (1 - v * .98) : 5.92 - 5.16 * v - u * 5 * (1 - v);
      const y = main ? 2.21 + 12.62 * v : 1.58 + 11.9 * v + u * .63 * (1 - v);
      return V(x, y, (.92 * Math.sin(u * Math.PI) + u * (main ? 1.34 : -.75)) * (1 - v));
    };
    for (let i = 0; i < 7; i++) for (let j = 0; j < 12; j++) {
      const a = i / 7, b = (i + 1) / 7, c = j / 12, d = (j + 1) / 12;
      panel(point(a, c), point(b, c), point(b, d), point(a, d),
        main && j === 7 ? stripe : main && j === 8 ? hull : cream);
    }
  }
  const boat = mount('Sloop in Carmel Bay', g.build(), new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide, vertexColors: true, roughness: .84
  }));
  return (_, time) => {
    const a = .122 + time * .0035;
    boat.position.set(529 * Math.sin(a), .09 * Math.sin(time * 1.2), -634 + 270 * Math.cos(a));
    boat.rotation.set(.085 + .038 * Math.cos(time * .72), Math.atan2(270 * Math.sin(a), 529 * Math.cos(a)),
      .026 * Math.sin(time * .86), 'YXZ');
  };
}

window.PebbleSeven = function(w) {
  if (w.site.id !== 'pebble-7') return;
  const materials = [];
  function mount(name, geometry, material) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = !material.transparent && !w.q.flat;
    w.scene.add(mesh);
    materials.push(material);
    return mesh;
  }
  granite(w, mount);
  const update = sail(w, mount), season = w.q.flat ? () => {} : bluff(w, mount);
  if (!w.q.flat) breakers(w, mount);
  season();
  update(0, 0);
  return { update, season, dispose() { for (const m of materials) m.dispose(); } };
};
})();
