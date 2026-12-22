/* Matt: skinned character, golf clubs, and the swing.
   Local frame: he faces +z, the target is +x (his left), the ball sits on the ground in front of him. */
(() => {
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const rad = Math.PI / 180, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const X = V(1), Y = V(0, 1), Z = V(0, 0, 1), { CLUBS, buildClub } = Golf; // js/clubs.js

function decode(s, T) { if (Uint8Array.fromBase64) return new T(Uint8Array.fromBase64(s).buffer); const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new T(a.buffer); }
/** [scale, base64 int16] -> float attribute */
function f16([k, s]) { const a = decode(s, Int16Array), f = new Float32Array(a.length); for (let i = 0; i < f.length; i++) f[i] = a[i] / 32767 * k; return new THREE.BufferAttribute(f, 3); }
/* Image decode for every baked texture (Matt, world surfaces, trees, skies): createImageBitmap from a Blob decodes off
   the main thread. Three ignores flipY for bitmaps, so they are flipped at decode. max caps the width (Matt and the
   surfaces pass Golf.texMax on small tiers; skies keep full size). Safari < 17 and Firefox < 98 have createImageBitmap
   bugs (three's GLTFLoader avoids them too): <img> there. */
const UA = navigator.userAgent, SAFARI = /^((?!chrome|android).)*safari/i.test(UA) ? +(UA.match(/Version\/(\d+)/) || [0, 0])[1] : 0, FIREFOX = +(UA.match(/Firefox\/(\d+)/) || [0, 0])[1];
const BITMAP = typeof createImageBitmap === 'function' && !(SAFARI && SAFARI < 17) && !(FIREFOX && FIREFOX < 98);
function tex(uri, srgb = true, repeat = false, max = Infinity) {
  const t = new THREE.Texture();
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const img = () => new Promise(r => { const im = new Image(); im.onload = () => { t.image = im; t.needsUpdate = true; r(); }; im.onerror = r; im.src = uri; });
  t.ready = !BITMAP ? img() : (async () => {
    const c = uri.indexOf(','), o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
    let b = await createImageBitmap(new Blob([decode(uri.slice(c + 1), Uint8Array)], { type: uri.slice(5, uri.indexOf(';')) }), { ...o, imageOrientation: 'flipY' });
    if (b.width > max) { const r = await createImageBitmap(b, { ...o, resizeWidth: max, resizeHeight: Math.max(1, Math.round(b.height * max / b.width)), resizeQuality: 'high' }); b.close(); b = r; }
    t.flipY = false; t.image = b; t.needsUpdate = true;
  })().catch(img);
  return t;
}
/** Index buffer from 'high-water mark' codes: 0 is the next new vertex, k is k below it. */
function unmark(c) { for (let i = 0, m = 0; i < c.length; i++) { const x = m - c[i]; if (!c[i]) m++; c[i] = x; } return c; }
/** Skin: wrap lighting with a warm tint in the light-to-shadow band, a cheap stand-in for light scattering under the skin. */
// Approximate how much of the sky nearby limbs obscure. This runs at
// vertices, in golfer coordinates, so the shadows follow the arms even
// where a sleeve hides the joint from the camera. No extra render pass.
function bodyLight(m, frame) {
  if (!window.Golf?.refine) return;
  const base = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + '-occluded';
  m.onBeforeCompile = function(s) {
    base.call(this, s);
    s.uniforms.poseFrame = frame;
    s.vertexShader = `uniform vec3 poseFrame[12];
      varying float bodyOpen;
      float cover(vec3 p, vec3 n, vec3 start, vec3 end, float r) {
        vec3 v = end - start;
        float t = clamp(dot(p - start, v) / max(dot(v,v),.0001),0.,1.);
        vec3 to = start + t * v - p;
        float invDist = inversesqrt(max(dot(to,to),.00014));
        float size = min(1., r * invDist);
        float visibility = max(0., dot(to,n)*invDist + .32 * size);
        return size * size * visibility;
      }
    ` + s.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>
      vec3 outward = normalize(objectNormal);
      float occlusion = cover(transformed,outward,poseFrame[8],poseFrame[9],.116)
                      + cover(transformed,outward,poseFrame[10],poseFrame[11],.091);
      for (int arm=0; arm<2; arm++) {
        int j=arm*4;
        occlusion += cover(transformed,outward,poseFrame[j],poseFrame[j+1],.055)
                   + cover(transformed,outward,poseFrame[j+1],poseFrame[j+2],.040)
                   + cover(transformed,outward,poseFrame[j+2],poseFrame[j+3],.037);
      }
      bodyOpen = max(.28, exp2(-1.26 * occlusion));
    `);
    s.fragmentShader = 'varying float bodyOpen;\n' + s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse *= bodyOpen;
      reflectedLight.indirectSpecular *= bodyOpen;
      reflectedLight.directDiffuse *= .62 + .38 * bodyOpen;
      // Keep a trace of the open sky in grazing fibres on the shadow side.
      float clothGrazing = pow(1. - clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.), 3.);
      reflectedLight.indirectDiffuse += bodyOpen * clothGrazing * vec3(.038,.047,.056) * sqrt(max(diffuseColor.rgb,vec3(0.)));
    `);
  };
}

function skin(m) {
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
      'reflectedLight.directDiffuse += ( irradiance + ( saturate( ( dot( geometryNormal, directLight.direction ) + 0.45 ) / 1.45 ) - dotNL ) * vec3( 0.36, 0.19, 0.12 ) * directLight.color ) * BRDF_Lambert( material.diffuseColor );'));
    s.vertexShader = 'varying vec3 skinPoint;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      skinPoint = position;`);
    s.fragmentShader = `varying vec3 skinPoint;
      float speck(vec3 p) {
        p = fract(p * vec3(.11369, .13787, .09987));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }
    ` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      // Small sun spots and warm translucent edges. Rest coordinates keep the
      // skin texture fixed to each limb through skeletal deformation.
      float pixel = length(fwidth(skinPoint));
      float pore = (speck(floor(skinPoint * 1640.)) - .5) * (1. - smoothstep(.0002, .0012, pixel));
      vec3 pCell = skinPoint * 217.;
      float age = smoothstep(.87, .99, speck(floor(pCell))) * (1. - smoothstep(.11, .48, length(fract(pCell) - .5)));
      float spotK = age * (1. - smoothstep(.001, .004, pixel));
      diffuseColor.rgb *= (vec3(1.,.975,.953) + pore * .105 - vec3(.18,.29,.33) * spotK);
      // More blood near the bridge of the nose and the cheekbones,
      // cooler tones in the sockets. These stay fixed as the face moves.
      vec2 cheek = vec2((abs(skinPoint.x)-.040) * 46., (skinPoint.y-1.725) * 65.);
      vec2 socket = vec2((abs(skinPoint.x)-.03) * 48., (skinPoint.y-1.75) * 129.);
      float onFace = smoothstep(.105,.135,skinPoint.z);
      diffuseColor.rgb *= 1. + onFace * (vec3(.055,-.096,-.06) * exp(-dot(cheek,cheek))
        - vec3(.107,.087,.041) * exp(-dot(socket,socket)));
    `).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      // The nose and the high planes of the cheeks pick up the sun,
      // while the jaw and the skin under the eyes stay more diffuse.
      vec2 nose = vec2(skinPoint.x * 57., (skinPoint.y - 1.727) * 29.);
      float skinGloss = .19 * exp(-dot(nose,nose)) + .10 * exp(-dot(cheek,cheek));
      roughnessFactor = max(.27,roughnessFactor - skinGloss * onFace - pore * .08);
    `).replace('#include <opaque_fragment>', `
      float edge = pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.);
      outgoingLight += vec3(.040,.013,.006) * edge * diffuseColor.r;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'golfer-skin-v3'; return m;
}
/** His face: two skins, relaxed and smiling, each with its own creases, mixed by how much he smiles. */
function face(m, map, normal) {
  skin(m); const base = m.onBeforeCompile; m.smile = { value: 0 };
  m.onBeforeCompile = s => {
    base(s); Object.assign(s.uniforms, { smileK: m.smile, mapS: { value: map }, normalS: { value: normal } });
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D mapS, normalS; uniform float smileK;').replace('#include <map_fragment>', 'diffuseColor *= mix(texture2D(map, vMapUv), texture2D(mapS, vMapUv), smileK);')
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Taper the brows toward the temples. Fade individual silver hairs
        // into the baked brow as the camera pulls back.
        float bx = (abs(skinPoint.x) - .012) / .045;
        float by = skinPoint.y - 1.7642 - .0032 * sin(bx * 3.55);
        float band = 1. - smoothstep(.0008,.0049,abs(by) + .003 * bx * bx);
        float brow = band * smoothstep(.127, .137, skinPoint.z) * smoothstep(-.07,.13,bx) * (1. - smoothstep(.83,1.,bx));
        float strand = bx * 158. - by * (2580. + 3800. * bx);
        float fiber = sin(strand + .75 * sin(bx * 43. + by * 860.)) * sin(strand * .53);
        fiber *= 1. - smoothstep(.52, 3.8, fwidth(strand));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34,.238,.17) * (.66 + .62 * fiber), .61 * brow);
      `)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz', 'mix( texture2D( normalMap, vNormalMapUv ).xyz, texture2D( normalS, vNormalMapUv ).xyz, smileK )'));
  };
  m.customProgramCacheKey = () => 'golfer-face-v3'; return m;
}
/** Hair cards: n strands of seg segments, two vertices per row, roots first, drawn strand by strand. Per strand: texture column (one of 8 tufts) and skin weights. */
function strands(d, A, g) {
  const [n, seg] = d.strands, K = (seg + 1) * 2, col = decode(d.col, Uint8Array), j = decode(d.j, Uint8Array), w = decode(d.w, Uint8Array);
  const uv = new Float32Array(n * K * 2), J = new Uint8Array(n * K * 4), W = new Uint8Array(n * K * 4), I = new (n * K > 65535 ? Uint32Array : Uint16Array)(n * seg * 6);
  for (let s = 0, v = 0; s < n; s++) for (let k = 0; k <= seg; k++) for (let e = -1; e <= 1; e += 2, v++) {
    uv[v * 2] = (col[s] + .5 + .48 * e) / 8; uv[v * 2 + 1] = 1 - k / seg * .98;
    for (let c = 0; c < 4; c++) { J[v * 4 + c] = j[s * 4 + c]; W[v * 4 + c] = w[s * 4 + c]; }
  }
  for (let s = 0, t = 0; s < n; s++) for (let k = 0; k < seg; k++) for (const [a, b, c] of [[0, 1, 2], [1, 3, 2]]) { const i0 = s * K + 2 * k; I[t++] = i0 + a; I[t++] = i0 + b; I[t++] = i0 + c; }
  // A swept crown with overlying wisps, gradual recession and uneven length.
  // Move the paired sides of each hair card together, never its scalp anchor.
  const p = g.attributes.position, shades = new Float32Array(n * K);
  for (let i = 0; i < n; i++) {
    const root = i * K, x = p.getX(root), y = p.getY(root), z = p.getZ(root);
    const random = (i * .61803399) % 1, wave = .5 + .5 * Math.sin(x * 211 + z * 110);
    const crest = smooth(y,1.79,1.85) * smooth(z, -.07,.07);
    const front = smooth(z,.066,.11);
    const side = smooth(Math.abs(x),.056,.081) * smooth(y,1.723,1.78);
    const flyaway = random ** 8;
    const plume = crest * (.005 + wave * .010 + flyaway * .009 + front * .002);
    const fall = smooth(x,.012,.067) * front * smooth(y,1.774,1.834);
    const sweep = .006 * Math.sin(91 * y - z * 60) + .014 * fall;
    const tone = (.57 + .52 * random) * (.87 + wave * .19);
    for (let k = 0; k <= seg; k++) {
      const f = k / seg, lift = f * (2 - f), arch = Math.sin(f * Math.PI);
      for (let v = root + k * 2; v < root + k * 2 + 2; v++) {
        const fluff = side * (.005 + flyaway * .006) * arch;
        p.setXYZ(v,
          p.getX(v) + (.010 + sweep) * crest * lift + Math.sign(x) * fluff,
          p.getY(v) + plume * (.81 * lift + .45 * arch) - .013 * fall * f*f + fluff * .30,
          p.getZ(v) + crest * (.011 * arch - .001 * lift + .005 * fall));
        shades[v] = tone * (.58 + .49 * smooth(f,0,.43) + f * .07);
      }
    }
  }
  A('hairTone', shades, 1);
  A('uv', uv, 2); A('skinIndex', J, 4); A('skinWeight', W, 4, true); g.setIndex(new THREE.BufferAttribute(I, 1));
  // strands are in random order, so the first ones are an even thinning: low and bare tiers draw three quarters
  if ((window.Golf?.texMax || Infinity) < 2048) g.setDrawRange(0, Math.round(n * .75) * seg * 6);
}
/** Light scatters along the fibres. Both sides of a lock face out from the scalp. */
function hair(m) {
  m.onBeforeCompile = s => {
    s.vertexShader = 'attribute float hairTone; varying float strandTone;\n' + s.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nstrandTone = hairTone;');
    s.fragmentShader = 'varying float strandTone;\n' + s.fragmentShader
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= vec3(.65,.685,.723) * strandTone;
        // Taper roots and ends into fine, irregular strands. Filter
        // individual fibres out when they drop below one pixel.
        float strandX = fract(vMapUv.x * 8.);
        float strandY = 1. - vMapUv.y;
        float fade = smoothstep(.0,.23,strandY) * smoothstep(.008,.19,vMapUv.y);
        float fine = 1. - smoothstep(.035,.18,fwidth(vMapUv.x * 8.));
        float filaments = sin(strandX * 71. + sin(strandY * 10. + strandTone * 43.) * .6);
        float roots = smoothstep(.03, .26, strandY + filaments * fine * .055);
        diffuseColor.a *= (.78 + .22 * roots) * smoothstep(.015,.135, strandY + filaments * fine * .049)
                         * (1. - smoothstep(.245 + .17 * fade,.50,abs(strandX - .5)));
        diffuseColor.rgb *= 1. + .185 * filaments * fine;
      `)
      .replace('#include <opaque_fragment>', `
        // The streak of reflected sky follows the individual locks.
        // Reconstruct the fibre direction along the length of each card.
        vec3 view = normalize(vViewPosition);
        vec3 axis = dFdx(vMapUv.x) * dFdy(vViewPosition) - dFdy(vMapUv.x) * dFdx(vViewPosition);
        axis *= inversesqrt(max(dot(axis,axis),1.e-23));
        vec3 halfSky = normalize(view + normalize(vec3(-.45,.74,.42)));
        float cosine = dot(axis, halfSky);
        float glint = pow(max(0.,1. - cosine*cosine), 18.);
        float fibre = pow(1. - abs(dot(normal,view)), 3.);
        float dark = 1. - smoothstep(.03,.27,dot(diffuseColor.rgb,vec3(.27,.60,.13)));
        float light = .3 + .7 * max(dot(normal, halfSky),0.);
        float silk = (.015 + .081 * glint) * (1. + .37 * fine * filaments);
        outgoingLight += vec3(.89,.925,1.) * silk * light * dark * strandTone;
        outgoingLight += (.095 * diffuseColor.rgb + .020 * dark) * fibre;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'golfer-hair-v5'; return m;
}

/** Orthonormal basis with +x along a and +y as close to b as possible. */
function basis(a, b) {
  const x = a.clone().normalize(), z = x.clone().cross(b).normalize(), y = z.clone().cross(x);
  return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
const angle = q => 2 * Math.acos(Math.min(1, Math.abs(q.w)));

/* ------------------------------------------------------------------ swing keys
   t seconds; p pelvis shift (m); py/pl/ps pelvis yaw/lean/side, cy/cl/cs chest yaw/lean/side (deg)
   h hands, r lead-arm extension, s shaft direction, f clubface direction, heel/lh trail/lead heel lift, lk 0=look at ball 1=look at shot */
const TOP = .86, HIT = 1.13, END = 2.05;
const K = [
  { t: 0, p: [0, 0, 0], py: 0, pl: 22, ps: 0, cy: 0, cl: 40, cs: 10, h: 'ball', r: .985, s: 'ball', f: [1, 0, 0], heel: 0, lk: 0, lh: 0 },
  { t: .30, p: [-.012, 0, 0], py: -14, pl: 22, ps: 0, cy: -36, cl: 40, cs: 0, h: [-.36, .90, .40], r: .985, s: [-.985, -.10, .14], f: [.12, -.35, .93], heel: 0, lk: 0, lh: 0 },
  { t: .56, p: [-.022, 0, 0], py: -32, pl: 21, ps: 0, cy: -70, cl: 39, cs: -2, h: [-.62, 1.24, .22], r: .985, s: [-.20, .90, -.39], f: [.66, .42, .62], heel: 0, lk: 0, lh: .01 },
  { t: TOP, p: [-.014, .004, 0], py: -46, pl: 20, ps: 2, cy: -95, cl: 37, cs: -4, h: [-.40, 1.66, -.06], r: .97, s: [.93, .20, .30], f: [-.22, .88, .42], heel: 0, lk: 0, lh: .025 },
  { t: .985, p: [.045, -.022, 0], py: -14, pl: 22, ps: -2, cy: -58, cl: 39, cs: 4, h: [-.60, 1.20, .16], r: .985, s: [-.12, .74, -.66], f: [.62, .58, .53], heel: 0, lk: 0, lh: 0 },
  { t: 1.075, p: [.085, -.012, .01], py: 18, pl: 20, ps: -4, cy: -14, cl: 39, cs: 11, h: [-.26, .84, .36], r: .99, s: [-.93, .02, -.10], f: [.12, -.12, .98], heel: .03, lk: 0, lh: 0 },
  { t: HIT, p: [.105, .012, .02], py: 40, pl: 17, ps: -5, cy: 15, cl: 42, cs: 10, h: 'hit', r: .995, s: 'hit', f: [1, 0, 0], heel: .055, lk: 0, lh: 0 },
  { t: 1.19, p: [.115, .014, .02], py: 55, pl: 14, ps: -4, cy: 44, cl: 36, cs: 18, h: [.50, .92, .36], r: .99, s: [.94, -.04, .24], f: [.10, .45, -.88], heel: .085, lk: .12, lh: 0 },
  { t: 1.28, p: [.125, .014, .015], py: 68, pl: 10, ps: -2, cy: 72, cl: 29, cs: 16, h: [.64, 1.26, .12], r: .97, s: [.20, .90, -.39], f: [.66, -.42, -.62], heel: .12, lk: .5, lh: 0 },
  { t: 1.48, p: [.14, .012, 0], py: 82, pl: 4, ps: 0, cy: 100, cl: 13, cs: 8, h: [.44, 1.66, -.22], r: .80, s: [-.63, .72, .28], f: [.39, .61, -.69], heel: .165, lk: .92, lh: 0 },
  { t: 1.75, p: [.145, .010, -.01], py: 90, pl: 2, ps: 0, cy: 112, cl: 5, cs: 3, h: [.26, 1.64, -.30], r: .60, s: [-.72, -.30, .62], f: [-.67, .73, .08], heel: .185, lk: 1, lh: 0 },
  { t: END, p: [.145, .010, -.01], py: 90, pl: 2, ps: 0, cy: 110, cl: 4, cs: 2, h: [.27, 1.60, -.29], r: .60, s: [-.70, -.36, .62], f: [-.67, .73, .08], heel: .185, lk: 1, lh: 0 }];
function captured(track, t) {
  const u = clamp(t * 100, 0, track.length - 1), i = Math.floor(u), next = track[i + 1] || track[i];
  return track[i].map((v, j) => lerp(v, next[j], u - i));
}
const flat = { L: 0, R: 0, sx: 0, sz: 0, on: false };
const NUM = ['py', 'pl', 'ps', 'cy', 'cl', 'cs', 'r', 'heel', 'lk', 'lh'];

// Round the bottom of Matt's earlobes in the bind pose. Sculpt both sides
// of each UV seam from the same coordinates before adding more samples.
function earLobes(g) {
  const { position: p, normal: n } = g.attributes;
  const normal = V(), lobe = V();
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)), side = Math.sign(p.getX(i)), y = p.getY(i), z = p.getZ(i);
    if (x < .071 || y < 1.691 || y > 1.723 || z < .045 || z > .080) continue;
    const w = smooth(x, .071, .080) * (1 - smooth(y, 1.704, 1.723));
    const u = x - .083, v = y - 1.711, d = z - .065;
    const r = Math.hypot(u / .0068, v / .008, d / .0065);
    if (r < .5) continue;
    const scale = lerp(1, 1/r, w * .88);
    p.setXYZ(i, side * (.083 + u * scale - .002 * w), 1.711 + v * scale, .065 + d * scale);
    normal.fromBufferAttribute(n, i);
    lobe.set(side * u, v * .72, d).normalize();
    normal.lerp(lobe, w * .72).normalize();
    n.setXYZ(i, normal.x, normal.y, normal.z);
  }
}

