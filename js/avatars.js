/* Golfer variations share the swing rig. Only selected meshes are fetched. */
(() => {
const { modelPart, tex } = Golf, cache = new Map(), loading = new Map();
const colors = { silver: '#fffaf3', black: '#241c1b', brown: '#4a3023', chestnut: '#75452c', blond: '#d5ae73', copper: '#b05732', gray: '#8c8783' };
function register(key, data) { cache.set(key, data); }
function keys(a) { return [a.face === 'matt' ? null : a.body + '-' + a.face, ['none', 'swept'].includes(a.hair) ? null : a.hair]; }
const fetchPart = key => Boot.load('js/data/avatars/' + key + '.js');
function prefetch(input) {
  return Promise.all(keys(Players.appearance(input)).filter(Boolean).map(fetchPart));
}
// Grow tapered wisps from the hairstyle itself. Each root inherits the
// scalp's weights and UVs, and the wardrobe can still fit the complete
// hairstyle under a hat. Keep the extra strands in a single draw.
function wisps(g) {
  const { position, normal } = g.attributes;
  let seed = 8897;
  const next = () => ((seed = Math.imul(1664525, seed) + 1013904223 | 0) >>> 0) / 4294967296;
  const N = position.count, count = Math.min(2300, Math.ceil(N / 2));
  const attrs = Object.values(g.attributes);
  const sizes = attrs.map(a => a.itemSize);
  const buffers = attrs.map(a => {
    const dst = new a.array.constructor((N + count * 5) * a.itemSize);
    dst.set(a.array);
    return new THREE.BufferAttribute(dst, a.itemSize, a.normalized);
  });
  const dest = buffers[attrs.indexOf(position)], fade = new Float32Array(N + count * 5);
  const ix = Array.from(g.index.array);
  const p = new THREE.Vector3(), n = p.clone(), grow = p.clone(), across = p.clone(), q = p.clone();
  for (let i = 0; i < count; i++) {
    const root = Math.floor(next() * N);
    p.fromBufferAttribute(position,root); n.fromBufferAttribute(normal,root).normalize();
    if (n.x*p.x + n.y*(p.y - 1.75) + n.z*(p.z - .05) < 0) n.negate();
    grow.set(next() - .5, -1, -.27 + next() * .22);
    grow.addScaledVector(n,-grow.dot(n)).normalize();
    across.crossVectors(grow,n).normalize();
    const length = .005 + next() * .011, height = .0007 + next() ** 2 * .0018;
    const width = .000095 + next() * .00018, tilt = next() - .5;
    const start = N + i * 5;
    for (let j = 0; j < 5; j++) {
      const idx = start+j, f = Math.floor(j/2) / 2;
      for (let a = 0; a < attrs.length; a++) {
        const s = sizes[a];
        for (let b = 0; b < s; b++) buffers[a].array[idx*s+b] = attrs[a].array[root*s+b];
      }
      q.copy(p).addScaledVector(n, f === 0 ? -.0006 : f === .5 ? height : .0012)
        .addScaledVector(grow, f * length)
        .addScaledVector(across, (j%2 ? 1 : -1)*width*(1-f) + tilt*f*f*.004);
      dest.setXYZ(idx, q.x,q.y,q.z);
      buffers[attrs.indexOf(normal)].setXYZ(idx, n.x,n.y,n.z);
      fade[idx] = .64 + .38 * f;
    }
    ix.push(start,start+1,start+2, start+1,start+3,start+2, start+2,start+3,start+4);
  }
  Object.keys(g.attributes).forEach((key,i) => g.setAttribute(key,buffers[i]));
  g.setAttribute('wisp', new THREE.BufferAttribute(fade,1));
  g.setIndex(ix);
}

function load(g, key) {
  if (loading.has(key)) return loading.get(key);
  const job = fetchPart(key).then(async () => {
    const data = cache.get(key), hair = !!data.geo.hair, map = tex(data.texture, !hair, false, Golf.texMax || Infinity);
    const materials = { eyes: g.mats.eyes, lashes: g.mats.lashes };
    if (hair) {
      const m = materials.hair = new THREE.MeshPhysicalMaterial({ map, roughness: .66, specularIntensity: .45, sheen: .24, sheenColor: new THREE.Color(.84,.72,.60), alphaTest: .35, side: THREE.DoubleSide, alphaToCoverage: !!Golf.msaa });
      // Reuse the source strand shading with any color, without dyeing the scalp.
      m.onBeforeCompile = s => {
        s.uniforms.hairMid = { value: data.mid / 255 };
        if (Golf.refine) {
          s.vertexShader = 'attribute float wisp; varying float fine;\n' + s.vertexShader
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nfine = wisp;');
          s.fragmentShader = 'varying float fine;\n' + s.fragmentShader.replace('#include <normal_fragment_begin>',
            THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', 'if (fine < .01) normal *= faceDirection;'));
        } else s.fragmentShader = 'const float fine = 0.;\n' + s.fragmentShader;
        s.fragmentShader = 'uniform float hairMid;\n' + s.fragmentShader.replace('#include <map_fragment>', `
          vec4 strand = texture2D(map, vMapUv);
          float yarn = dot(strand.rgb, vec3(.33,.34,.33)) / max(hairMid,.02);
          float fiber = sin(vMapUv.x * 2563. + 3. * sin(vMapUv.y * 81.));
          float detail = 1. - smoothstep(.0003,.002, fwidth(vMapUv.x));
          float tint = clamp(.12 + .76 * yarn + .09 * detail * fiber, .15, 1.84);
          diffuseColor *= vec4(vec3(mix(tint, .77 + .3 * tint, min(fine,1.))), strand.a);
        `);
      };
    } else {
      materials.face = g.mats.skin;
      materials.eyes = g.mats.eyes.clone();
      materials.eyes.color.set('#c4b8ae');
      materials.eyes.onBeforeCompile = g.mats.eyes.onBeforeCompile;
      materials.eyes.roughness = .21;
      materials.eyes.clearcoat = .78;
      materials.brows = new THREE.MeshStandardMaterial({ map: tex(data.brow), transparent: true, depthWrite: false, roughness: .9, side: THREE.DoubleSide, opacity: .62 });
    }
    await Promise.all([map.ready, materials.brows?.map.ready]);
    const parts = {};
    for (const [name, d] of Object.entries(data.geo)) {
      const mesh = modelPart(name, d, materials[name], g.mesh.skin.skeleton);
      if (name === 'hair' && Golf.refine) wisps(mesh.geometry);
      mesh.name = key + '-' + name;
      mesh.visible = false;
      mesh.avatar = true;
      g.group.add(mesh);
      parts[name] = mesh;
    }
    cache.set(key, { parts, map });
  }).catch(e => { loading.delete(key); throw e; });
  loading.set(key, job);
  return job;
}
function prepare(g, input) {
  const a = Players.appearance(input);
  return Promise.all(keys(a).filter(Boolean).map(k => load(g, k)));
}

// Fit the shirt, shorts, all outer layers and embroidered marks with the same
// continuous change in rest coordinates. Hands, feet and joint pivots stay fixed.
const bell = (x, width) => Math.exp(-((x / width) ** 2));
function fit(g) {
  const a = g.appearance || Players.appearance(), female = a.body === 'female';
  const [waist, chest, hip] = { regular: [0, 0, 0], lean: [-.15, -.09, -.08], athletic: [-.10, .08, -.025], broad: [.14, .105, .07] }[a.build];
  const key = a.body + a.build;
  for (const mesh of g.group.children) {
    if (!mesh.isSkinnedMesh || (mesh.avatar && mesh !== g.alt?.face) || !mesh.visible || [g.mesh.eyes, g.mesh.hair, g.mesh.teeth, g.mesh.lashes].includes(mesh)) continue;
    const isPolo = mesh === g.mesh.shirt, cuff = /wear-(pants|jog)-trim/.test(mesh.name);
    const p = mesh.geometry.attributes.position;
    if (p.fitKey === key) continue; // some zips share their jacket's position buffer
    p.fitKey = key;
    // Never upload a neutral body between outfits. Tailoring and decals
    // read the untouched coordinates, and each fit starts from that copy.
    const rest = (p.rest ??= p.clone()).array;
    if (!female && a.build === 'regular' && !isPolo && !cuff) {
      p.array.set(rest);
      p.needsUpdate = true;
      continue;
    }
    for (let j = 0; j < rest.length; j += 3) {
      let x = rest[j], y = rest[j+1], z = rest[j+2];
      const w = Math.abs(x), side = Math.sign(x);
      // Turn the tall inner lining down inside the waistband. Tuck the bottom
      // two centimetres of the polo so it cannot break through the belt.
      if (cuff && y > 1.11) y = 1.11 + .027 * Math.tanh((y - 1.11) / .028);
      if (isPolo && y < 1.16) {
        const inBand = 1 - THREE.MathUtils.smoothstep(y, 1.10, 1.153);
        x *= 1 - .08 * inBand;
        z -= (z - .02) * .14 * inBand;
      }
      // Bring the sleeve hem back above the elbow, drawing it in towards
      // the upper arm's own axis instead of narrowing the whole shoulder.
      if (isPolo && w > .21) {
        const t = Math.min(1, Math.max(0, ((w - .186)*.182 + (1.521-y)*.199 + (z-.011)*.016) / .073));
        const hem = THREE.MathUtils.smoothstep(t, .33, .85) * THREE.MathUtils.smoothstep(w, .21, .28);
        x -= side * hem * (.016 + .13 * (w - .186 - t*.182));
        y += hem * (.017 - .13 * (y - 1.521 + t*.199));
        z -= hem * .13 * (z - .011 - t*.016);
      }
      const trunk = (1 - THREE.MathUtils.smoothstep(w, .19, .34)) * (1 - THREE.MathUtils.smoothstep(y, 1.47, 1.635));
      const waistBand = bell(y - 1.18, .17), rib = bell(y - 1.44, .14), pelvis = bell(y - .966, .16);
      const delta = (waist - (female ? .17 : 0)) * waistBand + chest * rib + (hip + (female ? .065 : 0)) * pelvis;
      const shape = female ? .046 * rib * THREE.MathUtils.smoothstep(z, .02, .145) : 0;
      p.array[j] = x * (1 + trunk * (delta - (female ? .135 : 0) * bell(y - 1.51, .124)));
      p.array[j+1] = y;
      p.array[j+2] = z + trunk * ((z - .014) * delta + shape);
    }
    p.needsUpdate = true;
  }
}
function apply(g, input, deferFit = false) {
  const a = g.appearance = Players.appearance(input);
  const [head, style] = keys(a).map(k => cache.get(k));
  for (const m of g.group.children) if (m.avatar) m.visible = false;
  const M = g.mesh;
  for (const k of ['face', 'eyes', 'lashes', 'teeth']) M[k].visible = !head?.parts;
  g.alt = head?.parts;
  g.mats.skin.map = g.alt ? head.map : g.textures.skin;
  g.mats.skin.normalScale.setScalar(g.alt ? .36 : .9);
  g.mats.hair.color.set(a.color === 'silver' ? '#ffffff' : colors[a.color]);
  M.hair.visible = !style?.parts && a.hair !== 'none';
  g.style = style?.parts?.hair;
  if (g.style) {
    g.style.visible = true;
    g.style.material.color.set(colors[a.color]);
  }
  if (g.alt) {
    for (const m of Object.values(g.alt)) m.visible = true;
    g.alt.brows.material.color.set(a.color === 'silver' ? '#987e69' : colors[a.color]);
  }
  g.expressionMeshes = [...Object.values(M), ...Object.values(g.alt || {})];
  if (!deferFit) fit(g);
}
// A fixed head-and-shoulders camera. Use the meshes at rest with independent
// materials so looking at a profile never changes the golfer on the range.
function portraitStudio(g, renderer) {
  const size = 144, scene = new THREE.Scene(), subject = new THREE.Group();
  const camera = new THREE.OrthographicCamera(-.18, .18, .18, -.18, .1, 2);
  camera.position.set(.10, 1.735, 1); camera.lookAt(0, 1.723, .06);
  const light = new THREE.DirectionalLight(0xfff2df, 2.25);
  light.position.set(-1, 1.6, 2);
  scene.add(subject, light, new THREE.HemisphereLight(0xfffaf5, 0xeaddd0, 1.75));
  scene.background = new THREE.Color('#b6d2c4');
  const target = new THREE.WebGLRenderTarget(size, size, { colorSpace: THREE.SRGBColorSpace });
  const parts = new Map(), M = g.mesh, t = g.textures;
  function add(source, map, color = '#ffffff', hair = false) {
    if (!parts.has(source)) {
      const mat = source.material;
      const material = new THREE.MeshLambertMaterial({
        map, side: mat.side ?? THREE.DoubleSide, alphaTest: mat.alphaTest || 0,
        transparent: !!mat.transparent, opacity: mat.opacity ?? 1, depthWrite: mat.depthWrite ?? true
      });
      if (hair && source.avatar) material.onBeforeCompile = mat.onBeforeCompile;
      // The live wardrobe can tuck the hair under a hat or hide the neck.
      // Retain the original positions and indices for this view.
      const src = source.geometry, geo = new THREE.BufferGeometry();
      const pos = source.own?.p || src.attributes.position.rest || src.attributes.position;
      for (const key of ['normal', 'uv', 'wisp']) if (src.attributes[key]) geo.setAttribute(key, src.attributes[key]);
      geo.setAttribute('position', hair ? new THREE.BufferAttribute((src.loose || pos.array).slice(), 3) : pos);
      geo.setIndex(source.own?.i || source.whole || (source === M.shirt && g.own?.index) || src.index);
      geo.morphAttributes = src.morphAttributes;
      geo.morphTargetsRelative = src.morphTargetsRelative;
      const mesh = new THREE.Mesh(geo, material);
      const smile = source.morphNames.indexOf('smile');
      if (smile >= 0) mesh.morphTargetInfluences[smile] = .85;
      parts.set(source, mesh);
    }
    const mesh = parts.get(source);
    mesh.material.color.set(color);
    subject.add(mesh);
    return mesh;
  }
  return (a, outfit) => {
    const [head, style] = keys(a).map(k => cache.get(k));
    subject.clear();
    if (head) {
      const { face, eyes, lashes, brows } = head.parts;
      add(face, head.map); add(eyes, t.eyes, '#c4b8ae'); add(lashes, t.lashes);
      add(brows, brows.material.map, a.color === 'silver' ? '#987e69' : colors[a.color]);
    } else {
      add(M.face, t.faceS); add(M.eyes, t.eyes); add(M.lashes, t.lashes);
      add(M.skin, t.skin); add(M.teeth, t.teeth);
    }
    const hair = a.hair !== 'none' && add(style?.parts.hair || M.hair, style?.map || t.hair, colors[a.color], true);
    const hat = window.Wardrobe?.portraitHat(g, outfit, hair);
    if (hat) subject.add(hat);
    add(M.shirt, t.shirt, Players.top(outfit));
    const image = new ImageData(size, size), prior = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, size, size, new Uint8Array(image.data.buffer));
    } finally { renderer.setRenderTarget(prior); }
    return image;
  };
}
Golf.avatars = { prefetch, prepare, apply, register, fit, colors, portraitStudio };
})();
