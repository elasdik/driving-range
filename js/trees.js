/* Trees. Every shape was grown and rendered in Blender (tools/trees). Close by it is a real model: limbs, and leaf clusters as cards that carry the
   rendered twigs. Further off it is one upright picture, taken from eight sides of the same model, so the two change over without a jump.
   A pack per region: js/data/trees-<region>.js holds the pictures, -near.js the models and leaf clusters, -bare.js what fall and winter need; small tiers get
   pictures only, and -palm.js for the palms they stand next to on the range. */
(() => {
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), hyp = Math.hypot, frac = v => v - Math.floor(v), hash = (x, z, k) => frac(Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453), S01 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const packs = {}, white = new THREE.DataTexture(new Uint8Array(4), 1, 1); white.needsUpdate = true;

/* ---- packs: grey pictures, put together on the graphics card into two textures: [shade, cover, order of falling, bare tree] and [normal x, normal y, hue, leaf or wood] */
const JOIN = 'varying vec2 uv0; uniform sampler2D a, b, c, d; void main(){ gl_FragColor = vec4(texture2D(a, uv0).r, texture2D(b, uv0).r, texture2D(c, uv0).r, texture2D(d, uv0).r); }';
const BARK = 'varying vec2 uv0; uniform sampler2D a, b; void main(){ gl_FragColor = vec4(texture2D(a, uv0).rgb, texture2D(b, uv0).r); }';
const file = f => window.Boot ? Boot.load(f) : loadScript(f);
const pics = async o => { const t = Object.fromEntries(Object.entries(o).map(([k, u]) => [k, Golf.tex(u, false)])); await Promise.all(Object.values(t).map(x => x.ready)); for (const x of Object.values(t)) { x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; } return t; };
const slot = () => ({ T0: { value: white }, T1: { value: white }, bark: { value: white }, extra: {} }), pack = r => packs[r] ??= { region: r, far: slot(), near: slot() };
function join(p, which, r) { // draws the pictures of p.far or p.near together; again when the bare ones come in
  const o = p[which], i = o.img, x = o.extra, { width: w, height: h } = i.alpha.image, k = Math.min(1, Math.max(Golf.texMax || Infinity, 2048) / Math.max(w, h));
  const run = (n, frag, t, W, H, tex) => { const rt = o['rt' + n] ??= new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4, wrapT: n === 2 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping }); World.pass(r, `trees-${p.region}-${which}-${n}`, rt, frag, Object.fromEntries(Object.entries(tex).map(([q, v]) => [q, { value: v || white }]))); for (const v of Object.values(tex)) v?.dispose(); o[t].value = rt.texture; }; // dispose() only frees the graphics memory; after a reset the picture goes up again
  const W = Math.round(w * k), H = Math.round(h * k); run(0, JOIN, 'T0', W, H, { a: i.shade, b: i.alpha, c: x.ord, d: x.bare }); if (o.rt1) return; run(1, JOIN, 'T1', W, H, { a: i.nx, b: i.ny, c: i.hue, d: i.mask });
  if (i.bark) run(2, BARK, 'bark', i.bark.image.width, i.bark.image.height, { a: i.bark, b: i.bnx });
}
/** the files a place needs, each once. near: the models too ('near', or 'palm' for just those), bare: the leafless trees too. Resolves whatever could be had */
function load(region, near, bare, r) {
  const p = pack(region), raw = () => window.TREE_PACK[region], part = (k, f) => p['_' + k] ??= f().catch(e => { p['_' + k] = null; console.warn('no trees: ' + region + ' ' + k, e); });
  const far = part('far', async () => { await file(`js/data/trees-${region}.js`); const d = raw().far; p.far.img = await pics(d.img); d.names.forEach((n, i) => Object.assign(d.shapes[n], { name: n, col: i * 4 % d.cols, row: i * 4 / d.cols | 0 })); join(p, 'far', r); Object.assign(p, { cols: d.cols, rows: d.rows, barks: d.barks, shapes: d.shapes }); d.img = null; });
  const close = near && part('near', async () => { await Promise.all([far, file(`js/data/trees-${region}-${near}.js`)]); const d = raw()[near]; p.near.img = await pics(d.img); for (const n in d.geo) { const S = p.shapes[n]; S.geo = build({ ...S, ...d.shapes?.[n] }, await inflate(d.geo[n])); await new Promise(ok => setTimeout(ok)); } // one at a time, so nothing stalls
    join(p, 'near', r); Object.assign(p.near, { cols: d.cols, rows: d.rows, barks: d.barks, part: near }); d.img = d.geo = null; });
  const off = bare && region !== 'coast' && part('bare', async () => { await Promise.all([far, close, file(`js/data/trees-${region}-bare.js`)]); const d = raw().bare; for (const k of ['far', 'near']) if (p[k].img && p[k].part !== 'palm') { p[k].extra = await pics(d[k]); join(p, k, r); } });
  return Promise.all([far, close, off]).then(() => p);
}
async function inflate(s) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return new Uint8Array(await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); }

/* ---- a model from its records (tools/trees/pack_trees.py, shape()); lengths are shares of the tree's height. Three index lists over the same corners:
   everything, then slimmer limbs with the first part of the cards. The shader has shrunk those away before a list drops them */