// Ease between the upper arm and forearm along the joint bisector. Keep the
// arm's volume at the wrist where the hand and the accessory meet the sleeve.
function elbowWeights(g, bones, skeleton) {
  const { position: p, skinIndex: j, skinWeight: w } = g.attributes;
  const id = name => bones.findIndex(b => b.name === name);
  const delta = V(), radial = V(), v = V();
  for (const side of ['L','R']) {
    const part = name => id(name + '.' + side);
    const upper = part('upperarm02'), lower = part('lowerarm01'), wrist = part('wrist');
    const partLower = part('lowerarm02');
    const hinge = skeleton.bones.findIndex(b => b.name === 'lowerarmHinge.' + side);
    const elbow = V(...bones[lower].head), base = V(...bones[upper].head), hand = V(...bones[wrist].head);
    const dir = hand.clone().sub(elbow).normalize();
    const axis = elbow.clone().sub(base).normalize().add(dir).normalize();
    const inside = dir.clone().addScaledVector(axis,-axis.dot(dir)).normalize();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      delta.copy(v).sub(elbow);
      const along = axis.dot(delta), len = delta.length();
      if (len < .112 && hinge >= 0) {
        // Use a joint halfway through the bend to retain volume when the
        // forearm folds against the biceps. Taper into the original twist.
        const mix = 1 - smooth(len, .078, .112);
        const inner = smooth(delta.dot(inside), -.012, .028);
        const t = smooth(along, -.087, .087);
        let forearm = 0, distal = 0;
        for (let k = 0; k < 4; k++) {
          const b = j.array[4*i+k];
          if (b === partLower) distal = w.array[4*i+k];
          if (b === lower || b === partLower) forearm += w.array[4*i+k] / 255;
        }
        const mid = Math.round(255 * mix * (.57 + .28 * inner) * 4 * t * (1 - t));
        const end = Math.round((255 - mid) * lerp(forearm,t,mix));
        const roll = Math.min(end, Math.round(distal * (1 - mix)));
        j.setXYZW(i, upper, lower, hinge, partLower);
        w.array.set([255 - mid - end, end - roll, mid, roll], i * 4);
        // Give the point of the elbow a rounded, slightly wider profile.
        const offset = radial.copy(delta).addScaledVector(axis,-along);
        v.addScaledVector(offset, (.026 + .085 * inner) * mix * (1 - smooth(Math.abs(along),.012,.07)));
        p.setXYZ(i, v.x,v.y,v.z);
      }
      const d = delta.dot(dir);
      if (d < .055 || d > .255) continue;
      radial.copy(delta).addScaledVector(dir, -d);
      if (radial.lengthSq() > .0036) continue;
      v.addScaledVector(radial, .108 * smooth(d,.055,.16) * (1 - smooth(d,.208,.255)));
      p.setXYZ(i, v.x, v.y, v.z);
    }
  }
}

// Split each triangle into four on the high-detail rig. Project the new
// edge samples towards the tangent planes at both ends (PN triangles).
// UV seams retain separate indices. Skin weights and expression deltas
// follow the parent edge, so wardrobe masks and facial animation still work.
function refine(g) {
  const { position, normal, skinIndex, skinWeight } = g.attributes;
  const n = position.count, src = g.index.array, dst = new Uint32Array(src.length * 4);
  const edges = new Map(), left = [], right = [], border = new Set();
  const edge = (a, b) => {
    const key = a < b ? a * n + b : b * n + a;
    const id = edges.get(key);
    if (id != null) { border.delete(id); return id; }
    const k = n + left.length;
    left.push(a); right.push(b); edges.set(key, k); border.add(k);
    return k;
  };
  for (let i = 0; i < src.length; i += 3) {
    const a = src[i], b = src[i+1], c = src[i+2], ab = edge(a,b), bc = edge(b,c), ca = edge(c,a);
    dst.set([a,ab,ca, ab,b,bc, ca,bc,c, ab,bc,ca], i * 4);
  }
  const count = n + left.length;
  const split = attr => {
    const d = attr.itemSize, orig = attr.array, a = new orig.constructor(count * d);
    a.set(orig);
    for (let i = 0; i < left.length; i++) {
      for (let j = 0; j < d; j++) a[(n+i)*d+j] = (orig[left[i]*d+j] + orig[right[i]*d+j]) * .5;
    }
    return new THREE.BufferAttribute(a, d, attr.normalized);
  };
  for (const k of ['position','normal','uv']) g.setAttribute(k, split(g.attributes[k]));
  for (const k in g.morphAttributes) g.morphAttributes[k] = g.morphAttributes[k].map(split);
  const joints = new Uint8Array(count * 4), weights = new Uint8Array(count * 4);
  joints.set(skinIndex.array); weights.set(skinWeight.array);
  const start = V(), delta = V(), na = V(), nb = V(), m = V();
  const influences = new Uint16Array(256), keys = [];
  for (let i = 0; i < left.length; i++) {
    const a = left[i], b = right[i], j = n + i;
    start.fromBufferAttribute(position, a);
    delta.fromBufferAttribute(position, b).sub(start);
    na.fromBufferAttribute(normal, a); nb.fromBufferAttribute(normal, b);
    if (!border.has(j) && na.dot(nb) > .32) {
      m.copy(start).addScaledVector(delta, .5);
      m.addScaledVector(na, -delta.dot(na) * .21).addScaledVector(nb, delta.dot(nb) * .21);
      g.attributes.position.setXYZ(j, m.x, m.y, m.z);
    }
    keys.length = 0;
    for (const p of [a,b]) for (let t = p*4; t < p*4+4; t++) {
      if (!weights[t]) continue;
      const bone = joints[t];
      if (influences[bone] === 0) keys.push(bone);
      influences[bone] += weights[t];
    }
    if (keys.length > 1) keys.sort((a,b) => influences[b] - influences[a]);
    let sum = 0, sent = 0;
    for (let k = 0; k < keys.length && k < 4; k++) sum += influences[keys[k]];
    for (let k = 0; k < keys.length && k < 4; k++) {
      joints[j*4+k] = keys[k];
      sent += weights[j*4+k] = Math.round(255 * influences[keys[k]] / sum);
    }
    weights[j*4] += 255 - sent;
    for (const key of keys) influences[key] = 0;
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
  g.setIndex(new THREE.BufferAttribute(count < 65536 ? new Uint16Array(dst) : dst, 1));
}

// Keep the sleeve on the upper arm as the elbow bends. The old cuff
// inherited forearm twist and collapsed into the armpit on the backswing.
function cutSleeves(g, bones) {
  const { position: p, normal: n, skinIndex: j, skinWeight: w } = g.attributes;
  const a = V(), v = V(), radial = V(), normal = V();
  for (const s of ['L', 'R']) {
    const bone = name => bones.findIndex(b => b.name === name + '.' + s);
    const first = bone('upperarm01'), last = bone('upperarm02');
    a.fromArray(bones[first].head);
    const axis = V(...bones[bone('lowerarm01')].head).sub(a), l = axis.lengthSq();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if (v.x * Math.sign(a.x) < .184 || v.y < 1.30) continue;
      radial.copy(v).sub(a);
      const t = radial.dot(axis) / l;
      radial.addScaledVector(axis, -t);
      const r = radial.length();
      const fit = smooth(t, .23, .65) * (1 - smooth(r, .076, .10)) * smooth(Math.abs(v.x), .187, .234);
      if (!fit) continue;
      const cuff = smooth(t, .42, .8);
      const target = .070 - .008 * cuff;
      radial.normalize();
      const ring = fit * (.35 + .51 * cuff);
      v.addScaledVector(radial, ring * (target - r));
      v.addScaledVector(axis, fit * (.817 - t) * .42 * smooth(t, .736, .793));
      p.setXYZ(i, v.x, v.y, v.z);
      normal.fromBufferAttribute(n, i);
      const outer = smooth(normal.dot(radial), .03, .83);
      normal.lerp(radial, ring * outer * .9).normalize();
      n.setXYZ(i, normal.x, normal.y, normal.z);
      const k = smooth(t, .22, .58) * fit;
      for (let b = 0; b < 4; b++) {
        const o = 4*i+b;
        if (j.array[o] === last) continue;
        const amount = Math.round(w.array[o] * k);
        if (amount === 0) continue;
        let dst = -1;
        for (let h = 0; h < 4; h++) if (j.array[4*i+h] === last) { dst = 4*i+h; break; }
        if (dst < 0) continue;
        w.array[dst] += amount;
        w.array[o] -= amount;
      }
    }
  }
}

