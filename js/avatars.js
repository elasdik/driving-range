/* Golfer variations share the swing rig. Only selected meshes are fetched. */
(() => {
const { modelPart, tex } = Golf, cache = new Map(), loading = new Map();
const colors = { silver: '#fffaf3', black: '#241c1b', brown: '#4a3023', chestnut: '#75452c', blond: '#d5ae73', copper: '#b05732', gray: '#8c8783' };
function register(key, data) { cache.set(key, data); }
function keys(a) { return [a.face === 'matt' ? null : a.body + '-' + a.face, ['none', 'swept'].includes(a.hair) ? null : a.hair]; }
// Comb the existing scalp guides into different cuts. Keep the roots,
// texture atlas and bone indices shared with the original hair. Only the
// positions, normals and strand tones depend on the selected cut.
const strandCuts = new Set(['sweptback','short01','short02','short03','short04','afro01','bob01','bob02','ponytail01','braid01']);
// One skinned, alpha-tested draw for a complete hairstyle.
function cards(g, geo, count, seg) {
  const { smoothstep: smooth } = THREE.MathUtils;
  const size = count * 2 * (seg+1);
  const position = new THREE.BufferAttribute(new Float32Array(size*3),3);
  const normal = new THREE.BufferAttribute(new Int8Array(size*3),3,true);
  const hairTone = new THREE.BufferAttribute(new Float32Array(size),1);
  const index = new THREE.BufferAttribute(new Uint8Array(size*4),4);
  const weight = new THREE.BufferAttribute(new Uint8Array(size*4),4,true);
  const uv = new THREE.BufferAttribute(new Float32Array(size*2),2);
  const I = new (size > 65535 ? Uint32Array : Uint16Array)(count*seg*6);
  geo.setAttribute('position',position); geo.setAttribute('normal',normal);
  geo.setAttribute('hairTone',hairTone); geo.setAttribute('uv',uv);
  geo.setIndex(new THREE.BufferAttribute(I,1)); geo.setDrawRange(0,I.length);
  geo.setAttribute('skinIndex',index); geo.setAttribute('skinWeight',weight);
  return function emit(h,k,v,n,cross,width,tint,follow) {
    const column = h % 8, t = k / seg;
    const vi = 2*(h*(seg+1)+k);
    if (k < seg) {
      const j = 6*(h*seg+k);
      I[j] = vi; I[j+1] = vi+1; I[j+2] = vi+2;
      I[j+3] = vi+1; I[j+4] = vi+3; I[j+5] = vi+2;
    }
    for (let side = -1; side <= 1; side += 2) {
      const i = vi + (side===1 ? 1 : 0);
      uv.setXY(i,(column+.5+.48*side)/8,1-t*.98);
      position.setXYZ(i,v.x+cross.x*width*side,v.y+cross.y*width*side,v.z+cross.z*width*side);
      normal.setXYZ(i,n.x*.96+cross.x*side*.19,n.y*.96+cross.y*side*.19,n.z*.96+cross.z*side*.19);
      hairTone.setX(i,tint * (.68+.44*smooth(t,0,.34)));
      index.setXYZW(i,g.idx.head,g.idx.spine01,0,0);
      const a = Math.round(255*follow);
      weight.array[4*i] = a; weight.array[4*i+1] = 255-a;
    }
  };
}

// Sweep hair over an ellipsoid from the uneven hairline to a tie at the
// nape. Below the tie, the locks follow the spine progressively so they
// don't rotate through the shoulders as the player looks down.
function tied(g, geo, braid, rnd) {
  const count = Golf.refine ? 2700 : 1460;
  const seg = Golf.refine ? 16 : 12;
  const emit = cards(g, geo, count, seg);
  const { smoothstep: smooth } = THREE.MathUtils;
  const v = new THREE.Vector3(), n = v.clone(), wide = v.clone();
  const knot = braid ? 1.700 : 1.756;
  for (let h = 0; h < count; h++) {
    const theta = rnd() * Math.PI * 2, sx = Math.sin(theta), sy = Math.cos(theta);
    const layer = rnd(), noise = rnd() - .5;
    const tone = (.66 + .61 * layer) * (.82 + rnd() * .28);
    const thickness = .0026 + .0022 * rnd();
    if (h < count * .72) {
      const arc = .535 + .705 * (1 - Math.abs(sy)) + .58 * smooth(sy, -.28,.12)
        + .61 * Math.max(0,sy) + .83 * smooth(sy,.07,.88) + .155 * smooth(sy,.79,1)
        + .029 * Math.sin(11*theta) + .10 * noise;
      const lift = .004 + .009 * layer + .0017 * Math.sin(19*theta);
      const wisp = h % 24 === 0;
      for (let k = 0; k <= seg; k++) {
        const t = k / seg, q = t * (.69 + .285 * t);
        const a = arc * (1 - q), sweep = Math.sin(q*Math.PI);
        const b = theta + sweep * (.067 * Math.sin(theta * 4) + .071 * noise);
        const x = Math.sin(a) * Math.sin(b), y = Math.sin(a) * Math.cos(b), z = -Math.cos(a);
        const loft = lift + .002 * Math.sin(14*q + theta * 11) + (wisp ? .008 : .002) * sweep;
        const tie = smooth(q, .40, .99);
        v.set(x*(.081+loft), 1.748 + y*(.111+loft) + (knot - 1.748)*tie + .006 * smooth(y,.44,.99),
          .039 + z*(.107+loft) + .019 * smooth(z,.1,.63) + .006 * smooth(sy,.12,.88) * sweep - .026 * tie);
        const roots = 1 - smooth(q,0,.17);
        v.z -= roots * (.024 * smooth(z,.42,.86) - .014 * smooth(-z,.16,.76));
        v.x *= 1 - roots * .118;
        n.set(x*1.2,y,z).normalize();
        wide.set(Math.cos(b),-Math.sin(b),0);
        emit(h,k,v,n,wide,thickness*(wisp ? .42 : 1),tone,1);
      }
    } else {
      // Three interwoven groups move under and over each other. The free
      // ponytail spreads below the tie and tapers into uneven tips.
      const phase = h%3 * Math.PI*2/3;
      const length = (braid ? .369 : .227) + noise * (braid ? .05 : .115);
      const size = .60 + .4 * layer;
      for (let k = 0; k <= seg; k++) {
        const t = k/seg, spread = smooth(t,.06,.44);
        const amp = (1 - .76*t*t) * size;
        const weave = 4.5*Math.PI*t + phase;
        const r = amp * (braid ? .014 : .018 + .025*spread);
        const dx = braid ? .022 * amp * Math.sin(weave) : .012 * Math.sin(6.7*t);
        const dz = braid ? .013 * amp * Math.sin(2*weave) : .016 * Math.sin(5*t+noise);
        const tuck = braid ? .075 * smooth(t,.02,.60) : .049 * smooth(t,.0,.46);
        v.set(dx + r*sx, knot+.021 - length * t,
          -.088 - tuck + dz + r*sy - .024 * Math.sin(t * Math.PI));
        n.set(sx,0,sy); wide.set(sy,0,-sx);
        emit(h,k,v,n,wide,thickness * (1 - .49*t*t),tone,smooth(v.y,1.50,1.705));
      }
    }
  }
}

// A bob needs long, continuous locks. Sweep them from a part over the
// crown and around the cheek, then let the ends fall towards the neck.
function bob(g, geo, style, rnd) {
  const count = Golf.refine ? 3100 : 1750;
  const seg = Golf.refine ? 14 : 10;
  const emit = cards(g, geo, count, seg);
  const { smoothstep: smooth } = THREE.MathUtils;
  const wavy = style === 'bob01', part = wavy ? -.035 : -.008;
  const v = new THREE.Vector3(), n = v.clone(), cross = v.clone();
  const lay = 1.749, top = .116;
  for (let h=0; h<count; h++) {
    const s = rnd() < (wavy ? .62 : .51) ? 1 : -1;
    const phase = rnd(), layer = rnd(), fluff = rnd();
    const angle = .736 + phase * 2.51, fringe = 1 - smooth(phase,.02,.45);
    const origin = .089 - phase * .126 + .004*rnd();
    const curl = Math.sin(angle*17) * .82 + .18 * Math.cos(phase*246);
    const tint = (.7 + .46*rnd()) * (.70 + .35*layer + .12 * curl);
    const end = (wavy ? 1.634 : 1.609) - .038*layer + .030*fluff + .011*curl;
    const thickness = .0027 + .0033*rnd();
    const offset = .095 + .038*rnd(), spread = .52 + .093*rnd();
    const fringeDepth = .13 + .40*rnd();
    for (let k=0; k<=seg; k++) {
      const t = k/seg, crown = Math.min(1,(t-offset)/spread), arc = crown * Math.PI*.5;
      const drop = Math.max(0,(t-spread-offset)/(1-spread-offset));
      const wave = wavy ? .006 * Math.sin(11.7*t+curl) : .001 * curl;
      const r = Math.sin(arc) * (.092 + .022*layer + wave + .002*fluff - .010*drop*drop);
      const sweep = angle - (.05 + fringe * fringeDepth) * Math.sin(Math.PI*crown)
        + (wavy ? .076 : .036) * Math.sin(6.5*t+curl);
      const ax = s * Math.sin(sweep), az = Math.cos(sweep);
      const x = part * (1 - Math.sin(arc)) + .003 * curl + (wavy ? .004 : .002) * Math.sin(10*t + 11*phase);
      const parting = (.007 + fringe * .016 + phase**3 * .015) * (1-smooth(crown,.0,.61));
      const y = lay - parting + top * Math.cos(arc) + (end-lay)*drop + .011 * Math.sin(crown*Math.PI) * (.5+layer) + .012 * layer + wave*.52;
      const z = .043 + (origin-.043) * (1 - Math.sin(arc)) + (.006 + fringe * .013) * Math.sin(Math.PI*crown);
      v.set(x + r*ax, y, z + (r+.009*Math.sin(arc))*az);
      n.set(ax*Math.sin(arc),Math.cos(arc)-.17*drop,az*Math.sin(arc)).normalize();
      cross.set(az,0,-ax);
      const width = thickness * (.68 + .32*Math.sin(Math.PI*t) - .35*t*t);
      const follow = smooth(v.y,1.55,1.68);
      emit(h,k,v,n,cross,width,tint,follow);
    }
  }
}

function combShort(g, geo, key, rnd) {
  const base = g.mesh.hair, src = base.geometry, pos = base.own?.p || src.attributes.position;
  const [count, seg] = window.MATT_DATA.geo.hair.strands, stride = 2 * (seg+1);
  for (const k of ['uv','skinIndex','skinWeight']) geo.setAttribute(k,src.attributes[k]);
  geo.setIndex(base.own?.i || src.index);
  geo.setDrawRange(0,src.drawRange.count);
  const P = pos.clone(), N = src.attributes.normal.clone(), T = src.attributes.hairTone.clone();
  geo.setAttribute('position',P); geo.setAttribute('normal',N); geo.setAttribute('hairTone',T);
  const { smoothstep: smooth } = THREE.MathUtils;
  const root = new THREE.Vector3(), normal = root.clone(), tangent = root.clone(), across = root.clone();
  const a = root.clone(), b = root.clone(), point = root.clone(), tip = root.clone(), v = root.clone();
  const brushed = key === 'sweptback', curly = key === 'afro01', fringe = key === 'short03', cropped = key === 'short04';
  for (let i = 0; i < count; i++) {
    const j = i * stride;
    root.fromBufferAttribute(pos,j).lerp(v.fromBufferAttribute(pos,j+1),.5);
    normal.fromBufferAttribute(N,j).add(v.fromBufferAttribute(N,j+1)).normalize();
    const top = smooth(root.y,1.765,1.84), front = smooth(root.z, .045, .128);
    const face = top * front, lift = rnd(), phi = rnd() * 6.2832;
    const irregular = Math.sin(112*root.x+60*root.z)*.45 + Math.sin(93*root.z-61*root.x)*.55;
    const sweep = key === 'short02' ? .61 * irregular + .41 * Math.cos(phi) : fringe ? -1.54 : .42;
    tangent.set(sweep * top, -(1-top) + face * (fringe ? -.19 : .77), -.35 - .67 * top + (fringe ? 1.52*top : 0));
    if (brushed) tangent.set(.10*irregular - .12*top, -.85*(1-top) + face*.72, -.80 - .54*top);
    tangent.addScaledVector(normal,-tangent.dot(normal)).normalize();
    across.crossVectors(normal,tangent).normalize();
    const length = (cropped ? .012 : .016 + top * (fringe ? .048 : .029)) * (.69 + .47*rnd());
    const rise = (cropped ? .005 : .007 + top * .010 + face * .005) * (.52 + .65*lift + irregular*.16);
    const frizz = key === 'short02' ? .012 : .003;
    const curlR = .0028 + .0037 * rnd(), turns = 5.1 + 3.1*rnd();
    const tone = .74 + .46 * rnd();
    for (let k = 0; k <= seg; k++) {
      const idx = j + 2*k, t = k / seg, arc = Math.sin(2.52*t);
      a.fromBufferAttribute(pos,idx); b.fromBufferAttribute(pos,idx+1);
      const half = Math.max(.00115,a.distanceTo(b)*.72);
      if (brushed) {
        // Brush the forelock back from the temples. Leave longer, gently
        // curling ends below the back of the cap and behind the ears.
        const nape = (1-smooth(root.z,-.012,.067)) * (1-top);
        const side = smooth(Math.abs(root.x),.042,.077) * (1-top);
        const len = (.029 + .036*top + .041*nape) * (.86 + .26*lift);
        const curl = nape*t*t;
        point.copy(root).addScaledVector(normal, .001 + arc*(.004 + .008*lift) - 4.4*len*len*t*t + .012*curl)
          .addScaledVector(tangent,len*t).addScaledVector(across, .0038*Math.sin(phi+t*5.)*t);
        point.y -= .022*curl;
        point.z -= .011*curl + .022*side*t;
        point.lerp(v.lerpVectors(a,b,.5), .055);
        const bound = .078 + .005*lift + .002*curl;
        point.x = THREE.MathUtils.clamp(point.x,-bound,bound) * (1-.09*side*t*t);
        tip.copy(across);
      } else if (curly) {
        const phase = phi + turns*t;
        const vol = (.029 + .014 * top + irregular * .005) * (.52 + .56*lift);
        point.copy(root).addScaledVector(normal, .001 + vol * Math.sin(2.02*t))
          .addScaledVector(across,curlR * Math.cos(phase)).addScaledVector(tangent,t * .014 + curlR * Math.sin(phase));
        tip.copy(across).multiplyScalar(Math.cos(phase)).addScaledVector(tangent,Math.sin(phase));
      } else {
        // A few of the original cards fill in the short down at the hairline.
        point.copy(root).addScaledVector(normal, .0008 + rise * arc - length * length * t*t * 4.)
          .addScaledVector(tangent,length*t).addScaledVector(across,frizz*Math.sin(phi+t*5.)*t);
        if (fringe) {
          point.x -= face * .019 * t;
          point.y += face * (.009 * (1-t) + .006 * Math.sin(root.x * 51.)) * t;
          point.z += face * .014 * t;
        }
        point.lerp(v.lerpVectors(a,b,.5), cropped ? .13 : .21);
        tip.copy(across);
      }
      const width = half * (curly ? 1.07 : .94) * (1 - .28 * t*t);
      for (let side = -1; side <= 1; side += 2) {
        const h = idx + (side === 1 ? 1 : 0);
        v.copy(point).addScaledVector(tip,side*width);
        P.setXYZ(h,v.x,v.y,v.z);
        v.copy(normal).addScaledVector(tip,(curly ? .73 : .25) * side).normalize();
        N.setXYZ(h,v.x,v.y,v.z);
        T.setX(h,tone * (.6 + .54 * smooth(t,0,.58)));
      }
    }
  }
}

function groom(g, key) {
  let seed = 9128;
  const rnd = () => ((seed = Math.imul(seed,1664525) + 1013904223 | 0) >>> 0) / 4294967296;
  const base = g.mesh.hair, geo = new THREE.BufferGeometry();
  if (key.startsWith('bob')) bob(g, geo, key, rnd);
  else if (key === 'braid01' || key === 'ponytail01') tied(g, geo, key === 'braid01', rnd);
  else combShort(g, geo, key, rnd);
  const m = base.material.clone();
  m.onBeforeCompile = base.material.onBeforeCompile;
  m.customProgramCacheKey = base.material.customProgramCacheKey;
  m.anisotropy = 0;
  m.specularIntensity = .26;
  const hair = new THREE.SkinnedMesh(geo,m);
  hair.bind(base.skeleton,new THREE.Matrix4());
  hair.morphNames = [];
  hair.avatar = true; hair.visible = false; hair.frustumCulled = false;
  hair.castShadow = hair.receiveShadow = true; hair.name = key + '-hair';
  g.group.add(hair);
  cache.set(key,{ parts:{ hair }, map:g.textures.hair });
}
const fetchPart = key => strandCuts.has(key) ? Promise.resolve() : Boot.load('js/data/avatars/' + key + '.js');
function prefetch(input) {
  return Promise.all(keys(Players.appearance(input)).filter(Boolean).map(fetchPart));
}
// Millimetres in David's rest mesh. The moustache and beard move with the
// lip and jaw morphs, including in the separate player-card renderer.
const goatee = `
  vec3 davidSkin(vec3 skin, vec3 point) {
    vec3 p = (point - vec3(0.,1.68,0.)) * 1000.;
    float x = abs(p.x), y = p.y;
    float moustache = 16.2 + 1.6*sin(x*.18) - .007*x*x - .58*max(0.,x-24.);
    float lip = smoothstep(-2.4,1.4,y-moustache) * (1.-smoothstep(7.7,12.,y-moustache))
      * (1.-smoothstep(26.,32.,x)) * (1.-smoothstep(160.,164.,p.z));
    float tuft = (1.-smoothstep(3.,6.,abs(y+9.5-x*x*.017))) * (1.-smoothstep(8.,17.,x));
    float edge = 32. - .010*pow(abs(y+5.),2.);
    float sides = (1.-smoothstep(1.,6.,abs(x-edge))) * (1.-smoothstep(9.,15.,y));
    float chin = (1.-smoothstep(-31.,-17.,y-x*x*.008)) * (1.-smoothstep(28.,35.,x-y*.07));
    float beard = max(chin, sides * (1.-smoothstep(-20.,4.,y)));
    float stubble = (1.-smoothstep(-19.,-9.,y-x*x*.009)) * (1.-smoothstep(28.,37.,x));
    float density = max(max(lip,.84*tuft),max(.46*sides,max(beard,.40*stubble)));
    density *= smoothstep(109.,131.,p.z);
    // Fine slanting hairs resolve into even coverage when the camera pulls back.
    vec2 grain = floor(vec2(x*2.7 + y*.94, (y+p.z*.37)*.66) + sign(p.x)*5.);
    vec3 h = fract(grain.xyx*vec3(.1031,.1030,.0973));
    h += dot(h,h.yzx+33.33);
    float strand = fract((h.x+h.y)*h.z) - .5;
    float detail = 1.-smoothstep(.48,2.9,length(fwidth(p)));
    float shade = clamp(density + strand * detail * density * (1.38-density)*1.40,0.,1.);
    float mouth = exp(-pow(x*.038,4.)-y*y*.008);
    skin = mix(skin,vec3(dot(skin,vec3(.34,.50,.16))),mouth*.25);
    return mix(skin*vec3(.87,.89,.84),vec3(.017,.010,.008),shade*.99);
  }
`;
function addGoatee(shader, portrait = false) {
  if (portrait) {
    shader.vertexShader = 'varying vec3 skinPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nskinPoint = position;');
    shader.fragmentShader = 'varying vec3 skinPoint;\n' + shader.fragmentShader;
  }
  shader.fragmentShader = goatee + shader.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\ndiffuseColor.rgb = davidSkin(diffuseColor.rgb,skinPoint);');
}
// Keep the body atlas, but use the selected face's own fine detail for
// relief. The body normal map contains a different person's features.
function complexion(g, key, map) {
  const skin = g.mats.skin, m = skin.clone();
  const female = key.startsWith('female-'), mature = key.endsWith('-mature') || key === 'male-john';
  m.map = map;
  m.normalMap = null;
  m.roughness = .55;
  m.onBeforeCompile = function(s) {
    skin.onBeforeCompile.call(this, s);
    s.uniforms.expression = g.mats.face.smile;
    s.uniforms.features = { value: new THREE.Vector4(+female, +mature, +(key === 'male-eddie'), +(key === 'male-john')) };
    s.fragmentShader = 'uniform vec4 features; uniform float expression;\n' + s.fragmentShader
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        float lightness = dot(diffuseColor.rgb,vec3(.28,.57,.15));
        float close = 1. - smoothstep(.00085,.0043,length(fwidth(skinPoint)));
        float front = smoothstep(.091,.128,skinPoint.z) * smoothstep(1.605,1.662,skinPoint.y);
        vec3 soft = texture2D(map,vMapUv,1.85).rgb;
        float micro = clamp((lightness - dot(soft,vec3(.28,.57,.15))) / (.08+lightness),-.42,.42);
        diffuseColor.rgb = mix(diffuseColor.rgb,soft,vec3(.41,.27,.16)*front*close);
        float fx = abs(skinPoint.x), fy = skinPoint.y;
        float dy = fy - mix(1.685,1.692,features.x);
        float creaseY = (dy-.013)*52.;
        float creaseX = (fx - (.032 - .51*dy - 6.1*dy*dy - .0027*features.x)) * 530.;
        float fold = exp(-creaseX*creaseX-creaseY*creaseY) * (.22 + .38*features.y + .47*expression);
        float lip = exp(-pow(fx*40.,4.) - dy*dy*8500.);
        float browY = fy - 1.79 - fx*fx*2.4 + .0006*sin(379.*skinPoint.x);
        float browLine = sin(browY*(773.+browY*3211.) + .35*sin(fx*162.) + .46*sin(fy*728. + skinPoint.x*64.));
        float furrow = exp(-browY*browY*3900. - fx*fx*511.) * (.10+.83*features.y) * pow(max(0.,browLine),5.);
        vec2 orbit = vec2((fx-.03)*41.,(fy-1.753)*84.);
        float bounce = exp(-dot(orbit,orbit));
        float jaw = (1. - features.x) * (1. - smoothstep(.003,.026,dy+.015*cos(fx*53.))) * (1. - lip);
        fold *= 1. - .54*features.z - .45*features.w;
        jaw *= 1. - .47*features.z - .86*features.w;
        float stubble = smoothstep(.68,.97,speck(floor(skinPoint*985.))) * close;
        diffuseColor.rgb += front*bounce*vec3(.017,.010,.008);
        if (features.w > .5) {
          diffuseColor.rgb += front * (bounce * vec3(.085,.046,.024) + lip * vec3(.018,.009,.005));
        }
        diffuseColor.rgb *= 1. + front * (vec3(.08,-.08,.035)*lip - vec3(.15,.11,.072)*jaw*(.55+.78*stubble)
          - .13*fold - .092*furrow*close);
        if (features.z > .5) {
          float luma = dot(diffuseColor.rgb, vec3(.32,.55,.13));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(luma), .13 + .27*lip) * vec3(.98,1.01,1.025);
        }
        float skinHeight = front * close * (.00044*micro - .00055*fold - .00016*furrow - .000041*jaw*stubble);
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor -= .19 * lip * front;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        vec3 row = cross(sy,normal), column = cross(normal,sx);
        float det = dot(sx,row);
        vec3 slope = row * dFdx(skinHeight) + column * dFdy(skinHeight);
        normal = normalize(normal - slope * sign(det) / max(abs(det),1.e-11));
      `);
    if (key === 'male-david') addGoatee(s);
  };
  m.customProgramCacheKey = () => skin.customProgramCacheKey() + (key === 'male-david' ? '-goatee' : '-complexion');
  return m;
}
// Extend the mouth-corner expression into the cheeks. Store the lift
// with the existing smile so the lips and cheeks always move together,
// even during replay or when a different player takes the next shot.
function cheeks(mesh, key) {
  const female = key.startsWith('female-'), broad = key.endsWith('-strong'), eddie = key === 'male-eddie';
  const { smoothstep: smooth } = THREE.MathUtils;
  const g = mesh.geometry, p = g.attributes.position;
  const slot = mesh.morphNames.indexOf('smile');
  if (slot < 0) return;
  const d = g.morphAttributes.position[slot], dn = g.morphAttributes.normal[slot];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < 1.603 || y > 1.75 || z < .073) continue;
    // Round the tip of the jaw without displacing the neck or lips.
    const chin = smooth(z,.073,.12) * (1-smooth(Math.abs(x),.018,.059))
      * smooth(y,1.603,1.638) * (1-smooth(y,female ? 1.651 : 1.643,female ? 1.687 : 1.680));
    p.setXYZ(i,x * (1 + (female ? .18 : eddie ? .15 : .075)*chin),y + (female ? .0068 : .0036)*chin,
      z - (broad || eddie ? .0018 : .0035)*chin);
    if (y < 1.655 || z < .096) continue;
    const dx = (Math.abs(x)-.037) / .020, dy = (y-1.717) / .023;
    const weight = Math.exp(-dx*dx-dy*dy) * THREE.MathUtils.smoothstep(z,.096,.126)
      * (1-THREE.MathUtils.smoothstep(y,1.733,1.749)) * (x < 0 ? .87 : 1);
    const corner = (eddie ? .3 : 1) * Math.exp(-(((Math.abs(x)-.023)/.011)**2 + ((y-(female ? 1.692 : 1.685))/.012)**2)) * smooth(z,.105,.13);
    d.setXYZ(i,d.getX(i)*1.28 + x * .047 * weight,d.getY(i)+.0061*weight + (x < 0 ? .0012 : .0025)*corner,
      d.getZ(i)+.0049*weight-.0015*corner);
    dn.setXYZ(i,dn.getX(i)+.32*Math.sign(x)*dx*weight,dn.getY(i)+.28*dy*weight,dn.getZ(i));
  }
}
function load(g, key) {
  if (loading.has(key)) return loading.get(key);
  const job = fetchPart(key).then(async () => {
    if (strandCuts.has(key)) return groom(g,key);
    const data = cache.get(key), map = tex(data.texture, true, false, Golf.texMax || Infinity);
    if (data.geo.hair) {
      await map.ready;
      const material = new THREE.MeshStandardMaterial({ map, transparent:true, alphaTest:.11,
        roughness:.87, bumpMap:map, bumpScale:.0013 });
      const hair = modelPart('hair', data.geo.hair, material, g.mesh.skin.skeleton);
      hair.name = key + '-hair';
      hair.visible = false;
      hair.avatar = true;
      g.group.add(hair);
      cache.set(key, { parts:{hair}, map });
      return;
    }
    const materials = { face: complexion(g,key,map), teeth: g.mats.teeth, eyes: g.mats.eyes.clone(), lashes: g.mats.lashes };
    if (data.geo.teeth) {
      const enamel = materials.teeth = g.mats.teeth.clone();
      enamel.onBeforeCompile = g.mats.teeth.onBeforeCompile;
      enamel.emissive.set('#f0e8df');
      enamel.emissiveIntensity = key === 'male-john' ? .78 : 1.47;
    }
    materials.eyes.color.set(key === 'male-eddie' ? '#eef5ff' : key === 'male-david' ? '#fff7ef' : '#e4dcd5');
    materials.eyes.userData.coolIris = key === 'male-eddie';
    materials.eyes.onBeforeCompile = g.mats.eyes.onBeforeCompile;
    materials.brows = new THREE.MeshStandardMaterial({ map: tex(data.brow), transparent: true, depthWrite: false, roughness: .9, side: THREE.DoubleSide, opacity: key === 'male-eddie' ? .72 : .86 });
    if (key === 'male-john') materials.brows.opacity = .52;
    await Promise.all([map.ready, materials.brows.map.ready]);
    const parts = {};
    for (const [name, d] of Object.entries(data.geo)) {
      const mesh = modelPart(name, d, materials[name], g.mesh.skin.skeleton);
      if (name === 'face') cheeks(mesh,key);
      mesh.name = key + '-' + name;
      mesh.visible = false;
      mesh.avatar = true;
      mesh.portraitSmile = !!data.geo.teeth;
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
// Resize around the bones so both sides of a sleeve follow the arm.
// The radius returns to its original value before reaching the glove,
// watch, socks or shoes. This runs on a change of build, never per frame.
function limbShape(g, build, female, fitted) {
  const [arm, forearm, thigh, calf] = {
    lean: [-.123,-.10,-.095,-.105], regular: [0,0,0,0],
    athletic: fitted ? [.196,.129,.08,.08] : [.144,.081,.08,.08], broad: [.166,.132,.13,.115]
  }[build];
  const { smoothstep: smooth } = THREE.MathUtils;
  const upper = g.R('upperarm01.L'), elbow = g.R('lowerarm01.L'), wrist = g.R('wrist.L');
  const hip = g.R('upperleg01.L'), knee = g.R('lowerleg01.L'), ankle = g.R('foot.L');
  const point = new THREE.Vector3(), center = new THREE.Vector3();
  const biceps = new THREE.Line3(upper,elbow), radius = new THREE.Line3(elbow,wrist);
  const femur = new THREE.Line3(hip,knee), shin = new THREE.Line3(knee,ankle);
  const foreAxis = radius.delta(new THREE.Vector3()), legAxis = shin.delta(new THREE.Vector3());
  return (out,j) => {
    const x = out[j], w = Math.abs(x), y = out[j+1], z = out[j+2];
    const sleeve = w > .184 && y > 1.13 && w < .52;
    const leg = y > .19 && y < .976;
    if (!sleeve && !leg) return;
    point.set(w,y,z);
    const start = sleeve ? biceps : femur, end = sleeve ? radius : shin;
    const t = start.closestPointToPointParameter(point, true);
    const u = end.closestPointToPointParameter(point, true);
    const along = t+u;
    let scale;
    if (sleeve) {
      const mid = smooth(along,.78,1.23);
      const bicep = arm * (.65 + .35 * bell(t-.6,.27));
      const lower = forearm * (.61 + .39 * bell(u-.34,.26));
      scale = (bicep*(1-mid) + lower*mid - (female ? .143 : 0))
        * smooth(w,.184,.258) * smooth(along,.0,.4) * (1-smooth(along,1.49,1.82));
    } else {
      const mid = smooth(along,.85,1.19);
      const quadriceps = thigh * (.72 + .28 * bell(t-.54,.32));
      const lower = calf * (.52 + .48 * bell(u-.34,.2));
      scale = (quadriceps*(1-mid) + lower*mid - (female ? .034+.055*mid : 0))
        * smooth(w,0,.06) * smooth(along,.14,.55) * (1-smooth(along,1.52,1.78));
    }
    if (!scale) return;
    start.at(t,center).addScaledVector(sleeve ? foreAxis : legAxis,u);
    point.addScaledVector(center.sub(point),-scale);
    out[j] = Math.sign(x)*point.x;
    out[j+1] = point.y;
    out[j+2] = point.z;
  };
}
function fit(g) {
  const a = g.appearance || Players.appearance(), female = a.body === 'female';
  const [waist, chest, hip] = { regular: [0, 0, 0], lean: [-.15, -.09, -.08], athletic: [-.10, .08, -.025], broad: [.14, .105, .07] }[a.build];
  const fitted = a.face === 'eddie' && a.build === 'athletic';
  const key = a.body + a.build + (fitted ? '-golf' : '');
  const shapeLimb = female || a.build !== 'regular' ? limbShape(g,a.build,female,fitted) : null;
  for (const mesh of g.group.children) {
    if (!mesh.isSkinnedMesh || (mesh.avatar && mesh !== g.alt?.face) || !mesh.visible || [g.mesh.eyes, g.mesh.hair, g.mesh.teeth, g.mesh.lashes].includes(mesh)) continue;
    const isPolo = mesh === g.mesh.shirt, cuff = /wear-(pants|jog)-trim/.test(mesh.name);
    const p = mesh.geometry.attributes.position;
    if (p.fitKey === key) continue; // some zips share their jacket's position buffer
    // A group shares one skeleton. Reuse the tailored vertices when a golfer
    // returns, retaining at most four shapes per buffer until the round closes.
    if (g.fitCache) {
      let fits = g.fitCache.get(p);
      if (!fits) g.fitCache.set(p, fits = new Map());
      if (p.fitKey && !fits.has(p.fitKey)) {
        if (fits.size === 4) fits.delete(fits.keys().next().value);
        fits.set(p.fitKey, p.array.slice());
      }
      if (fits.has(key)) {
        p.array.set(fits.get(key)); p.fitKey = key; p.needsUpdate = true;
        continue;
      }
    }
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
      if (fitted) {
        // Raise the shorts above the knee. The upper legs remain covered
        // wherever the underlying body has been trimmed.
        if (mesh === g.mesh.shorts) y += .052 * (1 - THREE.MathUtils.smoothstep(y, .68, .925));
        if (isPolo && w > .21) {
          const hem = THREE.MathUtils.smoothstep(w,.21,.29) * (1-THREE.MathUtils.smoothstep(y,1.39,1.49));
          x -= side*.020*hem;
          y += .022*hem;
        }
      }
      const trunk = (1 - THREE.MathUtils.smoothstep(w, .19, .34)) * (1 - THREE.MathUtils.smoothstep(y, 1.47, 1.635));
      const waistBand = bell(y - 1.18, .17), rib = bell(y - 1.44, .14), pelvis = bell(y - .966, .16);
      const delta = (waist - (female ? .17 : 0)) * waistBand + chest * rib + (hip + (female ? .065 : 0)) * pelvis;
      const shape = female ? .046 * rib * THREE.MathUtils.smoothstep(z, .02, .145) : 0;
      p.array[j] = x * (1 + trunk * (delta - (female ? .135 : 0) * bell(y - 1.51, .124)));
      p.array[j+1] = y;
      p.array[j+2] = z + trunk * ((z - .014) * delta + shape);
      if (shapeLimb) shapeLimb(p.array,j);
    }
    p.needsUpdate = true;
  }
}
// Rigid frames. Measurements below are millimetres about the
// midpoint of the eyes in the rest pose. Batch both lenses and both arms.
function eyewear(clear = false) {
  const pair = new THREE.Group();
  pair.name = clear ? 'rectangular-glasses' : 'mirrored-sunglasses';
  pair.position.set(0,1.751,0);
  pair.scale.setScalar(.001);
  const frame = [], glass = [], hardware = [];
  function append(target, geo) {
    const p = geo.attributes.position, n = geo.attributes.normal;
    const list = geo.index?.array;
    for (let i=0; i<(list?.length ?? p.count); i++) {
      const j = list ? list[i] : i;
      target.push(p.getX(j), p.getY(j), p.getZ(j), n.getX(j), n.getY(j), n.getZ(j));
    }
    geo.dispose();
  }
  function batch(data, material) {
    const geo = new THREE.BufferGeometry();
    const buf = new THREE.InterleavedBuffer(new Float32Array(data),6);
    geo.setAttribute('position', new THREE.InterleavedBufferAttribute(buf,3,0));
    geo.setAttribute('normal', new THREE.InterleavedBufferAttribute(buf,3,3));
    const m = new THREE.Mesh(geo, material);
    m.castShadow = !material.transparent;
    m.receiveShadow = true;
    pair.add(m);
  }
  const v = (x,y,z) => new THREE.Vector3(x,y,z);
  const tube = (points, radius, count, closed=false) => new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points, closed), count, radius, 8, closed);
  const surface = clear ? (x,y) => 164 - .0036*x*x - .002*y*y + .08*y
    : (x,y) => 168 - .0057*x*x - .003*(y-5)**2 + .07*y;
  const contour = clear ? [[7,8],[11,11],[32,13],[54,13],[61,11],[62,6],
    [60,-12],[57,-17],[47,-18],[21,-18],[13,-16],[10,-11],[7,1]]
    : [[7,12],[12,17],[29,19],[53,18.6],[63,16],[66,11],
    [63,-5],[58,-16],[49,-20],[28,-21],[18,-19],[12,-13],[8,0]];
  const samples = 52;
  for (const s of [-1,1]) {
    const rim = contour.map(([x,y]) => v(s*x,y,surface(x,y)));
    append(frame,tube(rim,clear ? 1.35 : 2.25,samples,true));
    const curve = new THREE.CatmullRomCurve3(rim,true);
    // A curved lens with smooth normals carries the moving horizon.
    const verts = [], tri = [], normals = [];
    for (let j=0; j<=6; j++) {
      for (let i=0; i<samples; i++) {
        const p = curve.getPoint(i/samples), x = s*36 + (p.x-s*36)*j/6, y = p.y*j/6;
        verts.push(x,y,surface(x,y));
        const normal = clear ? v(.0072*x,.004*y-.08,1) : v(.0114*x,.006*(y-5)-.07,1);
        normals.push(...normal.normalize().toArray());
        if (!j) continue;
        const a = (j-1)*samples+i, b = (j-1)*samples+(i+1)%samples;
        const c = a+samples, d = b+samples;
        if (s>0) tri.push(a,b,d,a,d,c);
        else tri.push(a,d,b,a,c,d);
      }
    }
    const lens = new THREE.BufferGeometry();
    lens.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
    lens.setIndex(tri);
    lens.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    append(glass,lens);
    if (clear) {
      const arm = [[60,9,151],[66,9,150],[70,9,141],[74,6,95],[75,3,53],[71,-2,40],[66,-15,35]]
        .map(([x,y,z]) => v(s*x,y,z));
      append(frame,tube(arm,1.95,25));
      append(hardware,new THREE.SphereGeometry(1.25,8,6).translate(s*64,9,152));
      append(hardware,tube([v(s*8,6,164),v(s*9,0,159),v(s*10,-3,156)],.85,8));
      continue;
    }
    const arm = [[63,12,146],[68,12,143],[71,11,130],[75,7,85],[76,1,47],[73,-4,34],[71,-18,22]]
      .map(([x,y,z]) => v(s*x,y,z));
    append(frame,tube(arm,2.9,24));
    append(frame,tube(arm.slice(0,4).map(p => p.clone().add(v(0,-3.2,0))),2.6,14));
    for (const x of [64,67]) append(hardware,new THREE.SphereGeometry(1.05,8,6).translate(s*x,12,149.2-(x-64)*.58));
  }
  if (clear) {
    append(hardware,tube([v(-8,7,164),v(0,8.5,165),v(8,7,164)],1.45,12));
  } else {
    append(frame,tube([v(-9,12,167),v(-5,13,168),v(0,13.5,169),v(5,13,168),v(9,12,167)],3.25,12));
    append(frame,tube([v(-8,5,167),v(0,8,168),v(8,5,167)],2,10));
  }
  batch(frame,new THREE.MeshStandardMaterial({color:0x101316,roughness:.29,metalness:.18}));
  batch(hardware,new THREE.MeshStandardMaterial({color:0xb8b8b7,roughness:.23,metalness:.78}));
  if (clear) {
    batch(glass,new THREE.MeshStandardMaterial({color:0xa57132,roughness:.17,
      transparent:true,opacity:.12,depthWrite:false,side:THREE.FrontSide}));
    return pair;
  }
  const mirror = new THREE.MeshStandardMaterial({color:0x245f56,metalness:.83,roughness:.135,side:THREE.DoubleSide});
  mirror.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 viewRay = reflect(-normalize(vViewPosition), normal);
      vec3 worldRay = inverseTransformDirection(viewRay,viewMatrix);
      float h = worldRay.y + .18;
      vec3 field = mix(vec3(.006,.023,.022),vec3(.055,.135,.071),smoothstep(-.76,.05,h));
      vec3 blue = mix(vec3(.14,.34,.44),vec3(.014,.041,.106),smoothstep(.02,.43,h));
      vec3 coating = mix(field,blue,smoothstep(.0,.032,h));
      coating *= .47+.53*smoothstep(.0,.04,abs(h));
      outgoingLight = outgoingLight*.69 + coating;
      #include <opaque_fragment>`);
  };
  batch(glass,mirror);
  return pair;
}
function fitShades(g, a) {
  for (const [style,slot] of [['mirror','shades'],['frames','glasses']]) {
    if (a.eyewear === style && !g[slot]) {
      const mount = new THREE.Group();
      mount.position.copy(g.R('head')).negate();
      mount.add(eyewear(style === 'frames'));
      g.bones[g.idx.head].add(mount);
      g[slot] = mount;
    }
    if (g[slot]) g[slot].visible = a.eyewear === style;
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
  g.mats.skin.normalScale.setScalar(g.alt ? .27 : .43);
  g.mats.hair.color.set(a.color === 'silver' ? '#ffffff' : colors[a.color]);
  M.hair.visible = !style?.parts && a.hair !== 'none';
  g.style = style?.parts?.hair;
  if (g.style) {
    g.style.visible = true;
    g.style.material.color.set(colors[a.color]);
  }
  if (g.alt) {
    for (const m of Object.values(g.alt)) m.visible = true;
    g.alt.brows.material.color.set(a.color === 'silver' ? '#786452' : a.color === 'blond' ? '#876345' : colors[a.color]);
  }
  fitShades(g, a);
  g.expressionMeshes = [...Object.values(M), ...Object.values(g.alt || {})];
  if (!deferFit) fit(g);
}
// A fixed head-and-shoulders camera. Use the meshes at rest with independent
// materials so looking at a profile never changes the golfer on the range.
function portraitStudio(g, renderer) {
  let shades, glasses;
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
      if (source.name === 'male-david-face') material.onBeforeCompile = shader => addGoatee(shader, true);
      // The live wardrobe can tuck the hair under a hat or hide the neck.
      // Retain the original positions and indices for this view.
      const src = source.geometry, geo = new THREE.BufferGeometry();
      const pos = source.own?.p || src.attributes.position.rest || src.attributes.position;
      for (const key of ['normal', 'uv']) if (src.attributes[key]) geo.setAttribute(key, src.attributes[key]);
      geo.setAttribute('position', hair ? new THREE.BufferAttribute((src.loose || pos.array).slice(), 3) : pos);
      geo.setIndex(source.own?.i || source.whole || (source === M.shirt && g.own?.index) || src.index);
      geo.morphAttributes = src.morphAttributes;
      geo.morphTargetsRelative = src.morphTargetsRelative;
      const mesh = new THREE.Mesh(geo, material);
      const smile = source.morphNames.indexOf('smile');
      if (smile >= 0) mesh.morphTargetInfluences[smile] = source.avatar && !source.portraitSmile ? .42 : .85;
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
      if (head.parts.teeth) add(head.parts.teeth, t.teeth);
      add(face, head.map); add(eyes, t.eyes, '#c4b8ae'); add(lashes, t.lashes);
      add(brows, brows.material.map, a.color === 'silver' ? '#786452' : a.color === 'blond' ? '#876345' : colors[a.color]);
    } else {
      add(M.face, t.faceS); add(M.eyes, t.eyes); add(M.lashes, t.lashes);
      add(M.skin, t.skin); add(M.teeth, t.teeth);
    }
    const hair = a.hair !== 'none' && add(style?.parts.hair || M.hair, style?.map || t.hair, colors[a.color], true);
    const hat = window.Wardrobe?.portraitHat(g, outfit, hair);
    if (hat) subject.add(hat);
    if (a.eyewear === 'mirror') subject.add(shades ??= eyewear());
    if (a.eyewear === 'frames') subject.add(glasses ??= eyewear(true));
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