const CUT = [1, .47, .27], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = v => { const l = hyp(...v) || 1; return v.map(x => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function build(S, b) {
  let o = 0; const { n, b: nb, p: np } = S, u8 = k => b.subarray(o, o += k), u16 = (k, f) => { const l = u8(k), h = u8(k), v = new Float32Array(k); for (let i = 0; i < k; i++) v[i] = f((l[i] | h[i] << 8) / 65535); return v; }, i8 = k => Float32Array.from(u8(k), x => (x << 24 >> 24) / 127), wide = v => (v - .5) * 2.5, high = v => v * 2.5 - S.sink;
  const len = u8(nb), px = u16(np, wide), py = u16(np, high), pz = u16(np, wide), pr = Float32Array.from(u8(np), v => (v / 255) ** 2 * .05), cx = u16(n, wide), cy = u16(n, high), cz = u16(n, wide), dx = i8(n), dy = i8(n), dz = i8(n), ang = u8(n), size = u8(n), kind = u8(n), order = u8(n), ao = u8(n), bx = i8(n), by = i8(n), bz = i8(n);
  const A = { position: [], aDir: [], aNrm: [], normal: [], uv: [], aux: [] }, I = [[], [], []]; let count = 0; const vert = (p, d, a, q, u, x) => { A.position.push(...p); A.aDir.push(...d); A.aNrm.push(...a); A.normal.push(...q, 0); A.uv.push(...u); A.aux.push(...x); return count++; };
  let low = 1; for (let i = 0; i < n; i += 5) low = Math.min(low, cy[i] + .03); const dark = y => .9 - .5 * S01(0, .14, y - low); // limbs sit in the crown's shade
  const limb = (k0, m, sides, step, lists) => { let prev = null, L = 0, last = -1, a = [0, 0, 1]; const rep = Math.max(1, Math.round(pr[k0] * 126)), at = k => [px[k], py[k], pz[k]]; // a tube along the points; one turn of bark is about 1.1 m
    for (let j = 0; ; j = Math.min(m - 1, j + step)) { const k = k0 + j, p = at(k), q = at(Math.min(k0 + m - 1, k + 1)), e = at(Math.max(k0, k - 1)), t = unit([q[0] - e[0], q[1] - e[1], q[2] - e[2]]); if (last >= 0) { const z = at(last); L += hyp(p[0] - z[0], p[1] - z[1], p[2] - z[2]); } last = k; const x = unit(Math.abs(dot(a, t)) > .97 ? cross([1, 0, .2], t) : cross(a, t)); a = cross(t, x); const ring = [];
      for (let s = 0; s <= sides; s++) { const w = s / sides * 2 * Math.PI, u = Math.cos(w), v = Math.sin(w), c = x.map((h, i) => h * u + a[i] * v); ring.push(vert(p.map((h, i) => h + c[i] * pr[k]), [...t, 0], [0, 0, 0, 0], c, [s / sides * rep, L * 20], [dark(p[1]), 0, 0, S.bark / 4])); }
      if (prev) for (let s = 0; s < sides; s++) for (const g of lists) I[g].push(prev[s], prev[s + 1], ring[s], ring[s], prev[s + 1], ring[s + 1]); prev = ring; if (j === m - 1) break; } };
  let k = 0; for (let i = 0; i < nb; k += len[i++]) { const r = pr[k], m = len[i]; limb(k, m, r > .009 ? 10 : r > .0025 ? 6 : 4, 1, [0]); if (r > .0011) limb(k, m, r > .009 ? 7 : 3, 2, [1]); if (r > .0022) limb(k, m, r > .009 ? 5 : 3, 3, [2]); }
  for (let i = 0; i < n; i++) { const d = [dx[i], dy[i], dz[i]], x = unit(cross(d, Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), y = cross(x, d), w = ang[i] / 254 * 2 * Math.PI, a = x.map((v, j) => v * Math.cos(w) + y[j] * Math.sin(w)), v = [[0, 0], [1, 0], [1, 1], [0, 1]].map(u => vert([cx[i], cy[i], cz[i]], [...d, size[i] / 255], [...a, 1], [bx[i], by[i], bz[i]], u, [ao[i] / 255, i / n, order[i] / 255, S.tw[kind[i]] / 16]));
    for (let g = 0; g < 3; g++) if (i / n < CUT[g]) I[g].push(v[0], v[1], v[2], v[0], v[2], v[3]); }
  const N8 = a => new THREE.BufferAttribute(Int8Array.from(a, v => Math.round(Math.max(-1, Math.min(1, v)) * 127)), 4, true), F = (a, s) => new THREE.BufferAttribute(new Float32Array(a), s), at = { position: F(A.position, 3), aDir: N8(A.aDir), aNrm: N8(A.aNrm), normal: N8(A.normal), uv: F(A.uv, 2), aux: new THREE.BufferAttribute(Uint8Array.from(A.aux, v => Math.round(Math.max(0, Math.min(1, v)) * 255)), 4, true) };
  return I.map(ix => ({ at, index: new THREE.BufferAttribute(new Uint16Array(ix), 1) }));
}

/* ---- shaders. All text is constant and all numbers are uniforms or attributes, so three.js compiles each program once */
const DITHER = 'fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))))', LEV = 'max(clamp(leafK + iA.w * min(leafK, 1. - leafK) * .55, 0., 1.), iB.w)'; // lev: share of its leaves a tree still has. iA.w: ahead of or behind the others, iB.w: leaves it keeps
/* one spot of a tree, near or far. t0, t1: as packed above, soft: how gently leaves go (far away, where they blur together, the crown thins evenly) */
const LEAF = `float leaf, cover; vec3 treeColour(vec4 t0, vec4 t1, float lev, float soft, vec3 a, vec3 b, vec3 bark){ float keep = lev > .995 ? 1. : clamp((mix(-.08, 1.08, lev) - t0.b) / (2. * soft) + .5, 0., 1.), on = t0.g * t1.a * keep, wood = t0.g * (1. - t1.a), under = lev > .995 ? 0. : max(t0.a - on - wood, 0.), s = t0.r * t0.r * 1.6; cover = min(on + wood + under, 1.); float k = 1. / max(cover, .001); leaf = on * k; return mix(a, b, smoothstep(.15, .85, t1.b)) * s * leaf + bark * (wood * s + under * 1.7) * k; }`;
/* light through the leaves where the crown is open to the sun (open_: which way that is); the side away from it sits in the crown's own shade */
const LIGHT = `{ float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 3.), side = dot(open_, sunDir), thru = smoothstep(-.55, .65, side) * thin; totalEmissiveRadiance += diffuseColor.rgb * vec3(1.12, 1.04, .62) * sunCol * leaf * thru * (.06 + .60 * back); diffuseColor.rgb *= mix(.80, 1.06, smoothstep(-.6, .6, side)); }`;
const EDGE = `
  #ifdef ALPHA_TO_COVERAGE
    diffuseColor.a = clamp((al - .5) / max(fwidth(al) * 1.4, .55) + .5, 0., 1.); if (diffuseColor.a < .06) discard;
  #else
    if (al < .42) discard; diffuseColor.a = 1.;
  #endif`;
const NORMAL = { '#include <normal_fragment_begin>': 'vec3 normal = normalize((viewMatrix * vec4(nW, 0.)).xyz); vec3 nonPerturbedNormal = normal;', '#include <normal_fragment_maps>': '', '#include <emissivemap_fragment>': LIGHT, '#include <lights_fragment_end>': '#include <lights_fragment_end>\nreflectedLight.directSpecular *= .35; reflectedLight.indirectSpecular *= .25;' };
const swap = (s, k, o) => { for (const a in o) { if (!s[k].includes(a)) throw new Error('tree shader: ' + a); s[k] = s[k].replace(a, () => o[a]); } }, UNI = ['time', 'wind', 'sunDir', 'sunCol', 'leafK', 'tree3'];
const standard = (w, defines) => { const m = new THREE.MeshStandardMaterial({ roughness: .85, alphaToCoverage: w.q.msaa > 0, side: THREE.DoubleSide, envMapIntensity: 1.55 }); Object.assign(m.defines, defines); return m; };

/* The atlas, models and their shadows all sample the gust at the foot of the tree.
   Two fronts travel downwind. The shorter one varies a little from tree to tree.
   xy: lean per metre of height. z: how strongly the exposed tips flutter. */
const CANOPY = `
  uniform vec2 wind;
  vec3 crownWind(vec2 root, float yaw, float d, float leaves) {
    float speed = length(wind);
    if (speed == 0. || d >= 680.) return vec3(0.);
    vec2 along = wind / speed, across = vec2(-along.y, along.x);
    float x = dot(root, along), z = dot(root, across);
    float wave = sin(time * .93 - x * .14 + z * .035);
    float ripple = sin(time * 1.63 - x * .24 - z * .085 + yaw * .32);
    float push = .68 + .43 * wave + .25 * ripple;
    float strength = speed / (1. + .30 * speed) * mix(.46, 1., leaves) * (1. - smoothstep(220., 680., d));
    return vec3((along * push + across * (.18 * ripple - .09 * wave)) * .024, .64 + .50 * push) * strength;
  }`;

/** the pictures. iPos: foot and height, iCell: first cell, row, width as a share of the height, turn. iA, iB: leaf colours + late, hold. iC: bark colour + tone */
function farMaterial(w, p) {
  const m = standard(w, w.q.shadow >= 2048 ? { TURNING: 1 } : {}), U = m.userData.uni = { ...Object.fromEntries(UNI.map(k => [k, w.uni[k]])), noiseT: w.uni.noiseT, grid: { value: new THREE.Vector2(8, 6) }, T0: p.far.T0, T1: p.far.T1 }; // small tiers show the nearest side only
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    swap(s, 'vertexShader', { '#include <common>': `#include <common>\nattribute vec4 iPos, iCell, iA, iB, iC; uniform float time, leafK; uniform vec2 grid; attribute float iFade; varying vec4 vUv2, cA; varying vec3 wp, cB, cC, nT, vTurn; varying float fd, f3, lev;
        ${CANOPY}
        vec3 side(float k, vec2 u){ float m = step(3.5, k); return vec3((iCell.x + k - 4. * m + mix(.004, .996, m > .5 ? 1. - u.x : u.x)) / grid.x, 1. - (iCell.y + 1. - mix(.003, .997, u.y)) / grid.y, 1. - 2. * m); } // sides 4 to 7 are 0 to 3 seen from behind`,
      '#include <beginnormal_vertex>': 'vec3 toC = cameraPosition - iPos.xyz; toC.y = 0.; toC = normalize(toC); vec3 objectNormal = toC;',
      '#include <begin_vertex>': `vec3 transformed = iPos.xyz + vec3(toC.z, 0., -toC.x) * position.x * iPos.w * iCell.z + vec3(0., position.y * iPos.w, 0.);
        float a = mod((atan(toC.x, toC.z) - iCell.w) / .7853982, 8.), d = length(cameraPosition.xz - iPos.xz); fd = smoothstep(.10 * iPos.w + 1., .28 * iPos.w + 3.5, d); f3 = iFade; cA = vec4(iA.rgb, iC.w); cB = iB.rgb; cC = iC.rgb; lev = ${LEV};
        // The frame in tools/trees/species.py starts 2% below the root.
        transformed.xz += crownWind(iPos.xz, iCell.w, d, lev).xy * ((position.y - .02) * iPos.w);
        wp = transformed; nT = toC;
        #ifdef TURNING
          float k = min(floor(a), 7.); vec3 A = side(k, uv), B = side(mod(k + 1., 8.), uv); vUv2 = vec4(A.xy, B.xy); vTurn = vec3(A.z, B.z, smoothstep(.40, .60, a - k));
        #else
          vec3 A = side(mod(floor(a + .5), 8.), uv); vUv2 = A.xyxy; vTurn = vec3(A.zz, 0.);
        #endif` });
    swap(s, 'fragmentShader', { '#include <common>': `#include <common>\nuniform sampler2D T0, T1, noiseT; uniform vec3 sunDir, sunCol; varying vec4 vUv2, cA; varying vec3 wp, cB, cC, nT, vTurn; varying float fd, f3, lev; vec3 nW, open_; float thin; ${LEAF}`,
      '#include <map_fragment>': `float dth = ${DITHER}; if ((fd < .999 && fd < dth) || dth < f3) discard; vec4 g1 = dFdx(vUv2), g2 = dFdy(vUv2); vec2 q = vUv2.xy, gx = g1.xy, gy = g2.xy; float mir = vTurn.x;
        #ifdef TURNING
          if (fract(dth * 7.13 + .31) < vTurn.z) { q = vUv2.zw; mir = vTurn.y; gx = g1.zw; gy = g2.zw; }
        #endif
        #ifdef TURNING
          vec4 t0 = textureGrad(T0, q, gx * .56, gy * .56); if (max(t0.g, t0.a) < .08) discard; vec4 t1 = textureGrad(T1, q, gx * .56, gy * .56);
        #else
          vec4 t0 = texture2D(T0, q, -.8); if (max(t0.g, t0.a) < .2) discard; vec4 t1 = texture2D(T1, q, -.8);
        #endif
        float px = max(length(gx), length(gy)) * float(textureSize(T0, 0).x); diffuseColor.rgb = treeColour(t0, t1, lev, mix(.06, .5, smoothstep(.8, 4., px)), cA.rgb, cB, cC) * cA.w; float al = cover;
        // On phones the atlas also covers nearby trees. Filter two scales of
        // leaf detail in atlas space so edges stay stable as the camera pans.
        ${w.q.flat ? '' : `
        vec2 uvLeaf = q * vec2(textureSize(T0, 0)) / 256.;
        vec2 tuft = texture2D(noiseT, uvLeaf * 1.7).rg - .5;
        vec2 tip = texture2D(noiseT, uvLeaf * 4.6).gb - .5;
        float detail = leaf * (1. - smoothstep(.64, 2.5, px));
        al += (tuft.x * .49 + tip.y * .47 - .07) * detail;
        diffuseColor.rgb *= 1. + (tuft.y * .66 + tip.x * .79) * detail;
        diffuseColor.rgb += vec3(.015, .012, .008) * (1. - leaf);
        `}
        vec2 n2 = (t1.rg * 2. - 1.) * vec2(mir, 1.); vec3 tc = normalize(nT); nW = normalize(vec3(tc.z, 0., -tc.x) * n2.x + vec3(0., n2.y, 0.) + tc * sqrt(max(1. - dot(n2, n2), .04))); open_ = nW; thin = t0.r;`,
      '#include <alphatest_fragment>': EDGE, ...NORMAL }); };
  return m;
}
/* the models. iPos: foot + turn, iScl: height, width, tone, how far it has come in, the rest as above. aDir: along the twig or limb + card size, aNrm: the card's face + 1 for cards, aux: sky seen, rank, order of falling, cell */
const NEARV = `attribute vec4 iPos, iScl, iA, iB, iC, aDir, aNrm, aux; uniform float time, leafK; uniform vec2 cells; uniform vec3 lod; uniform vec4 tree3; varying vec3 vN, vT, vX, wp, cB, cC; varying vec4 vUv2, vAux, cA; varying vec2 fade; varying float lev;
  ${CANOPY}
  vec3 turn(vec3 v, float s, float c){ return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }
  /** the corner in the world. A card turns part of the way towards whoever looks at it, so a crown never shows its cards edge on */
  vec3 treeVertex(vec3 eye){
    float s = sin(iPos.w), c = cos(iPos.w), d = length(tree3.xy - iPos.xz), K = mix(1., lod.z, smoothstep(lod.x, lod.y, d)), y = max(position.y, 0.); vec3 k = iScl.yxy, w; vN = normalize(turn(normal / k, s, c)); vT = normalize(turn(aDir.xyz * k, s, c)); vAux = aux; fade = vec2(iScl.w, 1.); lev = ${LEV}; cA = vec4(iA.rgb, iScl.z); cB = iB.rgb; cC = iC.rgb;
    // Keep the root flare, taper the bole and meet the crown at the original branch bases.
    if (aNrm.w < .5) k.xz *= .71 + .29 * smoothstep(.11, .33, y) + .24 * (1. - smoothstep(.0, .045, y));
    w = turn(position * k, s, c);
    vec3 sway = crownWind(iPos.xz, iPos.w, d, lev);
    // Start with the same lean as the atlas. Up close the lower trunk stays stiff
    // and the outer boughs flex and dip, carrying their leaf clusters with them.
    float detail = (1. - smoothstep(24., 90., d)) * iScl.w;
    float flex = mix(1., y, detail);
    if (detail * sway.z > 0.) {
      float reach = smoothstep(.002, .08, dot(position.xz, position.xz));
      float branch = sin(dot(position, vec3(11., -3., 13.)) + iPos.w + time * 2.63);
      flex *= 1. + .31 * branch * reach * detail;
      w.y -= dot(sway.xy, w.xz) * y * detail;
    }
    w.xz += sway.xy * (flex * y * iScl.x);
    w += iPos.xyz;
    if (aNrm.w > .5) { vec3 v = eye - w; float far = length(v), ph = aux.y * 40. + iPos.x + dot(position.xz, vec2(127., 47.)), size = aDir.w * .12 * iScl.x * smoothstep(K * 1.07, K * 1.07 - .07, aux.y) * pow(K, -.40); v /= far; float along = dot(v, vT); vT = normalize(vT - v * along * .6 * smoothstep(.5, 1., abs(along))); v = normalize(v - vT * dot(v, vT)); vec3 n = turn(aNrm.xyz, s, c); n = normalize(n - vT * dot(n, vT)); n = normalize(n * (dot(n, v) < 0. ? -1. : 1.) + v * .75); vX = cross(vT, n); vec2 e = uv - vec2(.5, 0.);
      // Only the free ends flutter. Exposed leaves catch more wind and turn in the light.
      float flutter = sway.z * detail * lev * (.35 + .65 * aux.x);
      if (flutter > 0.) {
        float flick = sin(time * 4.7 + ph) + .36 * sin(time * 10.9 + ph * 3.);
        float twist = sin(time * 6.1 + ph * 1.3);
        vec3 tip = (vX * (.053 * flick) + n * (.038 * twist)) * (uv.y * flutter);
        w += tip * size;
        vN += tip;
      }
      w += (vX * (e.x * 1.1) + vT * (uv.y * 1.1 - .05) - n * (e.x * e.x * .5)) * size; cC *= 1. + iC.w * vec3(.2, 0., -.28); float cell = floor(aux.w * 16. + .5); vUv2 = vec4((vec2(mod(cell, cells.x), cells.y - 1. - floor(cell / cells.x)) + mix(vec2(.004), vec2(.996), uv)) / cells, 1., 0.); fade.y = smoothstep(1.2, 3.2, far); }
    else { fade.y = smoothstep(.3, 1., length(eye - w)); vX = normalize(cross(vT, vN)); vUv2 = vec4(uv.x, uv.y * iScl.x / 22., 0., floor(aux.w * 4. + .5)); }
    return w; }`;
const NEARF = `uniform sampler2D N0, N1, barkT; uniform float barks; varying vec4 vUv2, vAux, cA; varying vec3 vN, vT, vX, wp, cB, cC; varying vec2 fade; varying float lev; ${LEAF}`, NEARVS = { '#include <common>': '#include <common>\n' + NEARV, '#include <begin_vertex>': 'vec3 transformed = wp = treeVertex(cameraPosition);' };
function nearMaterials(w, p) { // the one you see, and the one that throws the shadow
  const a = standard(w), d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), U = a.userData.uni = { ...Object.fromEntries(UNI.map(k => [k, w.uni[k]])), N0: p.near.T0, N1: p.near.T1, barkT: p.near.bark, cells: { value: new THREE.Vector2(4, 3) }, barks: { value: 4 }, lod: { value: V3(...reach(w).lod) } };
  a.onBeforeCompile = s => { Object.assign(s.uniforms, U); swap(s, 'vertexShader', { ...NEARVS, '#include <beginnormal_vertex>': 'vec3 objectNormal = turn(normal, sin(iPos.w), cos(iPos.w));' });
    swap(s, 'fragmentShader', { '#include <common>': '#include <common>\nuniform vec3 sunDir, sunCol; vec3 nW, open_; float thin;\n' + NEARF, '#include <map_fragment>': `float dth = ${DITHER}, al = 1.; if (dth >= fade.x || dth >= fade.y) discard; vec3 N = open_ = normalize(vN), T = normalize(vT), X = normalize(vX); vec2 gx = dFdx(vUv2.xy), gy = dFdy(vUv2.xy);
        if (vUv2.z > .5) { vec4 t0 = textureGrad(N0, vUv2.xy, gx * .65, gy * .65), t1 = textureGrad(N1, vUv2.xy, gx * .65, gy * .65); t0.b = mix(t0.b, vAux.z, .6); float px = max(length(gx), length(gy)) * float(textureSize(N0, 0).x); diffuseColor.rgb = treeColour(t0, t1, lev, mix(.05, .5, smoothstep(.8, 3.5, px)), cA.rgb, cB, cC) * cA.w * (.42 + .72 * vAux.x); al = cover; vec2 n2 = t1.rg * 2. - 1.; nW = normalize(N * .9 + (X * n2.x + T * n2.y + cross(X, T) * sqrt(max(1. - dot(n2, n2), .04))) * .8); thin = vAux.x * t0.r; }
        else { float edge = .031 / barks; gx.x = clamp(gx.x * .94 / barks, -edge, edge); gy.x = clamp(gy.x * .94 / barks, -edge, edge); /* never so blurred that the bark next door shows */ vec4 t = textureGrad(barkT, vec2((vUv2.w + (8. + fract(vUv2.x) * 240.) / 256.) / barks, vUv2.y), gx * .56, gy * .56); diffuseColor.rgb = pow(t.rgb, vec3(1.92)) / .22 * cC * (.32 + 1.36 * vAux.x) + vec3(.018, .013, .009); nW = normalize(N + X * (t.a * 2. - 1.) * 1.2); leaf = 0.; thin = 0.; }`,
      '#include <alphatest_fragment>': EDGE, ...NORMAL }); };
  d.onBeforeCompile = s => { Object.assign(s.uniforms, U, { lod: { value: V3(0, .001, [1, .44, .25][reach(w).shade]) } }); swap(s, 'vertexShader', NEARVS); swap(s, 'fragmentShader', { '#include <common>': '#include <common>\n' + NEARF, '#include <map_fragment>': 'if (vUv2.z > .5) { vec4 t0 = texture2D(N0, vUv2.xy, -1.); t0.b = mix(t0.b, vAux.z, .6); treeColour(t0, texture2D(N1, vUv2.xy), lev, .05, cB, cB, cB); if (cover < .45) discard; }' }); };
  return [a, d];
}

/* ---- the trees of one place. By shadow map size: how far the models reach and how many, where their cards thin out (from, to, share left), how far off they still throw real shadows, and which of the three lists does that */
const NEAR = { 4096: { r: 214, n: 520, lod: [11, 103, .29], cast: 78, shade: 1 }, 2048: { r: 99, n: 150, lod: [-10, 52, .27], cast: 44, shade: 2 } };
const reach = w => w.q.ultra && w.q.msaa ? { r: 310, n: 760, lod: [13, 128, .32], cast: 105, shade: 1 } : NEAR[w.q.shadow] || (w.course ? null : { r: 60, n: 20, lod: [30, 60, .6], cast: 45, shade: 1, part: 'palm' });
class Grove {
  constructor(w, region) {
    this.w = w; this.region = region; this.lists = []; this.p = pack(region); const u = w.uni.tree3 ??= { value: new THREE.Vector4() }; u.value.set(0, 0, -2, -1); this.near = reach(w); this.group = new THREE.Group(); w.scene.add(this.group); this.farM = farMaterial(w, this.p); if (this.near) this.nearM = nearMaterials(w, this.p); this.stub(); this.ready = this.fetch();
  }
  async fetch() { await this.load(this.w.season.key); if (!this.w.dead) { this.loaded = true; this.grow(); } }
  /** the files a season needs */
  load(season) { return load(this.region, this.near && (this.near.part || 'near'), /fall|winter/.test(season), this.w.r); }
  /** empty stand-ins with the real materials, so the shaders compile while the pictures are on their way */
  stub() { this.stubs = [this.sprite([])]; if (this.nearM) { const at = Object.fromEntries([['position', 3], ['aDir', 4], ['aNrm', 4], ['normal', 4], ['uv', 2], ['aux', 4]].map(([k, n]) => [k, new THREE.BufferAttribute(new Float32Array(n * 3), n)])); this.stubs.push(this.model({ at, index: new THREE.BufferAttribute(new Uint16Array(3), 1) }, 1, true)); } this.group.add(...this.stubs); }
  /** list: {kind, x, z, h height, w crown width if known, t brightness, y foot and yaw if they are set}; shade: they throw a painted shadow and turn into models near by */
  add(list, shade = true) { this.lists.push({ list, shade }); if (this.loaded) this.grow(); }
  grow() {
    const p = this.p, L = this.w.season; if (!p.shapes) return; this.stubs?.forEach(m => { m.removeFromParent(); m.geometry.dispose(); }); this.stubs = null; this.farM.userData.uni.grid.value.set(p.cols, p.rows); if (this.nearM && p.near.cols) { const u = this.nearM[0].userData.uni; u.cells.value.set(p.near.cols, p.near.rows); u.barks.value = p.near.barks; }
    this.sprites?.forEach(m => { m.removeFromParent(); m.geometry.dispose(); }); this.sprites = []; this.shades = []; this.trees = [];
    // Share immutable source geometry, never a different hole's instance batches.
    this.shapes = Object.fromEntries(Object.entries(p.shapes).map(([name, shape]) => [name, { ...shape }]));
    this.by = []; this.qx = this.qz = 1e9;
    for (const { list, shade } of this.lists) { const T = list.map(t => this.dress(t, L)); if (!T.length) continue; const m = this.sprite(T); Object.assign(m.userData, { x: 1e9, z: 1e9, step: shade ? 20 : 120 }); this.group.add(m); this.sprites.push(m); if (shade) { this.shades.push({ geo: m.geometry, tex: p.far.T0, cols: p.cols, rows: p.rows }); this.trees.push(...T); } }
    if (this.near && p.near.cols) this.raise(); this.px = this.pz = 1e9;
  }
  /** which shape a tree is and what it wears: always the same for the same tree */
  dress(t, L) {
    const sp = Season.species(L, t), S = this.shapes, j = hash(t.x, t.z, 5), want = t.w ? t.w / t.h : 0; let best = null, m = 1e9; sp.shapes.forEach((n, i) => { const q = S[n], d = q && (want ? Math.abs(Math.log(want / q.w)) : 0) + hash(t.x, t.z, 11 + i) * .30; if (d < m) { m = d; best = q; } }); best ??= S[[hash(t.x, t.z, 12) < .5 ? 'hw1' : 'hw2', 'shr1', Object.keys(S)[0]].find(n => S[n] && (n !== 'shr1' || t.kind === 2))];
    const h = t.h * (.96 + .08 * j), wide = want ? Math.max(.72, Math.min(1.4, want * t.h / (best.w * h))) : .9 + .2 * j, v = .85 + .3 * hash(t.x, t.z, 7);
    return { S: best, x: t.x, z: t.z, y: (t.y ?? this.w.site.height(t.x, t.z)) - Math.min(.23, .035 + h * .006), h, wide, yaw: t.yaw ?? hash(t.x, t.z, 6) * 6.2832, tone: t.t ?? 1, seed: j, a: sp.a, b: sp.b, late: sp.late || 0, hold: sp.hold || 0, bark: this.p.barks[best.bark].map(c => c * v), litter: sp.litter || 0, hue: sp.hue || 0, r: Math.max(1, best.w * h * wide * .62) };
  }
  sprite(T) {
    const g = new THREE.InstancedBufferGeometry(), n = T.length, F = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)), b = new THREE.InstancedInterleavedBuffer(new Float32Array(Math.max(1, n) * 24), 24).setUsage(THREE.DynamicDrawUsage), fade = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n)), 1).setUsage(THREE.DynamicDrawUsage); F('position', [-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3); F('uv', [0, 0, 1, 0, 1, 1, 0, 1], 2); F('normal', [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3); g.setIndex([0, 1, 2, 0, 2, 3]);
    ['iPos', 'iCell', 'iA', 'iB', 'iC', 'iLit'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4))); g.setAttribute('iFade', fade); for (const t of T) { t.v = Float32Array.of(t.x, t.y + t.S.y * t.h, t.z, t.S.H * t.h, t.S.col, t.S.row, t.S.W * t.wide / t.S.H, t.yaw, ...t.a, t.late, ...t.b, t.hold, ...t.bark, t.tone, t.litter, t.hue, t.r, 0); t.f = 0; t.fade = fade; }
    g.instanceCount = n; const m = new THREE.Mesh(g, this.farM); m.frustumCulled = false; m.userData = { T, b, fade }; this.fill(m); return m;
  }
  fill(m) { const { T, b, fade } = m.userData; T.forEach((t, i) => { b.array.set(t.v, i * 24); fade.array[i] = t.f; t.i = i; }); b.needsUpdate = fade.needsUpdate = true; }
  /** near pictures first, so they hide the ones behind before those are drawn; again whenever the camera has gone a good way (further for the thousands of trees beyond the hole) */
  sort(p) { for (const m of this.sprites || []) { const u = m.userData, T = u.T; if (hyp(p.x - u.x, p.z - u.z) < u.step) continue; u.x = p.x; u.z = p.z; for (const t of T) t.q = (t.x - p.x) ** 2 + (t.z - p.z) ** 2; T.sort((a, b) => a.q - b.q); this.fill(m); } }
  model({ at, index }, cap, casts) {
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * 20), 20).setUsage(THREE.DynamicDrawUsage); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(index); ['iPos', 'iScl', 'iA', 'iB', 'iC'].forEach((k, j) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, j * 4))); g.instanceCount = 0;
    const m = new THREE.Mesh(g, this.nearM[0]); m.customDepthMaterial = this.nearM[1]; m.castShadow = casts; m.receiveShadow = true; m.frustumCulled = false; m.userData = { b, cap, n: 0 }; return m;
  }
  /** one mesh per shape and distance, all empty until update() fills them */
  raise() {
    this.meshes?.forEach(m => { m.removeFromParent(); m.geometry.dispose(); }); this.meshes = []; const cap = [96, 112, this.near.n]; for (const S of new Set(this.trees.map(t => t.S))) { S.mesh = null; if (!S.geo) continue; S.mesh = S.geo.map((q, i) => this.model(q, cap[i], false)); S.cast = this.model(S.geo[this.near.shade], 96, true); S.cast.onBeforeShadow = () => { S.cast.geometry.instanceCount = S.cast.userData.n; }; S.cast.onBeforeRender = () => { S.cast.geometry.instanceCount = 0; }; this.meshes.push(...S.mesh, S.cast); } /* cast: only seen by the sun */ if (this.meshes.length) this.group.add(...this.meshes); for (const t of this.trees) { t.r3 = t.h * .55 + t.r; t.d = t.gone = 0; t.on = false; } this.qx = this.qz = 1e9;
  }
  /** each frame: models for the trees near the camera, fewer cards with distance. A tree that comes in range turns from picture to model in a third of a second, dot by dot. One that stands between the camera and the ball gives way */
  update(cam, dt = .016) {
    const p = cam.position; this.sort(p); if (!this.meshes?.length) return; const N = this.near, U = this.w.uni.tree3.value, F = this.w.uni.focus.value, sun = this.w.sun.shadow.camera.right * 1.15, sd = this.w.uni.sunDir.value, sl = hyp(sd.x, sd.z) || 1, reachK = Math.min(6, sl / Math.max(sd.y, .05)), f = cam.getWorldDirection(this.d ??= V3()), key = this.key ??= {}; U.x = p.x; U.y = p.z;
    const cut = !(hyp(p.x - key.lx, p.z - key.lz) < 9); key.lx = p.x; key.lz = p.z; if (!this.busy && !cut && hyp(p.x - this.px, p.z - this.pz) < .8 && f.dot(key.f) > .9994 && hyp(F.x - key.x, F.z - key.z) < 1.5 && cam.fov === key.fov && sun === key.sun) return; this.px = p.x; this.pz = p.z; (key.f ??= V3()).copy(f); key.x = F.x; key.z = F.z; key.fov = cam.fov; key.sun = sun; this.busy = false;
    const fades = this.fades ??= new Set(), set = (t, v) => { t.f = v; t.fade.array[t.i] = v; fades.add(t.fade); }, ease = (v, to) => cut ? to : v < to ? Math.min(to, v + dt * 3) : Math.max(to, v - dt * 3); fades.clear();
    if (hyp(p.x - this.qx, p.z - this.qz) > 5) { this.qx = p.x; this.qz = p.z; const was = this.by; for (const t of this.trees) t.d = hyp(t.x - p.x, t.z - p.z); this.by = this.trees.filter(t => t.S.mesh && t.d < N.r + 9).sort((a, b) => a.d - b.d); if (was) for (const t of was) if (t.d >= N.r + 9 && t.f) { set(t, 0); t.on = false; } }
    const r1 = Math.min(N.r, (this.by[N.n]?.d ?? 1e9) - 6), step = q => N.lod[0] + (N.lod[1] - N.lod[0]) * q, d1 = step(.67), d2 = step(.93); // where the shader is down to the cards of the next list
    const bx = F.x - p.x, bz = F.z - p.z, bl = bx * bx + bz * bz || 1; cam.updateMatrixWorld(); const fr = (this.fr ??= new THREE.Frustum()).setFromProjectionMatrix((this.M ??= new THREE.Matrix4()).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), ball = this.ball ??= new THREE.Sphere(); for (const m of this.meshes) m.userData.n = 0;
    for (const t of this.by) {
      const d = hyp(t.x - p.x, t.z - p.z), k = ((t.x - p.x) * bx + (t.z - p.z) * bz) / bl, hide = bl < 900 && k > -.1 && k < .9 && hyp(p.x + bx * k - t.x, p.z + bz * k - t.z) < .8 + t.h * .02 ? 1 : 0; t.on = d < r1 + (t.on ? 3 : 0); if (t.f !== +t.on) { set(t, ease(t.f, +t.on)); this.busy ||= t.f !== +t.on; } if (t.gone !== hide) { t.gone = ease(t.gone, hide); this.busy ||= t.gone !== hide; } if (!t.f) continue;
      const put = q => { if (q.n >= q.cap) return; const a = q.b.array, o = q.n++ * 20; a[o] = t.x; a[o + 1] = t.y; a[o + 2] = t.z; a[o + 3] = t.yaw; a[o + 4] = t.h; a[o + 5] = t.h * t.wide; a[o + 6] = t.tone; a[o + 7] = t.f * (1 - t.gone); a.set(t.a, o + 8); a[o + 11] = t.late; a.set(t.b, o + 12); a[o + 15] = t.hold; a.set(t.bark, o + 16); a[o + 19] = t.S.name === 'palm' ? 1 : 0; /* dry fronds are browner than the trunk */ };
      if (d < N.cast) { const l = t.h * reachK, fx = F.x - t.x, fz = F.z - t.z, k = Math.max(0, Math.min(l, -(fx * sd.x + fz * sd.z) / sl)); if (hyp(fx + sd.x / sl * k, fz + sd.z / sl * k) < sun * 1.42 + t.r) put(t.S.cast.userData); } /* does its shadow come near what the shadow map covers? */
      ball.center.set(t.x, t.y + t.h * .5, t.z); ball.radius = t.r3 + 3 + d * .03; if (!fr.intersectsSphere(ball)) continue; let i = d < d1 ? 0 : d < d2 ? 1 : 2; while (i < 2 && t.S.mesh[i].userData.n >= t.S.mesh[i].userData.cap) i++;
      const slot = t.S.mesh[i].userData;
      // A full instance batch must leave its overflow trees in the distant atlas.
      if (slot.n < slot.cap) put(slot); else set(t, 0);
    }
    for (const m of this.meshes) { const q = m.userData; m.geometry.instanceCount = q.n; m.visible = q.n > 0; if (q.n) { q.b.clearUpdateRanges(); q.b.addUpdateRange(0, q.n * 20); q.b.needsUpdate = true; } } for (const a of fades) a.needsUpdate = true;
  }
}
window.Grove = Object.assign(Grove, { load, LEV });
})();