// Hip flexion stretches the fabric over the seat and compresses the
// front. Put the crease positions in the cloth's rest frame and apply
// their slopes to the normals, so the light moves over each fold.
function legFolds(m, hips) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + '-leg-folds';
  m.onBeforeCompile = function(s) {
    base.call(this, s);
    s.uniforms.hipFlex = hips;
    s.vertexShader = 'uniform vec2 hipFlex; varying float clothAO;\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float side = sign(position.x);
        float flex = mix(hipFlex.y, hipFlex.x, smoothstep(-.035,.035,position.x));
        float inside = 1. - smoothstep(.12,.22,abs(position.x));
        float front = smoothstep(-.028,.075,position.z);
        float seat = .826 + .28 * abs(position.x) + .16 * position.z;
        float offsetY = position.y - mix(seat,.96 - .29 * abs(position.x),front);
        float point = smoothstep(.014,.084,abs(position.x));
        float gathered = mix(1. - .56 * flex, .44 + .64 * flex, front);
        float f = smoothstep(-.14,-.045,offsetY) * (1. - smoothstep(.018,.102,offsetY));
        float w = f * gathered * (.63 + .37 * inside) * (.42 + .58 * point);
        float arg = 105. * offsetY + 2.4 * flex + 1.3 * sin(14. * position.x + 19. * position.z);
        float curl = sin(arg) + .38 * sin(1.69 * arg - .72);
        float slope = w * (.27 * cos(arg) + .18 * cos(1.69 * arg - .72));
        vec3 grad = vec3(mix(-.28,.29,front) * side, 1., -.16 * (1. - front));
        objectNormal = normalize(objectNormal - slope * (grad - normal * dot(grad,normal)));
        clothAO = 1. + w * (.16 * curl - .066);
      `).replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed += normal * (.0027 * w * curl);
      `);
    s.fragmentShader = 'varying float clothAO;\n' + s.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight *= clothAO;\n#include <opaque_fragment>');
  };
}

