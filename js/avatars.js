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
function load(g, key) {
  if (loading.has(key)) return loading.get(key);
  const job = fetchPart(key).then(async () => {
    const data = cache.get(key), hair = !!data.geo.hair, map = tex(data.texture, !hair, false, Golf.texMax || Infinity);
    const materials = { eyes: g.mats.eyes, lashes: g.mats.lashes };
    if (hair) {
      const m = materials.hair = new THREE.MeshStandardMaterial({ map, roughness: .65, alphaTest: .41, side: THREE.DoubleSide, alphaToCoverage: !!Golf.msaa });
      // Reuse the source strand shading with any color, without dyeing the scalp.
      m.onBeforeCompile = s => {
        s.uniforms.hairMid = { value: data.mid / 255 };
        s.fragmentShader = 'uniform float hairMid;\n' + s.fragmentShader.replace('#include <map_fragment>', `
          vec4 strand = texture2D(map, vMapUv);
          float yarn = dot(strand.rgb, vec3(.33,.34,.33)) / max(hairMid,.02);
          diffuseColor *= vec4(vec3(clamp(.17 + .69 * yarn, .2, 1.9)), strand.a);
        `);
      };
    } else {
      materials.face = g.mats.skin;
      materials.eyes = g.mats.eyes.clone();
      materials.eyes.color.set('#c4b8ae');
      materials.eyes.roughness = .32;
      materials.eyes.clearcoat = .4;
      materials.brows = new THREE.MeshStandardMaterial({ map: tex(data.brow), transparent: true, depthWrite: false, roughness: .9, side: THREE.DoubleSide, opacity: .62 });
    }
    await Promise.all([map.ready, materials.brows?.map.ready]);
    const parts = {};
    for (const [name, d] of Object.entries(data.geo)) {
      const mesh = modelPart(name, d, materials[name], g.mesh.skin.skeleton);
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
Golf.avatars = { prefetch, prepare, apply, register, fit, colors };
})();