// Piqué weave and edge stitching sit in garment coordinates. The shirt,
// shorts and their recolored variants share the fitted seam positions.
function tailored(m, shorts) {
  const prior = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = function(s) {
    prior.call(this, s);
    s.vertexShader = 'varying vec3 garment;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      garment = position;`);
    s.fragmentShader = 'varying vec3 garment;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gx = abs(garment.x), gy = garment.y;
        float aa = max(.00012, length(fwidth(garment)) * .41);
        float facing = smoothstep(.065,.102,garment.z);
        vec2 weave = vec2(garment.x + garment.z * .52, gy) * 3120.;
        float yarn = sin(weave.x - weave.y) * cos(weave.y + weave.x * .56);
        float clothHeight = yarn * .000075 * (1. - smoothstep(.00021,.00082,aa));
        float gloss = 0.;
        diffuseColor.rgb *= 1. + yarn * .065 * (1. - smoothstep(.00025,.0011,aa));
        ${shorts ? `
          float back = 1. - smoothstep(-.074,-.022,garment.z);
          float waist = 1.079 - .010 * facing + .015 * gx + .017 * back;
          float band = abs(gy - waist);
          float loopX = min(abs(gx - .074),abs(gx - .155));
          float leather = (1. - smoothstep(.016 - aa,.018 + aa,band)) * smoothstep(.006,.009,loopX);
          // Soft highlights along the welts, belt loops and hem of the shorts.
          vec2 pocket = vec2(abs(gx - .093), gy - 1.017 + .048 * gx);
          float span = back * (1. - smoothstep(.052 - aa,.057 + aa,pocket.x));
          float opening = 1. - smoothstep(.002,.005 + aa,abs(pocket.y));
          float welt = 1. - smoothstep(.001,.003 + aa,abs(pocket.y + .008));
          float side = (1. - smoothstep(.001,.0035 + aa,abs(garment.z - .017))) * smoothstep(.143,.16,gx);
          float hem = 1. - smoothstep(.001,.003 + aa,abs(gy - .643 - gx * .051));
          float thread = .76 + .24 * cos(gx * 1470.) * (1. - smoothstep(.0004,.002,aa));
          diffuseColor.rgb = diffuseColor.rgb * (1. - .71 * opening * span - .24 * side)
            + vec3(.022,.024,.029) * (1. - .66 * opening * span + thread * (span * welt + hem * .65));
          vec3 belt = vec3(.029,.026,.023) * (1. - 8. * band);
          belt += .012 * (1. - smoothstep(0.,.001 + aa,abs(band - .013)));
          diffuseColor.rgb = mix(diffuseColor.rgb, belt, leather);
          float frame = max(gx - .027, band - .0185);
          float trim = (1. - smoothstep(.001 - aa,.002 + aa,abs(frame))) * facing;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.52,.49,.43) * (.87 + .13 * sin(gy * 316.)), trim);
          float loop = (1. - smoothstep(.005,.008 + aa,loopX)) * (1. - smoothstep(.021,.024 + aa,band));
          float grain = sin(gy*773.) * sin(gx*1033. + 2.*sin(gy*201.));
          clothHeight += leather * (.0024 + grain * .00018) + .0038 * loop
            + .0027 * trim + span * (.0015 * welt - .0012 * opening) - .00065 * side + .00068 * hem;
          gloss = .27 * leather + .51 * trim;
          float button = 1. - smoothstep(.001,.002 + aa,abs(band));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24), button * facing * (1. - smoothstep(.012,.014,gx)));
        ` : `
          float placket = facing * smoothstep(1.332,1.34,gy) * (1. - smoothstep(1.478,1.5,gy));
          float seam = abs(gx - .015);
          float stitch = .64 + .36 * cos(gy * 1740.) * (1. - smoothstep(.0003,.0016,aa));
          diffuseColor.rgb *= 1. - .25 * placket * (1. - smoothstep(.0002,.0017 + aa,seam)) * stitch;
          vec2 fastener = vec2(garment.x,mod(gy - 1.331,.052) - .026);
          float stud = length(fastener);
          float inset = smoothstep(.0037,.0056,stud) * (1. - smoothstep(.005,.007 + aa,stud));
          diffuseColor.rgb *= 1. - inset * placket * .56;
          float button = placket * (1. - smoothstep(.004,.0054 + aa,stud));
          float holes = 1. - smoothstep(.00028,.00076 + aa,length(abs(fastener)-.00124));
          vec3 pearl = vec3(.80,.765,.68) * (1. - .72 * holes);
          diffuseColor.rgb = mix(diffuseColor.rgb, pearl, button);
          clothHeight += button * (.0027 - min(.0017,stud * .37) - .0008 * holes)
            + placket * (.0014 * (1. - smoothstep(.015,.018,gx)) - .00062 * inset);
          gloss = .56 * button;
          // Cuffs follow the slanted upper arm. Double stitching at the
          // sleeve ends and a shallow seam across the shoulder blades.
          float sleeve = dot(vec3(gx,gy,garment.z) - vec3(.186,1.521,.011), vec3(.674,-.736,.059));
          float cuff = min(abs(sleeve - .178), abs(sleeve - .182));
          float backSeam = abs(gy - 1.495 + .14 * gx);
          float yoke = (1. - smoothstep(-.04,.012,garment.z)) * (1. - smoothstep(.16,.23,gx));
          float seamK = (1. - smoothstep(.0004,.002 + aa,cuff)) * smoothstep(.20,.265,gx)
            + (1. - smoothstep(.0006,.002 + aa,backSeam)) * yoke;
          float armhole = gx - .199 + .032 * smoothstep(1.415,1.568,gy) - .135 * (garment.z - .035);
          float shoulder = smoothstep(1.39,1.44,gy) * (1. - smoothstep(.0007,.0026+aa,abs(armhole)));
          float sleeveTension = (1. - smoothstep(.15,.26,abs(sleeve))) * smoothstep(.205,.26,gx);
          float darts = sin(sleeve * 144. + garment.z * 41. + 1.2 * sin(gy * 44.));
          clothHeight += .00092 * seamK - .00068 * shoulder + .00058 * sleeveTension * darts;
          diffuseColor.rgb *= 1. - .16 * seamK - .12 * shoulder + .025 * sleeveTension * darts;
          float waistCrease = smoothstep(1.095,1.13,gy) * (1. - smoothstep(1.17,1.32,gy));
          diffuseColor.rgb *= 1. + waistCrease * .054 * sin(gy * 147. + 3. * sin(gx * 31. + garment.z * 23.));
        `}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor -= gloss;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // Convert thread relief in metres to a surface normal. All grooves,
        // welts and buttons stay in place as the cloth stretches.
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        vec3 row = cross(sy,normal), column = cross(normal,sx);
        float determinantG = dot(sx,row);
        vec3 bump = row * dFdx(clothHeight) + column * dFdy(clothHeight);
        normal = normalize(normal - bump * sign(determinantG) / max(abs(determinantG),1.e-11));
      `);
  };
  m.customProgramCacheKey = () => key + (shorts ? '-belt' : '-pique');
}

// Coordinates for the closure and perforations on the back of the glove.
// The palm, thumb and fingers all share the golfer's underlying hand mesh.
function leather(m) {
  m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 palm;\n' + s.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 d = position - vec3(.49341,1.20185,.20617);
      palm = vec3(dot(d,vec3(-.496,.587,.640)), dot(d,vec3(.423,-.480,.769)),dot(d,vec3(.759,.651,-.010)));
      vec2 flap = abs(palm.xy - vec2(-.001,.035)) - vec2(.026,.012);
      transformed += normal * (.0018 * smoothstep(.002,.012,palm.z) * (1. - smoothstep(.004,.009,length(max(flap,0.)))));
    `);
    s.fragmentShader = 'varying vec3 palm;\n' + s.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float back = smoothstep(-.003,.009,palm.z);
      float px = max(.00012, fwidth(palm.y) + fwidth(palm.x));
      vec2 fp = palm.xy - vec2(-.001,.035);
      float flap = length(max(abs(fp) - vec2(.026,.012),0.));
      float seam = (1. - smoothstep(.0006,.0014 + px,abs(flap - .006))) * back;
      float cuff = 1. - smoothstep(.001,.003 + px,abs(palm.y + .0006));
      float stitch = .65 + .35 * sin(palm.y*2140. + palm.x*1990.) * (1. - smoothstep(.0005,.0014,px));
      float vent = length(fract(palm.xy * vec2(175.,151.)) - .5);
      float perforation = (1. - smoothstep(.07,.17 + px*48., vent)) * smoothstep(.054,.064,palm.y)
                        * (1. - smoothstep(.0014,.004,px)) * smoothstep(-.018,.002,palm.z);
      diffuseColor.rgb *= 1. - .47 * seam - .32 * cuff - .70 * perforation - .23 * stitch * back *
                          (1. - smoothstep(.00025,.001 + px,abs(flap-.003)));
      float badge = (1. - smoothstep(.009,.010 + px,length(fp))) * back;
      float rim = 1. - smoothstep(.0005,.001+px,abs(length(fp)-.007));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.015,.024,.031) + .26 * rim, badge);
    `);
  };
  m.customProgramCacheKey = () => 'golfer-glove-v1';
}

// Build one skinned mesh for every outsole stud. Copy the weights of the
// shoe directly above each cleat so they roll up with the toe at the finish.
function cleats(shoe) {
  const { position: p, skinWeight: w, skinIndex: j } = shoe.geometry.attributes;
  const P = [], C = [], W = [], J = [], I = [];
  for (const side of [-1, 1]) {
    for (const [x,z] of [[.174,-.034],[.215,-.029],[.20,.021],[.172,.093],[.229,.097],[.156,.143],[.220,.152],[.178,.189]]) {
      let closest = -1, best = Infinity;
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) > .023) continue;
        const score = (p.getX(i)-x*side)**2 + (p.getZ(i)-z)**2 + p.getY(i)**2 * 2.5;
        if (score < best) { closest = i; best = score; }
      }
      if (closest < 0) continue;
      const y = p.getY(closest), start = P.length/3;
      const layers = [[.013,.006,.038],[.012,-.001,.18],[.009,-.004,.047],[.004,-.004,.35]];
      for (let a = 0; a < layers.length; a++) {
        const [r,h,col] = layers[a];
        for (let i = 0; i < 16; i++) {
          const angle = i * Math.PI / 8, teeth = a === 2 && i % 2;
          const radius = r * (teeth ? 1.45 : 1);
          P.push(x * side + Math.cos(angle)*radius, y + h - (teeth ? .003 : 0), z + Math.sin(angle)*radius);
          C.push(col, col * 1.08, col * 1.12);
          for (let k = 0; k < 4; k++) { J.push(j.array[4*closest+k]); W.push(w.array[4*closest+k]); }
          const k = start + a*16+i, next = start+a*16+(i+1)%16;
          if (a) I.push(k-16, next-16, k, k, next-16, next);
          if (a === 3 && i > 0 && i < 15) I.push(start+48,k,next);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P,3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C,3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(J),4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(W),4,true));
  g.setIndex(I); g.computeVertexNormals();
  const mesh = new THREE.SkinnedMesh(g,new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.64, side:THREE.DoubleSide }));
  mesh.bind(shoe.skeleton,new THREE.Matrix4());
  mesh.frustumCulled = false; mesh.name = 'cleats';
  return mesh;
}

/** Unpack a fitted mesh in the rest space shared by all golfers. */
// A signed corrective shape for the frontalis and inner brow. Work in
// the same rest coordinates on the forehead and separate brow meshes.
// The upper eyelid, lashes and eyeballs keep their original blink path.
function browShape(g, names) {
  const { position: p, normal: n } = g.attributes;
  const delta = new Float32Array(p.count * 3), tilt = new Float32Array(delta.length);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = Math.abs(x);
    if (z < .111 || w > .065 || y < 1.757 || y > 1.808) continue;
    const h = (y - 1.757) / .013, r = (w - .03) / .035;
    const amount = smooth(z,.111,.136) * (1 - r*r)**2 * (x < 0 ? .89 : 1);
    const lift = .0036 * amount * smooth(h,0,1) * (1 - smooth(h,1,3.9));
    delta[i*3] = x * lift * 6;
    delta[i*3+1] = lift;
    delta[i*3+2] = lift * .19;
    // A faint ridge appears where forehead skin gathers above the brow.
    const angle = .072 * amount * smooth(h,1,1.45) * (1 - smooth(h,1.45,2.2));
    tilt[i*3+1] = n.getZ(i) * angle;
    tilt[i*3+2] = -n.getY(i) * angle;
  }
  g.morphAttributes.position.push(new THREE.BufferAttribute(delta,3));
  g.morphAttributes.normal.push(new THREE.BufferAttribute(tilt,3));
  names.push('brow');
}

function modelPart(k, d, material, sk) {
  const g = new THREE.BufferGeometry(), A = (n, a, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, s, norm));
  g.setAttribute('position', f16(d.p)); A('normal', decode(d.n, Int8Array), 3, true);
  if (d.strands) strands(d, A, g); // hair: uv, index and skin weights are the same for every strand
  else { A('uv', decode(d.uv, Uint16Array), 2, true); A('skinIndex', decode(d.j, Uint8Array), 4); A('skinWeight', decode(d.w, Uint8Array), 4, true); g.setIndex(new THREE.BufferAttribute(unmark(decode(d.i, Uint16Array)), 1)); }
  const mo = ['smile', 'blink'].filter(m => d[m]);
  if (mo.length) { g.morphTargetsRelative = true; g.morphAttributes.position = mo.map(m => f16(d[m])); g.morphAttributes.normal = mo.map(m => f16(d[m + 'N'])); }
  if (k === 'shirt' && d === window.MATT_DATA.geo.shirt) cutSleeves(g, window.MATT_DATA.bones);
  if (k === 'face' && d === window.MATT_DATA.geo.face) earLobes(g);
  if (window.Golf?.refine && !d.strands && /^(face|skin|bare|glove|shirt|shorts|shoes|hair)$/.test(k)) refine(g);
  if (mo.length && (k === 'face' || k === 'brows')) browShape(g, mo);
  if (k === 'skin' || k === 'bare' || k === 'glove') elbowWeights(g, window.MATT_DATA.bones, sk);
  const m = new THREE.SkinnedMesh(g, material); m.name = k; m.morphNames = mo; m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false;
  m.castShadow = !/lash|brow|eyes|teeth/.test(k); m.receiveShadow = true;
  return m;
}

// Grip landmarks in millimetres along and around the handle. Each row
// describes three phalanges, from thumb to pinky. The trailing pinky
// overlaps the first two fingers of the gloved hand in a Vardon grip.
const WRAP = {
  L: [
    [[99,25,28], [131,12,22], [159,6,21]],
    [[115,2,-27], [110,-20,-15], [100,-21,10]],
    [[87,-9,-26], [83,-25,-3], [81,-8,20]],
    [[66,-6,-25], [64,-23,-4], [60,-9,19]],
    [[44,0,-24], [44,-14,-16], [43,-22,4]]
  ],
  R: [
    [[142,5,40], [178,5,24], [204,6,20]],
    [[179,-23,-14], [174,-2,-25], [167,18,-10]],
    [[155,0,-27], [148,23,-11], [140,14,15]],
    [[136,-9,-30], [133,16,-19], [126,19,10]],
    [[114,-10,-42], [108,4,-43], [104,22,-34]]
  ]
};

class Golfer {
  constructor() {
    const D = { ...window.MATT_DATA, bones: window.MATT_DATA.bones.slice() };
    for (const side of ['L','R']) {
      const parent = D.bones.findIndex(b => b.name === 'lowerarm01.' + side);
      D.bones.push({ name: 'lowerarmHinge.' + side, parent, head: D.bones[parent].head });
    }
    this.group = new THREE.Group(); this.rest = D.bones; this.idx = {};
    this.bones = D.bones.map((b, i) => { const o = new THREE.Bone(); o.name = b.name; this.idx[b.name] = i; return o; });
    D.bones.forEach((b, i) => {
      const p = b.parent < 0 ? [0, 0, 0] : D.bones[b.parent].head; this.bones[i].position.set(b.head[0] - p[0], b.head[1] - p[1], b.head[2] - p[2]);
      if (b.parent >= 0) this.bones[b.parent].add(this.bones[i]);
    });
    this.group.add(this.bones[0]); this.group.updateMatrixWorld(true);
    const sk = new THREE.Skeleton(this.bones); this.mesh = {}; this.textures = {};
    for (const k in D.tex) this.textures[k] = tex(D.tex[k], !/N$/.test(k), k === 'clothN', window.Golf?.texMax || Infinity);
    const box = D.geo.glove.box; if (box) { const g = this.textures.glove; g.repeat.set(1 / (box[2] - box[0]), 1 / (box[3] - box[1])); g.offset.set(-box[0] * g.repeat.x, -box[1] * g.repeat.y); } // only the hand's uv island is stored
    const small = (window.Golf?.texMax || Infinity) < 2048; // low and bare tiers: skip the costlier shading terms
    const t = this.textures, n2 = v => new THREE.Vector2(v, v), P = o => new THREE.MeshPhysicalMaterial(o), C = (...c) => new THREE.Color(...c), D2 = THREE.DoubleSide;
    this.mats = {
      skin: skin(P({ map: t.skin, normalMap: t.skinN, normalScale: n2(.74), roughness: .63, sheen: .25, sheenColor: C(.75, .55, .45), sheenRoughness: .5, specularIntensity: .55 })),
      face: face(P({ map: t.face, normalMap: t.faceN, normalScale: n2(.68), roughness: .54, sheen: .2, sheenColor: C(.75, .55, .45), sheenRoughness: .5, specularIntensity: .5 }), t.faceS, t.faceSN),
      glove: P({ map: t.glove, normalMap: t.skinN, normalScale: n2(.55), roughness: .55, sheen: .3, sheenColor: C(1, 1, 1), sheenRoughness: .6 }), // off-white leather, stitched, creased at the knuckles
      shirt: P({ color: 0xd4d4d0, map: t.shirt, normalMap: t.clothN, normalScale: n2(.52), roughness: .86, sheen: .25, sheenRoughness: .6, side: D2 }),
      shorts: P({ map: t.shorts, normalMap: t.clothN, normalScale: n2(.75), roughness: .8, sheen: .3, sheenColor: C(.35, .45, .65), sheenRoughness: .5, side: D2 }),
      shoes: P({ map: t.shoes, roughness: .62, side: D2 }),
      hair: hair(P({ map: t.hair, roughness: .64, alphaTest: .29, side: D2, specularIntensity: .35, anisotropy: small ? 0 : .6, anisotropyRotation: Math.PI / 2, alphaToCoverage: !!window.Golf?.msaa })),
      eyes: P({ map: t.eyes, roughness: .14, clearcoat: 1, clearcoatRoughness: .03, alphaTest: .5 }),
      lashes: P({ map: t.lashes, transparent: true, opacity: .54, depthWrite: false, roughness: .9, side: D2 }),
      teeth: P({ map: t.teeth, color: 0xf1ede7, roughness: .35, emissive: 0x837869 }) };
    this.mats.eyes.onBeforeCompile = s => {
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        // A compact corneal reflection facing the bright sky.
        vec3 halfV = normalize(normalize(vViewPosition) + normalize(vec3(-.37,.28,.94)));
        float catchLight = pow(max(0., dot(normal,halfV)), 198.);
        // Diffuse reflection of open sky, with a smaller, brighter sun spot.
        float iris = clamp(1. - 2.5 * diffuseColor.g,0.,1.);
        outgoingLight += vec3(.92,.98,1.) * .84 * catchLight;
        outgoingLight += vec3(.067,.039,.014) * iris * (1. - smoothstep(-.41,.18,normal.y));
        outgoingLight += .046 * smoothstep(.0,.47,normal.y) * vec3(.85,.93,1.);
        #include <opaque_fragment>`);
    };
    this.mats.bare = this.mats.skin;
    // Rest-space folds run diagonally from the seams. Increase their relief
    // as the shirt winds up with the shoulders, before skeletal deformation.
    this.twist = { value: 0 };
    this.fabricSwing = { value: 0 };
    this.hips = { value: new THREE.Vector2() };
    this.legFolds = m => legFolds(m, this.hips);
    this.fabric = m => {
      const base = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.customProgramCacheKey = () => key + '-folds';
      m.onBeforeCompile = s => {
        base.call(m, s);
        s.uniforms.fabricTwist = this.twist;
        s.uniforms.fabricSwing = this.fabricSwing;
        s.vertexShader = 'uniform float fabricTwist, fabricSwing;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        // Keep creases anchored at the tucked hem. The two diagonals
        // exchange tension as the shoulders rotate across the hips.
        float height = position.y - 1.090;
        float hem = smoothstep(-.02,.044,height) * (1. - smoothstep(.125,.335,height));
        float sidePull = smoothstep(.015,.163,abs(position.x));
        float left = .5 - .5 * fabricTwist;
        float load = .60 + .40 * sidePull;
        vec3 a = vec3(42.,79.,-27.), b = vec3(-37.,94.,35.);
        vec3 at = vec3(position.x,height,position.z);
        float bias = 1.4 * sin(position.x * 24. + position.z * 13.);
        float ridgeA = dot(a,at) + bias - .81 * fabricSwing;
        float ridgeB = dot(b,at) + .72 * bias + .52 * fabricSwing;
        float ease = hem * (.0024 + .002 * abs(fabricTwist)) * load;
        float wrinkle = mix(sin(ridgeB),sin(ridgeA),left);
        vec3 slope = mix(b*cos(ridgeB),a*cos(ridgeA),left);
        // Let the side panels follow through after the body has turned.
        // No drag at the waistband, shoulder seams or collar.
        float back = 1. - smoothstep(-.1,.045,position.z);
        float lag = (1. - smoothstep(.16,.232,abs(position.x))) * smoothstep(.0,.09,height)
          * (1. - smoothstep(.18,.39,height)) * fabricSwing;
        vec3 pull = vec3(.009 * back,.004 * sidePull,-.029 * position.x);
        objectNormal = normalize(objectNormal - ease * (slope - normal * dot(slope,normal)));
      `).replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed += normal * (ease * wrinkle) + pull * lag;
      `);
      };
    };
    leather(this.mats.glove);
    this.fabric(this.mats.shirt);
    tailored(this.mats.shirt, false);
    tailored(this.mats.shorts, true);
    this.legFolds(this.mats.shorts);
    this.world = this.bones.map(Q); this.pos = this.bones.map(() => V());
    // The solver updates these vectors in place, including the fingers.
    const arms = ['L','R'].flatMap(side => ['upperarm01','lowerarm01','wrist','finger3-2'].map(part => part + '.' + side));
    this.occluders = { value: [...arms,'spine04','spine01','head','jaw'].map(name => this.pos[this.idx[name]]) };
    this.bodyLight = material => bodyLight(material, this.occluders);
    for (const k of ['skin','face','glove','shirt','shorts']) this.bodyLight(this.mats[k]);
    for (const [k, data] of Object.entries(D.geo)) {
      const mesh = modelPart(k, data, this.mats[k], sk);
      this.group.add(mesh);
      this.mesh[k] = mesh;
    }
    if (window.Golf?.refine) this.group.add(cleats(this.mesh.shoes));
    this.expressionMeshes = Object.values(this.mesh);
    const R = this.R = n => V(...D.bones[this.idx[n]].head);
    // The wrist-to-shoulder reach is short for this rig's height. Extend
    // both arm segments evenly, leaving hands and grip size unchanged.
    this.armLen = {};
    const reachScale = 1.085;
    for (const s of 'LR') {
      const elbow = R('lowerarm01.' + s);
      this.armLen[s] = [elbow.distanceTo(R('upperarm01.' + s)) * reachScale, elbow.distanceTo(R('wrist.' + s)) * reachScale];
      for (const part of ['upperarm02', 'lowerarm01', 'lowerarm02', 'wrist']) {
        this.bones[this.idx[part + '.' + s]].position.multiplyScalar(reachScale);
      }
    }
    this.endpoint = V(); this.inverse = Q(); this.segments = [];
    for (const s of 'LR') for (const name of ['lowerarm01','wrist','lowerleg01','foot']) {
      const end = this.idx[name + '.' + s], mid = D.bones[end].parent;
      this.segments.push({ start: D.bones[mid].parent, mid, end });
    }
    this.legLen = [R('upperleg01.L').distanceTo(R('lowerleg01.L')), R('lowerleg01.L').distanceTo(R('foot.L'))];
    // rest-space hand frames: f = along the fingers, c = towards the index finger, n = out of the palm
    this.hand = {};
    for (const s of 'LR') {
      const f = R('finger3-1.' + s).sub(R('wrist.' + s)).normalize(), c = R('finger2-1.' + s).sub(R('finger5-1.' + s)); c.addScaledVector(f, -c.dot(f)).normalize();
      this.hand[s] = { f, c, n: s === 'L' ? f.clone().cross(c) : c.clone().cross(f) };
    }
    this.smile = .35; this.blinkT = 2; this.time = 0; this.upper = this.bones.map((b, i) => i).filter(i => { let p = D.bones[i].parent; while (p >= 0 && D.bones[p].name !== 'spine01') p = D.bones[p].parent; return p >= 0; }); this.accessories(); this.contactShadows(); this.setClub(CLUBS[6]);
  }
  /* soft dark patch under each shoe, so he stands on the ground when the sun is weak (overcast, rain); faded as a heel lifts */
  contactShadows() {
    const n = 64, a = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x + .5) / n * 2 - 1, v = (y + .5) / n * 2 - 1, r = Math.min(1, Math.hypot(u, v)); a[(y * n + x) * 4 + 3] = 255 * (1 - smooth(r, .2, 1)) ** 1.6; }
    const t = new THREE.DataTexture(a, n, n); t.needsUpdate = true;
    const m = new THREE.MeshBasicMaterial({ color: 0, map: t, transparent: true, opacity: .6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const g = new THREE.PlaneGeometry(.2, .4).rotateX(-Math.PI / 2);
    this.contact = {}; for (const s of 'LR') { const o = this.contact[s] = new THREE.Mesh(g, m.clone()); o.name = 'contact' + s; o.renderOrder = 1; this.group.add(o); }
  }
  ready() { return Promise.all(Object.values(this.textures).map(t => t.ready)); }

  /* dive watch on the left wrist, gold chain bracelet and signet ring on the right, as in the photo */
  accessories() {
    const M = (color, roughness = .22, metalness = 1) => new THREE.MeshStandardMaterial({ color, metalness, roughness }), steel = M(0xd2d5d8), gold = M(0xe0b04c), blk = M(0x07090a, .2, 0), lume = M(0xf4f6ee, .4, 0);
    const links = (group, geo, material, n, set) => {
      const mesh = new THREE.InstancedMesh(geo, material, n), part = new THREE.Object3D();
      for (let i = 0; i < n; i++) {
        set(part, i / n * 2 * Math.PI, i);
        part.updateMatrix(); mesh.setMatrixAt(i, part.matrix);
      }
      group.add(mesh);
    };
    // A wrist spans two forearm joints and the base of the hand. Follow
    // the same weighted center as the skin as the forearm turns.
    this.bands = [];
    const on = (bone, start, end, t, build) => {
      const A = this.R(start), B = this.R(end), g = new THREE.Group(), dir = B.clone().sub(A).normalize(); g.position.copy(A.clone().lerp(B, t).sub(this.R(bone)));
      const parent = this.bones[this.idx[bone]];
      build(g, dir);
      if (bone.startsWith('lowerarm')) {
        const wrist = this.bones[this.idx[end]], center = A.clone().lerp(B,t);
        const low = center.clone().sub(A), high = center.clone().sub(B), mid = g.position.clone();
        // The bracelet shares the forearm's twist. Fit the oval to the
        // same blended cross section as the skin, including the small
        // contraction of the mesh between wrist and forearm.
        const c = V(), d = V(), inv = Q(), near = t > .85;
        const a = near ? .40 : .46, b = near ? .08 : .05;
        const band = g.quaternion.clone(), x = X.clone().applyQuaternion(band), z = Z.clone().applyQuaternion(band);
        const blend = (v, out) => out.copy(v).multiplyScalar(1 - a - b)
          .addScaledVector(c.copy(v).applyQuaternion(inv),a)
          .addScaledVector(d.copy(v).applyQuaternion(wrist.quaternion),b);
        const right = V(), out = V(), along = V(), frame = new THREE.Matrix4();
        this.bands.push(() => {
          c.copy(low).sub(parent.position).applyQuaternion(inv.copy(parent.quaternion).invert());
          d.copy(high).applyQuaternion(wrist.quaternion).add(wrist.position);
          g.position.copy(mid).multiplyScalar(1 - a - b).addScaledVector(c,a).addScaledVector(d,b);
          blend(x,right); blend(z,out);
          g.scale.set(Math.max(.91, right.length()),1,Math.max(.91, out.length()));
          along.crossVectors(out,right).normalize();
          out.normalize(); right.crossVectors(along,out).normalize();
          g.quaternion.setFromRotationMatrix(frame.makeBasis(right,along,out));
        });
      }
      parent.add(g); g.traverse(o => { o.castShadow = true; });
    };
    on('lowerarm02.L', 'lowerarm01.L', 'wrist.L', .825, (g, dir) => {
      const back = this.hand.L.n.clone().negate(); back.addScaledVector(dir, -back.dot(dir)).normalize();
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir.clone().cross(back), dir, back));
      const band = new THREE.RoundedBoxGeometry(.0077, .0185, .0036, 1, .0007);
      links(g, band, steel, 26, (l, a) => {
        const rx = .0316, rz = .0276;
        l.position.set(Math.sin(a)*rx, 0, Math.cos(a)*rz);
        l.rotation.y = Math.atan2(Math.sin(a)/rx, Math.cos(a)/rz);
      });
      links(g, new THREE.BoxGeometry(.0063,.008,.0013), M(0x888f98, .4, .83), 26, (l, a) => {
        l.position.set(Math.sin(a)*.0334,0,Math.cos(a)*.0294);
        l.rotation.y = a;
      });
      const c = new THREE.Group(); c.position.z = .0297; c.rotation.x = Math.PI / 2; g.add(c);
      const cy = (r, h, y, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 36), m); o.position.y = y; c.add(o); };
      cy(.0195, .010, 0, steel); cy(.0188, .0022, .0058, blk); cy(.0150, .0012, .0068, steel); cy(.0142, .0008, .0074, blk);
      links(c, new THREE.BoxGeometry(.0011,.0004,.0024), lume, 12, (d, a) => {
        d.position.set(Math.sin(a) * .0115, .0079, Math.cos(a) * .0115); d.rotation.y = a;
      });
      links(c, new THREE.BoxGeometry(.00053,.00036,.00112), steel, 60, (d, a) => {
        d.position.set(Math.sin(a) * .01725, .00702, Math.cos(a) * .01725); d.rotation.y = a;
      });
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(.003,.003,.004,16),steel);
      crown.rotation.z = Math.PI/2; crown.position.x = .019; c.add(crown);
      cy(.0017,.001,.0088,steel);
      for (const [a, l] of [[1.1, .008], [-1.18, .012]]) {
        const h = new THREE.Mesh(new THREE.BoxGeometry(.0013, .0005, l), lume);
        h.position.set(Math.sin(a)*l*.4, .0084, Math.cos(a)*l*.4); h.rotation.y = a; c.add(h);
      }
    });
    on('lowerarm02.R', 'lowerarm01.R', 'wrist.R', .88, (g, dir) => {
      g.quaternion.setFromUnitVectors(Y, dir);
      links(g, new THREE.TorusGeometry(.0041, .0011, 6, 12), gold, 34, (l, a, i) => {
        l.scale.set(1.17, .85, 1);
        l.position.set(Math.sin(a) * .030, Math.sin(a) * .0018, Math.cos(a) * .0314);
        l.rotation.set(i % 2 ? Math.PI / 2 : .35, a + Math.PI / 2, 0, 'YXZ');
      });
    });
    on('finger4-1.R', 'finger4-1.R', 'finger4-2.R', .42, (g, dir) => {
      const back = this.hand.R.n.clone().negate(); back.addScaledVector(dir, -back.dot(dir)).normalize();
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir.clone().cross(back), dir, back));
      const r = new THREE.Mesh(new THREE.TorusGeometry(.0102, .0019, 10, 28), gold); r.rotation.x = Math.PI / 2; g.add(r);
      const seal = new THREE.Mesh(new THREE.CylinderGeometry(.007, .0078, .0035, 24), gold);
      seal.rotation.x = Math.PI / 2; seal.position.z = .0115; g.add(seal);
    });
  }

  /** onTee false: ball on the turf, no peg. Puts him back on flat ground: call setFooting after this. */
  setClub(c, onTee = true) {
    // Aiming rotates the group. Keep the solved swing and let setFooting
    // handle the new slope without solving the flat pose again.
    this.back = 1;
    this.resetFooting();
    if (this.spec === c && this.onTee === onTee) return;
    this.onTee = onTee;
    this.spec = c;
    if (this.club) this.group.remove(this.club);
    this.clubs ??= {};
    this.club = this.clubs[c.id] ??= buildClub(c);
    this.group.add(this.club);
    const w = this.w = { driver: 1, wood: .75, hybrid: .5, iron: lerp(.35, .12, (c.loft - 25) / 25), wedge: 0, putter: 0 }[c.type];
    this.T = { top: TOP, hit: HIT, end: END }; this.putting = c.type === 'putter'; if (this.putting) { this.setPutter(c); this.aimClub(); this.flatMiss = this.miss; return; }
    this.stance = lerp(.355, .46, w); this.tee = onTee && { driver: .042, wood: .008, hybrid: .006 }[c.type] || 0;
    // Set the grip first. The shaft length and tee height then determine how
    // far to stand from the ball, without curling the spine to find the grip.
    this.lean = lerp(34, 29, w);
    const bx = lerp(-.01, .17, w);
    const hands = this.address = V(lerp(-.02, -.036, w), lerp(.84, .862, w), lerp(.174, .213, w));
    const drop = hands.y - (this.tee + .03);
    const out = Math.sqrt(c.len ** 2 - drop ** 2 - (bx - hands.x) ** 2);
    this.ball = V(bx, this.tee + .0214, hands.z + out + c.fit.heel);
    this.headAt = this.ball.clone().add(V(-c.fit.back, .004 - (this.tee && c.fit.drop), -c.fit.heel));
    this.keys = K.map(k => this.resolve(k));
    this.aimClub();
    for (const k of this.keys) if (k.t > 1 && k.t < 1.2 && k.t !== HIT) { this.pose(this.key(k.t)); k.h.copy(this.club.position); } // either side of impact: where his arms really get to, so the hands run through evenly
    this.aimClub();
    this.flatMiss = this.miss;
    this.back = 1;
  }
  resetFooting() {
    this.foot = flat;
    this.bend = this.step = 0;
    this.miss = this.flatMiss;
    this.missP = null;
  }
  /** How far the hands are from reaching the grip at address or impact. */
  shortBy() { return Math.max(...[0, this.T.hit].map(t => { this.pose(this.sample(t, 1)); return this.short; })); }
  aimClub() {
    this.missP = null;
    // how far the raw keys miss the ball at address and impact; blended in around those moments so the head sweeps through it at speed
    this.miss = { a: V(), h: V() }; if (!this.putting) for (const [n, t] of [['a', 0], ['h', HIT]]) { this.pose(this.key(t)); this.miss[n] = this.headAt.clone().sub(this.foot.on ? this.wantTip : this.headTip); }
    // Rest the driver on the turf behind the tee. At impact it sweeps up to ball height.
    if (this.tee && this.spec.type === 'driver') this.miss.a.add(V(-.044, -.021, 0));
  }
  /** Middle of each foot, local [x, z]. */
  feet() { const x = this.stance / 2 + .04; return { L: [x + .017, .05], R: [-x - .007, .05] }; }
  /** Ground height under each foot relative to the ground at the ball. The ground is taken as the plane through the three points. */
  setFooting(l = 0, r = 0) {
    if (Math.abs(l) + Math.abs(r) <= 1e-4) return this.resetFooting();
    const { L, R } = this.feet(), { x, z } = this.ball, sx = (l - r) / (L[0] - R[0]);
    this.foot = { L: l, R: r, sx, sz: (l - sx * (L[0] - x)) / (L[1] - z), on: true };
    const short = k => { // k: steps in towards the ball, and from 1 on bends down too, until both hands get to the grip
      this.step = .26 * Math.min(k, 1); this.bend = 34 * Math.max(0, k - 1); this.aimClub(); return this.shortBy();
    };
    if (short(0) > 1e-4) { let a = 0, b = 2; for (let i = 0; i < 8; i++) { const c = (a + b) / 2; if (short(c) > 1e-4) a = c; else b = c; } short(b); } this.back = 1;
  }
  /** Turn a key with symbolic positions into plain numbers for the current club. */
  resolve(k) {
    const o = { t: k.t, p: V(...k.p) };
    for (const n of NUM) o[n] = k[n];
    if (k.t < 1.3) {
      // Hinge from the hips. The pelvis and chest turn independently but
      // keep the same forward tilt at address, with a small dip into impact.
      o.cl += this.lean - K[0].cl;
      o.pl += this.lean - K[0].pl + 1;
      o.p.y += .029 - lerp(.044, .009, this.w) * smooth(k.t, .96, 1.12);
    }
    if (k.h === 'ball') o.h = this.address.clone();
    else if (k.h === 'hit') o.h = this.address.clone().add(V(lerp(.112, .070, this.w), .055, .01));
    else o.h = V(...k.h);
    const s = typeof k.s === 'string' ? this.headAt.clone().sub(o.h).normalize() : V(...k.s).normalize(); o.q = basis(s, V(...k.f)); return o;
  }
  /** Pose parameters at time t on the club's timeline T. p = how far back this swing went (0..1); left out, it is what
      the last backswing sample was, so a game that scrubs sample(p * T.top) and then plays on gets a through swing to match. */
  sample(t, p) {
    const { top, hit, end } = this.T; t = clamp(t, 0, end); if (t < top) this.back = t / top; else if (this.back < .02) this.back = 1; p ??= this.back; // straight from address into the downswing: a full one
    if (this.putting) return this.putt(t, p);
    const o = t < top || p > .93 ? this.key(t) : this.partial(t, p);
    // Sample the cloth response from swing time, so scrubbing or slow
    // playback gives the same folds as the live swing at any frame rate.
    if (t > top) {
      const dt = t - hit, after = Math.max(0, dt);
      o.drag = smooth(p, .14, .94) * smooth(t, top, hit) *
        Math.cos(after * 16) * Math.exp(-after * 5.3) * (1 - smooth(t, 1.69, end));
    }
    return o;
  }
  /** Move with the player's delivery. Coordinate the wrist release, shoulders and
   * recovery with the calculated spin axis, keeping the clubhead pinned at impact. */
  through(t, p, shot) {
    const o = this.sample(t, p);
    if (this.putting || !shot) return o;
    const dt = t - this.T.hit, lift = smooth(dt, 0, .34);
    const curve = clamp((shot.axis || 0) / 20, -1, 1);
    const miss = Math.min(1, Math.hypot(shot.o.toe || 0, shot.o.high || 0) * 1.7);
    const w = lift * smooth(p, .1, .72);
    o.cy += (curve * 9 - miss * 8) * w;
    o.py -= miss * w * 5;
    o.p.x -= miss * w * .023;
    o.h.y += (.10 * curve - .145 * miss) * w;
    o.h.z -= curve * .085 * w;
    o.q.premultiply(Q().setFromAxisAngle(Y, (-curve * .28 + miss * .22) * w));
    o.q.multiply(Q().setFromAxisAngle(X, (curve * .35 + Math.sin(32 * dt) * miss * .15 * Math.exp(-dt * 6)) * smooth(dt, 0, .09)));
    o.heel *= 1 - .20 * miss * lift;
    o.r = clamp(o.r - .06 * w * miss, .52, 1);
    o.smile = lerp(this.smile, miss > .55 ? 0 : shot.o.pure ? .4 : .14, lift * (1 - smooth(dt, .5, .85)));
    return o;
  }
  /** Latest timeline time to play to after a swing of this power: short swings already settle by themselves in sample(). */
  finish() { return this.T.end; }
  /** Chips and pitches: from where the club stopped down the last part of the downswing, quieter body, finish to match. */
  partial(t, p) {
    const g = smooth(p, .5, .93), [a, b, i] = p < .35 ? [HIT, 1.075, p / .35] : p < .65 ? [1.075, .985, (p - .35) / .3] : [.985, TOP, (p - .65) / .35], span = HIT - lerp(a, b, i), e = lerp(2, 1, g), u = (t - TOP) / (HIT - TOP);
    const L = lerp(.05, .5, smooth(p, .2, .9)), v = span * e / (HIT - TOP), tt = u <= 1 ? HIT - span * (1 - u ** e) : HIT + L * (1 - Math.exp((HIT - t) * v / L));
    const o = this.key(Math.min(END, lerp(tt, t, g))), k = this.keys[0], body = lerp(.3, 1, smooth(p, 0, .85)); o.p.multiplyScalar(body);
    for (const n of ['py', 'pl', 'ps', 'cy', 'cl', 'cs', 'heel', 'lh']) o[n] = lerp(k[n], o[n], body);
    const { miss, missP } = this; if (missP?.p !== p) { this.missP = { p, v: miss.h }; this.pose(this.partial(HIT, p)); this.missP.v = this.headAt.clone().sub(this.foot.on ? this.wantTip : this.headTip).add(miss.h); } // the quieter body moves the hands a little
    o.fix.addScaledVector(this.missP.v.clone().sub(miss.h), 1 - smooth(Math.abs((u <= 1 ? tt : t) - HIT), 0, .16));
    if (u > 1) o.lk = Math.max(o.lk, smooth(t, HIT + .2, HIT + .65) * .95); return u < .7 ? Golfer.mix(this.key(p * TOP), o, smooth(u, 0, .7)) : o;
  }
  setPutter(c) {
    this.T = { top: .55, hit: .95, end: 1.9 }; this.stance = .27; this.tee = 0; this.ball = V(.03, .0214, .459 + c.fit.heel);
    this.headAt = this.ball.clone().add(V(-c.fit.back, 0, -c.fit.heel)); const l = c.lie * rad, s = V(-.012, -Math.sin(l), Math.cos(l)).normalize();
    this.address = this.headAt.clone().addScaledVector(s, -c.len); this.keys = [];
  }
  /** Putting stroke, p = length. Shoulders, arms and putter rock as one about the base of the neck; the head path is given, the hands follow it. */
  putt(t, p) {
    const { top, hit, end } = this.T, A = .44 * Math.max(p, .03), w = 3.4, v = A * Math.PI / 2 / (hit - top), s = Math.max(0, t - hit) * w;
    const x = t <= top ? -A * Math.min(1, t / top / Math.max(p, .03)) : t <= hit ? -A * Math.cos((t - top) / (hit - top) * Math.PI / 2) : v / w * Math.sin(Math.min(s, Math.PI / 2));
    const up = smooth(t, 1.25, end), th = Math.asin(x / 1.31) / rad, gap = .007 * clamp((hit - t) / (hit - top), 0, 1);
    const tip = this.headAt.clone().add(V(x - gap, .0015 + x * x / 5.2, -x * x * .13)), h = this.address.clone().add(V(x * .39, 0, -x * x * .05)), d = tip.clone().sub(h).normalize();
    const [hip, turn, shift] = window.SwingCapture ? captured(SwingCapture.putt, t) : [0, 0, 0];
    const f = V(1, 0, -x * .26).applyAxisAngle(Z, Math.atan2(d.x, -d.y)); // square to a slightly curved path, lofted by the rock of the shoulders
    return { p: V(x * -.03 + shift * p * .45, 0, 0), h: tip.clone().addScaledVector(d, -this.spec.len), q: basis(d, f), tip, fix: V(), near: 1, py: th * .06 + hip * p * .18, pl: 35 - 2 * up, ps: 0, cy: th * 1.12 + turn * p * .26, cl: 38 - 2 * up, cs: 4, r: 1, heel: 0, lk: up * .95, lh: 0, bend: this.bend };
  }
  /** Pose of the full swing at time t (cubic Hermite through the keys). */
  key(t) {
    const k = this.keys; t = clamp(t, 0, END); let i = 0; while (i < k.length - 2 && t > k[i + 1].t) i++;
    const a = k[Math.max(0, i - 1)], b = k[i], c = k[i + 1], d = k[Math.min(k.length - 1, i + 2)], dt = c.t - b.t, u = (t - b.t) / dt, u2 = u * u, u3 = u2 * u;
    const still = k => k.t === 0 || k.t === TOP || k.t === END;
    const H = (A, B, C, D) => { const m0 = still(b) ? 0 : (C - A) / (c.t - a.t) * dt, m1 = still(c) ? 0 : (D - B) / (d.t - b.t) * dt; return (2 * u3 - 3 * u2 + 1) * B + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * C + (u3 - u2) * m1; };
    const o = { p: V(), h: V(), q: Q() }; NUM.forEach(n => o[n] = H(a[n], b[n], c[n], d[n]));
    for (const n of ['p', 'h']) for (const x of 'xyz') o[n][x] = H(a[n][x], b[n][x], c[n][x], d[n][x]);
    // Blend measured shifts and rotations with the calibrated club delivery.
    // Keep the wrist path fixed around contact so every club still meets the ball.
    if (window.SwingCapture) {
      const [hips, shoulders, shift, lift, lateral, height, heel] = captured(SwingCapture.full, t);
      const open = smooth(Math.abs(t - HIT), .01, .16);
      const k = smooth(t, 0, .21) * (.30 + .70 * open);
      // Scale the backswing to the hard 5-iron rotation means of the
      // professional group in Meister et al., Table 3. The hips unwind first.
      const transition = smooth(t, .93, 1.16);
      const pelvis = hips * lerp(46 / 51, 1, transition);
      const torso = shoulders * lerp(99 / 78, .89, transition);
      o.py = lerp(o.py, pelvis, .71 * k);
      o.cy = lerp(o.cy, torso, .68 * k);
      const hit = 1 - smooth(Math.abs(t - HIT), .002, .085);
      o.cy = lerp(o.cy, o.py - 33, hit);
      o.p.x = lerp(o.p.x, shift * (shift < 0 ? .32 : .76), .55 * k);
      o.p.y += clamp(lift, -.014, .012) * k;
      o.heel = lerp(o.heel, Math.max(0, heel * 1.21), .63 * k);
      const hand = k * open * .32;
      o.h.x = lerp(o.h.x, this.address.x + lateral * 1.27, hand);
      o.h.y = lerp(o.h.y, this.address.y + height * 1.12, hand);
    }
    const near = (q, r) => q.dot(r) < 0 ? new THREE.Quaternion(-q.x, -q.y, -q.z, -q.w) : q, qb = b.q, qa = near(a.q, qb), qc = near(c.q, qb), qd = near(d.q, qc);
    for (const x of 'xyzw') o.q[x] = H(qa[x], qb[x], qc[x], qd[x]); o.q.normalize();
    const w = smooth; o.near = 1 - w(Math.min(t, Math.abs(t - HIT)), .03, .16); o.fix = this.miss.a.clone().multiplyScalar(1 - w(t, 0, .25)).addScaledVector(this.miss.h, 1 - w(Math.abs(t - HIT), 0, .16)); o.bend = this.bend * (1 - w(t, 1.2, 1.6)); return o;
  }
  static mix(a, b, u) { const o = { drag: lerp(a.drag || 0, b.drag || 0, u), p: a.p.clone().lerp(b.p, u), h: a.h.clone().lerp(b.h, u), q: a.q.clone().slerp(b.q, u), fix: a.fix.clone().lerp(b.fix, u), near: lerp(a.near || 0, b.near || 0, u), bend: lerp(a.bend || 0, b.bend || 0, u), tip: a.tip && b.tip && a.tip.clone().lerp(b.tip, u) }; NUM.forEach(n => o[n] = lerp(a[n], b[n], u)); return o; }

  place(name) { const i = this.idx[name], p = this.rest[i].parent, a = this.rest[p].head, b = this.rest[i].head; return this.pos[i].set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).applyQuaternion(this.world[p]).add(this.pos[p]); }
  /** live: {lookAt, lookW} lets the game steer his head */
  pose(o, live = {}) {
    this.twist.value = clamp((o.cy - o.py) / 45, -1, 1);
    this.fabricSwing.value = o.drag || 0;
    if (this.mesh.bare) { this.mesh.bare.visible = !!o.stand; this.mesh.glove.visible = !o.stand; }
    this.club.visible = !o.stand;
    const U = this.foot.on && this.foot, m = U ? (U.L + U.R) / 2 : 0; this.last = o;
    if (U) { const a = Math.atan(U.sx) / rad, f = clamp(m * 38, -11, 15) + (o.bend || 0); o = { ...o, pl: o.pl + f * .6, cl: o.cl + f, ps: o.ps + a * .3, cs: o.cs + a * .5 }; } // lean with the slope, bend to a low ball
    const { idx, world, pos, rest } = this, W = (n, q) => world[idx[n]].copy(q), E = (l, s, y) => Q().setFromAxisAngle(X, l * rad).multiply(Q().setFromAxisAngle(Z, s * rad)).multiply(Q().setFromAxisAngle(Y, y * rad));
    const Qp = E(o.pl, o.ps, o.py), Qc = E(o.cl + Math.sin(this.time * 1.5) * .3, o.cs, o.cy), root = this.R('root'), putt = this.putting && !o.stand;
    const sink = o.stand ? .055 : putt ? .006 : .037;
    const hinge = o.stand ? .28 : putt ? .20 : .15;
    pos[0].set(o.p.x, root.y - sink + o.p.y, root.z - hinge * Math.sin(o.pl * rad) + o.p.z + .02);
    W('root', Qp);
    const y0 = pos[0].y, feet = { L: this.footAt(o, 'L'), R: this.footAt(o, 'R') };
    // Keep weight on the turf throughout the turn. On flat lies the
    // trail leg used to run out of reach and lift the entire shoe.
    if (U) {
      pos[0].y += m - Math.max(0, m) * .3 - (o.bend || 0) * .004;
      pos[0].z += this.step;
    }
    const maxLeg = (this.legLen[0] + this.legLen[1]) * (U ? .978 : .998);
    for (const side of 'LR') {
      const h = this.R('upperleg01.' + side).sub(root).applyQuaternion(Qp), a = feet[side].ankle;
      const height = Math.sqrt(Math.max(.1, maxLeg**2 - (pos[0].x+h.x-a.x)**2 - (pos[0].z+h.z-a.z)**2));
      pos[0].y = Math.min(pos[0].y, a.y - h.y + height);
    }
    ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'].forEach((n, i) => { this.place(n); W(n, Qp.clone().slerp(Qc, [.12, .34, .58, .82, 1][i])); });

    // head: watches the ball, then follows the shot
    const hp = this.place('neck01').clone().add(V(0, .16, .02).applyQuaternion(Qc)), lw = live.lookW || 0;
    const look = this.ball.clone().sub(hp).normalize().lerp(V(1, .10, .12 - .1 * o.lk), o.lk).normalize(); if (live.lookAt) look.lerp(live.lookAt.clone().sub(hp).normalize(), lw).normalize();
    // Let the eyes finish looking down. Keep the base of the neck in line
    // with the torso, then allow the neck to turn as the shot leaves.
    const hz = look.clone(), turn = Math.max(o.lk, lw);
    hz.z += (putt ? .45 : .365) * (1 - o.lk) * (1 - lw);
    hz.normalize();
    const hx = V(-.05 * (1 - turn), 1, 0).cross(hz).normalize();
    let Qh = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(hx, hz.clone().cross(hx), hz));
    const resting = o.stand && !window.Wardrobe?.open;
    // Brief glances have a fast eye movement and a slower head turn.
    // Leave the swing's ball tracking and the wardrobe turntable alone.
    const cycle = this.time % 9.7;
    const glance = resting ? smooth(cycle, 4.72, 4.82) * (1 - smooth(cycle, 5.67, 5.80)) : 0;
    if (o.stand) {
      const shift = resting ? smooth(cycle, 4.78, 5.26) * (1 - smooth(cycle, 5.75, 6.3)) : 0;
      const tilt = resting ? .024 * Math.sin(this.time * 1.27) - .022 * shift : 0;
      Qh.multiply(Q().setFromAxisAngle(Z, .075 + tilt))
        .multiply(Q().setFromAxisAngle(Y, -.038 - .095 * shift))
        .multiply(Q().setFromAxisAngle(X, (this.alt ? .008 : -.029) + .58 * tilt));
    }
    if (o.nod) Qh.multiply(Q().setFromAxisAngle(Y, o.shake * rad)).multiply(Q().setFromAxisAngle(X, o.nod * rad));
    const ang = angle(Qc.clone().invert().multiply(Qh)), mx = 78 * rad; if (ang > mx) Qh = Qc.clone().slerp(Qh, mx / ang);
    const neck = Qc.clone().multiply(Q().setFromAxisAngle(X, -6 * rad * (1 - turn)));
    const headTurn = lerp(.08, .25, turn);
    ['neck01', 'neck02', 'neck03'].forEach((n, i) => {
      this.place(n);
      W(n, neck.clone().slerp(Qh, (i + 1) * headTurn));
    });
    this.place('head'); W('head', Qh);
    this.place('jaw'); W('jaw', Qh);
    const gaze = look.clone().applyQuaternion(Qh.clone().invert());
    if (resting) {
      gaze.x -= .23 * glance + .018 * Math.sin(this.time * 3.13);
      gaze.y += .031 * glance + .009 * Math.sin(this.time * 2.41);
    }
    gaze.z = Math.max(gaze.z, .75);
    // A near target requires a small inward rotation of each eye.
    const convergence = o.stand ? .009 : .016 * (1 - turn);
    for (const e of ['eye.L','eye.R']) {
      this.place(e);
      const dir = gaze.clone();
      dir.x += e === 'eye.L' ? -convergence : convergence;
      if (this.alt && o.stand) dir.y += .027;
      W(e, Qh.clone().multiply(Q().setFromUnitVectors(Z, dir.normalize())));
    }

    // shoulder girdle leans towards the hands
    const H = o.h.clone(), clav = s => {
      const n = 'clavicle.' + s; this.place(n); const a0 = this.R('lowerarm01.' + s).sub(this.R(n)).normalize(), want = H.clone().sub(pos[idx[n]]).normalize().applyQuaternion(Qc.clone().invert()), q = Q().setFromUnitVectors(a0, want), a = Math.max(angle(q), .01);
      W(n, Qc.clone().multiply(Q().slerp(q, Math.min(.2, 14 * rad / a)))); this.place('shoulder01.' + s); W('shoulder01.' + s, Qc.clone().multiply(Q().slerp(q, Math.min(.36, 30 * rad / a)))); return this.place('upperarm01.' + s);
    };
    const sh = { L: clav('L'), R: clav('R') };
    // the hands ride a sphere about the lead shoulder; at address and impact the clubhead is pinned to the ball
    const reach = this.armLen.L[0] + this.armLen.L[1] + .075; H.lerp(H.clone().sub(sh.L).setLength(reach * o.r).add(sh.L), 1 - (o.near || 0));
    if (U) H.z += this.step, H.y += (pos[0].y - y0) * lerp(1, .45, o.near || 0);
    let q = o.q;
    const S = V(1).applyQuaternion(q), F = V(0, 1).applyQuaternion(q), choke = clamp(-m * .25, 0, .07);
    const hold = s => { // each hand is rigid with the club: wrist offset from the butt plus hand orientation
      const lead = s === 'L', k = lead ? 1 : -1, n = Y.clone().applyQuaternion(q).multiplyScalar(-k).applyAxisAngle(S, (putt ? lead ? -12 : -18 : lead ? -10 : -29) * rad), phi = (putt ? 56 : lead ? 35 : 59) * rad, side = S.clone().cross(n).multiplyScalar(k);
      const f = side.clone().multiplyScalar(Math.cos(phi)).addScaledVector(S, Math.sin(phi)), c = S.clone().multiplyScalar(Math.cos(phi)).addScaledVector(side, -Math.sin(phi));
      return { q: this.handQ(s, f, c), off: S.clone().multiplyScalar((lead ? .077 : .137) + choke).addScaledVector(n, -.030).addScaledVector(f, -.082).addScaledVector(Z.clone().applyQuaternion(q), lead ? 0 : .005), max: (this.armLen[s][0] + this.armLen[s][1]) * .992 };
    };
    let grips = { L: hold('L'), R: hold('R') };
    // keep the club within reach of both arms
    const within = n => { for (let i = 0; i < n; i++) for (const s of 'RL') { const d = H.clone().add(grips[s].off).sub(sh[s]), over = d.length() - grips[s].max; if (over > 0) H.addScaledVector(d.normalize(), -over); } };
    const L = this.spec.len; if (!U || !o.tip) within(12);
    this.short = 0;
    if (U || o.tip || o.fix.lengthSq() > 1e-8) { // the club head follows the slope near the ground, then hands and shaft settle so that it is also within reach
      const tip = o.tip ? o.tip.clone() : H.clone().addScaledVector(S, L), G = this.foot, g = () => G.sx * (tip.x - this.ball.x) + G.sz * (tip.z - this.ball.z); tip.y += g() * (1 - smooth(tip.y, .1, 1)); const clear = () => { if (!o.tip) tip.y = Math.max(tip.y, g() + .022); }; clear(); tip.add(o.fix); clear(); this.wantTip = tip;
      for (let i = 0; i < 10; i++) { const d = tip.clone().sub(H).normalize(); H.copy(tip).addScaledVector(d, -L); q = basis(d, F); S.copy(d); grips = { L: hold('L'), R: hold('R') }; if (i < 9) within(2); }
      this.short = Math.max(...['L', 'R'].map(s => H.clone().add(grips[s].off).distanceTo(sh[s]) - grips[s].max));
      if (this.short > 1e-4) for (let i = 0; i < 4; i++) { within(4); const d = tip.clone().sub(H).normalize(); q = basis(d, F); S.copy(d); grips = { L: hold('L'), R: hold('R') }; } // too far: the head gives way, not the hands
    }
    this.club.position.copy(H); this.club.quaternion.copy(q); this.headTip = H.clone().addScaledVector(S, this.spec.len);
    if (o.stand && !window.Wardrobe?.open) this.crossedArms(sh, Qc); else if (o.stand) this.standArms(sh, Qc); else if (o.free) this.freeArms(o, sh, Qc); else for (const s of 'LR') {
      const pole = putt ? V(s === 'L' ? .32 : -.32, -.3, -1) : s === 'L' ? V(lerp(-.25, .5, o.lk), -1, lerp(.1 - .5 * (o.near || 0), -.35, o.lk)) : V(lerp(-.45, .55, o.lk), -1, lerp(-.28, .25, o.lk));
      if (!putt) pole.lerp(V(s === 'L' ? .28 : -.45, -.38, -.96), (o.near || 0) * (1 - o.lk));
      this.arm(s, sh[s], H.clone().add(grips[s].off), pole, grips[s].q, Qc); this.wrapClub(s, grips[s].q, q, choke);
    }

    // legs: lead foot planted, trail foot rolls up onto the toe
    for (const s of 'LR') { const n = x => x + '.' + s, { yaw, ankle, Qf, Qy } = feet[s]; this.place(n('pelvis')); W(n('pelvis'), Qp); this.leg(s, this.place(n('upperleg01')), ankle, Qp, yaw, Qf, Qy); }
    for (let i = 0; i < this.bones.length; i++) { const b = this.bones[i], p = rest[i].parent; if (p < 0) { b.position.copy(pos[0]); b.quaternion.copy(world[0]); } else b.quaternion.copy(world[p]).invert().multiply(world[i]); }
    // Preserve the solved endpoints after splitting twist between the two
    // bones of each limb. Otherwise the hands drift and the heel slides.
    for (const { start, mid, end } of this.segments) {
      const delta = this.endpoint.copy(this.bones[mid].position).applyQuaternion(world[start]).add(pos[start]);
      this.bones[end].position.copy(pos[end]).sub(delta).applyQuaternion(this.inverse.copy(world[mid]).invert());
    }
    if (o.ease < 1) { // arms and head come over from the pose he was in; the club stays in the left hand
      const now = this.inHand(), { q, held } = this.snap; for (const i of this.upper) this.bones[i].quaternion.copy(q[i].clone().slerp(this.bones[i].quaternion, o.ease));
      const w = this.wristL(); this.club.position.copy(held.p.clone().lerp(now.p, o.ease).applyQuaternion(w.q).add(w.p)); this.club.quaternion.copy(w.q).multiply(held.q.clone().slerp(now.q, o.ease));
    }
    for (const align of this.bands) align();
    for (const s of 'LR') { // contact shadows: under the middle of the shoe, at ground height, fading as the heel comes up
      const c = this.contact[s], { ankle, Qf } = feet[s], U = this.foot, f = this.R('toe1-1.' + s).sub(this.R('foot.' + s)).applyQuaternion(Qf), lift = s === 'L' ? o.lh : o.heel;
      c.position.set(ankle.x + f.x * .45, (U.on ? U[s] + U.sz * this.step : 0) + .004, ankle.z + f.z * .45); c.quaternion.setFromAxisAngle(Y, Math.atan2(f.x, f.z)); if (U.on) c.quaternion.premultiply(Q().setFromUnitVectors(Y, V(-U.sx, 1, -U.sz).normalize())); /* lies on the slope */ c.material.opacity = .6 * clamp(1 - (lift || 0) / .1, 0, 1); c.visible = c.material.opacity > .01;
    }
    const expression = clamp(lerp(this.smile, o.smile ?? this.smile, o.ease ?? 1) + .017 * Math.sin(this.time * 2.4) - .23 * glance, 0, 1);
    // Custom faces use a closed-lip smile. The authored corner pull is
    // stronger than Matt's open grin and takes less movement at rest.
    const smile = this.alt ? expression * (.56 + .35 * expression) : expression;
    const attentive = resting ? smooth(cycle, 5.74, 6.19) * (1 - smooth(cycle, 6.3, 7.12)) : 0;
    const brow = o.stand ? .15 + .14 * Math.sin(this.time * 1.6) + .61 * attentive
      : clamp(-.46 + .38 * turn + .54 * expression - (o.nod || 0) * .017, -.86, .8);
    const squint = o.stand ? .035 * glance + (this.alt ? .062 : .035) * smile : .15 * turn * (1 - expression);
    const blink = squint + (1 - squint) * (this.blinkV || 0);
    for (const m of this.expressionMeshes) {
      m.morphNames.forEach((n, i) => {
        m.morphTargetInfluences[i] = n === 'smile' ? smile : n === 'brow' ? brow : blink;
      });
    }
    this.mats.face.smile.value = clamp(this.mesh.face.morphTargetInfluences[0], 0, 1);
  }
  /** Where a foot goes for pose o: lead foot planted, trail foot up on the toe by o.heel, both flat on the slope. */
  footAt(o, s) {
    const lead = s === 'L', n = x => x + '.' + s, heel = lead ? o.lh : o.heel, flare = lead ? 20 : -8;
    // Let the trail foot roll onto the ball of the foot as the hips open.
    const release = lead ? 0 : smooth(heel, .08, .183);
    const yaw = (lead ? 20 : lerp(-8, 63, clamp(o.heel / .185, 0, 1))) * rad;
    const bx = (lead ? 1 : -1) * ((o.stand ? .20 : this.stance) / 2 + .04) + Math.sin(flare * rad) * .15 + release * .032;
    const bz = Math.cos(flare * rad) * .15 - .01;
    const toe = this.R(n('toe1-1')), fr = toe.clone().sub(this.R(n('foot'))), Qy = Q().setFromAxisAngle(Y, yaw - Math.atan2(fr.x, fr.z)), Qf = Q().setFromAxisAngle(V(1).applyAxisAngle(Y, yaw), heel / .185 * (60 + 10 * release) * rad).multiply(Qy);
    const ankle = V(bx, toe.y, bz).sub(fr.applyQuaternion(Qf)), U = this.foot;
    if (U.on) { const t = Q().setFromUnitVectors(Y, V(-U.sx, 1, -U.sz).normalize()), [x, z] = this.feet()[s], c = V(x, 0, z); ankle.sub(c).applyQuaternion(t).add(c); ankle.y += U[s] + U.sz * this.step; ankle.z += this.step; Qf.premultiply(t); Qy.premultiply(t); }
    return { yaw, ankle, Qf, Qy };
  }
  /** two-bone IK: returns [mid joint, clamped end] */
  solve(a, c, l0, l1, pole) {
    const d = c.clone().sub(a), D = clamp(d.length(), Math.abs(l0 - l1) + .01, (l0 + l1) * .9995); d.normalize();
    const x = (l0 * l0 - l1 * l1 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l0 * l0 - x * x)), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    return [a.clone().addScaledVector(d, x).addScaledVector(p, h), a.clone().addScaledVector(d, D)];
  }
  arm(s, sh, wrist, pole, Qw, Qc) {
    const { idx, world, pos } = this, n = x => x + '.' + s, [el, wr] = this.solve(sh, wrist, ...this.armLen[s], pole), perp = (a, d) => a.clone().addScaledVector(d, -a.dot(d)).normalize();
    const u0 = this.R(n('lowerarm01')).sub(this.R(n('upperarm01'))).normalize(), f0 = this.R(n('wrist')).sub(this.R(n('lowerarm01'))).normalize(), u = el.clone().sub(sh).normalize(), f = wr.clone().sub(el).normalize();
    const b0 = perp(f0, u0), b = perp(pole.clone().negate(), u), full = basis(u, b).multiply(basis(u0, b0).invert()), swing = Qc.clone().premultiply(Q().setFromUnitVectors(u0.clone().applyQuaternion(Qc), u));
    world[idx[n('upperarm01')]].copy(swing).slerp(full, .28); this.place(n('upperarm02')); world[idx[n('upperarm02')]].copy(swing).slerp(full, .955);
    // Transport the upper-arm frame around the elbow's axis. Projecting
    // the upper-arm normal onto the forearm instead reverses its sign as
    // soon as the elbow bends past 90 degrees.
    const transported = u.clone().cross(b).cross(f).normalize();
    const Qe = basis(f, transported).multiply(basis(f0, perp(b0, f0)).invert());
    const c = this.hand[s].c, Qt = basis(f, perp(c.clone().applyQuaternion(Qw), f)).multiply(basis(f0, perp(c, f0)).invert());
    pos[idx[n('lowerarm01')]].copy(el); world[idx[n('lowerarm01')]].copy(Qe).slerp(Qt, .23); this.place(n('lowerarm02')); world[idx[n('lowerarm02')]].copy(Qe).slerp(Qt, .8);
    const hinge = idx[n('lowerarmHinge')];
    pos[hinge].copy(el);
    world[hinge].slerpQuaternions(full, Qe, .5);
    pos[idx[n('wrist')]].copy(wr); world[idx[n('wrist')]].copy(Qw);
  }
  handQ(s, f, c) { const h = this.hand[s], B = (x, y) => Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); return B(f, c).multiply(B(h.f, h.c).invert()); }
  /** One forearm rests above the other, with the upper hand on the opposite sleeve. */
  crossedArms(sh, Qc) {
    const center = sh.L.clone().lerp(sh.R, .5);
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const upper = s === 'L';
      const wrist = center.clone().add(V(-k * (upper ? .068 : .055), upper ? -.114 : -.172, upper ? .215 : .162).applyQuaternion(Qc));
      const f = V(-k, upper ? .17 : .23, upper ? -.31 : -.61).normalize().applyQuaternion(Qc);
      const c = V(.24 * k, 1, .085).applyQuaternion(Qc);
      c.addScaledVector(f, -c.dot(f)).normalize();
      const q = this.handQ(s, f, c);
      this.arm(s, sh[s], wrist, V((upper ? .4 : .285) * k, -1, upper ? .55 : .68).applyQuaternion(Qc), q, Qc);
      this.grip(s, q, upper ? .205 : .25);
    }
  }
  /** Both arms hanging easily at his sides, breathing a little. */
  standArms(sh, Qc) {
    const sway = .004 * Math.sin(this.time * 1.5);
    for (const [n, k, curl] of [['L', 1, .14], ['R', -1, .18]]) { const f = V(-.075 * k, -1, .17).normalize(), c = V(-.25 * k, .11, .97); c.addScaledVector(f, -c.dot(f)).normalize(); const q = this.handQ(n, f, c); this.arm(n, sh[n], sh[n].clone().add(V(.111 * k, -.506, .072 + sway * k)), V(.34 * k, -.2, -1), q, Qc); this.grip(n, q, curl); }
  }
  /** Left wrist by forward kinematics, and the club as held in it. */
  wristL() { const p = V(), q = Q(); for (let b = this.bones[this.idx['wrist.L']]; b.isBone; b = b.parent) { p.applyQuaternion(b.quaternion).add(b.position); q.premultiply(b.quaternion); } return { p, q }; }
  inHand() { const w = this.wristL(), i = w.q.clone().invert(); return { p: this.club.position.clone().sub(w.p).applyQuaternion(i), q: i.clone().multiply(this.club.quaternion) }; }
  /** Club hanging in the left hand; the right arm goes to o.free = { w: wrist from the shoulder, palm, curl }. */
  freeArms(o, sh, Qc) {
    const y = Math.min(.93, .70 / this.spec.len), S = V(.45, -y / Math.sqrt(1 - y * y) * .75, .6).normalize(), F = V(1, 0, -.35), f = V(), c = V(), n = V(-1, 0, .1);
    F.addScaledVector(S, -F.dot(S)).normalize(); n.copy(F).negate().applyAxisAngle(S, -24 * rad); const side = S.clone().cross(n); f.copy(side).multiplyScalar(Math.cos(.52)).addScaledVector(S, Math.sin(.52)); c.copy(S).multiplyScalar(Math.cos(.52)).addScaledVector(side, -Math.sin(.52));
    const w = sh.L.clone().add(V(.15, -.455, .13)); let q = this.handQ('L', f, c); this.arm('L', sh.L, w, V(.35, -.2, -1), q, Qc); this.grip('L', q);
    this.club.position.copy(w).addScaledVector(S, -.062).addScaledVector(n, .030).addScaledVector(f, .082); this.club.quaternion.copy(basis(S, F));
    const { palm, curl } = o.free, wr = sh.R.clone().add(o.free.w), pole = V(-.55, -.8, -.75), [el] = this.solve(sh.R, wr, ...this.armLen.R, pole); f.copy(wr).sub(el).normalize(); n.copy(palm).addScaledVector(f, -palm.dot(f)).normalize();
    q = this.handQ('R', f, f.clone().cross(n)); this.arm('R', sh.R, wr, pole, q, Qc); this.grip('R', q, curl);
  }
  /** Starts (or goes on with) a reaction from whatever pose he is in, feet where they are. */
  react(t, kind, o) {
    if (kind !== this.actK || !(t >= this.actT)) { this.snap = { o: this.last, q: this.bones.map(b => b.quaternion.clone()), held: this.inHand() }; this.actK = kind; } this.actT = t;
    const a = this.snap.o, e = smooth(t, 0, .5); for (const n of NUM) o[n] = lerp(a[n], o[n] ?? 0, e); o.p = a.p.clone().lerp(o.p, e); return { h: V(0, .8, .3), q: Q(), fix: V(), near: 1, ease: e, ...o };
  }
  /** Fist pump with the free hand, t 0..2.2 s; pass the result to pose(). */
  celebrate(t) {
    const K = [[0, -.10, -.46, .08, 0], [.46, .02, -.07, .33, 1], [.66, -.05, -.27, .25, 1], [.86, .01, -.15, .31, 1], [1.02, -.05, -.26, .25, 1], [1.6, -.04, -.24, .26, 1], [2.2, -.09, -.45, .10, 0]]; t = clamp(t, 0, 2.2);
    let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], u = smooth(t, a[0], b[0]), [, x, y, z, k] = a.map((v, j) => lerp(v, b[j], u)), dip = Math.exp(-(((t - .68) / .13) ** 2)) + .6 * Math.exp(-(((t - 1.04) / .13) ** 2));
    return this.react(t, 'celebrate', { p: V(.02, .035 - .03 * dip, 0), py: 16, pl: 5 + 3 * dip, cy: 30 + 4 * dip, cl: 6 + 8 * dip, cs: 2, lk: .95, smile: .95, free: { w: V(x, y, z), palm: V(1, .1 * k, -.75 * k), curl: lerp(.45, 1.15, k) } });
  }
  /** Missed it: the head drops, shoulders sag. t 0..2.2 s */
  wince(t) {
    const d = smooth(t, .15, .6) * (1 - .55 * smooth(t, 1.5, 2.2)); return this.react(t, 'wince', { p: V(.01, .025, 0), py: 14, pl: 6, cy: 24, cl: 8 + 9 * d, cs: 1, lk: .95, nod: 34 * d, shake: 7 * d * Math.sin(Math.max(0, t - .6) * 6.5) * (1 - smooth(t, 1.3, 1.9)), smile: 0, free: { w: V(-.09, -.46, .07), palm: V(1, 0, -.1), curl: .45 } });
  }
  stand() { return { p: V(0, .045, .02), h: V(0, .8, .3), q: Q(), fix: V(), stand: 1, py: -6, pl: 2, ps: 0, cy: -5, cl: 2, cs: 2.4, r: 1, heel: 0, lk: 1, lh: 0 }; }
  // The wrist and handle move together, so solve only once per grip.
  // Rotate each joint into place without changing its length. The resulting
  // rotations live in club space and follow every clubface and wrist angle.
  wrapClub(side, wrist, shaft, choke) {
    const key = side + (this.putting ? 'P' : 'S');
    const cache = this.holds ??= {};
    if (!cache[key]) {
      const list = cache[key] = [], inv = shaft.clone().invert();
      const palm = inv.clone().multiply(wrist);
      const root = this.pos[this.idx['wrist.' + side]].clone().sub(this.club.position).applyQuaternion(inv);
      root.x -= choke;
      for (let f = 1; f <= 5; f++) {
        const start = this.R('finger' + f + '-1.' + side).sub(this.R('wrist.' + side)).applyQuaternion(palm).add(root);
        let frame = palm;
        for (let j = 1; j <= 3; j++) {
          const name = 'finger' + f + '-' + j + '.' + side, id = this.idx[name];
          const bone = V(...this.rest[id].tail).sub(this.R(name));
          const target = V(...WRAP[side][f-1][j-1]).multiplyScalar(.001);
          if (this.putting && f === 1) target.y *= .28;
          const from = bone.clone().normalize().applyQuaternion(frame);
          frame = Q().setFromUnitVectors(from, target.sub(start).normalize()).multiply(frame);
          start.add(bone.applyQuaternion(frame));
          list.push({ name, id, frame });
        }
      }
    }
    for (const { name, id, frame } of cache[key]) {
      this.place(name);
      this.world[id].copy(shaft).multiply(frame);
    }
  }
  grip(s, Qw, k = 1, press = .40) {
    if (k < .5) {
      // Relax the spread of the open hand. The little finger curls most.
      const h = this.hand[s];
      for (let i = 1; i <= 5; i++) for (let j = 1; j <= 3; j++) {
        const n = 'finger' + i + '-' + j + '.' + s, id = this.idx[n];
        this.place(n);
        const bone = V(...this.rest[id].tail).sub(this.R(n)).normalize();
        const a = i === 1 ? .25 - .2 * (j - 1) : -.081 * (3.5 - i) + (i === 2 ? -.054 : i === 5 ? .043 : 0);
        const bend = i === 1 ? .43 : k * (.79 * j + .095 * (i - 2));
        const aim = h.f.clone().multiplyScalar(Math.cos(bend)).addScaledVector(h.n, Math.sin(bend)).addScaledVector(h.c, a).normalize();
        this.world[id].copy(Qw).multiply(Q().setFromUnitVectors(bone, aim));
      }
      return;
    }
    const h = this.hand[s], ax = h.f.clone().cross(h.n).normalize(), C = { 2: [52, 62, 34], 3: [64, 66, 38], 4: [68, 68, 38], 5: [66, 66, 38] }, fist = clamp((k - 1) / .15, 0, 1);
    for (let i = 2; i <= 5; i++) { let sum = 0; for (let j = 1; j <= 3; j++) { const n = `finger${i}-${j}.${s}`; this.place(n); sum += C[i][j - 1] * k + fist * [10, 24, 24][j - 1]; this.world[this.idx[n]].copy(Qw).multiply(Q().setFromAxisAngle(ax, sum * rad)); } }
    const t0 = this.R('finger1-3.' + s).sub(this.R('finger1-1.' + s)).normalize(), t1 = h.c.clone().multiplyScalar(.80).addScaledVector(h.n, press).addScaledVector(h.f, .56).normalize(), qt = Q().setFromUnitVectors(t0, t1);
    for (let j = 1; j <= 3; j++) { const n = `finger1-${j}.${s}`; this.place(n); this.world[this.idx[n]].copy(Qw).multiply(Q().slerp(qt, [.55, .95, 1][j - 1] * (k < 1 ? .5 : 1))); }
    if (fist) [[.5, .62, .62], [-.15, .62, .70], [-.85, .50, -.10]].forEach(([c, n, f], j) => { // thumb folds across the fingers
      const b = `finger1-${j + 1}.${s}`, t = h.c.clone().multiplyScalar(c).addScaledVector(h.n, n).addScaledVector(h.f, f).normalize(), i = this.idx[b]; this.place(b); this.world[i].slerp(Qw.clone().multiply(Q().setFromUnitVectors(t0, t)), fist);
    });
  }
  leg(s, hip, ankle, Qp, yaw, Qf, Qy) {
    const { idx, world, pos } = this, n = x => x + '.' + s, pf = V(0, 0, 1).applyQuaternion(Qp), ky = yaw * .75 + Math.atan2(pf.x, pf.z) * .25, pole = V(Math.sin(ky), .05, Math.cos(ky)), [kn, an] = this.solve(hip, ankle, ...this.legLen, pole);
    const u0 = this.R(n('lowerleg01')).sub(this.R(n('upperleg01'))).normalize(), f0 = this.R(n('foot')).sub(this.R(n('lowerleg01'))).normalize(), z0 = V(s === 'L' ? .12 : -.12, 0, 1), u = kn.clone().sub(hip).normalize(), f = an.clone().sub(kn).normalize();
    this.hips.value.setComponent(s === 'L' ? 0 : 1, clamp((u.dot(pf) + .08) / .8, 0, 1));
    const full = basis(u, pole).multiply(basis(u0, z0).invert()), low = basis(f, pole).multiply(basis(f0, z0).invert()), sw = Qp.clone().premultiply(Q().setFromUnitVectors(u0.clone().applyQuaternion(Qp), u));
    world[idx[n('upperleg01')]].copy(sw).slerp(full, .5); this.place(n('upperleg02')); world[idx[n('upperleg02')]].copy(full);
    pos[idx[n('lowerleg01')]].copy(kn); world[idx[n('lowerleg01')]].copy(low); this.place(n('lowerleg02')); world[idx[n('lowerleg02')]].copy(low).slerp(Qf, .25);
    pos[idx[n('foot')]].copy(an); world[idx[n('foot')]].copy(Qf); this.place(n('toe1-1')); world[idx[n('toe1-1')]].copy(Qf).slerp(Qy, .85);
  }
  update(dt) {
    this.time += dt;
    this.blinkT -= dt;
    if (this.blinkT < 0) this.blinkT = 2 + Math.random() * 4;
    // Close quickly, pause at full closure and open a little more slowly.
    this.blinkV = smooth(this.blinkT, 0, .115) * (1 - smooth(this.blinkT, .14, .204));
  }
}
window.Golf = Object.assign(window.Golf || {}, { Golfer, TOP, HIT, END, tex, decode, modelPart, tailored });
})();
