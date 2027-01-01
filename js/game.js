/* Game flow: swing input, shot outcome, rules, cameras, range modes, rounds of golf, HUD. */
(() => {
const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rad = Math.PI / 180, YD = Phys.YD, { clamp, lerp, damp, smoothstep } = THREE.MathUtils, { Golfer } = Golf, UP = V(0, 1, 0);
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());

/* ------------------------------------------------------------------ saved state */
/** the season outside today, by the calendar */
const nowSeason = (d = new Date()) => { const n = (d.getMonth() + 1) * 100 + d.getDate(); return n < 320 || n > 1220 ? 'winter' : n < 621 ? 'spring' : n < 922 ? 'summer' : 'fall'; };
const KEY = 'lojko-range-v1', ROUNDS = 'lojko-rounds-v1', DEF = { v: 4, time: 'afternoon', weather: 'sunny', season: nowSeason(), seasonPick: false, leaves: .7, litter: .4, wet: 0, wetPick: false, wind: 'light', windDir: 'change', ...Players.controls(), asked: false, swings: 0, good: 0, quality: 'auto', motionBlur: 'auto', greenSpeed: 0, broadcast: false, gallery: false, volume: .8, talk: true, course: 'pebble', nine: false, tees: {}, bests: {}, bag: {}, outfit: null };
let homeControls = null, localConditions = null;
const save = (() => {
  try {
    const was = JSON.parse(localStorage.getItem(KEY) || '{}'), s = { ...DEF, ...was, ...Players.controls(was) };
    delete s.pace;
    if (!(was.v >= 2)) Object.assign(s, { time: DEF.time, weather: DEF.weather, seasonPick: false });
    // Earlier saves wrote TV cuts on for everyone. Retire that default once,
    // leaving each golfer's explicit "Stay with golfer" preference intact.
    if (!(was.v >= 3)) s.broadcast = DEF.broadcast;
    // Before the back nine was added, every Pebble Beach best was for nine.
    if (!(was.v >= 4) && s.bests?.pebble != null) {
      s.bests['pebble-9'] = s.bests.pebble;
      delete s.bests.pebble;
    }
    s.v = DEF.v;
    if (!s.seasonPick) s.season = DEF.season;
    if (s.wind === 'off') s.wind = 'calm';
    s.bag = Object.fromEntries(Object.entries(s.bag).filter(([id]) => Golf.CLUBS.some(c => c.id === id)));
    return s;
  } catch { return { ...DEF }; }
})();
const store = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...save, ...homeControls, ...localConditions })); } catch { } };
const rounds = (() => { try { return JSON.parse(localStorage.getItem(ROUNDS) || '{}'); } catch { return {}; } })(), storeRounds = () => { try { localStorage.setItem(ROUNDS, JSON.stringify(rounds)); } catch { } };
const U = { d: yd => save.units === 'm' ? yd * YD : yd, u: () => save.units === 'm' ? 'm' : 'yd', n: yd => Math.round(U.d(yd)), yd: yd => `${U.n(yd)} ${U.u()}`, close: m => { if (save.units === 'm') return m.toFixed(2) + ' m'; const i = Math.round(m * 39.3701); return `${i / 12 | 0}' ${i % 12}"`; },
  green: m => save.units === 'm' ? m.toFixed(m < 10 ? 1 : 0) + ' m' : m < 3.05 ? U.close(m) : Math.round(m / .3048) + ' ft' }; // distances on and around a green
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ERR = { easy: .5, normal: 1, pro: 1.5 };
/** how forgiving the swing is. Meter: W = seconds either side of the strip before a press is a full miss, dead = the share of W that counts as perfect, pow = how gently the miss grows past it,
 *  snap = power this close to the tick counts as on it, fill = seconds to fill the bar. Drag: line = how much sideways drift steers, slow = [ms up to which the flick is full speed, ms per whole speed lost after it] */
const ASSIST = [
  ['pro', 'Unforgiving', 'Tight timing and no yellow power tick. Judge the wind and read your own putts.'],
  ['normal', 'Realistic', 'Mishits cost you, but the yellow tick allows for wind and slope.'],
  ['easy', 'Forgiving', 'A wide timing window, a slower meter, and the caddie lines up your putts.']
];
const WIN = { easy: { W: .20, dead: .20, pow: 1.5, snap: .05, fill: 1.35, line: 1.8, slow: [635, 1000] }, normal: { W: .16, dead: .125, pow: 1.3, snap: .03, fill: 1.15, line: 2.4, slow: [440, 900] }, pro: { W: .13, dead: 0, pow: 1, snap: 0, fill: 1.02, line: 2.4, slow: [210, 620] } };

const MODES = {
  practice: { name: 'Practice', text: 'Any club, any target, no pressure.', balls: Infinity },
  target: { name: 'Target challenge', text: '10 balls. Aim for the center of the lit green.', balls: 10, best: b => b == null ? '' : b + ' pts' },
  ctp: { name: 'Closest to the pin', text: '5 balls at the 165 flag. Beat the field, win the envelope.', balls: 5, best: b => b == null ? '' : U.close(b) },
  drive: { name: 'Long drive', text: '6 balls. Only drives inside the 50-yard grid count.', balls: 6, best: b => b == null ? '' : U.n(b) + ' ' + U.u() } };
const WINDS = { calm: 0, light: 2.2, breezy: 5, strong: 8.5 }, WDIR = { into: [0, 1], help: [0, -1], left: [1, 0], right: [-1, 0] };
const SIZES = { full: 1, pitch: .6, chip: .3 }, FT = .3048, MAX = 10; // MAX: strokes before you pick up
const SMOOTH = new Set(['fairway', 'fringe', 'tee', 'rough', 'heavy']), DROP = new Set(['fairway', 'fringe', 'tee', 'rough']), PLAY = new Set([...SMOOTH, 'green', 'sand', 'path']);
const LIES = { fairway: 'Fairway', rough: 'Rough', heavy: 'Deep rough', sand: 'Bunker', green: 'On the green', tee: 'On the tee', fringe: 'Fringe', path: 'Cart path' };
const HAZARD = { water: 240, ob: 150, rock: 120, beach: 100, heavy: 45, sand: 35, path: 12, rough: 14, green: -10 }; // metres a lie is worth when choosing where to aim
const FIELD = [['R. Alvarez', 2.72], ['T. Brennan', 4.1], ['G. Whitcomb', 5.35], ['D. Okafor', 6.9], ['P. Lindqvist', 9.2]]; // metres

window.startGame = async progress => {
  /* ---------------------------------------------------------------- renderer */
  const canvas = $('view'), coarse = matchMedia('(pointer: coarse)').matches;
  document.body.classList.toggle('touch', coarse);
  const context = canvas.getContext('webgl2'), infoGPU = context.getExtension('WEBGL_debug_renderer_info');
  const gpu = infoGPU ? context.getParameter(infoGPU.UNMASKED_RENDERER_WEBGL) : '';
  // integrated graphics (Iris Xe, the Arc and Radeon built into laptop chips) get medium without its multisampling and bloom; older Intel and unknown mobile chips get low
  const soft = /SwiftShader|Basic Render|llvmpipe|Software/i.test(gpu), strong = /RTX|RX [5-9]\d{3}|Apple M|GTX 1[06]|Arc.{0,6}[AB]\d{3}/i.test(gpu), built = !strong && /Iris|Arc(\(TM\))? Graphics|Radeon(\(TM\))? (Graphics|Vega)|Radeon.{0,5}\d{3}M/i.test(gpu);
  const auto = soft ? 'bare' : coarse ? 'low' : strong ? 'high' : built ? 'medium' : /Intel|UHD|HD Graphics|Mali|Adreno|PowerVR/i.test(gpu) ? 'low' : 'medium', level = ['ultra', 'high', 'medium', 'low'].includes(save.quality) ? save.quality : auto;
  const Q = { ultra: { ultra: true, shadow: 4096, grass: 64000, trees: 1, msaa: 4, dpr: 2, aniso: 16, bloom: true }, bare: { shadow: 512, grass: 0, trees: .35, msaa: 0, dpr: .5, bloom: false, aniso: 1, flat: true }, low: { shadow: 1024, grass: 9000, trees: .5, msaa: 0, dpr: coarse ? 2 : 1, bloom: false, aniso: 4 }, medium: { shadow: 2048, grass: 24000, trees: .8, msaa: 4, dpr: 1.25, bloom: true }, high: { shadow: 4096, grass: 42000, trees: 1, msaa: 4, dpr: 1.75, bloom: true } }[level];
  // On touch devices, spend the Ultra budget on shading and nearby detail.
  // FXAA avoids the extra multisampled color and depth buffers on tiled GPUs.
  if (coarse && Q.ultra) Object.assign(Q, { msaa: 0, shadow: 2048, dpr: 1.75 });
  Golf.refine = Q.ultra || (level === 'high' && !coarse);
  Q.reflect = Q.ultra || level === 'high' || (!coarse && level === 'medium' && !built);
  Q.smallMirror = Q.reflect && !Q.ultra && (coarse || level === 'medium');
  if (built && level === 'medium') Object.assign(Q, { msaa: 0, bloom: false, grass: 16000, dpr: 1 }); Q.fxaa = !Q.msaa && !Q.flat; Golf.msaa = Q.msaa > 0; // phones draw at up to twice the CSS size and smooth edges with FXAA; the frame-rate governor steps that down
  const R = new THREE.WebGLRenderer({ canvas, context }); R.debug.checkShaderErrors = location.protocol === 'file:'; R.shadowMap.enabled = !Q.flat; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.NeutralToneMapping; // Keep thin flagsticks and distant branches when the canvas resolves to display pixels.
  const pixelBudget = coarse ? 2600000 : Q.ultra ? 8400000 : 6200000;
  const sampleScale = coarse ? 1 : Q.ultra ? 2 : level === 'high' ? 1.4 : 1;
  const targetScale = Math.min(Math.max(devicePixelRatio || 1, sampleScale), Q.dpr);
  let resolution = targetScale, dpr;
  const fitResolution = () => { dpr = Math.min(resolution, Math.sqrt(pixelBudget / (innerWidth * innerHeight))); };
  fitResolution(); R.setPixelRatio(dpr);
  // the graphics card can be reset under the game (a driver restart, a laptop waking): count it, wait for the card to come back, and draw the one-off maps again (here in play, in warm() while loading)
  let losses = 0, drawn = 0, started = false, stopped = false; const glx = R.getContext(); canvas.addEventListener('webglcontextlost', () => {
    losses++; if (started) setTimeout(() => { if (!glx.isContextLost() || stopped) return; stopped = true; open(`<h2>The picture stopped</h2><p>Your graphics card was reset and hasn’t come back. Reload the page to carry on.${onCourse() ? ' Your round is saved up to this hole.' : ''}</p><footer><button class="go" onclick="location.reload()">Reload</button></footer>`, true); }, 4000);
  });
  canvas.addEventListener('webglcontextrestored', () => { if (stopped) { stopped = false; close(); } if (started && S.state !== 'load') { drawn = losses; World.redraw(R); setSky().catch(() => { }); } });
  const alive = () => new Promise((ok, no) => { const t0 = performance.now(), look = () => { if (!glx.isContextLost()) ok(); else if (performance.now() - t0 > 8000) no(Object.assign(new Error('the graphics card stopped responding'), { reset: true })); /* boot.js then restarts loading once */ else setTimeout(look, 50); }; look(); });
  // three.js never settles compileAsync if the card is reset or a material goes away meanwhile, so never wait on it alone
  const settle = p => new Promise(ok => { const n = losses, t0 = performance.now(), t = setInterval(() => { if (losses !== n || glx.isContextLost() || performance.now() - t0 > 15000) end(); }, 50), end = () => { clearInterval(t); ok(); }; p.then(end, end); });
  try { await Promise.all(['700 40px "Barlow Condensed"', '600 40px "Barlow Condensed"'].map(f => document.fonts.load(f))); } catch { }
  progress(.1);
  Boot.load('js/data/sky-' + Weather.look(save.time, save.weather, 0, false).sky + '.js').catch(() => { });
  if (save.weather === 'sunny') Boot.load('js/data/sky-cumulus.js').catch(() => { });
  Golf.texMax = level === 'low' || level === 'bare' ? 1280 : Infinity; // small tiers decode the big maps at half size: less to upload and keep
  // the range is built and its shaders compile while Matt and the textures are still downloading (js/boot.js)
  await alive(); Season.current = save.season; Season.leaves = { trees: save.leaves, ground: save.litter }; let W = new World(R, Q), site = W.site; const rangeW = W, stage = new THREE.Group(); W.scene.add(stage); progress(.2); W.skyFor(Weather.look(save.time, save.weather, 0, false).sky).catch(() => { }); const early = precompile(W.scene).then(() => prerender(W.scene));
  const roster = Players.roster(() => localStorage, Scores, save);
  let homePlayer = roster.find(save.homePlayer) || roster.matt;
  const initialOutfit = roster.clothing(homePlayer);
  const dressing = initialOutfit && Boot.load('js/wardrobe.js').then(() => Wardrobe.fetch(initialOutfit)).catch(e => console.warn(e));
  Golf.avatars.prefetch(homePlayer.appearance).catch(() => { });
  await Boot.load('js/data/matt.js'); const matt = new Golfer(); stage.add(matt.group);
  await Golf.avatars.prepare(matt, homePlayer.appearance).catch(e => console.warn(e));
  Golf.avatars.apply(matt, homePlayer.appearance);
  if (dressing) { await dressing; await window.Wardrobe?.wear(matt, initialOutfit).catch(e => console.warn(e)); } progress(.35); const early2 = Promise.all([early, precompile(W.scene)]).then(() => prerender(W.scene)); await Promise.all([matt.ready(), early, early2]); progress(.5); // stage: everything that moves with the player from one place to the next
  const cam = new THREE.PerspectiveCamera(38, 1, .05, 6000), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: Q.msaa }), comp = new THREE.EffectComposer(R, rt), pass = new THREE.RenderPass(W.scene, cam); comp.addPass(pass);
  // Only the scene needs multisampling and depth. Pin the first pass to that
  // buffer regardless of the number of post passes enabled on this device.
  comp.renderTarget1.samples = 0;
  comp.renderTarget1.depthBuffer = false;
  // The rangefinder also needs the scene depth on phones without post effects.
  comp.renderTarget2.depthTexture = new THREE.DepthTexture(4, 4);
  const shutter = new GolfFX.Shutter();
  function renderScene(dt) {
    if (W.openCup) cupCentre.value.copy(W.openCup);
    else cupCentre.value.set(0, -1e4, 0);
    if (comp.readBuffer !== comp.renderTarget2) comp.swapBuffers();
    if (Q.post) {
      const mode = playback ? (playback.onPlayer ? '' : 'replay')
        : dialogOpen ? '' : S.state === 'fly' ? 'fly'
        : S.state === 'flight' && save.follow ? (S.greenCut ? 'cup' : 'follow') : '';
      shutter.update(cam, mode, save.motionBlur, ballM, dt);
    }
    comp.render(dt);
  }
  /* depth-based pass on high and medium, straight after the scene and before bloom: ambient occlusion and short sun contact shadows (half size, blurred along depth so they never speckle),
     light shafts round a low sun (quarter size), and a sun-tinted haze that thickens with distance. One pass object; its small targets are its own. */
  const ART_ = window.ART || {}; Q.post = (Q.ultra || level === 'high' || level === 'medium') && (ART_.ao || ART_.atmo) ? { ao: ART_.ao ? 1 : 0, contact: ART_.ao && ART_.contact !== 0 ? 1 : 0, atmo: ART_.atmo ? 1 : 0, taps: Q.ultra ? 14 : level === 'high' ? 10 : 6 } : null;
  if (Q.post) {
    const VS = 'varying vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const qs = new THREE.Scene(), qc = new THREE.Camera(), qm = new THREE.Mesh(tri); qm.frustumCulled = false; qs.add(qm);
    const mk = (frag, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: frag, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });
    const rtOpt = { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, aoA = new THREE.WebGLRenderTarget(4, 4, rtOpt), aoB = new THREE.WebGLRenderTarget(4, 4, rtOpt), shA = new THREE.WebGLRenderTarget(4, 4, rtOpt), shB = new THREE.WebGLRenderTarget(4, 4, rtOpt);
    const focusRT = new THREE.WebGLRenderTarget(4, 4, { ...rtOpt, type: THREE.HalfFloatType });
    const U = { aperture: { value: .008 }, portraitDepth: { value: 0 }, tBackground: { value: null }, tDepth: { value: null }, tDiffuse: { value: null }, tAO: { value: null }, tSh: { value: null }, proj: { value: new THREE.Matrix4() }, inv: { value: new THREE.Matrix4() }, camW: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2(1, 1) }, dir: { value: new THREE.Vector2() },
      sunV: { value: new THREE.Vector3() }, sunW: { value: new THREE.Vector3(0, 1, 0) }, sunUV: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() }, fogCol: { value: new THREE.Color() }, k: { value: new THREE.Vector4() }, aspect: { value: 1 } };
    Object.assign(U, shutter.uniforms, {
      tLight: { value: null }, tLand: { value: null }, tMist: { value: null }, tCanopy: { value: null },
      landExtent: { value: null }, lightMatrix: { value: null }, drift: { value: new THREE.Vector2() }
    });
    const DEPTH = `uniform highp sampler2D tDepth; uniform mat4 proj, inv; uniform vec2 px; float dAt(vec2 u){ return textureLod(tDepth, u, 0.).r; } vec3 at(vec2 u){ vec4 p = inv * vec4(u * 2. - 1., dAt(u) * 2. - 1., 1.); return p.xyz / p.w; } float lz(vec2 u){ return proj[3][2] / (dAt(u) * 2. - 1. + proj[2][2]); }
      float ign(){ return fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))); }\n`;
    // Scale occlusion, ray length and depth bias down together for close-ups.
    // r measures ambient occlusion, g measures contact shadows from the sun.
    const aoM = mk(`varying vec2 v; uniform vec3 sunV; uniform vec4 k; ${DEPTH}
      void main(){ float d = dAt(v); if (d > .9999999) { gl_FragColor = vec4(1.); return; } vec3 P = at(v), l = at(v - vec2(px.x, 0.)), r = at(v + vec2(px.x, 0.)), u = at(v + vec2(0., px.y)), b = at(v - vec2(0., px.y));
        vec3 dx = abs(l.z - P.z) < abs(r.z - P.z) ? P - l : r - P, dy = abs(b.z - P.z) < abs(u.z - P.z) ? P - b : u - P, N = normalize(cross(dx, dy)); // the nearer neighbour each way, so an edge does not bend the normal
        float closeUp = 1. - smoothstep(3.9, 7.0, -P.z);
        float n = ign(), a = 6.2832 * n, R = mix(.46, 3.8, smoothstep(6., 95., -P.z));
        R = mix(R, .066, closeUp);
        float rp = min(R * proj[1][1] / -P.z * .5 / px.y, 70.), o = 0., sh = 1.;
        if (k.x > 0. && rp > 2. && -P.z < 240.) {
          float bias = mix(.025 - .002 * P.z, .002, closeUp), soft = mix(.01, .00065, closeUp);
          for (int i = 0; i < TAPS; i++) {
            float f = sqrt((float(i) + .5) / float(TAPS));
            vec3 s = at(v + vec2(cos(a), sin(a)) * f * rp * px) - P;
            a += 2.39996;
            float l2 = dot(s, s);
            o += max(0., dot(s, N) - bias) / (l2 + soft) * (1. - smoothstep(R * R * .5, R * R * 1.8, l2));
          }
          o *= mix(9.6 + 6. * R, 1.76, closeUp) / float(TAPS);
        }
        if (k.y > 0. && -P.z < 45. && dot(N, sunV) > .02) {
          float L = mix(.30 - .008 * P.z, .092, closeUp);
          float offset = mix(.012, .0024, closeUp);
          for (int i = 0; i < 8; i++) {
            vec3 q = P + N * offset + sunV * (L * (float(i) + n) / 8.);
            vec4 c = proj * vec4(q, 1.);
            vec2 uq = c.xy / c.w * .5 + .5;
            float dz = at(uq).z - q.z;
            if (dz > mix(.012 - .0025 * P.z, .0045, closeUp) && dz < L) { sh = min(sh, float(i) / 12.); break; }
          }
        }
        gl_FragColor = vec4(clamp(1. - o * .11, .39 * closeUp, 1.), sh, 0., 1.); }`, U, { TAPS: Q.post.taps });
    // nine taps each way; a neighbour at another depth does not count, so the shading keeps to its own surface
    const blurM = mk(`varying vec2 v; uniform sampler2D tAO; uniform vec2 dir; ${DEPTH}
      void main(){ float z = lz(v), ws = 0.; vec2 s = vec2(0.); for (int i = -4; i <= 4; i++) { vec2 q = v + dir * float(i); float w = exp(-float(i * i) / 9.) * max(0., 1. - abs(lz(q) - z) / mix(.021, .03 * z + .06, smoothstep(3.9, 7., z))); s += textureLod(tAO, q, 0.).rg * w; ws += w; } gl_FragColor = vec4(s / max(ws, 1e-4), log2(1. + z) * .125, 1.); }`, U);
    const shM = mk(DEPTH + GolfFX.shafts, U, { AIR_STEPS: Q.ultra ? 14 : Golf.refine ? 10 : 6 });
    const sbM = mk('varying vec2 v; uniform sampler2D tSh; uniform vec2 dir; void main(){ float s = 0.; for (int i = -2; i <= 2; i++) s += textureLod(tSh, v + dir * float(i), 0.).r; gl_FragColor = vec4(vec3(s / 5.), 1.); }', U);
    // Gather only behind the focus plane so hair and clubs stay crisp.
    const background = mk(`varying vec2 v; uniform sampler2D tDiffuse; uniform float portraitDepth, aperture; ${DEPTH}
      void main() {
        vec4 sum = vec4(0.);
        vec2 stepUV = vec2(px.x / px.y, 1.) * aperture, ray = vec2(1., 0.);
        for (int i = 0; i < 16; ++i) {
          vec2 q = v + ray * stepUV * sqrt((float(i) + .5) / 16.);
          float weight = smoothstep(portraitDepth, portraitDepth + .95, lz(q));
          sum += vec4(textureLod(tDiffuse, q, 0.).rgb, 1.) * weight;
          ray = mat2(-.737369, .67549, -.67549, -.737369) * ray;
        }
        gl_FragColor = sum / 16.;
      }`, U);
    // k: x occlusion strength, y contact shadow strength, z haze per metre, w shaft strength
    const art = new THREE.ShaderPass({ uniforms: U,
      defines: { MOTION_TAPS: Q.ultra ? 4 : Golf.refine ? 3 : 2, ...(Golf.refine ? { JOINT_UPSAMPLE: 1 } : {}) },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse, tAO, tSh, tBackground; uniform float portraitDepth; uniform mat4 camW; uniform vec3 sunW, sunCol, fogCol; uniform vec4 k; ${DEPTH}
      ${GolfFX.motion}
      ${GolfFX.occlusion}
      void main(){ vec4 c = texture2D(tDiffuse, v); float d = dAt(v); vec3 P = at(v), dw = normalize(mat3(camW) * P); float mu = max(dot(dw, sunW), 0.);
        c.rgb = expose(c.rgb, P);
        float defocus = 0.;
        if (portraitDepth > 0. && -P.z > portraitDepth) {
          vec4 farColor = texture2D(tBackground, v);
          float fade = smoothstep(portraitDepth, portraitDepth + 4., -P.z);
          defocus = fade * smoothstep(.01, .22, farColor.a);
          c.rgb = mix(c.rgb, farColor.rgb / max(.01, farColor.a), defocus);
        }
        if (d < .9999999) { float dist = length(P); vec2 a = mix(occlusionAt(v, -P.z), vec2(1.), .82 * defocus); float lum = dot(c.rgb, vec3(.3, .6, .1));
          c.rgb *= mix(1., mix(a.r, 1., smoothstep(.6, 2.4, lum) * .5), k.x * (1. - smoothstep(135., 230., dist))) * mix(1., mix(.55, 1., a.g), k.y * smoothstep(45., 25., dist)); // bright sunlit surfaces keep more of their light: occlusion is for the sky's share
          float f = 1. - exp(-dist * k.z); vec3 sunT = sunCol / max(max(sunCol.r, sunCol.g), max(sunCol.b, 1e-3)); vec3 haze = fogCol * mix(vec3(.63, .81, 1.04), sunT * 1.12, pow(mu, 5.) * .85 + .10); // blue away from the sun, the sun's own colour towards it
          c.rgb = mix(c.rgb, haze, f * .62); }
        // Less air between the camera and the golfer. Preserve contrast at address even when playing straight into the sunset.
        float air = mix(.12, .84, smoothstep(3., 42., length(P)));
        c.rgb += sunCol * texture2D(tSh, v).r * k.w * air; ${ART_.aoView ? 'c.rgb = vec3(texture2D(tAO, v).r * mix(.55, 1., texture2D(tAO, v).g)) * .8;' : ''} gl_FragColor = c; }` });
    Object.assign(art.uniforms, U); /* ShaderPass copies its uniforms; share ours instead */ const draw = art.render.bind(art), v3 = new THREE.Vector3(), put = (r, m, target) => { qm.material = m; r.setRenderTarget(target); r.render(qs, qc); };
    art.setSize = (w, h) => { aoA.setSize(w >> 1, h >> 1); aoB.setSize(w >> 1, h >> 1); shA.setSize(w >> 2, h >> 2); shB.setSize(w >> 2, h >> 2); focusRT.setSize(w >> 2, h >> 2); };
    art.render = (r, wb, rb, ...x) => { const T = W.time || {}, P = Q.post, sd = W.sunDir || v3.set(0, 1, 0), day = Math.max(0, Math.min(1, ((T.power ?? 4) - .8) / 3)) * (T.shade ?? 1);
      U.tDepth.value = rb.depthTexture; U.proj.value.copy(cam.projectionMatrix); U.inv.value.copy(cam.projectionMatrixInverse); U.camW.value.copy(cam.matrixWorld); U.px.value.set(1 / rb.width, 1 / rb.height); U.aspect.value = rb.width / rb.height;
      U.sunW.value.copy(sd); U.sunV.value.copy(sd).transformDirection(cam.matrixWorldInverse); U.sunCol.value.setRGB(...(T.sun || [1, 1, 1])); U.fogCol.value.copy(W.scene.fog.color);
      const s = v3.copy(sd).multiplyScalar(1e4).add(cam.position).project(cam), front = U.sunV.value.z < -.05 ? 1 : 0, low = 1 - Math.max(0, Math.min(1, (sd.y - .22) / .5)); U.sunUV.value.set(s.x * .5 + .5, s.y * .5 + .5, front);
      U.k.value.set(P.ao * (ART_.aoK ?? .85), P.contact * day * (ART_.csK ?? .8), P.atmo * clamp((T.fog || .0005) * .52, .00014, .0024) * (ART_.hazeK ?? 1), P.atmo * front * day * (.024 + .19 * low) * (ART_.shaftK ?? 1));
      const old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
      const focusGolfer = S.state === 'title' || playback?.onPlayer;
      U.portraitDepth.value = focusGolfer ? Math.max(1.7, cam.position.distanceTo(matt.group.position) + .28) : 0;
      if (U.portraitDepth.value) {
        U.aperture.value = S.state === 'title' ? .0085 : .0046;
        U.tDiffuse.value = rb.texture;
        put(r, background, focusRT);
        U.tBackground.value = focusRT.texture;
      }
      if (P.ao) { put(r, aoM, aoA); U.tAO.value = aoA.texture; U.dir.value.set(2 / rb.width, 0); put(r, blurM, aoB); U.tAO.value = aoB.texture; U.dir.value.set(0, 2 / rb.height); put(r, blurM, aoA); U.tAO.value = aoA.texture; }
      if (U.k.value.w > 0 && W.sun.shadow.map) {
        U.tLight.value = W.sun.shadow.map.texture;
        U.lightMatrix.value = W.sun.shadow.matrix;
        U.tLand.value = W.hMap; U.tCanopy.value = W.shadeRT.texture;
        U.landExtent.value = W.uni.ext.value; U.tMist.value = W.t.noise;
        U.drift.value.copy(W.uni.wind.value).multiplyScalar(W.uni.time.value * .6);
        put(r, shM, shA); U.tSh.value = shA.texture;
        U.dir.value.set(4 / rb.width, 4 / rb.height); put(r, sbM, shB); U.tSh.value = shB.texture;
      } else U.k.value.w = 0;
      r.setRenderTarget(old); r.autoClear = ac; draw(r, wb, rb, ...x); };
    comp.addPass(art);
  } const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(4, 4), .115, .30, 1.25); if (Q.bloom) comp.addPass(bloom); comp.addPass(new THREE.OutputPass());
  // final grade on the display image: FXAA where there is no multisampling, then saturation, a gentle S-curve, shadow and highlight tints and a vignette, all set per sky by World.setSky (World.grade)
  const grade = new THREE.ShaderPass({ defines: Q.fxaa ? { FXAA: 1 } : {}, uniforms: { tDiffuse: { value: null }, t: { value: 0 }, sat: { value: 1.22 }, px: { value: new THREE.Vector2(1, 1) }, ...World.grade }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse; uniform float t, sat, con, vig; uniform vec2 px; uniform vec3 lift, gain;
    float lum(vec3 c){ return dot(c, vec3(.299, .587, .114)); } vec3 tx(vec2 u){ return texture2D(tDiffuse, u).rgb; }
    // Contrast-limited sharpening, after edge antialiasing. Bound the result
    // with the local range to avoid light rims on the tree line and flagsticks.
    vec3 resolveDetail(vec3 c){
      vec2 stepUV = px * ${Q.ultra ? '1.42' : '1.'};
      vec3 l = tx(v - vec2(stepUV.x, 0.)), r = tx(v + vec2(stepUV.x, 0.));
      vec3 b = tx(v - vec2(0., stepUV.y)), u = tx(v + vec2(0., stepUV.y));
      vec3 low = min(min(l, r), min(b, u)), high = max(max(l, r), max(b, u));
      float contrast = max(max(high.r - low.r, high.g - low.g), high.b - low.b);
      float amount = mix(${Q.fxaa ? '1.04' : '.85'}, .12, smoothstep(.07, .42, contrast));
      vec3 detail = clamp(c - (l + r + b + u) * .25, -.059, .059);
      return clamp(c + amount * detail, min(low, c) - .019, max(high, c) + .019);
    }
    void main(){ vec3 c = tx(v);
      #ifdef FXAA
        { vec3 a = tx(v + vec2(-1., -1.) * px), b = tx(v + vec2(1., -1.) * px), e = tx(v + vec2(-1., 1.) * px), f = tx(v + vec2(1., 1.) * px); float la = lum(a), lb = lum(b), le = lum(e), lf = lum(f), lm = lum(c), lo = min(lm, min(min(la, lb), min(le, lf))), hi = max(lm, max(max(la, lb), max(le, lf)));
          vec2 d = vec2(-((la + lb) - (le + lf)), (la + le) - (lb + lf)); float r = max((la + lb + le + lf) * .03125, 1. / 128.); d = clamp(d / (min(abs(d.x), abs(d.y)) + r), -8., 8.) * px;
          vec3 A = .5 * (tx(v - d / 6.) + tx(v + d / 6.)), B = A * .5 + .25 * (tx(v - d * .5) + tx(v + d * .5)); float lB = lum(B); if (hi - lo > .04) c = lB < lo || lB > hi ? A : B; }
      #endif
      ${Q.flat ? '' : 'c = resolveDetail(c);'}
      float l = lum(c);
      // Preserve variations in greens while rolling off intensely lit turf.
      float grass = smoothstep(.035,.19,c.g-max(c.r,c.b));
      c = mix(vec3(l), c, (sat / 1.19) * (1. - .145 * grass));
      c *= mix(vec3(1.), vec3(1.024,.955,.928), grass); c = clamp(c, 0., 1.); c = mix(c, c * c * (3. - 2. * c), con); c *= mix(lift, gain, smoothstep(.04, .75, l)); vec2 d = v - .5; c *= 1. - dot(d, d) * vig; c += (fract(sin(dot(gl_FragCoord.xy + t, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; gl_FragColor = vec4(c, 1.); }` }); Object.assign(grade.uniforms, World.grade); comp.addPass(grade); // ShaderPass copies its uniforms, so hand back the shared ones
  let portrait = false; const size = () => { const w = innerWidth, h = innerHeight; portrait = w < h; fitResolution(); R.setPixelRatio(dpr); R.setSize(w, h, false); comp.setPixelRatio(dpr); comp.setSize(w, h); grade.uniforms.px.value.set(1 / (w * dpr), 1 / (h * dpr)); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  addEventListener('resize', () => {
    const wasPortrait = portrait;
    size(); S.free = null; seatCaption();
    if (wasPortrait !== portrait && Bag.group && (S.state === 'title' || S.state === 'address')) bag(S.state === 'title');
  });

  /* ---------------------------------------------------------------- ball, tracer, particles */
  const spinQ = new THREE.Quaternion();
  const ballM = new THREE.Mesh(W.ballGeo, W.ballMat.clone()); ballM.castShadow = true; stage.add(ballM);
  // Shade each dimple as it slips below the rim. The active hole can change
  // with the pin setting, the practice target or the camera during a replay.
  const cupCentre = { value: V(0, -1e4, 0) };
  ballM.material.onBeforeCompile = shader => {
    shader.uniforms.cupCentre = cupCentre;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 cupCentre; varying vec3 inCup;')
      .replace('#include <project_vertex>', '#include <project_vertex>\ninCup = (modelMatrix * vec4(transformed, 1.)).xyz - cupCentre;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 inCup;')
      .replace('#include <opaque_fragment>', `if (dot(inCup.xz, inCup.xz) < .003) {
          outgoingLight *= mix(.025, 1., smoothstep(-.048, .007, inCup.y));
        }
        #include <opaque_fragment>`);
  };
  // The physics coordinates are the centre of a sphere on the ground plane.
  // Only the visible cover settles into the grass or a plugged bunker lie.
  const lieInset = (p, lie, buried) => Phys.R * (lie === 'sand' ? .72 * (buried || 0) : .54 * Phys.roughDepth(p.x, p.z, lie));
  function visibleBall(out) {
    const { p, v, state } = ball;
    out.copy(p);
    if (ball.t === 0) return out.copy(ballM.position);
    if (state === 'rest' || (state === 'roll' && !ball.sink && !ball.lip)) {
      const speed = Math.hypot(v.x, v.z);
      if (speed < 1.8) out.y -= lieInset(p, lieOf(p.x, p.z), ball.buried) * (1 - smoothstep(speed, 0, 1.8));
    }
    return out;
  }
  const partners = new THREE.InstancedMesh(W.ballGeo, W.ballMat.clone(), 3);
  partners.setColorAt(0, new THREE.Color());
  partners.material.color.set(0xffffff); partners.count = 0; partners.frustumCulled = false;
  partners.castShadow = true; stage.add(partners);
  const MAXP = 900, tg = new THREE.BufferGeometry(), tp = new Float32Array(MAXP * 6), tq = new Float32Array(MAXP * 6), ts = new Float32Array(MAXP * 2), tu = new Float32Array(MAXP * 2), ti = []; for (let i = 0; i < MAXP; i++) { ts[i * 2] = 1; ts[i * 2 + 1] = -1; if (i) ti.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('next', new THREE.BufferAttribute(tq, 3)); tg.setAttribute('side', new THREE.BufferAttribute(ts, 1)); tg.setAttribute('u', new THREE.BufferAttribute(tu, 1)); tg.setIndex(ti); tg.setDrawRange(0, 0);
  const tm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { res: { value: new THREE.Vector2(1, 1) }, a: { value: 1 }, w: { value: 5 } }, vertexShader: 'attribute vec3 next; attribute float side, u; uniform vec2 res; uniform float w; varying float s, k; void main(){ vec4 a = projectionMatrix * viewMatrix * vec4(position, 1.), b = projectionMatrix * viewMatrix * vec4(next, 1.); vec2 d = normalize((b.xy / b.w - a.xy / a.w) * res + 1e-5); a.xy += vec2(-d.y, d.x) * side * w / res * a.w; gl_Position = a; s = side; k = u; }', fragmentShader: 'varying float s, k; uniform float a; void main(){ float e = 1. - abs(s); vec3 c = mix(vec3(1., .24, .03), vec3(1., .62, .25), smoothstep(.5, 1., e)); gl_FragColor = vec4(c * 1.5, a * smoothstep(0., .45, e) * smoothstep(0., .03, k)); }' });
  const tracer = new THREE.Mesh(tg, tm); tracer.frustumCulled = false; tracer.renderOrder = 5; stage.add(tracer); let tn = 0;
  const trace = p => { if (tn >= MAXP) return; const i = tn * 6; tp.set([p.x, p.y, p.z, p.x, p.y, p.z], i); tq.set([p.x, p.y, p.z, p.x, p.y, p.z], i); if (tn) tq.set([p.x, p.y, p.z, p.x, p.y, p.z], i - 6); if (tn) { const d = [p.x - tp[i - 6], p.y - tp[i - 5], p.z - tp[i - 4]]; tq.set([p.x + d[0], p.y + d[1], p.z + d[2], p.x + d[0], p.y + d[1], p.z + d[2]], i); } tu[tn * 2] = tu[tn * 2 + 1] = tn / 60; tn++; tg.attributes.position.needsUpdate = tg.attributes.next.needsUpdate = tg.attributes.u.needsUpdate = true; tg.setDrawRange(0, Math.max(0, tn - 1) * 6); };
  const sky = new Fireworks(stage), impacts = new GolfFX.Impacts(stage, coarse ? 144 : 260);
  // aim guide: a faint line to a ring where the shot should finish
  const GN = 60, gg = new THREE.BufferGeometry(), gp = new Float32Array((GN + 1) * 6), gu = new Float32Array((GN + 1) * 4), gi = []; for (let i = 0; i < GN; i++) gi.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3)); gg.setAttribute('uv', new THREE.BufferAttribute(gu, 2)); gg.setIndex(gi);
  const gm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { dash: { value: 5 }, a: { value: .42 } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float dash, a; void main(){ float cycles = v.y / dash; float edge = min(fwidth(cycles), .18); float d = 1. - smoothstep(.275 - edge, .275 + edge, abs(fract(cycles) - .5)); gl_FragColor = vec4(1., .995, .91, a * d * smoothstep(0., dash * 1.45, v.y) * (1. - smoothstep(.21, .5, abs(v.x - .5)))); }' });
  const guide = new THREE.Group(), gl = new THREE.Mesh(gg, gm), gr = new THREE.Mesh(new THREE.RingGeometry(.885, 1, 72), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .6, depthWrite: false, toneMapped: false })); gl.frustumCulled = false; guide.add(gl, gr); stage.add(guide);
  const rain = new Weather.Rain(stage, Q); rain.fog = W.scene.fog;

  /* ---------------------------------------------------------------- state */
  // at: where the ball lies (ground point), lie: what it lies on, aim: heading in degrees (0 = -z), base: the suggested heading, goal: the point aimed for, scale: power at the 100% line (a chip uses less of the club)
  let CLUBS = Golf.CLUBS;
  const S = { state: 'title', mode: 'practice', club: CLUBS.find(c => c.id === '7i'), at: V(), lie: 'tee', aim: 0, base: 0, goal: null, goalD: 0, scale: 1, range: 3, shape: 0, height: 0, cam: 0, balls: 0, shots: [], score: 0, streak: 0, target: -1, t: 0, pose: 0, power: 0, bar: 0, wind: { x: 0, y: 0, z: 0 }, orbit: { x: 0, y: 0 } }; let ball = null, shot = null, last = null, meter = null, drag = null, dialogOpen = false, obs = null, obsP = null, kit = null;
  const onCourse = () => S.mode === 'course', putting = () => S.club.id === 'PT', clubOf = id => CLUBS.find(c => c.id === id), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), heading = (a, b) => Math.atan2(b.x - a.x, a.z - b.z) / rad, turn = d => ((d + 540) % 360) - 180;
  const head = a => V(Math.sin(a * rad), 0, -Math.cos(a * rad)), carry = {}, total = {}, std = {}; // yards each club flies (the number he knows it by), and where it stops after rolling, in today's conditions
  const wetness = () => clamp(save.wet + (save.weather === 'rain' && !save.wetPick ? 1 : 0), -1, 2);
  // Keep the physical ball color separate from its flight model. Switching
  // turns also switches carry tables, including the values used by the caddie.
  let golfer = roster.matt, equipment = roster.matt.equipment, ballFlight = Players.tuning(equipment);
  function saveControl(k, value) {
    save[k] = value;
    if (golfer !== roster.matt && Object.hasOwn(golfer.controls, k)) {
      golfer.controls[k] = value;
      roster.persist();
    }
  }
  function equip(p) {
    // Keep Matt’s settings in the main save even if another player
    // refreshes the page or changes a shared setting.
    const oldReach = save.reach;
    if (p !== golfer) {
      if (golfer === roster.matt) homeControls = Players.controls(save);
      Object.assign(save, p === roster.matt ? homeControls : p.controls);
      if (p === roster.matt) homeControls = null;
      golfer = p;
    }
    const next = Golf.clubsFor(p);
    const changed = CLUBS !== next || equipment.ball !== p.equipment.ball || equipment.clubs !== p.equipment.clubs;
    CLUBS = next;
    equipment = p.equipment;
    ballFlight = Players.tuning(equipment, p);
    Bag.equip(equipment, p);
    ballM.material.map = Bag.ballMap(equipment.ball);
    ballM.material.name = Players.balls[equipment.ball].name;
    if (changed || save.reach !== oldReach) {
      conditions();
      S.needClub = null;
    }
  }
  function clubName(c, gear = equipment, detail = false) {
    const set = Players.clubSets[gear.clubs];
    if (c.id === 'PT') return (detail ? set.putter : set.stamp) + ' putter';
    if (detail && set.short && c.type === 'iron') return set.iron + ' ' + c.name;
    if (!set.driver) return c.name;
    if (c.id === 'D') return (detail ? set.name + ' ' : '') + set.driver + ' driver';
    if (detail && set.preset === 'david' && c.type === 'hybrid') return set.name + ' hybrid';
    if (detail && set.preset === 'david' && c.type === 'wedge') return set.name + ' ' + c.name;
    if (detail && c.type === 'iron') return set.iron + ' ' + c.name;
    if (detail && c.type === 'wood') return set.name + ' ' + c.name;
    return c.name;
  }
  const distances = new Map();
  function conditions() {
    const wet = wetness(), rain = save.weather === 'rain';
    Phys.setConditions({ wet, rain, season: save.season, course: onCourse() ? round?.id : null, greenSpeed: save.greenSpeed });
    // A turn change shouldn't simulate the whole bag again. Wind is handled
    // by the shot planner, separately from these still-air reference distances.
    const key = [wet, rain, save.reach, equipment.clubs, equipment.ball, ballFlight.preset].join('/');
    let table = distances.get(key);
    if (!table) {
      table = [];
      for (const c of CLUBS) if (c.id !== 'PT') {
        const launch = Phys.launch(c.id, { pace: save.reach, gear: ballFlight });
        const { carry, total } = Phys.simulate(launch);
        table.push({ id: c.id, launch, carry, total });
      }
      if (distances.size >= 8) distances.delete(distances.keys().next().value);
      distances.set(key, table);
    }
    for (const id of Object.keys(carry)) if (!clubOf(id)) {
      delete std[id]; delete carry[id]; delete total[id];
    }
    for (const row of table) {
      std[row.id] = row.launch;
      carry[row.id] = row.carry;
      total[row.id] = row.total;
    }
  }
  const field = w => Phys.windField(site, w, save.season === 'winter' ? .56 : 1);
  const groundLie = (aim = S.aim) => Phys.stance(site, S.at, aim, S.lie, S.buried);
  const newWind = () => { const k = WINDS[save.wind] ?? 2.2, d = WDIR[save.windDir], a = (d ? Math.atan2(d[1], d[0]) : Math.random() * 6.28) + (d ? (Math.random() - .5) * .4 : 0), s = k * (d ? .85 + Math.random() * .3 : .45 + Math.random() * .9); S.wind = field(Phys.v3(Math.cos(a) * s, 0, Math.sin(a) * s)); };
  const pinPos = i => W.pins[i].pos, dist2pin = () => flat(S.at, S.pin);
  const say = (a, b = '', ms = 2600) => { const c = $('call'); c.innerHTML = esc(a) + (b ? `<small>${esc(b)}</small>` : ''); c.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => c.classList.remove('on'), ms); };
  const talk = (e, info) => {
    if (save.talk) try {
      if (info?.club) info = { ...info, stockCarry: Phys.carryFor(info.club, golfer) };
      window.Commentary?.say(e, onCourse() && round ? { course: round.id, holes: round.count, ...info } : info);
    } catch { } // Nothing ever waits on the commentators.
  };
  const windKind = () => { const w = S.wind, h = head(S.aim), a = w.x * h.x + w.z * h.z, c = w.x * -h.z + w.z * h.x; return Math.hypot(a, c) < 1.8 ? null : Math.abs(a) < Math.abs(c) ? 'cross' : a < 0 ? 'into' : 'helping'; };
  const top = (x, z) => W.surface ? W.surface(x, z) : site.course && site.type(x, z) === 'water' ? site.ground(x, z).h : site.height(x, z); rain.height = (x, z) => top(x, z); // the surface you see: height() is the sea bed under water
  const lieOf = (x, z) => site.ground(x, z).type; // what a ball there really sits on: a bridge counts, the water under it doesn't
  const plant = () => { const d = W.season.density; obs = window.Obstacles ? Obstacles.build(site, Math.random, d) : null; obsP = window.Obstacles ? Obstacles.build(site, () => 0, d) : null; if (window.HoleMap) HoleMap.season = W.season.map; }; // bare trees let more balls through
  function grassDensity(w, fraction) {
    if ((w.thin || 1) === fraction) return;
    w.thin = fraction;
    for (const blade of w.blades) {
      const count = blade.userData.fullCount ??= blade.geometry.instanceCount;
      blade.geometry.instanceCount = Math.floor(count * fraction);
    }
  }
  const enter = w => {
    if (W !== w) W.releaseSky();
    W = w; site = w.site; w.grounds.gallery(save.gallery); w.scene.add(stage);
    pass.scene = w.scene; rain.fog = w.scene.fog; plant();
    grassDensity(w, S.thin || 1);
  };

  const bag = title => Bag.follow({ matt, site, at: S.at, aim: S.aim, club: S.club.id, putt: onCourse() && putting(), narrow: portrait, title }); // his golf bag, behind him or off the green (js/bag.js)
  function place(aimOnly = false) { // stand Matt to the ball for the current club and aim
    const tee = S.lie === 'tee', o = S.at, g = matt.group; matt.setClub(S.club, tee); g.rotation.set(0, Math.PI / 2 - S.aim * rad, 0); const b = V(matt.ball.x, 0, matt.ball.z).applyAxisAngle(UP, g.rotation.y); g.position.set(o.x - b.x, o.y, o.z - b.z); g.visible = true;
    const f = matt.feet?.(); if (f) { const dy = p => { const q = V(p[0], 0, p[1]).applyAxisAngle(UP, g.rotation.y).add(g.position); return site.height(q.x, q.z) - o.y; }; matt.setFooting(dy(f.L), dy(f.R)); } bag();
    const peg = tee && matt.tee > 0; W.peg.visible = peg; W.peg.position.set(o.x, o.y + matt.tee - .034, o.z); ballM.position.set(o.x, o.y + (tee ? matt.ball.y : Phys.R - lieInset(o, S.lie, S.buried)), o.z); ballM.scale.setScalar(1); ballM.visible = true; matt.group.updateMatrixWorld(true);
    clearTimeout(place.t);
    const changed = S.needAim !== S.aim || S.needClub !== S.club;
    if (changed && (S.needClub !== S.club || !place.hold)) need();
    else {
      // Only the expensive power simulation waits while the arrows are held.
      drawGuide();
      if (changed) place.t = setTimeout(() => { if (S.state === 'address') need(); }, 140);
    }
    hud(aimOnly);
  }
  const guideD = () => putting() ? Math.max(1, S.goalD) : S.need ? S.goalD : carry[S.club.id] * YD * S.scale;
  function drawGuide() { // hangs between the ball and the ring, lifted over any ground in between
    const putt = putting(), h = head(S.aim), d = guideD(), a = S.at, x1 = a.x + h.x * d, z1 = a.z + h.z * d, y1 = top(x1, z1), s0 = putt ? .12 : d < 40 ? .8 : 5, lift = putt ? .012 : .16;
    for (let i = 0; i <= GN; i++) { const s = lerp(s0, d, i / GN), w = putt ? .011 : Math.min(.22, .012 + .00225 * s), x = a.x + h.x * s, z = a.z + h.z * s, y = putt ? site.height(x, z) + lift : Math.max(top(x, z), lerp(a.y, y1, s / d)) + lift; gp.set([x + h.z * w, y, z - h.x * w, x - h.z * w, y, z + h.x * w], i * 6); gu.set([0, s - s0, 1, s - s0], i * 4); }
    gg.attributes.position.needsUpdate = gg.attributes.uv.needsUpdate = true; gm.uniforms.dash.value = putt ? .25 : d < 40 ? 1.2 : 5; gm.uniforms.a.value = putt ? .75 : .62;
    const n = site.ground(x1, z1); gr.visible = !putt; gr.position.set(x1, y1 + .22, z1); gr.quaternion.setFromUnitVectors(V(0, 0, 1), V(n.nx, n.ny, n.nz)); gr.scale.setScalar(clamp(d * .022, .5, 4));
    if (S.state === 'address') drawMap();
  }
  const windOn = () => save.assist === 'pro' ? undefined : S.wind; // the tick and the suggestions allow for the wind, except on Unforgiving
  /** tick on the meter: the power that should finish level with the target. Putts: the pace for the line he is aiming along, over the real slope (flat ground on Unforgiving) */
  function need() {
    S.needAim = S.aim; S.needClub = S.club; S.need = null; const asPlanned = S.layup && S.aim === S.base && S.club === S.planned && S.lie !== 'sand'; const el = $('mNeed'); el.style.display = 'none';
    if (putting()) { const r = S.read; S.need = (save.assist === 'pro' || !r || !window.Greens?.pace ? Math.min(S.goalD + .25, S.goalD * 1.5 + .05) : Math.abs(turn(S.aim - r.line)) < .01 ? r.linePace : Greens.pace(site, S.at, S.pin, S.aim)) / S.range; }
    else if (asPlanned) S.need = 1; else if (S.goal) { const p = Phys.need(S.club.id, site, S.at, S.aim, S.goalD, { pace: save.reach, gear: ballFlight, height: S.height, lie: S.lie, buried: S.buried, wind: windOn() }); S.need = p && p <= S.scale * 1.12 ? p / S.scale : null; }
    if (S.need && save.assist !== 'pro') el.style.cssText = `display:block;left:${14 + Math.min(S.need, 1.12) * 72}%`; zone(); drawGuide();
  }
  function ready() {
    S.free = null;
    replayButton.hidden = true;
    S.state = 'address'; S.t = 0; S.fw = S.celebrate = S.over = S.wince = false; stopShow(); ball = null; S.skip = false; tn = 0; tg.setDrawRange(0, 0); W.peg.rotation.set(0, 0, 0); S.react = 0; S.orbit.x = S.orbit.y = 0; S.needClub = null; S.idle = 0; $('call').classList.remove('on'); $('swing').classList.remove('on'); guide.visible = true; document.body.classList.remove('flying', 'cheer', 'dragging'); snapCam = true; endMeter(true);
    if (onCourse()) { if (S.next) { S.at.set(S.next.x, site.height(S.next.x, S.next.z), S.next.z); S.lie = S.next.lie; S.buried = S.next.buried || 0; S.next = null; }
      if (!teePlan || S.lie !== teePlan.lie || teePlan.pin !== S.pin || teePlan.player !== golfer ||
          teePlan.wind !== S.wind || teePlan.x !== S.at.x || teePlan.z !== S.at.z) {
        const work = plan();
        while (!work.next().done) { /* finish an unprepared lie before aiming */ }
      }
      teePlan = null;
    }
    else { S.at.set(0, site.height(0, 0), 0); S.lie = 'tee'; S.buried = 0; if (save.wind !== 'calm' && S.shots.length % 3 === 0) newWind(); nextTarget(); }
    place(); seatCaption(); announce();
  }
  function announce() { // one chance for the commentators before each shot
    const wind = windKind(), info = { mode: S.mode, club: S.club.id, yards: Math.round((S.goal ? dist2(S.pin || S.goal) : total[S.club.id] * YD) / YD), lie: S.lie, stroke: S.stroke + 1, par: S.hole?.par, n: S.hole?.n, toPin_m: S.pin ? dist2pin() : null, wind, rain: save.weather === 'rain' };
    if (onCourse() && putting()) { const r = S.read, after = S.stroke + 1 - S.hole.par; talk('puttSetup', { feet: Math.round(dist2pin() / FT), forWhat: after <= -2 ? 'eagle' : ['birdie', 'par', 'bogey'][after + 1] || null, breaks: !r || Math.abs(r.breakCm) < 6 ? null : r.breakCm > 0 ? 'right' : 'left', uphill: !r || Math.abs(r.up) < .06 ? null : r.up > 0, n: S.hole.n, mode: 'course' }); } else talk('setup', info);
  }
  const dist2 = p => flat(S.at, p);
  function nextTarget() {
    if (S.mode === 'target') { const seq = [0, 2, 1, 3, 4, 2, 5, 0, 3, 1]; S.target = seq[S.shots.length % 10]; while (S.target > 0 && Range.GREENS[S.target].yd > total.D) S.target--; W.setPin(S.target, Range.pin(S.target, 1 + S.shots.length)); } else S.target = S.mode === 'ctp' ? 3 : -1;
    W.ring(S.target, S.target >= 0); S.goal = S.pin = null; S.scale = 1; S.base = 0; if (S.target < 0) return;
    const p = S.goal = pinPos(S.target); S.goalD = dist2(p); S.aim = heading(S.at, p); S.club = shortest(S.goalD, S.aim) || clubOf('D');
  }
  /** the shortest club that gets there with a full swing */
  function shortest(d, aim, ok = () => true) { for (let i = CLUBS.length - 1; i >= 0; i--) { const c = CLUBS[i]; if (c.id === 'PT' || !inBag(c) || !ok(c) || total[c.id] * YD * 1.35 < d) continue; const p = Phys.need(c.id, site, S.at, aim, d, { pace: save.reach, gear: ballFlight, lie: S.lie, buried: S.buried, max: 1, wind: windOn() }); if (p) { shortest.p = p; return c; } } return null; }
  function begin(mode) {
    tape = null; replayButton.hidden = true;
    Sound.start(); S.mode = mode; S.balls = MODES[mode].balls; S.shots = []; S.score = 0; S.streak = 0; S.aim = 0; S.shape = S.height = 0; S.hole = null; S.stroke = 0; last = null; document.body.classList.remove('course', 'putting'); W.grid.visible = mode === 'drive'; if (mode === 'ctp') W.setPin(3, Range.pin(3, 2 + Math.random() * 5 | 0)); if (mode === 'drive') S.club = clubOf('D'); else if (mode === 'practice') S.club = clubOf('7i'); $('title').hidden = true; $('hud').hidden = false; newWind(); clearMonitor(); talk('welcome', { mode: 'range' }); ready(); canvas.focus({ preventScroll: true });
    if (mode === 'ctp') say('165 yards, number 6', `Best of the field: ${U.close(FIELD[0][1])}`, 3200); if (mode === 'target') say('Hit the lit green', 'Closer to the flag scores more', 3000); if (mode === 'drive') say('Keep it in the grid', '50 yards wide, longest one counts', 3000);
  }
  function title() {
    impacts.clear();
    leaveOnline();
    tape = null; replayButton.hidden = true;
    matt.fitCache = null;
    clearPartners(); ballM.material.color.copy(W.ballMat.color);
    if (onCourse() || golfer !== homePlayer) dress(homePlayer);
    equip(homePlayer);
    $('turnBadge').hidden = true; histories = []; S.state = 'title'; S.mode = 'practice'; S.fw = S.celebrate = false; stopShow(); window.Commentary?.stop?.(); syncCommentator(); if (W !== rangeW) { const old = W; enter(rangeW); old.dispose(); if (W.season.key !== save.season) W.setSeason(save.season); else W.setLeaves(); setSky(); } Sound.scene?.('range'); Sound.surf?.(0); S.at.set(0, site.height(0, 0), 0); ball = null; S.hole = S.pin = null; grid?.hide();
    $('title').hidden = false; $('hud').hidden = true; W.ring(0, false); W.grid.visible = false; tn = 0; tg.setDrawRange(0, 0); guide.visible = false; ballM.visible = false; W.peg.visible = false; document.body.classList.remove('flying', 'course', 'putting', 'cheer'); snapCam = true; matt.group.visible = true; matt.setFooting?.(0, 0);
    const going = Object.values(rounds).filter(begun), r = going.find(r => r.id === save.course) || going[0]; $('play').innerHTML = `<button><b>Play a course</b>${r ? `<em>On hole ${r.n}</em>` : ''}<span>${r ? `Carry on at ${esc(r.name)}, or start again.` : '621 holes in the US, Canada and Norway.'}</span></button>`;
    Boot.namePlayer(homePlayer.name);
    S.club = clubOf('7i'); matt.setClub(S.club); bag(true);
  }

  /* ---------------------------------------------------------------- a round of golf */
  let grid = null, round = null, info = null; // round: what is saved; info: the course's entry in Course.list
  const courseKit = () => kit ??= Promise.all([
    ...['course', 'greens', 'holemap', 'scorecard', 'multiplayer', 'course-wear'].map(f => loadScript(`js/${f}.js`)),
    Boot.load('js/eagle.js').catch(() => { }), // keep normal celebrations if the optional effect is unavailable
    Boot.load('js/data/guest-lines.js').catch(() => { }) // optional, guests stay quiet without it
  ]).then(() => {
    document.head.append(Object.assign(document.createElement('style'), { textContent: Scorecard.css || '' }));
    grid = new Greens.Grid(stage);
  }).catch(e => { kit = null; throw e; });
  const coursePlayer = () => match?.actors[seat] || roster.find(round?.players?.[seat]?.name || round?.solo) || roster.matt;
  const inBag = c => !onCourse() || (info?.putting ? c.id === 'PT' : !coursePlayer().omit.includes(c.id));
  const ink = (i = seat) => palette[i] || '#fafaf6';
  let seat = 0, histories = [], palette = [];
  function syncCommentator() {
    const players = onCourse() && round?.players;
    if (!players) {
      const p = onCourse() ? coursePlayer() : golfer;
      return window.Commentary?.setPlayer?.(p === roster.matt ? null : 0, p === roster.matt);
    }
    const name = Scores.tidy(players[seat]?.name);
    // The score book already maps plain "Matt" to Matt Lojko.
    window.Commentary?.setPlayer?.(seat, name === Scores.MATT || /^Matt Loyko$/i.test(name));
  }
  async function loadClothes(opening, id) {
    // Prepare the whole group before the first shot so a turn never waits on a download.
    const profiles = match?.actors || round.players?.map(p => roster.find(p.name)) || [coursePlayer()];
    const outfits = round.outfits || [roster.clothing(coursePlayer())];
    for (const p of profiles) if (p) R.initTexture(Bag.ballMap(p.equipment.ball));
    const looks = profiles.map(p => Golf.avatars.prepare(matt, p?.appearance).catch(e => console.warn(e)));
    await Promise.all([loadOutfits(outfits), ...looks]);
    // Build each different outfit before the first warm-up traversal. The
    // active golfer is dressed last in loadHole, after these hidden meshes.
    if (!opening || !round.players) return;
    const key = i => JSON.stringify([profiles[i]?.appearance, outfits[i]]);
    const built = new Set([key(seat)]);
    for (const [i, player] of profiles.entries()) {
      if (!player || built.has(key(i))) continue;
      await nextTick();
      if (id !== loadHole.id) return;
      built.add(key(i));
      await dress(player, outfits[i]);
    }
  }
  async function loadOutfits(outfits) {
    if (!outfits.some(Boolean)) return;
    if (!window.Wardrobe) await Boot.load('js/wardrobe.js');
    const heavy = outfits.find(Wardrobe.needs);
    if (heavy) await Wardrobe.fetch(heavy);
  }
  function dress(profile, outfit = roster.clothing(profile)) {
    Golf.avatars.apply(matt, profile.appearance, !!window.Wardrobe);
    if (window.Wardrobe) return Wardrobe.wear(matt, outfit).catch(e => console.warn(e));
  }
  function positions() {
    const n = S.hole.n, hole = round.progress[n];
    return round.players.flatMap((p, i) => {
      if (p.scores[n - 1] != null) return [];
      const choice = hole?.choices?.[i - (hole.turn - 1)];
      if (choice?.score != null) return [];
      const point = choice?.next || hole?.balls[i]?.next || openingBall();
      return [{ ...point, index: i, color: ink(i) }];
    });
  }
  const marks = [], projected = V();
  function clearPartners() {
    partners.count = marks.length = 0;
    $('ballLabels').replaceChildren();
  }
  function showBalls() {
    ballM.material.color.set(ink());
    clearPartners();
    const shown = [S.at];
    for (const p of positions()) {
      if (p.index === seat || p.lie === 'tee') continue;
      const h = site.height(p.x, p.z) + Phys.R;
      const el = document.createElement('div');
      el.style.setProperty('--color', p.color);
      el.dataset.seat = p.index;
      const name = round.players[p.index].name.trim().split(/\s+/)[0];
      el.innerHTML = `<i></i><span><b>P${p.index + 1}</b>${esc(name)}</span>`;
      $('ballLabels').append(el);
      marks.push({ point: V(p.x, h, p.z), el, line: el.firstChild, tag: el.lastChild });
      // A shared scramble lie needs one physical ball, even with two owners.
      if (shown.some(q => flat(p, q) < .001)) continue;
      shown.push(p);
      partners.setMatrixAt(partners.count, new THREE.Matrix4().makeTranslation(p.x, h, p.z));
      partners.setColorAt(partners.count++, new THREE.Color(p.color));
    }
    partners.instanceMatrix.needsUpdate = true;
    if (partners.instanceColor) partners.instanceColor.needsUpdate = true;
    for (const m of marks) m.width = m.tag.offsetWidth;
  }
  // Project the exact lies every frame, including while following a shot. The
  // ring stays on the ball even when nearby labels need to stack above it.
  function markBalls() {
    const width = innerWidth, height = innerHeight;
    for (const [i, m] of marks.entries()) {
      const v = projected.copy(m.point).project(cam);
      m.el.hidden = Math.abs(v.z) > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1;
      if (m.el.hidden) continue;
      const x = Math.round((1 + v.x) * width / 2), y = Math.round((1 - v.y) * height / 2);
      const right = (x >= width * .5 && x + m.width + 24 < width) || x < m.width + 24;
      m.left = right ? x + 17 : x - 17 - m.width;
      const dir = y > 115 ? -1 : 1;
      m.top = y + dir * 32 - 11;
      for (let j = 0; j < i; j++) {
        const other = marks[j];
        if (!other.el.hidden && m.left < other.left + other.width + 3 && other.left < m.left + m.width + 3 && Math.abs(m.top - other.top) < 25) {
          m.top = other.top + dir * 25;
          j = -1;
        }
      }
      const dx = right ? 22 : -22, dy = m.top + 11 - y;
      m.el.style.transform = `translate3d(${x}px,${y}px,0)`;
      m.tag.style.transform = `translate(${m.left - x}px,${m.top - y}px)`;
      m.line.style.transform = `rotate(${Math.atan2(dy, dx)}rad) translateX(5px) scaleX(${Math.hypot(dx, dy) - 5})`;
    }
  }
  const active = () => round.players?.[seat] || round;
  const begun = r => r?.v === 1 && (r.players ? r.players.length >= 2 : r.n > 1 || r.scores.some(v => v != null));
  const played = () => round.players ? info.holes.filter(h => Multiplayer.complete(round, h.n)).length : round.scores.filter(v => v != null).length;
  /** the next hole without a score after hole n (0 = from the start), or null */
  const unplayed = n => { if (round.players) return Multiplayer.nextHole(round, n); const i = round.scores.findIndex((v, k) => k >= n && v == null); return i < 0 ? null : i + 1; };
  const vs = () => Scorecard.vs(active().scores, info.holes), nextTick = () => window.scheduler?.yield?.() ?? new Promise(r => setTimeout(r));
  const bestKey = r => r.id + (r.count < Course.list.find(c => c.id === r.id).holes.length ? '-9' : ''), par = h => h.reduce((s, x) => s + x.par, 0), courseOf = r => Course.forTee(Course.list.find(x => x.id === r.id), r.tee, r.count);
  // Keep the names when the course or nine changes, even before the round starts.
  const newGroup = () => ({ count: 1, solo: homePlayer.name, names: [homePlayer.name, '', '', ''], looks: [], covers: [], order: 'shot' });
  let group = newGroup();
  const orders = {
    shot: ['After each shot', 'Take one shot per turn.'],
    hole: ['After each hole', 'Finish your hole before passing it on.'],
    traditional: ['Traditional', 'Tee off in honors order, then farthest from the cup plays next.'],
    scramble: ['2v2 scramble', 'P1 + P2 vs P3 + P4. Both hit, then pick the best ball.']
  };
  const orderText = order => orders[order][0];
  function playerOptions() {
    return `<fieldset class="pick" id="playerCount"><legend>How many players?</legend>
      ${[1, 2, 3, 4].map(n => `<label><input type="radio" name="players" value="${n}" ${group.count === n ? 'checked' : ''}><b>${n}</b></label>`).join('')}</fieldset>
      <div id="soloProfile" class="set" ${group.count !== 1 ? 'hidden' : ''}><label for="soloPlayer">Play as<small id="soloStatus" role="status"></small></label><select id="soloPlayer">${roster.list.map(p => `<option ${p.name === group.solo ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
      <div id="groupOptions" ${group.count === 1 ? 'hidden' : ''}>
        <datalist id="playerList">${roster.list.map(p => `<option value="${esc(p.name)}"></option>`).join('')}</datalist>
        <div id="playerNames">${group.names.map((name, i) => `<div class="playerEntry" ${i >= group.count ? 'hidden' : ''}><label><span><i class="ballChip"></i> Player ${i + 1}</span><input type="text" list="playerList" data-player="${i}" maxlength="24" value="${esc(name)}" autocomplete="off" autocapitalize="words" placeholder="Enter name"></label>
          <button data-outfit="${i}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3a4 4 0 0 0 8 0l6 4-2.5 5-2.5-1v10H7V11l-2.5 1L2 7Z"/></svg>Outfit</button></div>`).join('')}</div>
        <p class="groupNote">Choose outfits for this round or keep the defaults. Similar tops get different colors so you can tell whose turn it is.</p>
        <p id="groupError" role="alert" hidden></p>
        <fieldset class="pick" id="turnOrder"><legend>When do you switch players?</legend>
          ${Object.keys(orders).map(k => `<label ${k === 'scramble' && group.count !== 4 ? 'hidden' : ''}><input type="radio" name="order" value="${k}" ${group.order === k ? 'checked' : ''}><b>${orderText(k)}</b><span>${orders[k][1]}</span></label>`).join('')}
        </fieldset>
      </div>`;
  }
  const groupLooks = () => roster.forRound(group.names.slice(0, group.count), group.looks);
  function colorNames() {
    const colors = Players.distinct(group.names.slice(0, group.count).map((n, i) => roster.find(n)?.color ?? i));
    const looks = groupLooks();
    body.querySelectorAll('[data-outfit]').forEach((b, i) => {
      b.querySelector('svg').style.fill = Players.top(looks[i]);
      b.setAttribute('aria-label', 'Outfit for ' + (group.names[i].trim() || 'Player ' + (i + 1)));
    });
    body.querySelectorAll('#playerNames .ballChip').forEach((chip, i) => { chip.style.background = colors[i] || ''; });
  }
  // The home golfer is a choice, separate from whoever is up in a group.
  // A pending outfit should survive Done, but never replace a later choice.
  let soloPreview = false, selection = 0;
  async function selectHome(p, status) {
    const request = ++selection;
    homePlayer = p;
    Boot.namePlayer(p.name);
    equip(p);
    if (save.homePlayer !== p.name) {
      save.homePlayer = p.name;
      store();
    }
    syncCommentator();
    const current = () => selection === request && S.state === 'title';
    if (status) status.textContent = 'Loading…';
    try {
      await Promise.all([Golf.avatars.prepare(matt, p.appearance), loadOutfits([roster.clothing(p)])]);
      if (!current()) return;
      await dress(p);
      if (current() && status) status.textContent = '';
    } catch (e) {
      if (current()) {
        if (status) status.textContent = 'Preview unavailable';
        else say('Couldn’t load ' + p.name, 'Check your connection and try again.', 3500);
      }
      console.warn(e);
    }
  }
  function endSoloPreview() {
    soloPreview = false;
    document.body.classList.remove('soloPreview');
  }
  function previewSolo() {
    if (group.count !== 1 || S.state !== 'title') return endSoloPreview();
    soloPreview = true;
    document.body.classList.add('soloPreview');
    const profile = roster.find(group.solo) || homePlayer;
    if (profile !== homePlayer) return selectHome(profile, $('soloStatus'));
  }
  function groupInput(input) {
    if (input.id === 'soloPlayer') { group.solo = input.value; return previewSolo(); }
    if (input.name === 'players') {
      group.count = +input.value;
      const course = Course.list.find(c => c.id === $('courses').value);
      if (course?.holes.length === 9) showRoundOptions(course);
      $('groupOptions').hidden = group.count === 1;
      $('soloProfile').hidden = group.count !== 1;
      previewSolo();
      body.querySelector('[value="scramble"]').parentElement.hidden = group.count !== 4;
      if (group.count !== 4 && group.order === 'scramble') {
        group.order = 'shot'; body.querySelector('[name=order][value=shot]').checked = true;
      }
      body.querySelectorAll('.playerEntry').forEach((el, i) => { el.hidden = i >= group.count; });
    } else if (input.name === 'order') group.order = input.value;
    else group.names[+input.dataset.player] = input.value;
    colorNames();
    $('groupError').hidden = true;
  }
  function startSelected() {
    if (group.count > 1) {
      const fields = [...body.querySelectorAll('[data-player]')].slice(0, group.count);
      for (const [i, input] of fields.entries()) {
        const name = input.value.trim().replace(/\s+/g, ' ');
        if (!Scores.tidy(name)) {
          $('groupError').textContent = `Enter a name for Player ${i + 1}.`;
          $('groupError').hidden = false;
          return input.focus();
        }
        group.names[i] = name;
      }
    }
    const saved = rounds[Multiplayer.slot(save.course)];
    if (group.count > 1 && saved && (Object.keys(saved.progress).length || saved.players.some(p => p.scores.some(v => v != null)))) {
      return open(`<h2>Replace the saved group round?</h2><p class="groupNote">${saved.players.map(p => esc(p.name)).join(', ')} have a round in progress at ${esc(saved.name)}. A new group round replaces it.</p>
        <footer><button class="go" data-act="resumeGroup">Continue on hole ${saved.n}</button><button data-act="replaceGroup">Start new group</button><button data-act="backSetup">Back</button></footer>`);
    }
    ask(() => startRound(true), group.count > 1 ? group.names[0] : group.solo);
  }
  function openingBall() {
    const [x, z] = site.hole.tees[round.tee];
    return { x, z, lie: info.putting ? 'green' : 'tee' };
  }
  const roundSize = (c, multi) => save.nine || (!multi && c.holes.length === 9) ? 9 : 18;
  function showRoundOptions(c) {
    const short = c.holes.length === 9;
    const box = $('roundLength');
    box.hidden = short && group.count === 1;
    box.innerHTML = box.hidden ? '' : sel('s_nine', 'Round length', short ? 'New pin positions on the second lap' : '',
      [[false, short ? '18 holes · twice around' : 'All 18 holes'], [true, short ? '9 holes' : 'Front nine only']], save.nine);
    showTees(c);
  }
  function showLength(c) {
    const { holes } = Course.forTee(c, save.tees[c.id], roundSize(c, group.count > 1));
    $('courseLength').textContent = `${holes.length} holes · Par ${par(holes)}`;
    return holes;
  }
  function showTees(c) {
    const keys = c.tees || Object.keys(c.holes[0].yards).map(key => ({ key, name: key[0].toUpperCase() + key.slice(1) }));
    if (!keys.some(t => t.key === save.tees[c.id])) save.tees[c.id] = keys.find(t => t.key === 'white')?.key || keys[0].key;
    const holes = showLength(c);
    const legend = c.putting ? 'Putting only' : 'Which tees?';
    $('courseTees').innerHTML = `<legend>${legend}</legend>` + keys.map(({ key, name }) => {
      const length = holes.reduce((s, h) => s + h.yards[key], 0);
      return `<label><input type="radio" name="tee" value="${key}" ${key === save.tees[c.id] ? 'checked' : ''}><i class="sc-tee sc-${key}"></i><b>${esc(name)}</b><span>${U.n(length).toLocaleString('en-US')} ${U.u()}</span></label>`;
    }).join('');
  }
  async function setup(id = save.course) {
    try { await courseKit(); } catch { return open(`<h2>The course didn’t load</h2><p>Check the connection and try again.</p>${done}`); }
    const name = c => c.short || c.name;
    const courses = [...Course.list].sort((a, b) => name(a).localeCompare(name(b), 'en', { numeric: true }));
    open(`<h2>Play a course</h2>
      <div class="coursePicker">
        <label for="courses">Course</label>
        <span id="courseCount" role="status"></span>
        <input id="courseSearch" type="search" placeholder="Search courses" aria-label="Search courses" aria-controls="courses" autocomplete="off" spellcheck="false">
        <select id="courses" name="course" autofocus aria-describedby="courseInfo"></select>
        <div id="courseInfo" aria-live="polite"></div>
      </div>
      <div id="continueRounds" hidden></div>
      <div class="set" id="roundLength"></div>
      ${playerOptions()}
      <fieldset id="courseTees" class="pick tees"></fieldset>
      <div class="set">${conditionRows()}</div>
      <footer><button data-act="start">Start</button><button data-act="close">Back</button></footer>`);
    hideGear = endSoloPreview;
    previewSolo();
    colorNames();
    World.courseTextures?.().catch(() => { });
    const picker = $('courses'), search = $('courseSearch'), start = body.querySelector('[data-act=start]');
    let preload, current;
    // Keep the picker, player inputs and conditions in place while browsing.
    function choose(c) {
      if (c === current) return;
      current = c;
      clearTimeout(preload);
      picker.disabled = start.disabled = $('courseTees').hidden = !c;
      if (!c) {
        $('courseInfo').textContent = 'Try another name or clear the search.';
        $('roundLength').hidden = $('continueRounds').hidden = true;
        start.textContent = 'Start';
        return;
      }
      save.course = c.id;
      $('courseInfo').innerHTML = `${c.place ? `<span>${esc(c.place)}</span>` : ''}<span id="courseLength"></span>${book.tag(c.id)}`;
      showRoundOptions(c);
      store();

      const r = begun(rounds[c.id]) ? rounds[c.id] : null;
      const saved = rounds[Multiplayer.slot(c.id)];
      const going = (r ? `<button class="go" data-act="continue">Continue on hole ${r.n}${r.scores.some(v => v != null) ? ', ' + Scorecard.vs(r.scores, courseOf(r).holes) : ''}</button>` : '') +
        (saved ? `<button class="go" data-act="resumeGroup">Continue ${saved.players.length} players on hole ${saved.n}<small>${saved.players.map(p => esc(p.name)).join(' · ')} · ${orderText(saved.order)}</small></button>` : '');
      $('continueRounds').hidden = !going;
      $('continueRounds').innerHTML = going ? `<b>Saved at ${esc(name(c))}</b>${going}` : '';
      start.textContent = going ? 'Start a new round' : 'Start';
      start.classList.toggle('go', !going);

      // Arrowing through the list shouldn't download every course along the way.
      preload = setTimeout(() => {
        if (!picker.isConnected || !dlg.open) return;
        Course.load(c.id, r ? r.n : 1).catch(() => { });
        Course.far?.(c.id)?.catch?.(() => { });
      }, 180);
    }
    const normalize = s => s.toLowerCase().replace(/(\p{L})(\d)/gu, '$1 $2').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    // A search for Pinehurst 1 should not also select No. 10.
    const index = courses.map(course => {
      const text = normalize([course.name, course.short, course.place, course.namesForSearch].join(' '));
      return { course, text, tokens: text.split(' ') };
    });
    function filter(preferred) {
      const words = normalize(search.value).split(' ');
      const matches = index.filter(row => words.every(w => /^\d+$/.test(w) ? row.tokens.includes(w) : row.text.includes(w))).map(row => row.course);
      const selected = matches.find(c => c.id === preferred) || matches[0];
      picker.replaceChildren(...matches.map(c => new Option(name(c), c.id, false, c === selected)));
      if (!selected) picker.add(new Option('No matching courses', ''));
      $('courseCount').textContent = matches.length + (matches.length === 1 ? ' course' : ' courses');
      choose(selected);
    }
    picker.onchange = () => choose(courses.find(c => c.id === picker.value));
    search.oninput = () => filter(save.course);
    search.onkeydown = e => {
      if (e.key === 'Escape' && search.value) {
        e.preventDefault();
        search.value = '';
        filter(save.course);
      } else if ((e.key === 'Enter' || e.key === 'ArrowDown') && !picker.disabled) {
        e.preventDefault();
        picker.focus();
      }
    };
    filter(courses.some(c => c.id === id) ? id : Course.list[0].id);
  }
  // Only server snapshots change whose turn it is. Keep these separate from
  // local save slots, profiles, and the device's preferred course conditions.
  let match = null;
  const myTurn = () => !match || (match.you === seat && !match.sending && !match.next && !match.end);
  function onlineStatus(msg = '') {
    const label = $('onlineStatus');
    const waiting = match && !myTurn();
    document.body.classList.toggle('watching', !!waiting);
    label.hidden = !match || !(waiting || msg);
    if (!label.hidden) label.textContent = msg || (match.sending ? 'Saving shot…' : 'Waiting for ' + active().name + ' to hit');
  }
  function leaveOnline() {
    if (!match) return;
    network.stop();
    match = null;
    Object.assign(save, localConditions);
    localConditions = null;
    Season.current = save.season;
    onlineStatus();
    $('replayTV').querySelector('strong').textContent = 'Replay';
    $('replayStop').textContent = 'Exit replay';
    $('intro').hidden = $('hole').hidden = true;
    releaseAim();
  }
  function onlineRound(view) {
    return { ...view.game, name: match.name, outfits: match.outfits };
  }
  function restoreWear(game) {
    const n = S.hole.n;
    const sameNine = n > 9 && Course.dataKey(game.id,n) === Course.dataKey(game.id,n-9);
    const first = sameNine ? game.wear?.[n-9] : null;
    W.wearLayer.load([...(first || []), ...(game.wear?.[n] || [])]);
  }
  function startOnline(view, profile, sending) {
    const { game, revision, seat: you } = view;
    const c = Course.list.find(c => c.id === game.id);
    const guests = Players.roster(() => ({ getItem: () => null }), Scores, { ...save, outfit:null });
    const actors = game.players.map((p,i) => {
      if (i === you) return profile;
      const model = guests.byPreset(p.preset) || guests.add('Guest ' + i, { color:i, appearance:{ face:'classic' } });
      return { ...model, name:p.name };
    });
    const outfits = Players.outfits(actors.map((p,i) => i === you ? roster.clothing(p) : p.outfit));
    match = { you, revision, actors, outfits, sending, name:c.short || c.name };
    const shared = { time:'afternoon', season:'summer', weather:'sunny', wind:'light', windDir:'change', wet:0, greenSpeed:0 };
    localConditions = Object.fromEntries(Object.keys(shared).map(k => [k,save[k]]));
    Object.assign(save, shared);
    round = onlineRound(view);
    info = courseOf(round);
    palette = actors.map((_,i) => Players.colors[i][1]);
    selection++;
    matt.fitCache = new WeakMap();
    S.mode = 'course';
    seat = 0;
    if (game.phase === 'finished') return groupCard(true);
    loadHole(true);
  }
  function sendShot(holed, penalty) {
    match.sending = true;
    network.submit({ hole:S.hole.n, holed, penalty, wear:tape.wear, next:holed ? null : S.next,
      club:shot.club.id, aim:S.aim, pull:tape.pull, gone:tape.gone, frames:GolfOnline.replayFrames(tape.frames) });
  }
  function watchShot(last) {
    // Use the same swing rig and ball-follow camera as the regular replay.
    // Never re-score a remote shot, even if this device has different physics.
    const club = clubOf(last.club) || S.club;
    S.aim = last.aim;
    pickClub(club);
    const frames = last.frames.map(([ms,x,y,z]) => ({ t:ms/1000, p:V(x,y,z), q:new THREE.Quaternion() }));
    const wear = match.next.game.wear?.[last.hole]?.at(-1);
    tape = { world:W, finished:true, gone:last.gone, at:S.at.clone(), dir:head(last.aim), pull:last.pull, wear,
      putt:putting(), frames, seat, setup:snapshotGolfer(), delivery:{ axis:0, o:{} }, pre:matt.T.hit + .1,
      pin:V(S.pin.x,S.pin.h,S.pin.z), player:coursePlayer().name, name:clubName(club) };
    const pitch = wear?.find(r=>r[0]===4);
    if (pitch && club.loft>=37) {
      const x=pitch[2]/1000,z=pitch[3]/1000;
      tape.pitch=Object.assign(V(x,site.height(x,z)+Phys.R,z),{t:pitch[1]/1000,stamps:10});
    }
    startReplay();
    if (playback) {
      $('replayTV').querySelector('strong').textContent = 'Online';
      $('replayLabel').textContent = active().name + ' · ' + tape.name + (last.holed ? ' · In the cup!' : '');
      $('replaySpeed').value = '2';
      $('replayStop').textContent = 'Skip shot';
    }
  }
  function advanceOnline() {
    const view = match.next;
    if (!view) return;
    const { last } = view.game;
    if (!match.watched && view.revision === match.revision + 1 && last?.hole === S.hole.n &&
      last.seat === seat && seat !== match.you && S.state === 'address') {
      match.watched = true;
      restoreWear(view.game);
      watchShot(last);
      return;
    }
    const who = round.players[last?.seat]?.name;
    match.next = null;
    match.watched = match.sending = false;
    match.revision = view.revision;
    round = onlineRound(view);
    if (!match.end && round.wear) restoreWear(round);
    if (Multiplayer.complete(round, S.hole.n)) {
      $('onlineStatus').hidden = true;
      return card();
    }
    takeTurn();
    if (last && last.seat !== match.you && myTurn()) {
      const score = round.players[last.seat].scores[last.hole-1];
      const outcome = score != null ? Scorecard.name(score, info.holes[last.hole-1].par) :
        LIES[round.progress[last.hole]?.balls[last.seat]?.next?.lie];
      say('Your turn', who + (outcome ? ' · ' + outcome : ''), 2200);
    }
  }
  function onlineMenu() {
    open(`<h2>Online round</h2><p>${esc(match.name)} · Hole ${S.hole.n} of ${round.count} · Room ${network.code()}</p>
      <p>Playing as ${esc(round.players[match.you].name)}. Resume on this browser within 24 hours of the last shot.</p>
      <footer><button class="go" data-act="close">Resume</button><button data-open="card">Scorecards</button>
      <button data-open="help">How to play</button><button data-act="title">Pause and quit</button>
      ${match.you === 0 ? '<button id="closeMatch">Close room for everyone</button>' : ''}</footer>`);
    if ($('closeMatch')) $('closeMatch').onclick = network.closeRoom;
  }
  const network = GolfOnline.create({
    open, close: () => close(), esc, courseKit, roster, home: () => homePlayer, save,
    start: startOnline, status: onlineStatus,
    receive: view => { match.next = view; },
    canPoll: () => match && !match.next && !match.sending && S.state === 'address' && !dialogOpen && !playback,
    exit: msg => { if (match) match.end = msg; }
  });
  function startRound(fresh, multi = group.count > 1) {
    const id = save.course, c = Course.list.find(x => x.id === id), key = multi ? Multiplayer.slot(id) : id;
    Sound.start();
    if (fresh) {
      const n = roundSize(c, multi);
      const base = { v: 1, id, name: c.short || c.name, count: n, tee: save.tees[id], n: 1, day: Math.random() * 1000 | 0 };
      rounds[key] = multi ? Multiplayer.create(base, group.names.slice(0, group.count), group.order)
        : { ...base, solo: group.solo, scores: Array(n).fill(null), putts: Array(n).fill(null) };
    }
    round = rounds[key]; info = courseOf(round); seat = 0;
    if (multi) round.outfits ??= roster.forRound(round.players.map(p => p.name), fresh ? group.looks : []);
    const playing = (round.players || [{ name: round.solo || Scores.MATT }]).map((p, i) => roster.add(p.name, { color: i }));
    if (fresh && multi) playing.forEach((player, i) => {
      if (group.covers[i]) player.equipment.covers = group.covers[i];
    });
    selection++;
    if (!multi) {
      homePlayer = playing[0];
      save.homePlayer = homePlayer.name;
      Boot.namePlayer(homePlayer.name);
    }
    group = newGroup();
    palette = multi ? Players.distinct(playing.map(p => p.color)) : [Players.colors[playing[0].color][1]];
    roster.persist();
    if (multi) {
      group.count = round.players.length;
      round.players.forEach((p, i) => { group.names[i] = p.name; });
      group.order = round.order;
    }
    matt.fitCache = multi ? new WeakMap() : null;
    storeRounds(); store(); S.mode = 'course';
    if (multi && !unplayed(0)) return groupCard(true);
    loadHole(true);
  }
  async function loadHole(opening = false) {
    impacts.clear();
    clearPartners();
    teePlan = null;
    seat = round.players ? (round.progress[round.n]?.turn ?? Multiplayer.first(round, round.n)) : 0;
    syncCommentator();
    if (opening) talk('welcome', { mode: 'course' });
    histories = round.players?.map(() => []) || [];
    tape = null; replayButton.hidden = true;
    const h = info.holes[round.n - 1], el = $('hole'), bar = $('holeBar'); S.state = 'load'; S.hole = h; S.shots = []; S.stroke = S.putts = 0; S.next = null; S.fw = S.celebrate = S.over = S.wince = false; S.target = -1; last = shot = ball = null; tn = 0; tg.setDrawRange(0, 0); $('call').classList.remove('on'); stopShow(); grid.hide(); close();
    $('holeName').textContent = `Hole ${h.n}`; $('holeText').textContent = `${h.name ? h.name + ' · ' : ''}Par ${h.par}, ${U.n(h.yards[round.tee])} ${save.units === 'm' ? 'metres' : 'yards'}`; bar.style.width = '4%'; el.hidden = false; $('title').hidden = true; $('hud').hidden = true; document.body.classList.remove('flying', 'putting', 'cheer'); document.body.classList.add('course');
    const my = loadHole.id = (loadHole.id || 0) + 1, step = p => { bar.style.width = p * 100 + '%'; };
    try {
      const detail = { 'augusta-12':'golden-bell', 'pebble-7':'pebble-seven', 'sawgrass-17':'sawgrass-island' }[round.id+'-'+h.n];
      const [s] = await Promise.all([Course.load(round.id, h.n), World.courseTextures?.().catch(() => { }), loadClothes(opening, my).catch(e => console.warn(e)), nextTick(), detail && Boot.load('js/'+detail+'.js')]); await Season.load(save.season, s.region); if (my !== loadHole.id) return;
      equip(coursePlayer());
      ballM.material.color.set(ink()); await dress(coursePlayer(), round.outfits?.[seat]); step(.25); await nextTick();
      const w = new World(R, Q, s); step(.4); await Promise.all([w.ready(), w.setSky({ time: save.time, weather: save.weather, wet: wetness() })]); const old = W; enter(w); if (old !== rangeW) old.dispose();
      w.sharpenSky();
      Sound.scene(s.sea === false ? 'park' : 'course'); step(.5); await nextTick();
      const p = s.pin((round.day + h.n) % s.hole.pins.length); S.pin = w.pins?.[0]?.pos || p; if (w.pins?.[0] && w.setPin) { w.setPin(0, p); S.pin = p; }
      const start = openingBall();
      S.at.set(start.x, s.height(start.x, start.z), start.z);
      S.lie = start.lie;
      S.buried = 0;
      const weather = round.progress?.[h.n];
      if (match) {
        const angle = (round.day + h.n * 137) * rad;
        S.wind = field(Phys.v3(2.2 * Math.cos(angle), 0, 2.2 * Math.sin(angle)));
      } else if (weather?.wind && weather.windSetting === save.wind + '/' + save.windDir) S.wind = field(weather.wind);
      else newWind();
      findSea(); conditions(); rain.set(Weather.look(save.time, save.weather, wetness(), true).rain); sounds();
      restoreWear(round);
      matt.group.visible = true; S.aim = heading(S.at, S.pin); S.goal = S.pin; S.goalD = dist2pin();
      // Prepare the opening recommendation and painted map while the GPU warms up.
      const prepared = prepareTee(my, weather);
      grid.show(site, p, { x: p.x + 2, z: p.z + 2 });
      await Promise.all([prepared, warm(x => step(.5 + .5 * x))]);
      grid.hide(); if (my !== loadHole.id) return;
      w.useSky();
      if (opening) network.course(round.id);
      storeRounds(); el.hidden = true; S.ring = null; flyover(); if (h.n < info.holes.length) setTimeout(() => { if (onCourse() && S.hole === h) Course.load(round.id, h.n + 1).catch(() => { }); }, 2500);
    } catch (e) { console.error(e); el.hidden = true; open('<h2>That hole didn’t load</h2><p>Your round is saved.</p><footer><button class="go" data-act="retry">Try again</button><button data-act="title">Main menu</button></footer>', true); }
  }
  // The opening and on-demand flights share a camera. Only an opening flight
  // deals a new shot. A preview never calls ready(), plan() or takeTurn().
  let tour;
  function flyover(preview = false) {
    const course = onCourse(), at = S.at, green = course && (putting() || S.lie === 'green');
    const pin = course ? S.pin : S.goal || W.pins.reduce((best, p) => {
      const angle = q => Math.abs(turn(heading(at, q.pos) - S.aim));
      return angle(p) < angle(best) ? p : best;
    }).pos;
    const D = flat(at, pin), path = [V(at.x, 0, at.z)];
    // Start at the current lie, skip bends already played, finish at today's pin.
    if (course && D > 50) {
      const left = remain(at);
      site.hole.line.forEach(([x,z], i) => {
        const v = V(x, 0, z);
        if (i && DOG.d[i] < left - 15 && DOG.d[i] > 25 && flat(v, pin) < D && flat(v, path.at(-1)) > 12) path.push(v);
      });
    }
    path.push(V(pin.x, 0, pin.z));
    if (D < .01) path[0].addScaledVector(head(S.aim), -.02);
    const route = new THREE.CatmullRomCurve3(path, false, 'centripetal'), length = route.getLength();
    const back = green ? 1.4 : clamp(length * .17, 3, 10);
    const stop = green ? clamp(D * .16, .48, 1.35) : clamp(D * .29, 1.4, 14);
    const hidden = [matt.group, ballM, W.peg, guide, grid?.mesh].filter(Boolean).map(o => [o, o.visible]);
    for (const [o] of hidden) o.visible = false;
    tour = { preview, green, route, length, pin, back, stop, hidden, previousTime: S.t };
    S.state = 'fly'; S.t = 0;
    S.flyT = green ? clamp(2.3 + D * .1, 2.5, 4.2) : clamp(3.3 + length / 82, 3.4, 8.2);
    const intro = $('intro');
    $('hud').hidden = true; intro.hidden = false;
    intro.classList.toggle('preview', preview);
    $('introName').textContent = course ? `Hole ${S.hole.n}` : MODES[S.mode].name;
    const holeName = course && S.hole.name ? S.hole.name + ' · ' : '';
    if (preview) {
      $('introText').textContent = holeName + (green ? U.green(D) + ' to the cup' : U.yd(D / YD) + ' to the flag');
      $('introSkip').textContent = coarse ? 'Back to shot' : 'Back to shot  (F)';
      $('flyProgress').style.transform = 'scaleX(0)';
    } else {
      $('introText').textContent = `${holeName}Par ${S.hole.par}. ${U.n(S.hole.yards[round.tee])} ${save.units === 'm' ? 'metres' : 'yards'} from the ${info.tees?.find(t => t.key === round.tee)?.name || round.tee} tees.`;
      $('introSkip').textContent = coarse ? 'Tap to skip' : 'Tap or press Space to skip';
      talk('hole', { n: S.hole.n, par: S.hole.par, yards: S.hole.yards[round.tee] });
    }
    snapCam = true; seatCaption();
  }
  function finishFlyover() {
    if (S.state !== 'fly') return;
    $('intro').hidden = true; $('hud').hidden = false;
    canvas.focus({ preventScroll: true });
    const flight = tour; tour = null;
    if (flight.preview) {
      S.state = 'address'; S.t = flight.previousTime;
      for (const [o, visible] of flight.hidden) o.visible = visible;
      snapCam = true; S.free = null;
      if (Bag.group) bag();
      seatCaption(); hud();
      return;
    }
    clearMonitor();
    if (round.players) takeTurn(); else ready();
  }
  const canPreview = () => S.state === 'address' && !dialogOpen && !meter && !drag && !playback;
  function previewHole() {
    if (!canPreview()) return;
    tray(false); releaseAim();
    if (S.needAim !== S.aim || S.needClub !== S.club) need();
    Sound.click(); flyover(true);
  }
  function rangeUnits(d, elevation, green, water) {
    const distance = (green && d < 25) || d < 1 ? U.green(d) : U.yd(d / YD);
    if (water?.near != null) {
      const near = 'Near ' + U.yd(water.near / YD);
      const far = water.far == null ? '' : '  ·  Far ' + U.yd(water.far / YD);
      return { distance, detail: near + far };
    }
    const metric = save.units === 'm', h = Math.round(elevation / (metric ? 1 : FT));
    const detail = h ? Math.abs(h) + (metric ? ' m' : ' ft') + (h > 0 ? ' above ball' : ' below ball') : 'Level with ball';
    return { distance, detail };
  }
  const scope = new Rangefinder(comp, cam, coarse, rangeUnits, closeRangefinder);
  let stowed;
  function openRangefinder() {
    if (!canPreview()) return;
    tray(false); releaseAim();
    if (S.needAim !== S.aim || S.needClub !== S.club) need();
    stowed = [matt.group, ballM, W.peg, Bag.group, guide, grid?.mesh, ...W.pins.map(p => p.ring)].filter(o => o?.visible);
    for (const o of stowed) o.visible = false;
    S.state = 'scope';
    $('hud').hidden = true;
    const green = putting() || S.lie === 'green';
    scope.show(W, S.at, S.aim, green && S.pin ? dist2pin() : guideD(), green);
    Sound.click();
  }
  function closeRangefinder() {
    if (S.state !== 'scope') return;
    scope.hide();
    for (const o of stowed) o.visible = true;
    stowed = null;
    S.state = 'address';
    $('hud').hidden = false;
    snapCam = true; S.free = null;
    canvas.focus({ preventScroll: true });
    seatCaption(); hud();
  }
  $('btnRangefinder').onclick = openRangefinder;
  function takeTurn() {
    const progress = round.progress[S.hole.n];
    seat = progress?.turn ?? Multiplayer.first(round, S.hole.n);
    syncCommentator();
    if (progress?.choices?.length === 2) return pickBall(progress);
    const own = progress?.balls[seat];
    S.stroke = own?.stroke ?? 0;
    S.putts = own?.putts ?? 0;
    S.next = own?.next || openingBall();
    S.shots = histories[seat];
    last = shot = S.shots.at(-1) || null;
    clearMonitor();
    if (last && last.club.id !== 'PT') monitor(last, true);
    const badge = $('turnBadge');
    badge.innerHTML = `<b style="background:${ink()}">${round.order === 'scramble' ? 'Team ' + Multiplayer.team(seat) + ' · ' : ''}P${seat + 1}</b><span>${esc(active().name)}</span>`;
    badge.setAttribute('aria-label', `Player ${seat + 1}, ${active().name}. View all scorecards`);
    equip(coursePlayer());
    dress(coursePlayer(), round.outfits?.[seat]);
    $('call').replaceChildren();
    ready(); showBalls();
    if (match) {
      badge.querySelector('span').textContent = (myTurn() ? 'Your turn · ' : '') + active().name;
      onlineStatus();
    }
  }
  function pickBall(progress) {
    const start = progress.turn - 1;
    const options = progress.choices.map((c, i) => {
      const j = start + i, d = flat(c.next, S.pin);
      const left = d < 25 ? U.green(d) : U.yd(d / YD);
      return `<button data-ball="${i}"><b><i class="ballChip" style="background:${ink(j)}"></i>P${j + 1} · ${esc(round.players[j].name)}</b>
        <strong>${left} left</strong><span>${esc(c.next.buried ? 'Plugged bunker lie' : LIES[c.next.lie] || c.next.lie)}${c.penalty ? ' · One penalty stroke' : ''}</span></button>`;
    }).join('');
    open(`<h2>Team ${Multiplayer.team(start)} · Choose a ball</h2><p>Both teammates will play from the spot you choose. Only that shot counts.</p>
      <div id="ballChoices">${options}</div><footer><button data-act="title">Save and quit</button></footer>`, true);
  }
  const DOG = {}; /** metres left to play, round the corners, from a point */
  function remain(p) { const L = site.hole.line; if (DOG.L !== L) { DOG.L = L; DOG.d = [0]; for (let i = L.length - 1; i > 0; i--) DOG.d.unshift(DOG.d[0] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); } let best = [1e9, 0]; for (let i = 0; i < L.length - 1; i++) { const [ax, az] = L[i], dx = L[i + 1][0] - ax, dz = L[i + 1][1] - az, q = dx * dx + dz * dz || 1, t = clamp(((p.x - ax) * dx + (p.z - az) * dz) / q, 0, 1), o = Math.hypot(p.x - ax - dx * t, p.z - az - dz * t); if (o < best[0]) best = [o, lerp(DOG.d[i], DOG.d[i + 1], t)]; } return Math.hypot(best[0], best[1]); }
  const along = d => { const L = site.hole.line; remain(L[0]); for (let i = 0; i < L.length - 1; i++) if (DOG.d[i + 1] <= d) { const t = clamp((DOG.d[i] - d) / (DOG.d[i] - DOG.d[i + 1] || 1), 0, 1); return { x: lerp(L[i][0], L[i + 1][0], t), z: lerp(L[i][1], L[i + 1][1], t) }; } return S.pin; }; // point on the centreline with d metres to go
  const inside = (p, m = 0) => p.x > site.X0 + m && p.x < site.X0 + site.W - m && p.z > site.Z0 + m && p.z < site.Z0 + site.D - m;
  /** one clean shot in today's wind (calm on Unforgiving) over the real ground and through the trees: where does it end? */
  function preview(c, power, aim) {
    const { v, w } = Phys.vectors(Phys.launch(c.id, { pace: save.reach, gear: ballFlight, power, aim, lie: S.lie, stance: groundLie(aim) })), b = new Phys.Ball({ x: S.at.x, y: S.at.y + .03, z: S.at.z }, v, w, site, windOn()); let wood = false;
    for (let t = 0; t < 20 && (b.state === 'air' || b.state === 'roll'); t += .033) { const p0 = b.p; b.step(.033); if (b.state === 'air' && obsP?.hit(p0, b, .033)) wood = true; if (!inside(b.p)) return { x: b.p.x, z: b.p.z, type: 'water', wood }; }
    return { x: b.p.x, z: b.p.z, type: b.state === 'water' ? 'water' : lieOf(b.p.x, b.p.z), wood };
  }
  const risk = (x, z) => inside({ x, z }) ? HAZARD[site.type(x, z)] || 0 : HAZARD.water;
  /** club and aim for the next shot: at the pin when it is in range, otherwise the best place on the way there */
  let teePlan = null;
  async function prepareTee(id, progress) {
    const fresh = !progress?.balls?.[seat]?.next && !progress?.choices?.length;
    if (fresh) {
      const work = plan();
      let start = performance.now();
      while (!work.next().done) {
        if (performance.now() - start < 4) continue;
        await nextTick();
        if (id !== loadHole.id) return;
        start = performance.now();
      }
      teePlan = { pin: S.pin, lie: S.lie, player: golfer, wind: S.wind, x: S.at.x, z: S.at.z };
    }
    await nextTick();
    if (id !== loadHole.id) return;
    // Measure the actual phone/desktop layout without displaying the HUD.
    const hud = $('hud');
    hud.hidden = false;
    try { HoleMap.prepare(mapC, site); } finally { hud.hidden = true; }
  }
  function* plan() {
    const D = dist2pin(), at = S.at, loft = c => c.loft || 0; S.shape = S.height = 0; S.read = null; S.goal = S.pin; S.goalD = D; S.aim = S.base = heading(at, S.pin); S.layup = false; S.scale = 1; S.dry = { x: at.x, z: at.z }; const isGreen = info.putting || S.lie === 'green' || (S.lie === 'fringe' && D < 12); S.windAim = false; setGreen(isGreen); if (isGreen) { S.club = clubOf('PT'); if (save.assist === 'easy' && S.read) S.aim = S.read.line; return; } // Forgiving: the caddie lines the putt up
    const ok = c => c.id !== 'PT' && (S.lie === 'tee' || loft(c) >= { sand: 30, heavy: 28, rough: 21, path: 24 }[S.lie] || (!(S.lie in { sand: 1, heavy: 1, rough: 1, path: 1 }) && c.id !== 'D'));
    const c = shortest(D, S.aim, ok) || null; let p = shortest.p, t = c && preview(c, p, S.aim); if (D < 30) { S.club = clubOf(Players.recovery(golfer)); return setScale(D); }
    if (c && windOn() && (Math.hypot(S.wind.x, S.wind.z) > .45 || Math.abs(groundLie().cross || 0) > .012)) { const h = head(S.base); for (let i = 0; i < 2; i++) { const side = (t.x - at.x) * -h.z + (t.z - at.z) * h.x; S.aim = turn(S.aim - Math.atan2(side, D) / rad); p = Phys.need(c.id, site, at, S.aim, D, { pace: save.reach, gear: ballFlight, lie: S.lie, buried: S.buried, max: 1.05, wind: windOn() }) || p; t = preview(c, p, S.aim); } S.base = S.aim; S.windAim = true; } // aim off for a crosswind
    if (c && !t.wood && (t.type !== 'water' || D < 130) && flat(t, S.pin) < Math.max(25, D * .3)) { S.club = c; return setScale(D); }
    let best = null; const fits = CLUBS.filter(x => inBag(x) && ok(x) && total[x.id] * YD < D + 15), bag = fits.length ? fits.slice(0, 6) : [clubOf(Players.recovery(golfer))], left = remain(at);
    for (const x of bag) { const reach = Math.min(total[x.id] * YD, D); if (reach < D * .25 && bag.length > 1) continue; const q = along(Math.max(0, left - reach)), a0 = heading(at, q); for (const off of [0, -4, 4, -8, 8, -13, 13]) { const a = a0 + off, e = preview(x, 1, a), h = head(a), d = flat(at, e); let cost = remain(e) + (HAZARD[e.type] || 0) + (e.wood ? 90 : 0); for (const [l, f] of [[-.08, 0], [.08, 0], [-.14, -.03], [.14, -.03], [0, -.05], [0, -.10], [0, .06]]) cost += .28 * risk(e.x - h.z * d * l + h.x * d * f, e.z + h.x * d * l + h.z * d * f); if (!best || cost < best.cost) best = { cost, c: x, a, e, d }; yield; } }
    if (!best) { S.club = c || clubOf(Players.recovery(golfer)); return; } S.club = best.c; S.aim = S.base = turn(best.a); S.windAim = false; S.goal = { x: best.e.x, z: best.e.z }; S.goalD = best.d; S.layup = true; S.planned = best.c;
  }
  /** use as much of the club as the shot needs, so a short one still gets most of the meter */
  function setScale(d) { const c = S.club; if (c.loft < 30) { S.scale = 1; return; } const p = Phys.need(c.id, site, S.at, S.aim, d, { pace: save.reach, gear: ballFlight, lie: S.lie, buried: S.buried, wind: windOn() }) || .03; S.scale = p > .58 ? 1 : p > .28 ? SIZES.pitch : SIZES.chip; S.needClub = null; }
  function setGreen(on) { // putting view: flag out, slopes drawn, meter in feet
    document.body.classList.toggle('putting', on); W.flagOut?.(on); if (!on) { grid.hide(); return; } const D = dist2pin(), ft = D / FT; const m = save.units === 'm', q = m ? D : ft; S.range = ((m ? [1.2, 2, 4, 6, 8, 12, 20, 24, 36, 48] : [4, 8, 12, 20, 32, 40, 60, 80, 120, 160]).find(r => r >= q * 1.35) || (m ? 48 : 160)) * (m ? 1 : FT); S.read = Greens.read(site, S.at, S.pin, save.units); if (D > .45) grid.show(site, S.at, S.pin); else grid.hide();
    const n = save.units === 'm' ? S.range : S.range / FT, dp = n < 8 ? 1 : 0; $('feet').innerHTML = [.25, .5, .75, 1].map(k => `<span style="left:${14 + k * 72}%">${(n * k).toFixed((n * k) % 1 ? dp : 0)}${k === 1 ? (save.units === 'm' ? ' m' : ' ft') : ''}</span>`).join('');
  }
  const unplayable = new Set(['rock', 'beach', 'water', 'ob']);
  const clear = (x, z, flat = .88) => inside({ x, z }, 4) && !site.trees.some(([tx, tz, h, k]) => Math.abs(tx - x) < 2 && Math.abs(tz - z) < 2 && Math.hypot(tx - x, tz - z) < (k === 2 ? Math.min(1.6, h * .5) : .8)) && !site.buildings.some(b => inPoly(b.p, x, z, 1.2)) && site.ground(x, z).ny > flat;
  const inPoly = (P, x, z, m) => { let c = false, near = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, az] = P[i], [bx, bz] = P[j], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); near = Math.min(near, Math.hypot(x - ax - dx * t, z - az - dz * t)); if ((az > z) !== (bz > z) && x < dx * (z - az) / dz + ax) c = !c; } return c || near < m; };
  /** nearest good spot to p. A penalty drop stays off greens and bunkers and no nearer the hole. */
  function spot(p, drop) { const d0 = flat(p, S.pin); for (let r = drop ? 1.5 : .4; r < 90; r += r < 10 ? .6 : 2) for (let k = 0, n = r < 4 ? 12 : 24; k < n; k++) { const a = k / n * 6.2832, q = { x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r }, t = lieOf(q.x, q.z); if ((drop ? DROP : PLAY).has(t) && (!drop || flat(q, S.pin) >= d0 - .05) && clear(q.x, q.z, drop ? .95 : .88)) return q; } return null; }
  const lieAt = p => { const t = lieOf(p.x, p.z); return t === 'tee' ? 'fairway' : PLAY.has(t) ? t : 'rough'; };
  function finishHole(p, holed) { // the same job as finish(), for a ball on the course
    const from = { x: S.at.x, z: S.at.z }, was = S.lie, putt = shot.club.id === 'PT', D0 = flat(from, S.pin), wet = ball.state === 'water' || S.lost, type = wet ? 'water' : holed ? 'green' : lieOf(p.x, p.z), pin = holed ? 0 : flat(p, S.pin), h = S.hole, ob = !wet && type === 'ob'; let a, b = '', good = holed || shot.o.pure, quality = 'ok';
    // Replaying from the same spot also restores a plugged bunker lie.
    if (was === 'sand' && S.buried) from.buried = S.buried;
    const trees = shot.trees; S.lost = false; Object.assign(shot, { lie: type, pin }); if (putt) S.putts++;
    if (wet) { S.stroke++; const q = spot(S.dry, true) || from; S.next = { ...q, lie: q === from ? was : lieAt(q) }; a = shot.gone ? 'Out of play' : !site.sea ? 'In the water' : 'In the ocean'; b = `One penalty stroke. ${q === from ? 'Play it again from the same spot.' : 'Drop where it went out.'}`; good = false; quality = 'poor'; }
    else if (ob) { S.stroke++; S.next = { ...from, lie: was }; a = 'Out of bounds'; b = 'One penalty stroke. Play it again from the same spot.'; good = false; quality = 'poor'; }
    else if (!holed) {
      const stuck = unplayable.has(type) || !clear(p.x, p.z), q = stuck ? spot(p) || from : { x: p.x, z: p.z }; S.next = { ...q, lie: q === from ? was : lieAt(q) }; if (!stuck && ball.buried) S.next.buried = ball.buried; const to = flat(S.next, S.pin), lie = LIES[S.next.lie];
      if (putt) { a = pin < .45 ? 'Tap it in' : `${U.green(to)} to go`; good = pin < .45; quality = pin < Math.max(.5, D0 * .08) ? 'good' : pin > D0 * .35 + .6 ? 'poor' : 'ok'; if (ball.events.some(e => e.type === 'lip')) { a = 'Lipped out'; } }
      else { a = U.yd(shot.total); b = type === 'green' ? `${U.green(pin)} from the pin` : `${lie}, ${to < 30 ? U.green(to) : U.yd(to / YD)} to go`; good = good || (type === 'green' && pin < Math.max(6, D0 * .07)); quality = type === 'green' ? (pin < Math.max(2.5, D0 * .035) ? 'great' : 'good') : type === 'fairway' && shot.total > total[shot.club.id] * .9 ? 'great' : type === 'fairway' || type === 'fringe' ? 'good' : type === 'sand' || trees || shot.total < total[shot.club.id] * S.scale * .6 ? 'poor' : 'ok'; }
      if (stuck) b = 'Free drop, nobody could play that.';
    }
    let over = holed, score = S.stroke; if (!holed && S.stroke >= MAX) { over = true; score = MAX; a = 'Picked up'; b = `${MAX} is the most you can take on a hole.`; S.next = null; }
    if (over) {
      grid.hide(); S.over = true; const d = score - h.par, off = !putt;
      if (!round.players) {
        round.scores[h.n - 1] = score; round.putts[h.n - 1] = S.putts;
        round.n = unplayed(h.n) || unplayed(0) || h.n; if (unplayed(0)) storeRounds();
      }
      if (holed) {
        a = Scorecard.name(score, h.par);
        b = score === 1 ? 'Unbelievable!' : putt ? `${score} strokes, ${S.putts === 1 ? 'one putt' : S.putts + ' putts'}` : 'Straight in from off the green!';
        // A par-three ace is also two under. Keep the ace on the scorecard.
        S.eagle = d === -2 && !!window.EagleShow;
        if (S.eagle) {
          eagle ??= new EagleShow();
          eagle.start(stage, S.pin, along(70), h.n, score);
        }
        S.fw = !S.eagle && (d < 0 || off);
        S.celebrate = d < 0 || off || D0 > 6;
        quality = d < 0 || off || D0 > 5 ? 'great' : 'good';
        S.fwAt = S.celebrate ? 2.7 : 0;
        S.fwSent = !S.fw;
        document.body.classList.toggle('cheer', S.celebrate);
        Sound.clap(d < 0 || off ? 1.2 : D0 > 5 ? .7 : .35);
      }
    }
    S.wince = !holed && (wet || ob || (putt && D0 < 2.5)); S.shots.push(shot); last = shot; S.react = good ? 1 : -.2; say(a, b, over ? 4200 : 2800);
    roster.hit(coursePlayer(), shot);
    if (match) sendShot(holed, wet || ob);
    else if (round.players) {
      Multiplayer.settle(round, h.n, seat, { stroke: S.stroke, putts: S.putts, next: S.next, pin: S.pin,
        wind: S.wind, penalty: wet || ob, pickup: over && !holed }, over ? score : null);
      const progress = round.progress[h.n];
      if (progress) {
        progress.windSetting = save.wind + '/' + save.windDir;
        if (progress.turn !== seat || progress.choices?.length === 2) {
          const up = document.createElement('small');
          up.textContent = progress.choices?.length === 2 ? 'Choose a ball next' : 'Up next · ' + round.players[progress.turn].name;
          $('call').append(up);
        }
      }
      storeRounds();
    }
    if (putt) { const f = head(heading(from, S.pin)), run = (p.x - from.x) * f.x + (p.z - from.z) * f.z, x = S.passed ?? 0; talk('putt', { holed, feet: Math.round(D0 / FT), missed: holed ? null : run < D0 - .08 ? 'short' : Math.abs(x) < .06 ? 'long' : x < 0 ? 'left' : 'right', lip: ball.events.some(e => e.type === 'lip'), n: h.n, mode: 'course' }); }
    // A ball off the map on dry land uses the water drop logic, but the booth should call it out of play.
    else talk('result', { club: shot.club.id, yards: Math.round(shot.total), side: shot.side, lie: type, toPin_m: pin, quality, water: wet && !shot.gone, sand: type === 'sand', ob: ob || !!shot.gone, partial: S.scale < 1, plannedYards: S.layup ? S.goalD / YD : undefined, trees: !!trees, fireworks: !!S.fw, n: h.n, mode: 'course' });
    if (holed) talk('holeOut', { strokes: score, par: h.par, name: Scorecard.name(score, h.par), n: h.n });
  }
  function card() { // between holes, and at the end
    if (round.players) return groupCard(!unplayed(0));
    const h = S.hole, n = round.scores[h.n - 1], next = unplayed(h.n), done = played(), end = done === info.holes.length, tot = round.scores.reduce((s, v) => s + (v || 0), 0), turn = !end && h.n === 9 && done === 9 && round.scores.slice(0, 9).every(v => v != null), table = Scorecard.html({ course: info, scores: round.scores, putts: round.putts, tee: round.tee, units: save.units, hole: end ? undefined : round.n }); stopShow();
    if (!end) { if (done !== 9 || turn) talk('card', { toPar: toPar(), holesPlayed: done }); return open(`<h2>${turn ? 'At the turn' : `${esc(n >= MAX ? 'Picked up' : Scorecard.name(n, h.par))} on hole ${h.n}`}</h2><p>${turn ? `Out in ${tot}. ` : ''}You’re ${standing()} after ${done === 1 ? 'one hole' : done + ' holes'}.${next ? '' : ` ${info.holes.length - done === 1 ? 'One hole is' : info.holes.length - done + ' holes are'} still to play.`}</p>${table}<footer><button class="go" data-act="nexthole">Hole ${round.n}</button><button data-open="holes">Choose a hole</button>${next ? '' : '<button data-act="endround">Finish here</button>'}<button data-act="title">Save and quit</button></footer>`, true); }
    finishRound();
  }
  function playerCards(final = false) {
    const n = S.hole?.n ?? round.n;
    const teams = round.order === 'scramble';
    return `<div class="playerCards">${Multiplayer.cards(round).map((p, i) => {
      const member = teams ? 2 * i : i;
      const shots = round.progress[n]?.balls[member]?.stroke ?? 0, score = p.scores[n - 1];
      const status = score != null ? `Hole ${n} · ${score}` : shots ? `${shots} stroke${shots === 1 ? '' : 's'} so far` : info.putting ? 'On the green' : 'On the tee';
      const total = Multiplayer.total(p), putts = p.putts.reduce((sum, x) => sum + x, 0);
      const sheet = Scorecard.html({ course: info, scores: p.scores, putts: p.putts, tee: round.tee, units: save.units, hole: final ? undefined : n });
      return `<section><details><summary><span><b><i class="ballChip" style="background:${ink(member)}"></i>${teams ? 'Team ' + Multiplayer.team(member) : 'P' + (i + 1)} · ${esc(p.name)}</b><small>${final ? putts + ' putts' : status}</small></span>
        <strong>${total || '–'} <small>${Scorecard.vs(p.scores, info.holes)}</small></strong></summary>${sheet}</details>
        ${final ? `<button data-record-player="${i}" aria-label="Record scorecard for ${esc(p.name)}">Record</button>` : ''}</section>`;
    }).join('')}</div>`;
  }
  function groupCard(end) {
    stopShow();
    const doneCount = played(), all = doneCount === round.count;
    let heading = `Hole ${S.hole?.n} complete`, note = `${doneCount} of ${round.count} holes played. Select a name for the full card.`;
    if (end) {
      if (!match) { delete rounds[Multiplayer.slot(round.id)]; storeRounds(); }
      heading = 'Round complete';
      if (all) {
        round.at ??= Date.now();
        const winners = Multiplayer.winners(round);
        note = (winners.length === 1 ? esc(winners[0]) + ' wins!' : 'Tie for first · ' + winners.map(esc).join(' and ')) +
          ' Select a name for the full card. Record each score you want to keep in Scores.';
        Sound.clap(1.3);
      } else note = `${doneCount} of ${round.count} holes played. Only complete rounds can be recorded.`;
    }
    const buttons = match ? ((end ? '' : `<button class="go" data-act="nexthole">Hole ${round.n}</button>`) +
      '<button data-act="title">Main menu</button>') : end ? '<button class="go" data-act="newround">Play again</button><button data-act="title">Main menu</button>'
      : `<button class="go" data-act="nexthole">Hole ${round.n}</button><button data-open="holes">Choose a hole</button>
        ${unplayed(S.hole.n) ? '' : '<button data-act="endround">Finish here</button>'}<button data-act="title">Save and quit</button>`;
    open(`<h2>${heading}</h2><p class="groupNote">${note}</p>${playerCards(all)}<p id="recordError" role="alert" hidden></p><footer>${buttons}</footer>`, true);
  }
  function recordPlayer(button) {
    const i = +button.dataset.recordPlayer, p = Multiplayer.cards(round)[i];
    const card = Scores.card(info, { ...round, scores: p.scores, putts: p.putts });
    if (!card || !round.at) return;
    card.id += '-p' + i;
    card.team = round.order === 'scramble';
    if (card.team) card.name += ' · Scramble';
    const recorded = book.recordFor(card.team ? 'Team ' + p.name : p.name, card);
    $('recordError').hidden = !!recorded;
    if (!recorded) { $('recordError').textContent = 'Could not save this card. Check your browser storage and try again.'; return; }
    button.textContent = 'Recorded'; button.disabled = true;
    button.setAttribute('aria-label', 'Recorded for ' + recorded.who);
  }
  function finishRound() { // only a round with every hole scored can be recorded (js/scores.js)
    if (round.players) return groupCard(true);
    const done = played(), all = done === info.holes.length, tot = round.scores.reduce((s, v) => s + (v || 0), 0), table = Scorecard.html({ course: info, scores: round.scores, putts: round.putts, tee: round.tee, units: save.units });
    const k = bestKey(round), old = save.bests[k], best = all && (old == null || tot < old); if (best) save.bests[k] = tot; delete rounds[round.id]; storeRounds(); store(); if (all) { talk('end', { toPar: toPar(), best }); Sound.clap(1.3); round.at ??= Date.now(); book.finish({ ...Scores.card(info, round), suggested: round.solo && round.solo !== Scores.MATT ? round.solo : '' }); }
    const view = () => open(`<h2>${all ? 'Round complete' : `${done} of ${info.holes.length} holes`}</h2><div class="result">${tot} <small>${vs()}</small></div><p>${round.putts.reduce((s, v) => s + (v || 0), 0)} putts. ${all && book.best(round.id, done) ? book.best(round.id, done) + '.' : ''}</p>${table}<p class="fine">${all ? book.note() : 'Only a finished round can be recorded, with a score on every hole.'}</p><footer>${all ? book.button(view) : ''}<button class="${all ? '' : 'go'}" data-act="newround">Play again</button><button data-act="title">Main menu</button></footer>`, true); view();
  }
  const toPar = () => round.scores.reduce((s, v, i) => v == null ? s : s + v - info.holes[i].par, 0), standing = () => { const d = toPar(); return d ? `${Math.abs(d)} ${d > 0 ? 'over' : 'under'} par` : 'level par'; };
  // the sea: where it is, so the surf can be heard when you are near it
  function findSea() { S.sea = []; if (!site.sea) return; for (let x = site.X0 + 5; x < site.X0 + site.W; x += 14) for (let z = site.Z0 + 5; z < site.Z0 + site.D; z += 14) if (site.type(x, z) === 'water') S.sea.push([x, z]); }
  function sounds() { Sound.rain(W.time?.rain || 0); let d = 1e9; if (onCourse()) for (const [x, z] of S.sea || []) d = Math.min(d, Math.hypot(x - cp.x, z - cp.z)); S.surf = onCourse() ? clamp(1.05 - d / 190, 0, 1) : 0; Sound.surf?.(S.surf);
    // Use the same water mask as the ball. The bed fades as the listener walks away.
    let creek = 0;
    if (onCourse() && !site.sea) for (let r = 0; r <= 30 && !creek; r += 3) {
      for (let j = 0; j < 12; j++) {
        const x = cp.x + Math.cos(j * Math.PI / 6) * r, z = cp.z + Math.sin(j * Math.PI / 6) * r;
        if (inside({ x, z }) && site.type(x, z) === 'water') { creek = 1 - r / 34; break; }
      }
    }
    Sound.creek(creek); }

  /* ---------------------------------------------------------------- swinging */
  const canSwing = () => S.state === 'address' && !dialogOpen && myTurn() && !playback;
  const gap = () => matt.T.hit - matt.T.top, back = p => putting() ? clamp(p, 0, 1.05) * clamp(.35 + S.range / 14, .4, 1) : S.scale === 1 ? p : p * lerp(.28, 1, S.scale); // how far back he takes the club for a point on the meter
  function down(p, quick = gap()) { S.state = 'down'; S.bar = p; S.power = p * S.scale; S.from = matt.sample(S.pose * matt.T.top); S.p0 = S.pose; S.dt = 0; S.hang = Math.max(0, quick - gap()); S.whoosh = false; S.out = null; talk('swing', {}); }
  /** err: -1..1 timing / line error (negative = closed, left); speed: 0..1 how crisply the club was moved */
  function outcome(err, speed, line = 0) {
    const k = ERR[save.assist]; if (putting()) return { dist: Math.max(.05, S.bar * S.range * (1 + gauss() * .025 * k) * lerp(.94, 1, speed)), face: err * 1.5 * k + line * .4 * k + gauss() * .22 * k, aim: S.aim, pure: Math.abs(err) < .1 };
    const over = S.scale < 1 ? 0 : Math.max(0, S.bar - 1), n = (.28 + over * 4) * k * (S.scale < 1 ? .7 : 1), shape = S.shape, a = Math.abs(err);
    const path = -shape * 3.4 + line * 4.5 * k + gauss() * .45 * n, face = -shape * 1.5 + err * 5.5 * k + line * 2.2 * k + gauss() * .42 * n;
    return { power: Math.min(S.power, 1.08) * lerp(.72, 1, speed), pace: save.reach, gear: ballFlight, face, path, toe: clamp(err * .55 * k + gauss() * .16 * n, -1, 1), high: clamp(gauss() * .20 * n - a * a * .65 * k * Math.sign(gauss()), -1, 1), height: S.height, aim: S.aim, lie: S.lie, stance: groundLie(), rng: Math.random, pure: a < .10 && over < .03 && speed > .9 };
  }
  const win = () => WIN[save.assist] || WIN[DEF.assist];
  const baseFill = () => putting() ? Math.max(1.35, win().fill) : win().fill;
  /** meter: seconds off the strip (+ = late) -> -1..1, with a dead zone that counts as perfect */
  const timing = s => { const w = win(), r = clamp(s / w.W, -1, 1); return Math.sign(r) * Math.pow(Math.max(0, Math.abs(r) - w.dead) / (1 - w.dead), w.pow); };
  /** drag: ms from the top to the start line -> 0..1 how crisply the club came down */
  const tempo = T => { const [t0, k] = win().slow; return clamp(1 - (T - t0) / k, 0, 1); };
  /** power close enough to the tick (or to 100% when there is none) counts as on it */
  const snap = p => { const t = S.need ?? 1; return Math.abs(p - t) < (putting() && save.assist !== 'easy' ? 0 : win().snap) ? t : p; }; // putts snap only on Forgiving
  // A slower meter spends proportionally longer inside the same white and pale bands.
  const zone = () => {
    const w = win(), k = 72 * w.W / baseFill();
    const d = Math.max(.5, w.dead * k), o = Math.max(d + .6, (w.dead + (1 - w.dead) * Math.pow(.35, 1 / w.pow)) * k);
    $('mZone').style.cssText = `left:${14 - d}%;width:${2 * d}%`;
    $('mOk').style.cssText = `left:${14 - o}%;width:${2 * o}%`;
  };
  const tip = t => { $('hint').textContent = t; };
  /** the swing strip after a shot: what the hands did, in plain words. [text, 0 good | 1 so-so | 2 bad] */
  function swingWords(o) {
    const s = o.sw, put = putting(), out = []; if (!s) return out;
    if (s.kind === 'meter') { const e = s.e, a = Math.abs(e), late = e > 0, side = late ? 'late' : 'early', dir = put ? (late ? 'started right' : 'started left') : late ? 'pushed right' : 'pulled left';
      out.push(s.missed ? ['No strike press: ' + dir, 2] : a === 0 ? ['Right on time', 0] : a < .15 ? [`A touch ${side}`, 0] : a < .45 ? [`${late ? 'Late' : 'Early'}: ${dir}`, 1] : [`Very ${side}: ${dir}`, 2]); }
    else { out.push(s.rush > .3 ? ['Snatched it: too quick', 1] : s.speed >= .97 ? ['Smooth tempo', 0] : s.speed >= .85 ? ['A bit slow', 1] : ['Too slow: lost distance', 2]);
      if (s.kind === 'mouse') {
        const a = Math.abs(s.angle);
        out.push(!save.mouseSensitivity ? ['Mouse curve off', 0] : a <= 2 ? ['Straight finish', 0] : [`Finish ${Math.round(a)}° ${s.angle > 0 ? 'right' : 'left'}`, 0]);
      } else {
        const d = Math.abs(s.drift), lr = s.drift > 0 ? 'right' : 'left'; out.push(d < .04 ? ['Straight line', 0] : d < .1 ? [`Drifted ${lr} a little`, 1] : [`Drifted ${lr}`, 2]);
      }
    }
    const word = put ? 'Pace' : 'Power', tick = S.need && save.assist !== 'pro', diff = S.bar - (tick ? S.need : 1);
    if (tick) out.push(Math.abs(diff) < .025 ? [`${word} on the tick`, 0] : [`${Math.abs(diff) < .08 ? 'A little' : 'Well'} ${diff > 0 ? 'past' : 'short of'} the tick`, Math.abs(diff) < .08 ? 1 : 2]);
    else out.push([`${word} ${Math.round(S.bar * 100)}%${!put && S.scale === 1 && diff > .03 ? ': less control' : ''}`, !put && S.scale === 1 && diff > .03 ? 1 : 0]);
    return out;
  }
  function swingNote(o) {
    const w = swingWords(o), el = $('swing'); el.innerHTML = w.map(([t, g]) => `<span class="g${g}">${esc(t)}</span>`).join(''); el.classList.toggle('on', w.length > 0); if (!w.length) return;
    const good = w.every(x => x[1] < 2) && w[0][1] === 0; S.badRun = good ? 0 : (S.badRun || 0) + 1; if (good && save.good < 3) save.good++; if (save.swings < 3) save.swings++; store();
  }
  // Only the most recent stroke is buffered. Replay never calls the rules,
  // hits the ball again, or writes player stats, even if a shot was skipped.
  let tape, playback;
  const replayButton = $('replayShot'), tv = $('replayTV');
  function recordFrame() {
    const t = ball.t;
    const last = tape.frames.at(-1)?.t ?? -1;
    if (t <= last || (ball.state === 'air' && t - last < 1 / 90)) return;
    tape.frames.push({ t, p: visibleBall(V()), q: ballM.quaternion.clone() });
  }
  function canReplay() {
    return tape && tape.world === W && tape.finished && tape.frames.length > 1 &&
      ['address', 'result'].includes(S.state) && !meter;
  }
  function snapshotGolfer() {
    const { spec, foot, onTee, group, back, smile, blinkV } = matt;
    // Past 90 degrees a quaternion round trip can leave half turns on X and Z.
    // Preserve the original heading used by the stance, bag and gaze.
    return { spec, foot, onTee, back, smile, blinkV, p: group.position.clone(), yaw: group.rotation.y };
  }
  function positionGolfer(g) {
    matt.setClub(g.spec, g.onTee);
    if (g.foot.on) matt.setFooting(g.foot.L, g.foot.R);
    matt.group.position.copy(g.p); matt.group.rotation.set(0, g.yaw, 0);
    matt.back = g.back; matt.smile = g.smile; matt.blinkV = g.blinkV;
  }
  function startReplay() {
    if (!canReplay() || playback || dialogOpen) return;
    impacts.clear();
    $('replayTV').querySelector('strong').textContent = 'Replay';
    $('replayStop').textContent = 'Exit replay';
    // The active golfer may have changed in a shared round. Only re-stage
    // the swing on the proper rig, otherwise begin at the ball in flight.
    const actor = tape.seat === seat && tape.player === (onCourse() ? coursePlayer().name : golfer.name);
    const saved = actor ? snapshotGolfer() : null;
    const lead = actor ? tape.pre : 0;
    const hidden = [eagle?.group, tracer, guide, grid?.mesh, W.grid, W.grounds.marks, partners, W.peg, Bag.group, ...W.pins.map(p => p.ring)].filter(Boolean);
    playback = { t: -lead, lead, i: 0, saved, cut: tape.wear?.find(r=>r[0]===0 || r[0]===1), marks: W.grounds.marks.count,
      peg: W.peg.position.clone(), teeRotation: W.peg.quaternion.clone(),
      position: ballM.position.clone(), q: ballM.quaternion.clone(), scale: ballM.scale.clone(),
      visible: ballM.visible, golfer: matt.group.visible, hidden: hidden.map(o => [o, o.visible]) };
    for (const o of hidden) o.visible = false;
    if (actor) {
      positionGolfer(tape.setup);
      matt.smile = .08;
      matt.blinkV = 0;
      W.peg.position.copy(tape.at); W.peg.position.y += matt.tee - .034;
      W.peg.quaternion.identity();
    }
    if (S.eagle) R.toneMappingExposure = W.time?.exp || 1;
    document.body.classList.add('replaying');
    tv.hidden = false;
    $('replayLabel').textContent = tape.player + ' · ' + tape.name;
    $('replaySpeed').value = '0.5';
    $('replayStop').focus({ preventScroll: true });
  }
  function stopReplay() {
    if (!playback) return;
    const b = playback;
    ballM.position.copy(b.position); ballM.quaternion.copy(b.q); ballM.scale.copy(b.scale);
    ballM.visible = b.visible; matt.group.visible = b.golfer;
    W.grounds.marks.count = b.marks;
    W.wearLayer?.replay(Infinity);
    impacts.clear();
    for (const [o, visible] of b.hidden) o.visible = visible;
    if (b.saved) positionGolfer(b.saved);
    W.peg.position.copy(b.peg); W.peg.quaternion.copy(b.teeRotation);
    playback = null; tv.hidden = true;
    document.body.classList.remove('replaying');
    if (S.state === 'result' && !S.eagle) S.t = Math.max(0, S.t - .85);
    snapCam = true; canvas.focus({ preventScroll: true });
  }
  function replayFrame(dt) {
    const b = playback, { frames, dir, at, pin, putt } = tape;
    const speed = Number($('replaySpeed').value);
    b.t += dt * speed;
    if (b.cut && !b.sprayed && b.t>=0) {
      b.sprayed=true;
      if (b.cut[0]===1) impacts.burst(at,'sand',64,1.5,2.8,.021,dir);
      else impacts.burst(at,'grass',21,.95,1.52,.016,dir);
    }
    impacts.update(dt*speed,canvas.height,S.wind,top);
    W.wearLayer?.replay(b.t);
    const duration = frames.at(-1).t;
    if (b.t > duration + .64) { stopReplay(); return; }
    $('replayProgress').value = clamp((b.t + b.lead) / (duration + b.lead), 0, 1);
    while (b.i < frames.length - 2 && frames[b.i + 1].t < b.t) b.i++;
    const a = frames[b.i], c = frames[b.i + 1], u = clamp((b.t - a.t) / Math.max(.00001, c.t - a.t), 0, 1);
    // The divot and pitch mark appear at their own moments of contact.
    W.grounds.marks.count = Math.max(0,b.marks - (tape.pitch && b.t < tape.pitch.t ? tape.pitch.stamps : 0));
    W.grounds.marks.visible = b.t >= 0 && W.grounds.marks.count > 0;
    const pos = ballM.position.lerpVectors(a.p, c.p, u);
    ballM.quaternion.slerpQuaternions(a.q, c.q, u);
    ballM.visible = !(tape.gone && b.t >= duration);
    const side = V(-dir.z, 0, dir.x);
    let eye, aim, lens;
    // Film the actual swing and weight transfer. Short shots cut away
    // early enough to keep the roll into the hole in view.
    const follow = putt ? .105 : Math.min(.86, duration * .27);
    const onPlayer = b.onPlayer = !!b.saved && b.t < follow;
    matt.group.visible = onPlayer;
    W.peg.visible = onPlayer && b.t < 0 && matt.tee > 0;
    if (onPlayer) {
      const { hit, top } = matt.T;
      const swing = hit + b.t, pull = Math.min(1, tape.pull);
      const t = swing < top ? clamp(swing / top, 0, 1) * top * pull : swing;
      matt.pose(b.t < 0 ? matt.sample(t, pull) : matt.through(t, pull, tape.delivery));
      const body = matt.group.position;
      // A long lens just inside the ball line shows the spine angle,
      // shaft plane and release in one continuous shot on full irons.
      if (b.cut && speed <= .5 && b.t > -.13 && duration > 1.35) {
        // Hold the strike in frame as the divot turns over, then cut to the ball.
        const sand = b.cut[0]===1, pan = smoothstep(b.t,0,.55);
        aim = at.clone().addScaledVector(dir,.07 + pan*(sand?.13:.28));
        aim.y += .072 + .065*Math.sin(pan*Math.PI);
        eye = aim.clone().addScaledVector(side,1.45).addScaledVector(dir,-.42);
        eye.y += .44 + pan*.28;
        lens = 22 + pan*8;
      } else if (matt.spec.type === 'iron' && pull > .70) {
        const arc = smoothstep(b.t, -b.lead, follow);
        eye = body.clone().addScaledVector(dir, -6.35 + .22 * arc).addScaledVector(side, 1.36 - .72 * arc);
        eye.y += .725 + .28 * arc;
        aim = body.clone().addScaledVector(side, .45 - .2 * arc).addScaledVector(UP, .802 + .155 * arc);
        lens = 21.4 + 3.3 * arc;
      } else if (b.t < .075 || putt) {
        const arc = smoothstep(b.t, -b.lead, .08);
        eye = body.clone().addScaledVector(side, 6.18 - arc * .24).addScaledVector(dir, 1.48 - arc * .58);
        eye.y += .84 + arc * .18;
        aim = body.clone().addScaledVector(side, .23).addScaledVector(UP, putt ? .737 : .88);
        lens = putt ? 21.5 : 24.75;
      } else {
        const pan = smoothstep(b.t, .075, .86);
        eye = body.clone().addScaledVector(dir, -6.6 + pan * .52).addScaledVector(side, .96 - pan * .52);
        eye.y += 1.05 - .21 * pan;
        aim = body.clone().addScaledVector(side, .48 - .18 * pan).addScaledVector(UP, 1.00 - pan * .128);
        lens = 24.4 - 1.7 * pan;
      }
      if (!portrait && innerHeight < 550) lens *= 1.27;
    } else if (tape.pitch && b.t > tape.pitch.t - .14 && flat(pos, tape.pitch) < 3.5 &&
        (!pin || flat(pos, pin) > .95)) {
      // A side view keeps the pitch mark in sight as a wedge hops and
      // checks. Follow long releases without panning back across the mark.
      const mark = tape.pitch;
      const offset = pos.clone().sub(mark);
      const focus = smoothstep(offset.length(), .23, 1.25);
      aim = pos.clone().lerp(mark, .29 * (1 - focus));
      aim.y += .063;
      eye = aim.clone().addScaledVector(side, 1.94).addScaledVector(dir, -.41);
      eye.y += .48;
      lens = 21 + focus * 14;
    } else if (pin && flat(pos, pin) < (putt ? 2.5 : 8) && pos.y < pin.y + 1.9) {
      const dist = flat(pos, pin);
      // A fixed low camera looks across the rim. Keep the lip in frame as
      // the ball falls below it, including on a replay from another device.
      const close = 1 - smoothstep(dist, .08, putt ? .87 : 2.6);
      eye = pin.clone().addScaledVector(side, putt ? .83 : 2.1).addScaledVector(dir, .38);
      eye.y += putt ? .34 : .69;
      aim = pos.clone().lerp(pin, .12 + .8 * close);
      lens = clamp((putt ? 30 : 32) + dist * 5 - close * (putt ? 9 : 17), 15, 49);
    } else {
      const height = Math.max(0, pos.y - top(pos.x, pos.z));
      eye = pos.clone().addScaledVector(dir, putt ? -1.6 : -4.6).addScaledVector(side, putt ? .6 : 3.25);
      eye.y += putt ? .52 : 1.18 + Math.min(3, height * .14);
      aim = pos.clone().addScaledVector(dir, putt ? .25 : .65);
      lens = putt ? 33 : 38;
    }
    over(eye, .16); cam.position.copy(eye); cam.lookAt(aim); cam.fov = lens * (portrait ? 1.26 : 1);
    cam.near = .035; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    ballM.scale.setScalar(putt ? 1 : Math.max(1, eye.distanceTo(pos) * 65 / innerHeight));
    W.fill.position.copy(eye).addScaledVector(UP, .76);
    W.fill.intensity = onPlayer ? (eye.distanceTo(at)<2 ? .65 : 12.6) : 0;
    W.focus(onPlayer ? at : pos, onPlayer ? 6 : 12); W.update(dt * .5, cam, S.wind);
    if (Q.reflect) W.grounds.mirror(cam, dpr);
    renderScene(dt);
  }
  replayButton.onclick = startReplay;
  $('replayStop').onclick = stopReplay;
  // Capture before the gameplay handlers. Enter/Space still operate the speed menu.
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (playback) {
      e.stopImmediatePropagation();
      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') { e.preventDefault(); stopReplay(); }
    } else if (!dialogOpen && !e.repeat && e.key.toLowerCase() === 'p' && canReplay()) {
      e.stopImmediatePropagation(); e.preventDefault(); startReplay();
    }
  }, true);

  function strike() {
    const o = S.out, type = S.club.type, h = head(S.aim), a = S.at; S.lost = false; S.passed = null; S.skip = false; S.stroke++; talk('swing', {});
    W.wearLayer?.begin(a, h, S.lie, type, S.power, matt, o.pure ? o.high * .3 : o.high);
    if (putting()) { grid?.hide(); const { v, w } = Phys.putt(o.dist, o.aim + o.face); ball = new Phys.Ball({ x: a.x, y: a.y + Phys.R, z: a.z }, v, w, site); ball.state = 'roll'; ball.flagIn = false; shot = { club: S.club, o, pts: [], t: 0, dir: o.aim + o.face }; Sound.putt ? Sound.putt(clamp(o.dist / 15, .15, 1)) : Sound.click(); }
    else {
      if (o.pure) { o.toe *= .3; o.high *= .3; } const L = Phys.launch(S.club.id, o), { v, w } = Phys.vectors(L); shot = { ...L, clubPath: L.path, club: S.club, o, pts: [], t: 0 }; ball = new Phys.Ball({ x: a.x, y: Math.max(a.y + Phys.R, ballM.position.y), z: a.z }, v, w, site, S.wind);
      W.grounds.strike(a, h, S.lie, type, S.power, matt, o.high);
      Sound.hit(type, clamp(L.ballSpeed / 130, .15, 1), clamp(L.smash / (std[S.club.id].smash || 1), .3, 1) ** 4, S.lie, o.high);
      if (S.lie === 'sand' || S.lie === 'beach') impacts.burst(a, S.lie, 64, 1.5, 2.8, .021, h);
      else if (type === 'iron' || type === 'wedge') {
        const dig = clamp(1 - o.high * 1.8, 0, 1.6);
        if (dig > 0) impacts.burst(a.clone().addScaledVector(h, .06 + Math.min(0, o.high) * .13),
          'grass', Math.round((S.scale < 1 ? 8 : 26) * dig), 1.2, 2.1 * S.scale * Math.sqrt(dig), .024, h);
      }
      else impacts.burst(a, 'grass', 7, .7, .9, .016, h);
      if (S.lie === 'tee' && matt.tee > .02) W.peg.rotation.set(.9, .4, 1.1);
      $('shotClub').textContent = clubName(S.club); $('shotName').textContent = 'In the air';
      if (onCourse()) monitor(shot);
    }
    tape = { world: W, at: a.clone(), dir: h, pull: S.pose || matt.back || 1, putt: putting(), frames: [],
      seat, setup: snapshotGolfer(), delivery: { axis: shot.axis, o: { ...o } }, pre: matt.T.hit + .10,
      pin: onCourse() ? V(S.pin.x, S.pin.h, S.pin.z) : null,
      player: onCourse() ? coursePlayer().name : golfer.name, name: clubName(S.club) };
    recordFrame();
    if (save.follow) S.orbit.x = S.orbit.y = 0;
    document.body.classList.toggle('tv', save.follow && save.broadcast);
    ball.evN = 0; S.state = 'flight'; S.t = 0; tn = 0; tm.uniforms.a.value = putting() ? .35 : 1; trace(ball.p); swingNote(o); document.body.classList.add('flying'); document.body.classList.remove('dragging'); seatCaption(); guide.visible = false; navigator.vibrate?.(18); if (onCourse()) score();
  }
  const shapeName = L => { const side = L.dir - L.o.aim, st = side > 1.6 ? 'Push' : side < -1.6 ? 'Pull' : '', cv = L.axis > 16 ? 'slice' : L.axis > 4.5 ? 'fade' : L.axis < -16 ? 'hook' : L.axis < -4.5 ? 'draw' : ''; if (L.o.pure && !st) return cv ? 'Pure ' + cv : 'Pure'; return st ? (cv ? `${st} ${cv}` : st) : cv ? cv[0].toUpperCase() + cv.slice(1) : L.smash < Phys.deliveryFor(L.club.id, L.o.gear)[1] * .88 ? (L.o.high < 0 ? 'Heavy' : 'Thin') : 'Straight'; };
  function finish() {
    tape.finished = true; tape.gone = ball.state === 'holed' || ball.state === 'water';
    replayButton.hidden = false;
    const p = ball.p, from = S.at, dist = flat(p, from) / YD, c = ball.carry, off = t => { const h = head(S.base); return ((t.x - from.x) * -h.z + (t.z - from.z) * h.x) / YD; }, holed = ball.state === 'holed'; Object.assign(shot, { total: dist, carryYd: c ? c.dist / YD : dist, side: off(p), apexYd: (ball.apex - ball.start.y) / YD, land: ball.landAngle, end: { x: p.x, z: p.z }, path: shot.pts, state: ball.state, lie: ball.state === 'water' ? 'water' : lieOf(p.x, p.z), name: shot.club.id === 'PT' ? 'Putt' : shapeName(shot) }); S.state = 'result'; S.t = 0; S.fwAt = 0; S.fwSent = true;
    if (onCourse()) {
      tape.wear = W.wearLayer.finish();
      if (!match) {
        round.wear ??= {};
        const list = round.wear[S.hole.n] ??= [];
        list.push(tape.wear);
        if (list.length > 80) list.shift();
        if (!round.players) storeRounds();
      }
      if (save.gallery && (holed || (!putting() && flat(p, S.pin) < 5))) {
        W.grounds.cheer();
        if (!holed) Sound.clap(.55);
      }
      finishHole(p, holed); if (shot.club.id !== 'PT') monitor(shot, true); drawMap(); score(); return; }
    let a = U.yd(dist), b = shot.name; const near = Range.GREENS.map((g, i) => [flat(p, pinPos(i)), i]).sort((x, y) => x[0] - y[0])[0], tgt = S.target >= 0 ? flat(p, pinPos(S.target)) : null; shot.pin = holed ? 0 : tgt ?? near[0]; let good = holed || shot.o.pure;
    if (S.mode === 'practice') { if (shot.lie === 'green') { b = `${shot.name}, ${U.close(near[0])} from the flag`; good = true; } if (shot.lie === 'water') { a = 'Splash'; b = `${U.n(total)} ${U.u()}, in the pond`; } const practice = golfer === roster.matt ? save.bag : golfer.practice ??= {}; const r = practice[S.club.id] ||= { n: 0, carry: 0, off: 0, best: 0 }; r.n++; r.carry += shot.carryYd; r.off += Math.abs(shot.side); r.best = Math.max(r.best, shot.carryYd); if (golfer !== roster.matt) roster.persist(); }
    if (S.mode === 'target') { const base = holed ? 500 : shot.lie === 'water' ? 0 : tgt < 2 ? 100 : tgt < 5 ? 70 : tgt < 10 ? 40 : tgt < 18 ? 15 : 0; S.streak = base >= 40 ? S.streak + 1 : 0; const mult = S.streak > 2 ? 2 : S.streak > 1 ? 1.5 : 1, pts = Math.round(base * mult) + (shot.bonus || 0); S.score += pts; shot.points = pts; a = pts ? `+${pts}` : 'No score'; b = shot.lie === 'water' ? 'In the pond' : `${U.close(tgt)} from the flag${mult > 1 ? `, ×${mult} streak` : ''}`; good = base >= 40; if (pts) Sound.point(base >= 100 ? 3 : base >= 70 ? 2 : 1); }
    if (S.mode === 'ctp') { const ok = shot.lie !== 'water'; shot.ctp = ok ? (holed ? 0 : tgt) : null; a = ok ? U.close(shot.ctp) : 'In the pond'; const bst = Math.min(...S.shots.map(s => s.ctp ?? 1e9), FIELD[0][1]); good = ok && shot.ctp < bst; b = good ? 'Closest of the day' : 'from the flag'; if (good) { Sound.point(3); Sound.clap(.8); } }
    if (S.mode === 'drive') { const ok = Math.abs(p.x) <= 22.9 && shot.lie !== 'water'; shot.drive = ok ? total : null; b = ok ? `${shot.name}, in the grid` : 'Outside the grid, no distance'; const bst = Math.max(0, ...S.shots.map(s => s.drive || 0)); good = ok && total > bst; if (good) { Sound.point(2); b += ', best so far'; } }
    if (holed) { a = 'Hole in one!'; Sound.clap(1.4); } 
    // fireworks: carried the club's full distance (give or take 2 yards) and within 8 yards of the line, holed, or stone dead
    S.fw = holed || (shot.lie !== 'water' && ((shot.carryYd >= carry[shot.club.id] - 2 && Math.abs(shot.side) <= 8 && !(S.mode === 'drive' && !shot.drive)) || (tgt !== null && tgt < 1.83)));
    if (S.fw) { good = true; const q = pinPos(S.target >= 0 ? S.target : near[1]), v = V(q.x - p.x, 0, q.z - p.z); show(save.follow && v.length() > .3 && v.length() < 26 ? v.normalize() : head(S.aim)); if (!b.includes('best')) Sound.clap(.7); b += b ? '. Great shot!' : 'Great shot!'; }
    if (shot.picker) b += '. You hit the picker'; say(a, b, S.fw ? 2200 : 3000); S.react = good ? 1 : -.2; S.shots.push(shot); last = shot; W.leaveBall(p); S.balls--; store(); monitor(shot, true); drawMap(); score();
    const full = dist / total[shot.club.id]; talk('result', { club: shot.club.id, yards: Math.round(dist), side: shot.side, lie: shot.lie, toPin_m: shot.pin, quality: S.fw ? 'great' : good || (full > .93 && Math.abs(shot.side) < 10) ? 'good' : shot.lie === 'water' || full < .6 || Math.abs(shot.side) > 25 ? 'poor' : 'ok', water: shot.lie === 'water', sand: shot.lie === 'sand', ob: false, partial: S.scale < 1, trees: !!shot.trees, fireworks: !!S.fw, mode: S.mode });
  }
  let eagle;
  function stopShow() {
    sky.stop();
    if (S.eagle) {
      eagle.stop();
      S.eagle = false;
      S.dim = 0;
    }
  }
  /** start the fireworks, seen from where the ball finished */
  function show(d) { const p = ball.p; S.fwSent = true; S.fwDir = d.clone(); for (const t of sky.launch(save.follow ? V(p.x, p.y, p.z) : S.at.clone(), d)) Sound.firework(t); }
  function proceed() {
    if (playback) return stopReplay();
    if (S.state === 'fly') return finishFlyover();
    if (S.state !== 'result' || dialogOpen) return;
    if (onCourse()) {
      if (match) return advanceOnline();
      if (round.players) return Multiplayer.complete(round, S.hole.n) ? card() : takeTurn();
      return S.over ? card() : ready();
    }
    if (S.balls <= 0) return summary();
    ready();
  }
  function summary() {
    const m = S.mode;
    let val, txt, extra;
    if (m === 'target') {
      val = S.score;
      txt = MODES[m].best(val);
      extra = `<table><tr><th>Ball</th><th>Club</th><th>From flag</th><th>Points</th></tr>${S.shots.map((s, i) => `<tr><td>${i + 1}</td><td>${s.club.name}</td><td>${s.lie === 'water' ? 'Pond' : U.close(s.pin)}</td><td>${s.points}</td></tr>`).join('')}</table>`;
    }
    if (m === 'ctp') {
      const dry = S.shots.map(s => s.ctp).filter(x => x != null);
      val = dry.length ? Math.min(...dry) : null;
      txt = val == null ? 'No ball dry' : U.close(val);
      const win = val != null && val < FIELD[0][1], me = [golfer.name, val];
      const rows = val == null ? FIELD : [...FIELD, me].sort((a, b) => a[1] - b[1]);
      extra = (win ? `<div class="envelope"><div>CTP #6<br>$20<br>${esc(golfer.name)}</div></div>` : '') +
        `<table><tr><th>Closest to the pin, hole 6</th><th>Distance</th></tr>${rows.map(r =>
          `<tr class="${r === me ? 'me' : ''}"><td>${esc(r[0])}</td><td>${U.close(r[1])}</td></tr>`).join('')}</table>`;
      if (win) Sound.clap(1.3);
    }
    if (m === 'drive') {
      val = Math.max(0, ...S.shots.map(s => s.drive || 0));
      txt = val ? MODES[m].best(val) : 'None in the grid';
      extra = `<table><tr><th>Ball</th><th>Ball speed</th><th>Carry</th><th>Total</th></tr>${S.shots.map((s, i) => `<tr><td>${i + 1}</td><td>${Math.round(s.ballSpeed)} mph</td><td>${U.n(s.carryYd)}</td><td>${s.drive ? U.n(s.total) : 'Out'}</td></tr>`).join('')}</table>`;
    }
    // Older saves have a device record with no golfer attached.
    const improves = best => {
      if (val == null || (m === 'drive' && !val)) return false;
      return best == null || (m === 'ctp' ? val < best : val > best);
    };
    const old = golfer.stats.challengeBests?.[m], improved = improves(old);
    if (improved) {
      (golfer.stats.challengeBests ??= {})[m] = val;
      roster.persist();
    }
    if (improves(save.bests[m])) {
      save.bests[m] = val;
      store();
    }
    const rec = improved && old != null;
    open(`<h2>${MODES[m].name}</h2><div class="result">${txt}</div>${rec ? '<p>New personal best.</p>' : ''}${extra}<footer><button class="go" data-act="again">Play again</button><button data-act="title">Main menu</button></footer>`, true);
  }

  /* ---------------------------------------------------------------- input */
  // Drag: pull down to take the club back, flick up through the start line to strike. Space: three-click meter.
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  const tapped = () => { if (S.state === 'result' || S.state === 'fly') proceed(); else if (S.state === 'flight') S.skip = true; else return false; return true; }; // a tap that isn't a swing moves things along
  canvas.addEventListener('pointerdown', e => { Sound.start(); if (document.body.classList.contains('tray')) return tray(false); if (tapped()) return; canvas.setPointerCapture(e.pointerId); if (e.button === 2) { drag = { orbit: true, x: e.clientX, y: e.clientY }; return; } if (!canSwing() || meter) return; drag = { mouse: e.pointerType === 'mouse' && !putting(), x: e.clientX, y: e.clientY, max: 0, full: coarse ? clamp(innerHeight * .45, 170, 330) : clamp(innerHeight * .34, 130, 330), pts: [] }; if (coarse) { const r = $('meterBox').getBoundingClientRect(); document.body.style.setProperty('--lift', Math.min(0, Math.max(64, e.clientY - 40 - r.height) - r.top) + 'px'); } /* on a phone the meter moves above the finger while it pulls */ });
  const moveHand = e => {
    if (!drag) return; if (drag.aim) { const x = e.clientX; aim((x - drag.x) * cam.fov / innerHeight * (putting() ? .35 : 1)); drag.x = x; return; } if (drag.orbit) { S.orbit.x = clamp(S.orbit.x - (e.clientX - drag.x) * .004, -1.6, 1.6); S.orbit.y = clamp(S.orbit.y + (e.clientY - drag.y) * .003, -.25, .6); drag.x = e.clientX; drag.y = e.clientY; return; }
    const now = performance.now(), dy = e.clientY - drag.y, p = dy / drag.full; drag.pts.push([now, e.clientX, e.clientY]);
    if (S.state === 'address' || S.state === 'back') {
      { const dx = Math.abs(e.clientX - drag.x); if (S.state === 'address' && dx > 9 && dx > 1.6 * Math.abs(dy)) { drag.aim = true; drag.x = e.clientX; document.body.classList.add('aiming'); return; } } // sideways first: he is aiming, not swinging
      if (p > .04 && S.state !== 'back') { S.state = 'back'; talk('swing', {}); tip(putting() ? 'Now stroke up through the ball' : coarse ? 'Now flick up through the ball' : 'Now swing up through the ball'); document.body.classList.add('dragging'); } if (S.state !== 'back') return;
      const putt = putting(), lim = save.assist === 'easy' && !putt ? Math.max(1, S.need ?? 1) : 1.12; if (p > drag.max) { drag.max = Math.min(p, lim); drag.top = drag.pts.length - 1; drag.tx = e.clientX; drag.tt = now; drag.easing = false; }
      // the swing starts when the hand comes back up far enough and briskly for the size of the pull, or once it is halfway back whatever its speed; creeping up slowly takes power off instead, so he can settle on the tick
      let q = null; for (let i = drag.pts.length - 2; i >= 0 && drag.pts[i][0] >= now - 50; i--) q = drag.pts[i];
      // A pause at the top gives no speed reading. Wait for a second point before easing
      // off the power, and still measure between points on a slow display.
      if (drag.mouse && !q && drag.left != null) q = drag.pts.at(-2);
      const len = drag.max * drag.full, v = q ? (q[2] - e.clientY) / Math.max(8, now - q[0]) : 0, rise = len - dy, go = Math.max(putt ? 8 : coarse ? 22 : 18, drag.full * (putt ? .05 : .1)), slack = putt ? 4 : 6, fast = clamp(len / (putt ? 1400 : 1000), putt ? .05 : .25, putt ? .12 : .35); if (rise <= slack) { drag.tt = now; drag.left = null; } else drag.left ??= now; // still at the top, or when it left
      if (drag.max > (putt ? .08 : .18) && rise >= go && (v > fast || rise > len * .5)) { S.pose = Math.max(S.pose, back(Math.min(drag.max, 1)) * .9); down(snap(drag.max), putt ? gap() + .22 : gap()); drag.d0 = Math.max(drag.tt ?? now, (drag.left ?? now) - 30); bar(S.bar); if (drag.mouse && dy <= 0) drag.cross = now; return; } // tempo counts from when the hand left the top
      if ((!drag.mouse || q) && rise > slack && (rise >= go || drag.easing) && v < Math.min(fast * .5, len / 700)) { drag.max = Math.max(0, dy + slack) / drag.full; drag.top = drag.pts.length - 1; drag.tx = e.clientX; drag.tt = now; drag.left = null; drag.easing = true; }
      S.want = clamp(p, 0, lim); bar(drag.max);
    }
    else if (S.state === 'down' && !S.out && dy <= 0) {
      if (drag.mouse) drag.cross ??= now; // lock tempo, keep sampling the finish until release or impact
      else swung(now);
    }
  };
  canvas.addEventListener('pointermove', e => {
    const samples = drag?.mouse && !drag.aim && e.getCoalescedEvents?.();
    if (samples?.length) for (const sample of samples) moveHand(sample);
    else moveHand(e);
  });
  /** A slow stroke may only be partway up when the club arrives. */
  const swung = (now, part = 1) => {
    const dist = Math.max(40, drag.max * drag.full), T = drag.cross != null ? drag.cross - drag.d0 : (now - drag.d0) / part;
    const speed = tempo(T), rush = clamp((70 - T) / 70, 0, 1);
    if (drag.mouse) {
      const finish = Phys.mouseFinish(drag.pts, drag.top, dist, save.mouseSensitivity);
      S.out = outcome(0, speed);
      S.out.face += finish.face;
      S.out.path += finish.path;
      S.out.sw = { kind: 'mouse', T, angle: finish.angle, speed, rush };
    } else {
      const drift = (drag.pts.at(-1)[1] - drag.tx) / dist, line = clamp(drift * win().line, -1.2, 1.2);
      S.out = outcome(clamp(line * .42 - rush * .22, -1, 1), speed, line * .6);
      S.out.sw = { kind: 'drag', T, drift, speed, rush };
    }
  };
  const up = e => { if (!drag) return; if (drag.mouse && !drag.aim && e.type === 'pointerup' && (S.state === 'back' || S.state === 'down')) moveHand(e);
    document.body.classList.remove('dragging', 'aiming'); if (S.state === 'back' && !drag.orbit) { S.state = 'address'; S.want = 0; S.ease = true; bar(0); hud(); } else if (S.state === 'down' && !S.out && drag.d0) { swung(performance.now() + 140); } drag = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  // Both directions use the same seconds per full bar. Power determines how
  // far to travel back to HIT, including when the power snaps to the tick.
  function startReturn(auto = false) {
    meter.phase = 2;
    meter.from = meter.p = auto ? 1.12 : snap(meter.p);
    meter.mark = meter.from * meter.fill;
    if (auto) meter.lock = performance.now() + 150; // don't count a late power press as the strike
    down(Math.max(putting() ? .04 : .12, meter.from), meter.mark + win().W / meter.rate);
    bar(meter.from);
    $('mSet').style.cssText = $('mDot').style.cssText = `display:block;left:${14 + meter.from * 72}%`;
    tip(`${coarse ? 'Tap' : 'Press'} as the red marker reaches HIT`);
  }
  function click3() {
    tray(false); Sound.start(); if (tapped()) return;
    if (canSwing() && !meter) {
      const introductory = save.swings < 3 && save.assist !== 'pro';
      const rate = save.meterSpeed / 100 * (introductory ? .7 : 1);
      meter = { phase: 1, t: 0, rate, fill: baseFill() / rate };
      S.state = 'back'; S.want = 0; talk('swing', {});
      tip(`${coarse ? 'Tap Swing' : 'Press'} again ${S.need && save.assist !== 'pro' ? 'on the yellow tick' : 'to set the power'}`);
    } else if (meter?.phase === 1 && meter.t > .18) {
      startReturn();
    } else if (meter?.phase === 2 && !S.out && performance.now() > (meter.lock || 0)) {
      const seconds = S.dt - meter.mark, e = timing(seconds * meter.rate);
      S.out = outcome(e, 1);
      S.out.sw = { kind: 'meter', e, ms: Math.round(seconds * 1000) };
      meter.hit = true;
      S.hang = Math.min(S.hang, S.dt); // once committed, don't wait out the extra time for a late press
    }
  }
  const HOLD = {};
  function releaseAim() {
    for (const k in HOLD) HOLD[k] = false;
    S.hold = 0; place.hold = false;
  }
  addEventListener('keydown', e => {
    if (dialogOpen || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || S.state === 'title' || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (S.state === 'scope') {
      if (k === 'tab' || (e.target.tagName === 'BUTTON' && (k === ' ' || k === 'enter'))) return;
      e.preventDefault();
      if (e.repeat && !k.startsWith('arrow')) return;
      if (k === 'r' || k === 'escape') return closeRangefinder();
      if (k === 'f') { closeRangefinder(); previewHole(); return; }
      scope.key(k);
      return;
    }
    if (S.state === 'fly') {
      if (['f', 'r', 'escape', ' ', 'enter'].includes(k)) {
        e.preventDefault();
        if (!e.repeat) {
          finishFlyover();
          if (k === 'r') openRangefinder();
        }
      }
      return;
    }
    if (k === 'f' || k === 'r') {
      e.preventDefault();
      if (e.repeat) return;
      if (k === 'f') previewHole(); else openRangefinder();
      return;
    }
    if (e.target.id === 'ballMap') return;
    if (k === ' ' || k === 'enter') {
      if (e.target.id === 'btnFlyover' || e.target.id === 'btnRangefinder' || e.target.id === 'lieBox') return;
      e.preventDefault();
      if (!e.repeat) { if (document.activeElement !== canvas) canvas.focus({ preventScroll: true }); click3(); }
      return;
    }
    if (e.repeat) return;
    HOLD[k] = true;
    if (k === 'arrowleft' || k === 'a') nudge(-1);
    if (k === 'arrowright' || k === 'd') nudge(1);
    if (k === 'arrowup' || k === 'w') club(-1);
    if (k === 'arrowdown' || k === 's') club(1);
    if (k === 'c') camera();
    if (k === 'escape') { e.preventDefault(); menu(); }
    if (k === 'q') shape(-1);
    if (k === 'e') shape(1);
    if (k === 'l') caddie();
    if (k === 'b') { saveControl('follow', !save.follow); store(); say(save.follow ? 'Ball Follow' : 'Stay with golfer', '', 1200); }
  });
  addEventListener('keyup', e => { HOLD[e.key.toLowerCase()] = false; });
  addEventListener('blur', releaseAim);
  const club = d => { if (S.state !== 'address') return; const bag = CLUBS.filter(inBag), i = clamp(bag.indexOf(S.club) + d, 0, bag.length - 1 - (onCourse() ? 0 : 1)); if (bag[i] !== S.club) { Sound.click(); pickClub(bag[i]); } };
  function pickClub(c) { const was = putting(); S.club = c; if (onCourse()) { if (was !== putting()) { setGreen(putting()); if (S.layup) { S.goal = S.pin; S.goalD = dist2pin(); S.aim = S.base = heading(S.at, S.pin); S.layup = false; } if (putting() && save.assist === 'easy' && S.read) S.aim = S.read.line; } if (!putting()) S.layup || dist2pin() > total[c.id] * YD ? S.scale = 1 : setScale(S.goalD); } S.needClub = null; place(); if (onCourse()) snapCam = was !== putting(); }
  const shape = d => { if (S.state !== 'address' || putting()) return; S.shape = clamp(S.shape + d, -1, 1); hud(); }, aim = d => { if (S.state !== 'address') return; S.aim = onCourse() ? turn(S.aim + d) : clamp(S.aim + d, -24, 24); place(true); }, camera = () => { S.cam = (S.cam + 1) % 3; S.orbit.x = S.orbit.y = 0; say(['Behind the ball', 'Face on', 'Low behind'][S.cam], '', 1100); }, nudge = d => aim(d * (putting() ? .15 : .5));
  /** the caddie's line: on Forgiving the line that rolls in; otherwise his read in words (aim off by the stated break), which is close but not exact */
  const caddieAim = () => save.assist === 'easy' ? S.read.line : turn(heading(S.at, S.pin) - Math.atan2(S.read.breakCm / 100, Math.max(.3, S.goalD)) / rad);
  const caddie = () => { if (S.state !== 'address' || !putting() || !S.read) return; S.aim = caddieAim(); Sound.click(); place(); };
  $('resetAim').onclick = () => {
    if (S.state !== 'address') return;
    S.aim = defaultAim();
    Sound.click(); place();
  };
  $('clubPrev').onclick = () => club(-1); $('clubNext').onclick = () => club(1); $('btnCam').onclick = camera; $('btnFlyover').onclick = previewHole; $('btnMenu').onclick = () => menu(); $('btnSwing').onpointerdown = e => { e.preventDefault(); click3(); }; $('btnSwing').onclick = e => { if (e.detail === 0) click3(); }; $('btnLine').onclick = caddie; for (const [id, d] of [['aimL', -1], ['aimR', 1]]) { const b = $(id); b.onpointerdown = () => { S.hold = d; nudge(d); }; b.onpointerup = b.onpointerleave = b.onpointercancel = () => { S.hold = 0; }; b.onclick = e => { if (e.detail === 0) nudge(d); }; }
  $('shape').onclick = e => { const b = e.target.closest('button'); if (!b || S.state !== 'address') return; if (b.dataset.shape) S.shape = +b.dataset.shape; else if (b.dataset.size) { S.scale = SIZES[b.dataset.size]; need(); } else { S.height = +b.dataset.height; need(); } Sound.click(); hud(); }; $('intro').onclick = finishFlyover;
  function reloadGame(button) {
    if (button.disabled) return;
    button.disabled = true;
    (button.querySelector('span') || button).textContent = 'One moment';
    if (window.Boot?.refresh) return Boot.refresh();
    location.reload();
  }
  $('reloadGame').onclick = e => reloadGame(e.currentTarget);
  const reloadAction = () => `<button data-act="reload"${window.Boot?.stale ? ' class="go"' : ''}>${window.Boot?.stale ? 'Update the game' : 'Reload game'}</button>`;
  $('play').onclick = e => { const b = e.target.closest('button'); if (b) { Sound.start(); group = newGroup(); setup(); } }; $('title').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) openPanel(b.dataset.open); });
  $('clubNow').onclick = () => {
    if (S.state !== 'address') return;
    const set = Players.clubSets[equipment.clubs], ball = Players.balls[equipment.ball];
    const buttons = CLUBS.filter(c => onCourse() ? inBag(c) : c.id !== 'PT').map(c => {
      const name = clubName(c, equipment, true);
      let label = name;
      if (set.short && c.type === 'iron') label = set.short + ' ' + (c.id === 'PW' ? 'PW' : c.name);
      if (set.short && c.id === 'PT') label = set.stamp + ' putter';
      if (set.preset === 'david') {
        if (c.id === 'D') label = set.driver + ' driver';
        if (c.id === 'PW') label = set.iron + ' PW';
        if (c.id === '56') label = set.name + ' 56°';
        if (c.id === 'PT') label = set.putter;
      }
      const distance = c.id === 'PT' ? 'For the green' : U.yd(carry[c.id]) + ' carry';
      return `<button data-club="${c.id}" class="${c === S.club ? 'on' : ''}" aria-label="${name}, ${distance}"><b>${label}</b><span>${distance}</span></button>`;
    });
    open(`<h2>Choose a club</h2><p>${set.label || set.name} · ${ball.brand} ${ball.name}</p><div id="clubs">${buttons.join('')}</div>`);
  };

  /* ---------------------------------------------------------------- panels */
  const dlg = $('panel'), body = $('panelBody'); let locked = false;
  let hideGear;
  function open(html, lock = false) { hideGear?.(); hideGear = null; body.innerHTML = html; dialogOpen = true; locked = lock; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
  const close = () => { if (dlg.open) dlg.close(); }; dlg.addEventListener('close', () => { hideGear?.(); hideGear = null; dialogOpen = false; if (S.state !== 'title') canvas.focus({ preventScroll: true }); }); const outfitOpen = () => body.querySelector('[data-act=outfitBack]');
  dlg.addEventListener('cancel', e => {
    if (locked || outfitOpen()) e.preventDefault();
    if (!locked && outfitOpen()) setup();
  });
  dlg.addEventListener('click', e => { if (e.target === dlg && !locked) outfitOpen() ? setup() : close(); });
  const sel = (id, label, note, opts, v) => `<label for="${id}">${label}${note ? `<small>${note}</small>` : ''}</label><select id="${id}">${opts.map(([a, b]) => `<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${b}</option>`).join('')}</select>`, done = '<footer><button class="go" data-act="close">Done</button></footer>';
  const leafRow = (id, label, v) => `<label for="${id}" class="fall" ${save.season === 'fall' ? '' : 'hidden'}>${label} <output id="${id}_value" for="${id}">${Math.round(v * 100)}%</output></label><input id="${id}" class="fall" type="range" min="0" max="1" step=".01" value="${v}" ${save.season === 'fall' ? '' : 'hidden'}>`; // two sliders that only fall has
  const conditionRows = () => `${sel('s_time', 'Time of day', '', [['morning', 'Morning dew'], ['afternoon', 'Afternoon'], ['golden', 'Golden hour'], ['sunset', 'Sunset']], save.time)}${sel('s_weather', 'Weather', '', [['sunny', 'Sunny'], ['partly', 'Partly cloudy'], ['cloudy', 'Cloudy'], ['rain', 'Rain']], save.weather)}${sel('s_season', 'Season', '', Season.KEYS.map(k => [k, Season.NAMES[k]]), save.season)}${leafRow('s_leaves', 'Leaves on trees', save.leaves)}${leafRow('s_litter', 'Leaves on the ground', save.litter)}${sel('s_wet', 'Ground', 'Firm runs further, wet stops sooner', [[-1, 'Firm'], [0, 'Normal'], [1, 'Soft'], [2, 'Soaked']], wetness())}${sel('s_wind', 'Wind', '', [['calm', 'Calm'], ['light', 'Light'], ['breezy', 'Breezy'], ['strong', 'Strong']], save.wind)}${sel('s_windDir', 'Wind direction', '', [['change', 'Changing'], ['into', 'Into you'], ['help', 'Helping'], ['left', 'From the left'], ['right', 'From the right']], save.windDir)}`;
  // Keep unsent text separate from profiles and scores on this shared device.
  const draftKey = 'golf.feedback.v1', topics = {
    course: ['Request a course', 'Which course should we add?', 'Course name, city and state or country'],
    feature: ['Suggest a feature', 'What would you like to do?', 'Describe your idea and how it would help.'],
    bug: ['Report a bug', 'What went wrong?', 'What did you do, what happened and what did you expect?']
  };
  let draft = {}, pending = false, feedbackNotice = '';
  try { draft = JSON.parse(localStorage.getItem(draftKey)) || {}; } catch { /* keep a session draft */ }
  if (!Object.hasOwn(topics, draft.kind) || typeof draft.message !== 'string') draft = { kind: 'course', message: '' };
  function saveDraft() {
    try {
      if (draft.message) localStorage.setItem(draftKey, JSON.stringify(draft));
      else localStorage.removeItem(draftKey);
    } catch { /* storage disabled or full */ }
  }
  function feedback() {
    open(`<h2>Feedback</h2>
      <form id="feedbackForm" method="dialog">
        <label for="feedbackKind">I’d like to</label>
        <select id="feedbackKind">${Object.entries(topics).map(([k, t]) => `<option value="${k}">${t[0]}</option>`).join('')}</select>
        <label for="feedbackText"><span id="feedbackPrompt"></span><small id="feedbackLength"></small></label>
        <textarea id="feedbackText" rows="5" maxlength="1500" required aria-describedby="feedbackPrivacy"></textarea>
        <p id="feedbackPrivacy" class="fine"></p>
        <p id="feedbackStatus" role="status"></p>
        <footer><button type="submit" class="go">Send privately</button><button type="button" id="feedbackClear">Clear draft</button><button type="button" data-act="close">Close</button></footer>
      </form>`);
    const form = $('feedbackForm'), kind = $('feedbackKind'), note = $('feedbackText');
    const context = onCourse() && S.state !== 'title' && round && S.hole ? { course: round.id, hole: S.hole.n } : {};
    kind.value = draft.kind;
    note.value = draft.message;
    function update() {
      const [, label, hint] = topics[kind.value];
      $('feedbackPrompt').textContent = label;
      $('feedbackLength').textContent = note.value.length + '/1500';
      note.placeholder = hint;
      $('feedbackPrivacy').textContent = 'Only the game owner and authorized AI tools can read sent messages.' +
        (kind.value === 'bug' && context.course ? ` Includes ${info.short || info.name}, hole ${context.hole}.` : '') +
        ' Unsent drafts stay on this device. Leave out personal details.';
      $('feedbackStatus').textContent = pending ? 'Sending…' : feedbackNotice;
      note.disabled = kind.disabled = pending;
      $('feedbackClear').disabled = pending || !note.value;
      form.querySelector('[type=submit]').disabled = pending || !note.value.trim();
    }
    form.oninput = () => {
      draft = { kind: kind.value, message: note.value };
      feedbackNotice = '';
      saveDraft();
      update();
    };
    $('feedbackClear').onclick = () => { note.value = ''; form.oninput(); note.focus(); };
    form.onsubmit = async e => {
      e.preventDefault();
      if (pending || !note.value.trim()) return;
      pending = true;
      update();
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15000);
      try {
        // A retry after a lost acknowledgement reuses the same submission ID.
        draft.id ||= crypto.randomUUID();
        saveDraft();
        const payload = { id: draft.id, kind: draft.kind, message: draft.message.trim(), ...(draft.kind === 'bug' ? context : {}) };
        const response = await fetch('https://driving-range-requests.cinemarked.chatgpt.site/feedback', {
          method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal
        });
        if (response.status !== 204) throw Error('Delivery unconfirmed');
        draft = { kind: draft.kind, message: '' };
        saveDraft();
        feedbackNotice = 'Thank you! Your feedback was sent privately.';
      } catch {
        feedbackNotice = 'Delivery couldn’t be confirmed. Your draft is here. Check your connection and try again.';
      } finally {
        clearTimeout(timer);
        pending = false;
        // The player may have closed or reopened the menu during delivery.
        if (dlg.open && $('feedbackForm')) feedback();
      }
    };
    update();
  }
  function practice() {
    const people = roster.list.map((p, i) => `<option value="${i}" ${p === homePlayer ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
    const modes = Object.entries(MODES).map(([k, m]) =>
      `<button data-mode="${k}"><b>${k === 'practice' ? 'Driving range' : m.name}</b>${m.best ? '<em></em>' : ''}<span>${m.text}</span></button>`).join('');
    const pin = save.bests.ctp;
    const unclaimed = pin != null && !roster.list.some(p => p.stats.challengeBests?.ctp === pin);
    open(`<h2>Practice</h2><label class="practiceWho">Player <select id="practicePlayer">${people}</select></label>
      <nav id="modes" aria-label="Practice modes">${modes}</nav>
      ${unclaimed ? `<details id="oldPin"><summary>Who finished ${U.close(pin)} from the pin?</summary>
        <p>Only the distance was saved. Select the golfer above to give them credit.</p>
        <button id="creditPin"></button></details>` : ''}
      <p id="practiceStatus" role="status" hidden></p><footer><button data-act="close">Back</button></footer>`);
    const selected = () => roster.list[+$('practicePlayer').value];
    function showBests() {
      const p = selected();
      for (const button of $('modes').children) {
        const key = button.dataset.mode, mode = MODES[key];
        if (!mode.best) continue;
        const best = p.stats.challengeBests?.[key], record = save.bests[key];
        button.querySelector('em').textContent = mode.best(best);
        button.querySelector('span').textContent = mode.text +
          (record != null && record !== best ? ` Device best · ${mode.best(record)}` : '');
      }
      if ($('creditPin')) $('creditPin').textContent = `Credit to ${p.name}`;
    }
    showBests();
    $('practicePlayer').onchange = () => { showBests(); selectHome(selected()); };
    if (unclaimed) $('creditPin').onclick = () => {
      const p = selected(), previous = p.stats.challengeBests;
      p.stats.challengeBests = { ...previous, ctp: pin };
      if (!roster.persist()) {
        p.stats.challengeBests = previous;
        $('practiceStatus').hidden = false;
        $('practiceStatus').textContent = 'Couldn’t save this record in this browser. Try again.';
        return;
      }
      $('practiceStatus').hidden = true;
      $('oldPin').remove();
      showBests();
    };
    $('modes').onclick = async e => {
      const button = e.target.closest('[data-mode]');
      if (!button || button.disabled) return;
      const p = selected(), mode = button.dataset.mode;
      const status = $('practiceStatus'), controls = body.querySelectorAll('select, [data-mode], #creditPin');
      const current = () => dlg.open && button.isConnected && S.state === 'title';
      if (p !== roster.matt || p.appearance.face !== 'matt' || roster.clothing(p)) {
        controls.forEach(c => c.disabled = true);
        status.hidden = false;
        status.textContent = 'Getting your clubs ready…';
        try {
          await Promise.all([loadOutfits([roster.clothing(p)]), Golf.avatars.prepare(matt, p.appearance),
            Boot.load('js/data/guest-lines.js').catch(() => { })]);
          if (!current()) return;
        } catch {
          status.textContent = 'Couldn’t load this golfer. Try again.';
          controls.forEach(c => c.disabled = false);
          return;
        }
      }
      ask(() => {
        close();
        selection++;
        equip(p);
        dress(p);
        ballM.material.color.set(Players.colors[p.color][1]);
        syncCommentator();
        begin(mode);
      }, p.name);
    };
  }
  const percentRow = (id, label, note, value, min, max) => `
    <label class="percentLabel" for="${id}">${label} <output id="${id}_value" for="${id}">${value}%</output><small>${note}</small></label>
    <input id="${id}" type="range" min="${min}" max="${max}" step="5" value="${value}" aria-valuetext="${value}%">`;
  const controlRows = prefs => `
    ${percentRow('s_meterSpeed', 'Swing meter speed', 'The bar moves at the same speed both ways. At 50%, you have twice as long to set power and time the strike.', prefs.meterSpeed, 25, 100)}
    ${sel('s_reach', 'Swing distance', 'Sets how far every club goes', [[.9, 'Shorter'], [1, 'Standard'], [1.1, 'Longer']], prefs.reach)}
    ${percentRow('s_mouseSensitivity', 'Mouse swing sensitivity', 'Finish left to draw or hook, right to fade or slice. 0% turns off mouse curve. 100% is standard.', prefs.mouseSensitivity, 0, 200)}
    ${sel('s_assist', 'Forgiveness', 'Forgiving lines up putts and slows the meter. Unforgiving hides the target tick.', ASSIST.map(a => [a[0], a[1]]), prefs.assist)}
    ${sel('s_units', 'Distances', '', [['yd', 'Yards'], ['m', 'Metres']], prefs.units)}
    ${sel('s_follow', 'Ball camera', 'Applies after impact', [[true, 'Ball Follow'], [false, 'Stay with golfer']], prefs.follow)}`;
  function playerControls(p) {
    const prefs = p === roster.matt ? save : p.controls;
    open(`<h2 class="groupNote">Player settings · ${esc(p.name)}</h2><div class="set" data-personal>${controlRows(prefs)}</div>
      <p id="controlError" role="alert" hidden>Couldn’t save on this device.</p>
      <footer><button class="go" data-act="profileBack">Done</button></footer>`);
  }
  const panels = {
    practice, feedback, online: network.online, activity: network.activity,
    settings() { open(`<h2>Settings</h2><button class="netSetting" data-open="activity">Activity sharing <b>${network.sharing() ? 'On' : 'Off'} ›</b></button><div class="set">${conditionRows()}<hr><b class="settingsOwner">Playing as ${esc(golfer.name)}</b>${controlRows(save)}${sel('s_quality', 'Graphics', 'Ultra adds detail and adapts to frame rate. Changing this reloads the game.', [['auto', 'Automatic'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], save.quality)}${Q.post ? sel('s_motionBlur', 'Motion blur', 'Ball Follow, flyovers and replays. Automatic respects reduced motion.', [['auto', 'Automatic'], ['off', 'Off'], ['light', 'Light'], ['normal', 'Standard']], save.motionBlur) : ''}${sel('s_greenSpeed', 'Green speed', 'Base speed in feet. Rain and soft ground slow putts.', [[0, 'Course default'], [8, 'Slow · 8'], [10, 'Medium · 10'], [11, 'Fast · 11'], [12, 'Tournament · 12']], save.greenSpeed)}${sel('s_broadcast', 'TV cameras', 'Allow Ball Follow to cut to a close-up near the cup', [[false, 'Off'], [true, 'On']], save.broadcast)}${sel('s_gallery', 'Tournament crowds', 'Spectators and reactions near the green', [[true, 'On'], [false, 'Off']], save.gallery)}${sel('s_talk', 'Commentary', 'Two voices and their captions', [[true, 'On'], [false, 'Off']], save.talk)}<label for="s_volume">Sound</label><input id="s_volume" type="range" min="0" max="1" step=".05" value="${save.volume}"></div><footer><button class="go" data-act="close">Done</button>${reloadAction()}</footer>`); },
    help() { const touch = coarse, B = 'Unofficial. Not affiliated with Pebble Beach Company.', credits = [window.Course?.credit, ...(window.Course?.list || []).map(c => c.credit), ...(window.Course?.list || []).map(c => c.note)].filter((x, i, a) => x && a.indexOf(x) === i).join(' '); open(`<h2>How to play</h2><p><b>Play together.</b> Set up golfers in Players, including outfits, clubs and mouse sensitivity. Choose Play a course and enter two to four names to share a round. Switch after each shot or hole, or choose Traditional to let the farthest player go next after tee shots. In a four-player scramble, the first pair plays the second pair. Both partners hit, then choose a ball. A holed shot ends the hole for that team. Select the player badge to see the cards.</p><p><b>Swing with ${touch ? 'your finger' : 'the mouse'}.</b> Press on the view and pull down to take the club back. Matt follows your hand. Flick back up through where you started to hit it. Pull further for more power and flick briskly. ${touch ? 'Keep your finger moving straight up for a straight shot.' : 'Finish straight up for a straight shot. Angle the finish left for a draw or right for a fade. A sharper angle gives a hook or slice. Adjust Mouse swing sensitivity in Settings. Putts follow the line of the whole stroke.'}</p><p><b>Aim</b> by ${touch ? 'sliding your finger' : 'dragging the mouse'} left or right on the view, or with the aim buttons.${small ? ' Those, draw and fade, the height of the shot and the camera are under Shot.' : ''}</p><p><b>Or use the meter.</b> ${touch ? 'Tap Swing' : 'Press Space'} to start, again to set power, and a third time as the red marker reaches HIT. Aim for the center of the white strip. Early goes left, late goes right. Lower <b>Swing meter speed</b> in Settings for more time on both presses. Past the 100% line you gain a little distance and lose control.</p><p><b>After each shot</b> the strip at the bottom shows your timing or tempo, line and power.</p><p><b>On the course.</b> You can change the suggested club and aim. On Unforgiving, the default, judge the wind and power yourself. Realistic and Forgiving account for wind and show a yellow power tick when the target is in reach. Close to the green, choose a full swing, a pitch or a chip.</p>
      <p><b>Plays like with slope.</b> The yellow distance is from your ball to the pin. The number beside it estimates how far the shot plays on level ground. When shown, the yellow power tick accounts for slope.</p>
      <p><b>Lie of Golf Ball.</b> Select the bottom-right panel to see how the lie affects speed and spin. In the rough, turning your aim changes whether you play into the grain or with it. In a bunker, check the sand and whether the ball is plugged.</p>
      <p><b>Putting.</b> The meter is marked in ${save.units === 'm' ? 'metres' : 'feet'} and shows a slope-adjusted tick on Realistic and Forgiving. Beads run down the slopes, so aim to the high side and let the ball fall towards the hole. ${touch ? 'Caddie’s line' : 'Caddie’s line, or the L key,'} sets a suggested line. On Forgiving, the caddie lines up every putt for you.</p><p><b>Rangefinder.</b> ${touch ? (small ? 'Open Shot and tap Rangefinder.' : 'Tap Rangefinder.') + ' Tap a target' : 'Press R, then click a target'} to measure from the ball. Drag to pan and ${touch ? 'use + or −' : 'scroll'} to zoom. Measure again or ${touch ? 'tap Back to shot' : 'press R or Esc to return'}.</p><p><b>Flyover.</b> ${touch ? 'Tap Flyover' : 'Press F or click Flyover'} before a swing to fly from your ball to the flag. On the green, the camera follows the putt to the cup. Tap the view${touch ? '' : ' or press F again'} to return early. Your shot stays set.</p><p><b>Any hole, any time.</b> ${touch ? 'Tap' : 'Click'} the hole number at the top to jump to another one. Your scores so far are kept.</p>${touch ? '<p><b>Full screen.</b> On an iPhone, tap Share, then Add to Home Screen. Opened from there, the game has no browser bars.</p>' : ''}<p><b>Penalties.</b> In the ocean costs one stroke, then you drop near where it went out. Out of bounds costs one stroke and you play again from the same spot. ${MAX} strokes is the most you can take on a hole.</p><p><b>Earn fireworks.</b> On the range, fly a club its full distance on a straight line: 150 yards with a 6 iron, 170 with a 5 iron, 230 with the driver. Stopping within six feet of the flag or holing out does it too. On the course, birdies earn fireworks. Make an eagle and watch a bald eagle fly over the course as fireworks light up the American flag.</p>${touch ? '' : '<dl class="keys"><dt>↑ ↓</dt><dd>Change club</dd><dt>← →</dt><dd>Aim (or drag the mouse sideways)</dd><dt>R</dt><dd>Rangefinder</dd><dt>F</dt><dd>Fly over the hole or return to your shot</dd><dt>Q E</dt><dd>Draw or fade</dd><dt>L</dt><dd>Caddie’s line on the green</dd><dt>C</dt><dd>Camera before the shot (right-drag to look around)</dd><dt>B</dt><dd>Ball Follow or stay with the golfer</dd><dt>P</dt><dd>Replay last shot</dd><dt>Esc</dt><dd>Menu or exit replay</dd></dl>'}<p class="fine">${esc(credits)}${credits.includes(B) ? '' : ' ' + B} Not affiliated with NC State University or Titleist. Florida State University, the Carolina Panthers, Callaway, TaylorMade, Odyssey, Mizuno, Wilson, PING and Cobra are also unaffiliated.<br>Swing motion from CMU. Adapted golf recordings by CGEffex and klankbeeld (CC BY 4.0), Bluesy1905 (CC BY 3.0), Scottrex05, inbeeld and lmbubec (CC0). <a href="https://github.com/elasdik/driving-range#motion-and-sound-credits" target="_blank" rel="noopener noreferrer">Sources and licenses</a></p>${done}`); },
    bag() { gearPanel(golfer); },
    holes() { const back = dialogOpen && locked, cut = !round.players && S.stroke && !S.over && round.scores[S.hole.n - 1] == null; open(`<h2>Choose a hole</h2><p>${esc(info.short || info.name)}. Play them in any order.${round.players ? ' Everyone moves together. Unfinished holes keep each player’s ball.' : ''}${cut ? ` Leaving hole ${S.hole.n} now drops ${S.stroke === 1 ? 'the stroke' : `the ${S.stroke} strokes`} you’ve played on it.` : ''}</p><div id="holes">${info.holes.map((h, i) => `<button data-hole="${h.n}" class="${h.n === S.hole.n ? 'on' : ''}"${h.n === S.hole.n ? ' aria-current="true"' : ''}><b>${h.n}${h.name ? ' · ' + esc(h.name) : ''}</b>${round.players ? groupHoleMark(h.n) : round.scores[i] == null ? '' : `<em>${round.scores[i]}</em>`}<span>Par ${h.par}, ${U.n(h.yards[round.tee])} ${U.u()}</span></button>`).join('')}</div>${back ? '<footer><button data-act="card">Back</button></footer>' : done}`, back); },
    card() {
      if (round.players) return open(`<h2>Scorecards</h2><p>${orderText(round.order)} · ${esc(active().name)}’s turn. Totals count finished holes.</p>${playerCards()}${done}`);
      open(`<h2>Scorecard</h2><p>You’re ${standing()}.</p>${Scorecard.html({ course: info, scores: round.scores, putts: round.putts, tee: round.tee, units: save.units, hole: S.hole.n })}${done}`); } };
  const book = Scores.ui({ body, open, kit: courseKit, done, units: () => save.units }); panels.scores = book.show; // recorded rounds
  /** the wardrobe: compile gets new clothes onto the graphics card before he puts them on */
  async function editAppearance(p, button) {
    selection++;
    button.disabled = true;
    const outfit = { ...roster.clothing(p), hat: { k: 'none' } };
    try {
      if (!window.Wardrobe) await Boot.load('js/wardrobe.js');
      await Promise.all([Wardrobe.fetch(outfit), Golf.avatars.prepare(matt, p.appearance)]);
      if (!dlg.open || !button.isConnected) return;
      await dress(p, outfit);
      if (!dlg.open || !button.isConnected) { dress(homePlayer); return; }
      const hide = Wardrobe.appearance({ open, matt, name: p.name, current: p.appearance, saveLook: look => {
        p.appearance = Players.appearance(look);
        profilePage(p);
        $('profileError').hidden = roster.persist();
      } });
      hideGear = () => { hide(); dress(homePlayer); };
    } catch (e) {
      console.warn(e);
      button.disabled = false;
      button.textContent = 'Appearance unavailable · Retry';
    }
  }
  async function wardrobe(profile = homePlayer, fromProfile = false, slot = null) {
    try { if (!window.Wardrobe) await Boot.load('js/wardrobe.js'); } catch { return open(`<h2>Wardrobe</h2><p>His clothes didn’t load. Check your connection and try again.</p>${done}`); }
    if (fromProfile) {
      selection++;
      const page = body.firstElementChild;
      await Promise.all([Wardrobe.fetch(roster.clothing(profile)), Golf.avatars.prepare(matt, profile.appearance)]);
      if (!dlg.open || !page?.isConnected || S.state !== 'title') return;
      await dress(profile);
      if (!dlg.open || !page.isConnected) { dress(homePlayer); return; }
    }
    if (S.state !== 'title') return;
    const main = profile === roster.matt;
    const owner = slot == null ? profile : roster.find(group.names[slot]);
    const gear = slot == null ? profile.equipment : Players.equipment(owner?.equipment);
    if (slot != null && group.covers[slot]) gear.covers = group.covers[slot];
    const name = owner?.name || group.names[slot]?.trim() || 'Player ' + (slot + 1);
    function setCover(id) {
      const previous = gear.covers;
      gear.covers = id;
      if (slot != null) group.covers[slot] = id;
      else if (!roster.persist()) { gear.covers = previous; return false; }
      Bag.equip(gear, owner || { name });
      return true;
    }
    const hide = Wardrobe.show({ open, matt, gear, setCover, save: main ? save : profile, store: slot != null ? () => { group.looks[slot] = profile.outfit; } : main ? store : roster.persist, prep: list => { const old = R.getRenderTarget(); R.setRenderTarget(rt); const jobs = list.map(m => R.compileAsync(m, cam, W.scene)); R.setRenderTarget(old); return settle(Promise.all(jobs)); } });
    if (slot != null) {

      body.querySelector('.wear h2').textContent = name;
      body.querySelector('.wear .glass').setAttribute('aria-label', 'Outfit for ' + name + '. Drag or use the arrow keys to turn.');
      const back = body.querySelector('.wear [data-act=close]');
      back.dataset.act = 'outfitBack';
      back.textContent = 'Done · P' + (slot + 1);
    } else if (fromProfile) body.querySelector('.wear [data-act=close]').dataset.act = 'profileBack';
    Bag.equip(gear, owner || { name });
    hideGear = () => { hide(); Bag.equip(homePlayer.equipment, homePlayer); dress(homePlayer); };
  }
  let editing, renderPortrait;
  const portraits = new WeakMap();
  function showPortraits() {
    const list = $('profiles');
    const visible = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        visible.unobserve(entry.target);
        draw(entry.target);
      }
    }, { root: dlg, rootMargin: '80px' });
    async function draw(button) {
      const p = roster.list[button.dataset.profile], look = p.appearance;
      const outfit = roster.clothing(p), key = JSON.stringify([look, Players.top(outfit), outfit?.hat]);
      let image = portraits.get(p);
      if (image?.key !== key) {
        try {
          await Promise.all([Golf.avatars.prepare(matt, look),
            outfit?.hat?.k && outfit.hat.k !== 'none' && !window.Wardrobe && Boot.load('js/wardrobe.js')]);
          if (!dlg.open || !button.isConnected) return;
          renderPortrait ??= Golf.avatars.portraitStudio(matt, R);
          image = { key, pixels: renderPortrait(look, outfit) };
          portraits.set(p, image);
        } catch (e) { console.warn('Player portrait unavailable', e); return; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = image.pixels.width; canvas.height = image.pixels.height;
      canvas.getContext('2d').putImageData(image.pixels, 0, 0);
      button.querySelector('.portrait').replaceChildren(canvas);
    }
    for (const button of list.children) visible.observe(button);
    hideGear = () => visible.disconnect();
  }
  function players() {
    const cards = Scores.book(() => localStorage).read().cards;
    for (const c of cards) if (!c.team) roster.add(c.who);
    open(`<h2 tabindex="-1" autofocus>Players</h2><p>Select a golfer for the main menu, practice and solo play. You can also edit their wardrobe, equipment and settings. Profiles stay in this browser.</p>
      <form id="addPlayer"><input type="text" id="newPlayer" maxlength="24" placeholder="Player name" aria-label="New player name" required autocomplete="off"><button class="go">Add player</button></form>
      <div id="profiles">${roster.list.map((p, i) => `<button data-profile="${i}" aria-current="${p === homePlayer}">
        <span class="portrait" aria-hidden="true">${esc(Array.from(p.name)[0].toUpperCase())}</span>
        <b>${esc(p.name)}</b><i class="ballChip" title="${Players.colors[p.color][0]} ball" style="background:${Players.colors[p.color][1]}"></i>
        <strong aria-hidden="true">›</strong></button>`).join('')}</div>${done}`);
    showPortraits();
  }
  panels.players = players;
  function gearPanel(p, fromProfile = false) {
    const pick = { ...p.equipment };
    const options = (list, label) => Object.entries(list).map(([id, v]) => [id, label(v)]);
    const sets = options(Players.clubSets, v => v.label || v.name + ' ' + v.iron)
      .filter(([id]) => !Players.clubSets[id].preset || Players.clubSets[id].preset === p.preset);
    const balls = options(Players.balls, v => v.brand + ' ' + v.name);
    const swatches = Object.entries(Players.bagStyles).map(([id, [label, color, trim, line]]) => {
      const icon = id === 'titleistBlack' ? '<canvas aria-hidden="true" width="180" height="60"></canvas>' :
        Bag.teamBag(id) ? `<canvas aria-hidden="true" data-badge="${id}" width="96" height="96"></canvas>` : '';
      return `<label><input type="radio" name="bagStyle" value="${id}" ${id === pick.bag ? 'checked' : ''}>
        <span style="--bag:${color};--trim:${trim};--line:${line}">${icon}</span>${label}</label>`;
    }).join('');
    const bag = Golf.clubsFor(p), practice = p === roster.matt ? save.bag : p.practice;
    const rows = bag.filter(c => practice?.[c.id]?.n);
    const averages = fromProfile ? '' : rows.length ? `<details class="bagStats"><summary>Practice averages</summary>
      <table><tr><th>Club</th><th>Balls</th><th>Avg carry</th><th>Best</th><th>Avg miss</th></tr>${rows.map(c => {
        const b = practice[c.id];
        return `<tr><td>${c.name}</td><td>${b.n}</td><td>${U.n(b.carry / b.n)}</td><td>${U.n(b.best)}</td><td>${U.n(b.off / b.n)}</td></tr>`;
      }).join('')}</table></details>` : '<p class="fine">Hit some balls in practice to build up your averages.</p>';
    open(`<h2 class="groupNote">My bag · ${esc(p.name)}</h2>
      <div class="equipment">${Bag.display}
        <div class="gearSelect">
          ${sel('setClubs', 'Club set', '', sets, pick.clubs)}
          ${sel('setBall', 'Ball', '', balls, pick.ball)}
          ${sel('setCovers', 'Headcovers', '', Object.entries(Players.headcovers), pick.covers)}
        </div>
        <fieldset class="bagStyles"><legend>Bag style</legend>${swatches}</fieldset>
        <p id="gearFeel" class="fine" aria-live="polite"></p>
      </div>
      <details class="bagStats"><summary>Clubs and standard carry</summary>
        <table><thead><tr><th>Club</th><th>Carry</th></tr></thead><tbody id="gearCarry"></tbody></table>
        <p class="fine">Standard swing in calm air. Change your course clubs under Players.</p>
      </details>${averages}
      <p id="equipmentError" role="alert" hidden>Couldn’t save on this device. Try again or cancel.</p>
      <footer><button class="go" id="saveGear">Save</button><button data-act="${fromProfile ? 'profileBack' : 'close'}">Cancel</button></footer>`);
    const logo = body.querySelector('.bagStyles canvas').getContext('2d');
    logo.fillStyle = '#fff';
    Golf.titleistMark(logo, 90, 30, 174, 56);
    for (const icon of body.querySelectorAll('.bagStyles [data-badge]'))
      Bag.teamBadge(icon.getContext('2d'), icon.dataset.badge, 48, 48, 94);
    Bag.equip(pick, p);
    const preview = Bag.inspect($('gearView'), R, W.scene.environment, W.ballMat);
    function describe() {
      const set = Players.clubSets[pick.clubs], ball = Players.balls[pick.ball];
      $('gearCarry').innerHTML = Golf.clubsFor(p, pick).map(c =>
        `<tr><td>${clubName(c, pick, true)}${p.omit.includes(c.id) ? ' (out of bag)' : ''}</td><td>${c.id === 'PT' ? '—' : U.yd(Phys.carryFor(c.id, p))}</td></tr>`
      ).join('');
      $('gearFeel').textContent = set.name + ' · ' + set.feel + '. ' + ball.name + ' · ' + ball.feel + '.';
    }
    describe();
    body.querySelector('.equipment').onchange = e => {
      const key = { setClubs: 'clubs', setBall: 'ball', setCovers: 'covers', bagStyle: 'bag' }[e.target.id || e.target.name];
      if (!key) return;
      pick[key] = e.target.value;
      Bag.equip(pick, p);
      preview.show({ bag: 0, covers: 1, clubs: 2, ball: 4 }[key]);
      describe();
    };
    hideGear = () => {
      preview.dispose();
      equip(golfer);
    };
    $('saveGear').onclick = () => {
      const prev = p.equipment;
      p.equipment = Players.equipment(pick);
      if (!roster.persist()) {
        p.equipment = prev;
        $('equipmentError').hidden = false;
        return;
      }
      if (fromProfile) return profilePage(p);
      equip(p);
      if (S.state === 'address') { S.club = clubOf(S.club.id); place(); hud(); }
      close();
    };
  }
  function profilePage(p) {
    editing = p;
    if (p !== homePlayer) selectHome(p);
    const s = p.stats, cards = Scores.book(() => localStorage).read().cards.filter(c => !c.team && Scores.key(p.name) === Scores.key(c.who));
    const records = Scores.bests(cards).map(c => `<tr><td>${esc(c.name)}</td><td>${c.holes.length}</td><td>${Scores.score(c)}</td></tr>`).join('');
    const challenges = Object.entries(MODES).filter(([key, mode]) => mode.best && s.challengeBests?.[key] != null)
      .map(([key, mode]) => `<tr><td>${mode.name}</td><td>${esc(mode.best(s.challengeBests[key]))}</td></tr>`).join('');
    const checks = Golf.clubsFor(p).map(c => {
      const row = s.clubs[c.id], stock = c.id === 'PT' ? '' : U.yd(Phys.carryFor(c.id, p));
      const distances = row?.n ? stock + ' stock · ' + U.yd(row.carry / row.n) + ' avg' : stock;
      return `<label><input type="checkbox" data-include="${c.id}" ${p.omit.includes(c.id) ? '' : 'checked'} ${Players.required(c.id, p) ? 'disabled' : ''}><span>${esc(clubName(c, p.equipment, true))}</span>${distances ? `<small>${distances}</small>` : ''}</label>`;
    }).join('');
    open(`<h2 class="groupNote">${esc(p.name)}</h2>
      <div class="playerStats"><div><b>${s.shots}</b>Course shots</div><div><b>${s.putts}</b>Putts</div><div><b>${s.longest ? U.yd(s.longest) : '–'}</b>Longest drive</div></div>
      <fieldset id="ballColors"><legend>Ball color</legend>${Players.colors.map(([name, color], i) => `<label title="${name}" style="--paint:${color}"><input type="radio" name="paint" value="${i}" aria-label="${name}" ${i === p.color ? 'checked' : ''}></label>`).join('')}</fieldset>
      <button data-act="profileLook" class="playerLook"><b>Appearance</b><span>Body, face &amp; hair</span><strong>›</strong></button>
      <button data-act="profileDress" class="playerLook"><b>Wardrobe</b><span>Clothing, shoes &amp; headcovers</span><strong>›</strong></button>
      <button data-act="profileControls" class="playerLook"><b>Player settings</b><span>Meter speed, mouse sensitivity &amp; assists</span><strong>›</strong></button>
      <button data-act="profileGear" class="playerLook"><b>My bag</b><span>${Players.clubSets[p.equipment.clubs].name} · ${Players.bagStyles[p.equipment.bag][0]} · ${Players.balls[p.equipment.ball].name}</span><strong>›</strong></button>
      <details class="personalBag"><summary>Clubs and average carry</summary><p class="fine">Choose the clubs available on the course. The ${Players.recovery(p)}° wedge and putter stay in the bag.</p><div>${checks}</div></details>
      <div><b>Personal bests</b>
        ${challenges ? `<table><tr><th>Practice challenge</th><th>Best</th></tr>${challenges}</table>` : ''}
        ${records ? `<table><tr><th>Course</th><th>Holes</th><th>Score</th></tr>${records}</table>` : '<p class="fine">Record an individual scorecard to see your best rounds here.</p>'}</div>
      <p id="profileError" role="alert" hidden>Couldn’t save changes to this browser.</p>
      <footer><button class="go" data-act="close">Done</button><button data-open="players">All players</button></footer>`);
  }
  body.addEventListener('submit', e => {
    if (e.target.id !== 'addPlayer') return;
    e.preventDefault();
    const p = roster.add($('newPlayer').value);
    if (!p) return $('newPlayer').focus();
    profilePage(p); $('profileError').hidden = roster.persist();
  });
  const openPanel = k => k === 'wear' ? wardrobe() : k === 'help' ? courseKit().catch(() => { }).then(() => panels.help()) : panels[k](); // the credits come with the course files
  // Ask once on this device. The first golfer can differ from the home golfer.
  function ask(next, name = golfer.name) {
    if (save.asked) return next();
    const player = roster.add(name, { color: 0 });
    if (player !== golfer) equip(player);
    ask.next = next;
    const options = ASSIST.map(([k, n, t]) => {
      const primary = k === DEF.assist;
      return `<button data-assist="${k}" class="${primary ? 'go' : ''}"><b>${n}</b>${primary ? '<em>Default</em>' : ''}<span>${t}</span></button>`;
    }).join('');
    open(`<h2>How do you want to play?</h2><div id="assist">${options}</div><p class="fine">You can change this any time in Settings, under Forgiveness.</p>`, true);
    $('assist').querySelector('.go').focus();
  }
  const busy = () => !!playback || dialogOpen || meter || ['load', 'fly', 'scope', 'back', 'down', 'title'].includes(S.state); // no dialogs now
  $('turnBadge').onclick = () => { if (!busy()) panels.card(); };
  $('ballMap').onclick = () => {
    if (busy() || S.state !== 'address' || !onCourse() || !round.players) return;
    const spots = positions();
    const rows = round.players.map((p, i) => {
      const spot = spots.find(s => s.index === i), d = spot && flat(spot, S.pin);
      const lie = spot ? LIES[spot.lie] || spot.lie : 'Finished';
      const left = spot ? (d < 25 ? U.green(d) : U.yd(d / YD)) : '';
      return `<div><b style="background:${ink(i)}">P${i + 1}</b><span>${esc(p.name)}${i === seat ? ' · Up now' : ''}<small>${esc(lie)}${left ? ' · ' + left + ' left' : ''}</small></span></div>`;
    });
    open(`<h2 class="mapHeading">Hole ${S.hole.n} · Ball positions</h2>
      <div class="ballOverview"><canvas id="overviewMap" width="600" height="1120"></canvas><div>${rows.join('')}</div></div>
      <footer><button class="go" data-act="close">Back to play</button></footer>`);
    const green = spots.every(s => s.lie === 'green');
    HoleMap.draw($('overviewMap'), site, { pin: S.pin, players: spots, seat, zoom: green ? 'green' : undefined });
  };
  $('score').addEventListener('click', e => { if (e.target.closest('#btnHole') && !busy()) { Sound.click(); match ? panels.card() : panels.holes(); } });
  function groupHoleMark(n) {
    if (Multiplayer.complete(round, n)) return '<em>✓</em>';
    return round.progress[n] ? '<em>•</em>' : '';
  }
  function askRestart(n, picker) {
    const back = picker ? 'data-open="holes"' : 'data-act="close"';
    const lock = picker && locked;
    open(`<h2>Restart hole ${n}?</h2><p>This clears everyone’s shots and scores on this hole.</p>
      <footer><button ${back}>Back</button><button class="go" data-restart="${n}">Restart for everyone</button></footer>`, lock);
  }
  function menu() { if (busy()) return; if (match) return onlineMenu(); const c = onCourse(); open(`<h2>${c ? `Hole ${S.hole.n}` : MODES[S.mode].name}</h2><footer><button class="go" data-act="close">Resume</button>${canReplay() ? '<button data-act="replay">Replay last shot</button>' : ''}${c ? '<button data-open="holes">Choose a hole</button><button data-open="card">Scorecard</button><button data-open="bag">My bag</button><button data-act="rehole">Start this hole again</button>' : '<button data-act="again">Restart</button><button data-open="bag">My bag</button>'}<button data-open="settings">Settings</button><button data-open="help">How to play</button><button data-open="feedback">Feedback</button>${reloadAction()}<button data-act="title">${c ? 'Save and quit' : 'Main menu'}</button></footer>`); }
  body.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; Sound.click(); if (b.dataset.act === 'replay') { dlg.addEventListener('close', startReplay, { once: true }); close(); return; }
    if (b.dataset.assist) {
      saveControl('assist', b.dataset.assist);
      save.asked = true;
      store();
      close();
      const next = ask.next;
      ask.next = null;
      return next();
    }
    if (b.dataset.club) { const c = clubOf(b.dataset.club); close(); pickClub(c); } if (b.dataset.open) openPanel(b.dataset.open);
    if (b.dataset.outfit != null) {
      const i = +b.dataset.outfit;
      return wardrobe({ outfit: groupLooks()[i], appearance: roster.find(group.names[i])?.appearance }, true, i).catch(() => { b.textContent = 'Try again'; });
    }
    if (b.dataset.act === 'outfitBack') return setup();
    if (b.dataset.profile != null) return profilePage(roster.list[+b.dataset.profile]);
    if (b.dataset.act === 'profileBack') return profilePage(editing);
    if (b.dataset.act === 'profileControls') return playerControls(editing);
    if (b.dataset.act === 'profileGear') return gearPanel(editing, true);
    if (b.dataset.act === 'profileLook') return editAppearance(editing, b);
    if (b.dataset.act === 'profileDress') return wardrobe(editing, true).catch(() => { b.textContent = 'Outfit unavailable. Try again'; });
    if (b.dataset.ball != null) {
      if (!Multiplayer.choose(round, S.hole.n, +b.dataset.ball)) return;
      storeRounds(); close(); takeTurn(); return;
    }
    if (b.dataset.recordPlayer != null) return recordPlayer(b);
    if (b.dataset.hole) {
      const n = +b.dataset.hole;
      if (round.players && Multiplayer.complete(round, n)) return askRestart(n, true);
      round.n = n; return loadHole();
    }
    if (b.dataset.restart) { if (round.wear) delete round.wear[+b.dataset.restart]; Multiplayer.restart(round, +b.dataset.restart); storeRounds(); return loadHole(); }
    const a = b.dataset.act;
    if (a === 'close') close(); if (a === 'reload') return reloadGame(b); if (a === 'card') card(); if (a === 'endround') finishRound(); if (a === 'again') { close(); begin(S.mode); }
    if (a === 'title') {
      if (onCourse() && rounds[round.players ? Multiplayer.slot(round.id) : round.id] === round && !unplayed(0)) return card();
      close(); title();
    }
    if (a === 'start') return startSelected();
    if (a === 'backSetup') return setup();
    if (a === 'replaceGroup') return ask(() => startRound(true), group.names[0]);
    if (a === 'newround') {
      save.tees[round.id] = round.tee;
      if (round.players || Course.list.find(c => c.id === round.id).holes.length > 9) save.nine = round.count === 9;
      return startRound(true);
    }
    if (a === 'continue' || a === 'resumeGroup') return ask(() => startRound(false, a === 'resumeGroup'));
    if (a === 'rehole' && round.players) return askRestart(S.hole.n, false);
    if (a === 'rehole' && round.wear) { delete round.wear[S.hole.n]; storeRounds(); }
    if (a === 'rehole' && S.over) { round.n = S.hole.n; round.scores[S.hole.n - 1] = round.putts[S.hole.n - 1] = null; storeRounds(); } if (a === 'retry' || a === 'rehole') loadHole(); if (a === 'nexthole') { if (S.state === 'load') return; loadHole(); }
  });
  body.addEventListener('input', e => {
    if (e.target.name === 'paint' || e.target.dataset.include) {
      const id = e.target.dataset.include;
      if (!id) editing.color = +e.target.value;
      else if (!Players.required(id, editing)) editing.omit = e.target.checked ? editing.omit.filter(k => k !== id) : [...editing.omit, id];
      $('profileError').hidden = roster.persist();
      return;
    }
    if (e.target.matches('#soloPlayer,input[name=players],input[name=order],input[data-player]')) return groupInput(e.target);
    if (e.target.name === 'tee') {
      save.tees[save.course] = e.target.value;
      showLength(Course.list.find(c => c.id === save.course));
      return store();
    }
    if (!e.target.id.startsWith('s_')) return;
    const k = e.target.id.slice(2), v = e.target.value;
    if (!k || !Object.hasOwn(DEF, k)) return;
    const value = typeof DEF[k] === 'number' ? +v : typeof DEF[k] === 'boolean' ? v === 'true' : v;
    const swingSlider = k === 'mouseSensitivity' || k === 'meterSpeed';
    if (swingSlider) {
      $(e.target.id + '_value').value = value + '%';
      e.target.setAttribute('aria-valuetext', value + '%');
    }
    const personal = e.target.closest('[data-personal]');
    if (personal && editing !== roster.matt) {
      editing.controls[k] = value;
      if (editing === golfer) {
        save[k] = value;
        if (k === 'reach') conditions();
      }
      $('controlError').hidden = roster.persist();
      if (k === 'assist') { save.asked = true; store(); }
      return;
    }
    saveControl(k, value);
    if (k === 'assist') save.asked = true;
    if (k === 'wet') save.wetPick = true;
    if (k === 'season') save.seasonPick = v !== nowSeason();
    if (k === 'weather') { save.wetPick = false; const w = $('s_wet'); if (w) w.value = wetness(); }
    store();
    if (swingSlider || k === 'motionBlur') return;
    if (k === 'season') { changeSeason(); body.querySelectorAll('.fall').forEach(x => { x.hidden = save.season !== 'fall'; }); }
    if (k === 'leaves' || k === 'litter') {
      $(e.target.id + '_value').value = Math.round(save[k] * 100) + '%';
      Season.leaves = { trees: save.leaves, ground: save.litter }; W.setLeaves();
      if (k === 'leaves') {
        clearTimeout(plant.t);
        plant.t = setTimeout(() => { plant(); if (onCourse()) drawMap(); }, 180);
      }
      return;
    }
    if (k === 'nine') return showTees(Course.list.find(c => c.id === save.course));
    if (k === 'time' || k === 'weather' || k === 'wet') { setSky(); conditions(); sounds(); } if (k === 'reach' || k === 'greenSpeed' || k === 'season') conditions(); if (k === 'volume') { Sound.volume(save.volume); window.Commentary?.volume?.(save.volume); } if (k === 'talk') voices(); if (k === 'wind' || k === 'windDir') newWind(); if (k === 'gallery') W.grounds.gallery(save.gallery); if (k === 'quality') return location.reload();
    S.needClub = null; if (S.state === 'address') { if (onCourse() && putting()) setGreen(true); place(); } if (S.state !== 'title') { hud(); if (last && last.club.id !== 'PT') monitor(last, true); }
  });
  /** new leaves, turf and air where we stand; the next hole is built in them */
  const changeSeason = async () => { Season.current = save.season; const w = W; await w.setSeason(save.season); if (W !== w) return; plant(); S.wind = field(S.wind); await setSky(); if (onCourse() && S.state !== 'load') drawMap(); };
  const setSky = () => { const w = W, L = Weather.look(save.time, save.weather, wetness(), site.course); Sound.dusk = save.time !== 'afternoon'; rain.set(L.rain); return w.setSky({ time: save.time, weather: save.weather, wet: wetness() }).then(() => { if (S.live && W === w) w.sharpenSky?.(); }); };

  /* ---------------------------------------------------------------- HUD */
  // small screens: one slim row at the bottom, and everything he rarely touches waits in the Shot tray above it
  const SMALL = matchMedia('(max-width: 700px), (max-height: 520px)'); let small = false;
  const tray = on => { document.body.classList.toggle('tray', on); $('btnMore').setAttribute('aria-expanded', on); };
  const fitScreen = () => {
    small = SMALL.matches; document.body.classList.toggle('small', small); tray(false);
    if (small) {
      $('tray').prepend($('shape'), $('aimRow'));
      $('shotViews').append($('btnCam'), $('btnRangefinder'));
    } else {
      $('meterBox').append($('shape')); $('aimBox').prepend($('aimRow'));
      $('btnFlyover').before($('btnCam')); $('menuTools').append($('btnRangefinder'));
    }
    S.free = null; if (S.state === 'address') hud();
  };
  SMALL.addEventListener('change', fitScreen); fitScreen();
  $('btnMore').onclick = () => { if (S.state === 'address') tray(!document.body.classList.contains('tray')); Sound.click(); }; $('aimBack').onclick = () => $('resetAim').onclick(); $('monitor').onclick = () => { if (small) $('monitor').classList.toggle('open'); };
  const bar = p => { $('mFill').style.width = p * 72 + '%'; };
  const defaultAim = () => !onCourse() && S.target >= 0 && S.goal ? heading(S.at, S.goal) : S.base;
  const offLine = () => { const d = turn(S.aim - defaultAim()); if (putting()) { const m = Math.tan(clamp(d, -60, 60) * rad) * S.goalD, at = Math.abs(m) < (save.units === 'm' ? .005 : .0127), n = save.units === 'm' ? `${Math.round(Math.abs(m) * 100)} cm` : Math.abs(m) < .6096 ? `${Math.round(Math.abs(m) / .0254)} in` : `${(Math.abs(m) / FT).toFixed(1)} ft`, side = m < 0 ? 'left of the hole' : 'right of the hole';
      if (S.read && Math.abs(turn(S.aim - caddieAim())) < .01) return [at ? 'At the hole' : `${n} ${m < 0 ? 'left' : 'right'}`, 'Caddie’s line']; return at ? ['At the hole', ''] : [n, side]; }
    return Math.abs(d) < .05 ? [onCourse() ? (S.layup ? 'Best line' : S.windAim ? 'Wind line' : 'At the pin') : S.target >= 0 ? 'At the flag' : 'Centre', onCourse() && S.windAim && !S.layup ? 'With the wind' : 'Aim'] : [`${Math.abs(d).toFixed(1)}° ${d < 0 ? 'left' : 'right'}`, 'Reset aim']; };
  // Compare centred strikes at the 100% mark for the chosen full, pitch or chip
  // swing. Use the same launch model as the caddie, without a random miss.
  function lieRead(plane) {
    const { grass, sand, buried, depth, cross = 0, up = 0 } = plane;
    const surface = buried ? 'Plugged bunker' : LIES[S.lie];
    const bank = Math.abs(cross) < .045 ? '' : cross > 0 ? 'Ball above feet' : 'Ball below feet';
    const slope = Math.abs(up) < .025 ? '' : up > 0 ? 'Uphill lie' : 'Downhill lie';
    const factors = [];
    function factor(drag, slow, fast) {
      factors.push(`<span><span>${drag ? slow : fast}</span><b class="${drag ? 'slower' : 'faster'}">${drag ? '↓ Slower' : '↑ Faster'}</b></span>`);
    }
    if (grass) {
      factor(grass.grain >= 0, 'Into the grain', 'With the grain');
      factor(grass.growth >= 0, 'Lush grass', 'Dry brown grass');
      factor(grass.thickness >= 0, 'Thick grass', 'Thin grass');
      factor(depth >= .5, 'Deep lie', 'Sitting up');
    } else if (sand) {
      factor(sand.softness >= 0, sand.wet ? 'Wet sand' : 'Soft sand', 'Firm sand');
      factor(buried, buried > .65 ? 'Deeply plugged' : 'Plugged lie', 'Clean lie');
    }
    let effect, spin;
    if (putting()) {
      effect = S.lie === 'green' ? 'Green speed ' + Phys.stimp().toFixed(1)
        : Phys.TURF[S.lie].roll > Phys.TURF.green.roll ? 'Slower roll' : 'Faster roll';
    } else {
      const opts = { power: S.scale, pace: save.reach, gear: ballFlight, height: S.height };
      const flat = Phys.launch(S.club.id, opts), actual = Phys.launch(S.club.id, { ...opts, lie: S.lie, stance: plane });
      const change = (v, base) => Math.round((v / base - 1) * 100);
      const speed = change(actual.ballSpeed, flat.ballSpeed);
      effect = speed ? `Ball speed ${speed > 0 ? '+' : '−'}${Math.abs(speed)}%` : 'Normal speed';
      spin = change(actual.spin, flat.spin);
    }
    return { surface, bank, slope, effect, spin, factors: factors.join('') };
  }
  function showLie(plane) {
    const read = lieRead(plane), box = $('lieBox');
    // While aiming, only touch the DOM when a visible reading actually changes.
    if ($('lieSurface').textContent !== read.surface) $('lieSurface').textContent = read.surface;
    if ($('lieEffect').textContent !== read.effect) $('lieEffect').textContent = read.effect;
    if (showLie.factors !== read.factors) $('lieFactors').innerHTML = showLie.factors = read.factors;
    const dry = plane.grass?.growth < 0, thick = plane.grass?.thickness >= 0;
    const sink = S.lie === 'tee' ? -10 : Math.round((plane.buried || plane.depth || 0) * 16);
    const art = `${S.lie}/${dry}/${thick}/${sink}`;
    if (showLie.art !== art) {
      showLie.art = art;
      box.dataset.lie = S.lie;
      box.classList.toggle('dry', dry);
      box.classList.toggle('thick', thick);
      $('lieBall').setAttribute('transform', `translate(0 ${sink})`);
    }
    return read.bank;
  }
  $('lieBox').onclick = () => {
    if (busy() || S.state !== 'address') return;
    Sound.click(); releaseAim();
    const { surface, bank, slope, effect, spin, factors } = lieRead(groundLie());
    const stance = putting() ? S.read?.text : [slope, bank].filter(Boolean).join(' · ') || 'Level stance';
    const change = spin ? `${Math.abs(spin)}% ${spin < 0 ? 'less' : 'more'} spin` : 'Normal spin';
    const shotSize = S.scale === 1 ? 'full swing' : S.scale === SIZES.pitch ? 'pitch' : 'chip';
    const comparison = putting() ? 'The green speed sets how far a putt rolls on level ground.'
      : `Speed and spin compare a 100% ${shotSize} here with the same shot from a level fairway.`;
    open(`<h2>Lie of Golf Ball</h2>
      <div class="lieReport"><strong>${surface} · ${esc(clubName(S.club))}</strong>
        <span>${effect}${putting() ? '' : ' · ' + change}</span>
        ${stance ? `<span>${esc(stance)}</span>` : ''}</div>
      ${factors ? `<div><b>Compared with typical ${S.lie === 'sand' ? 'sand' : 'rough'}</b><div class="lieRows">${factors}</div></div>` : ''}
      <p>${comparison}</p>
      <p class="fine"><b>Plays like with slope</b> estimates the level distance to the pin before wind or lie adjustments.</p>
      <footer><button class="go" data-act="close">Back to shot</button></footer>`);
  };
  function hud(aimOnly = false) {
    const putt = putting(), c = onCourse(), sizes = c && !putt && S.club.loft >= 30;
    const [o, l] = offLine(); $('aimText').textContent = o; $('aimNote').textContent = l; { const b = $('aimBack'); b.hidden = !small || (putt ? o === 'At the hole' : l !== 'Reset aim'); b.textContent = o + ' ↺'; b.setAttribute('aria-label', `Aim ${o}. Reset aim`); $('btnMore').classList.toggle('set', !putt && (S.shape || S.height || (sizes && S.scale < 1) ? true : false)); }
    const w = S.wind, s = Math.hypot(w.x, w.z) / Phys.MPH;
    $('windArrow').setAttribute('transform', `rotate(${Math.atan2(w.x, -w.z) / rad - S.aim})`); $('windArrow').style.opacity = s < .5 ? .2 : 1;
    if (!aimOnly) {
      $('clubName').textContent = small ? clubName(S.club).replace('hybrid', 'hyb.').replace('Pitching wedge', 'PW').replace(' wedge', '').replace(/.*putter/i, 'Putter') : clubName(S.club); $('clubCarry').textContent = putt ? small ? 'Green' : 'For the green' : S.scale < 1 ? `Up to ${U.yd(carry[S.club.id] * S.scale)}` : U.yd(carry[S.club.id]) + (small ? '' : ' carry');
      document.querySelectorAll('#shape button').forEach(b => { b.classList.toggle('on', b.dataset.shape ? +b.dataset.shape === S.shape : b.dataset.size ? SIZES[b.dataset.size] === S.scale : +b.dataset.height === S.height); if (b.dataset.size) b.hidden = !sizes; if (b.dataset.shape) b.hidden = sizes; });
      { const [v, u] = save.units === 'm' ? [(s * 1.609).toFixed(0), 'km/h'] : [s.toFixed(0), 'mph']; $('windText').innerHTML = small ? `${v}<small>${u}</small>` : `${v} ${u}`; }
      score();
    }
    const how = small && coarse ? 'Slide to aim. Pull down, flick up to swing.' : coarse ? 'Slide sideways to aim. Pull down and flick up to swing.' : 'Drag sideways to aim. Drag down and flick up to swing.', learn = save.good < 3 || (S.badRun || 0) >= 2; let t = learn ? how : ''; // until three good swings, and again after two bad ones
    if (S.state === 'address') {
      $('lieBox').hidden = !c;
      if (c) {
        const bank = showLie(groundLie()), rise = S.pin.h - S.at.y;
        const n = Math.round(Math.abs(rise) / (save.units === 'm' ? 1 : FT));
        const elevation = n ? `${n} ${save.units === 'm' ? 'm' : 'ft'} ${rise > 0 ? 'uphill' : 'downhill'}` : '';
        t = putt ? S.read?.text || '' : learn && S.lie === 'tee' ? how : [bank, elevation].filter(Boolean).join(' · ');
      }
    }
    if ($('hint').textContent !== t) { $('hint').textContent = t; S.free = null; }
  }
  function score() {
    $('ballMap').hidden = $('turnBadge').hidden = !(onCourse() && round?.players);
    const c = [], show = () => { const t = c.join(''); if (t !== score.t) $('score').innerHTML = score.t = t; }, /* only when it changes, so a tap on the hole button never loses its button */ add = (v, l, hot) => c.push(`<div class="${hot ? 'hot' : ''}"><b>${v}</b><span>${small ? l.replace('To the ', 'To ') : l}</span></div>`), m = S.mode;
    if (m === 'course') {
      if (!round || S.state === 'load') return;
      c.push(`<button id="btnHole" title="Choose a hole" aria-label="Hole ${S.hole.n}, par ${S.hole.par}. Choose a hole"><b>${S.hole.n}<i></i></b><span>${small ? 'Par' : 'Hole, par'} ${S.hole.par}</span></button>`);
      add(['address', 'back', 'down'].includes(S.state) ? S.stroke + 1 : S.stroke, S.state === 'result' ? 'Strokes' : 'Stroke');
      add(vs(), 'Score');
      // During results the next ball may have been dropped or re-teed.
      const next = S.state === 'result';
      const spot = next ? last && !S.over && S.next : S.state !== 'flight' && S.at;
      if (spot) {
        const d = flat(spot, S.pin), rise = S.pin.h - (next ? site.height(spot.x, spot.z) : S.at.y);
        const putt = next ? info.putting || spot.lie === 'green' || (spot.lie === 'fringe' && d < 12) : putting();
        const format = putt || d < 25 ? U.green : metres => U.yd(metres / YD);
        const actual = format(d), adjusted = format(Phys.playsLike(d, rise, putt));
        add(actual, putt ? 'To the hole' : 'To the pin', true);
        const direction = actual === adjusted ? 'level' : rise > 0 ? 'up' : 'down';
        c.push(`<div id="slopeDistance" data-slope="${direction}" title="Level distance for this elevation change. Excludes wind and lie."><b>${adjusted}</b><span>Plays like with slope</span></div>`);
      }
      return show();
    }
    if (S.target >= 0) add(U.yd(dist2(pinPos(S.target)) / YD), 'To the flag', true);
    if (m === 'target') { add(S.score, 'Points'); } if (m === 'ctp') { const v = S.shots.map(s => s.ctp).filter(x => x != null); add(v.length ? U.close(Math.min(...v)) : '–', 'Your best'); add(U.close(FIELD[0][1]), 'To beat'); } if (m === 'drive') { const b = Math.max(0, ...S.shots.map(s => s.drive || 0)); add(b ? U.n(b) + ' ' + U.u() : '–', 'Longest'); } if (m !== 'practice') add(Math.max(0, S.balls), 'Balls left'); show();
  }
  const ROWS = [['Ball speed', s => s.ballSpeed.toFixed(0) + ' mph'], ['Launch', s => s.launch.toFixed(1) + '°'], ['Spin', s => Math.round(s.spin / 10) * 10 + ' rpm'], ['Apex', s => s.apexYd == null ? '–' : U.n(s.apexYd) + ' ' + U.u()], ['Offline', s => s.side == null ? '–' : Math.abs(s.side) < .5 ? 'On line' : `${U.n(Math.abs(s.side))} ${s.side < 0 ? 'left' : 'right'}`], ['Club speed', s => s.clubSpeed.toFixed(0) + ' mph'], ['Smash factor', s => s.smash.toFixed(2)], ['Club path', s => lr(s.clubPath)], ['Face angle', s => lr(s.face)], ['Landing angle', s => s.land == null ? '–' : s.land.toFixed(0) + '°']], lr = a => Math.abs(a) < .05 ? '0.0°' : `${Math.abs(a).toFixed(1)}° ${a < 0 ? 'left' : 'right'}`;
  function monitor(s, full) { if (full) { $('monitor').classList.remove('blank'); $('shotName').textContent = s.name; $('shotClub').textContent = clubName(s.club); $('mCarry').textContent = U.n(s.carryYd); $('mTotal').textContent = U.n(s.total); } $('mGrid').innerHTML = ROWS.map(([k, f]) => `<div><dt>${k}</dt><dd>${f(s)}</dd></div>`).join(''); }
  function clearMonitor() { $('monitor').classList.add('blank'); $('shotName').textContent = 'Ready'; $('shotClub').textContent = ''; $('mCarry').textContent = $('mTotal').textContent = '–'; $('mGrid').innerHTML = ''; }
  const mapC = $('map'), mx = mapC.getContext('2d'), MP = (x, z) => [150 + x * 2.05, 536 + z * 1.83];
  function drawMap() {
    // Use the exact endpoint of the 3D guide, including any change to carry or shot size.
    const aim = S.state === 'address' ? gr.position : null;
    if (onCourse()) {
      if (S.state === 'load' || !site.hole) return;
      const { cx, cz, r } = site.hole.green;
      const half = r * 1.12 + 1.5;
      const close = putting() && Math.abs(S.at.x - cx) <= half && Math.abs(S.at.z - cz) <= half * mapC.height / mapC.width;
      const others = round.players ? positions() : null;
      HoleMap.draw(mapC, site, { pin: S.pin, ball: ball && !aim ? ball.p : S.at, shots: S.shots, aim,
        players: others, seat, color: ink(),
        zoom: close ? 'green' : undefined, live: S.state === 'flight' ? shot.pts : null });
      return;
    }
    rangeMap();
    if (aim) {
      const [x, y] = MP(aim.x, aim.z);
      mx.save(); mx.beginPath(); mx.moveTo(...MP(S.at.x, S.at.z)); mx.lineTo(x, y);
      mx.setLineDash([8, 6]); mx.lineWidth = 3; mx.strokeStyle = '#fff'; mx.stroke();
      mx.setLineDash([]); mx.beginPath(); mx.arc(x, y, 10, 0, Math.PI * 2);
      mx.lineWidth = 6; mx.strokeStyle = '#152f23'; mx.stroke();
      mx.lineWidth = 3; mx.strokeStyle = '#ffd84a'; mx.stroke(); mx.restore();
    }
  }
  function rangeMap() { const g = mx; g.fillStyle = '#24452a'; g.fillRect(0, 0, 300, 560); g.fillStyle = '#4b7a3d'; g.beginPath(); g.roundRect(...MP(-58, -290), 116 * 2.05, 284 * 1.83, 14); g.fill(); g.font = '600 20px "Barlow Condensed"'; g.textAlign = 'left'; g.lineWidth = 1; for (const y of [50, 100, 150, 200, 250, 300]) { const [, py] = MP(0, -y * YD); g.strokeStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(32, py); g.lineTo(268, py); g.stroke(); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText(y, 3, py + 6); } const E = (x, z, a, b, c) => { const [p, q] = MP(x, z); g.fillStyle = c; g.beginPath(); g.ellipse(p, q, a * 2.05, b * 1.83, 0, 0, 7); g.fill(); }; const P = Range.POND; E(P.x, P.z, P.rx, P.rz, '#2c5568'); for (const b of Range.BUNKERS) E(b.x, b.z, b.rx, b.rz, '#e2d6bc'); Range.GREENS.forEach((G, i) => { E(G.cx, G.cz, G.r, G.r, i === S.target ? '#ffd84a' : '#86b862'); const p = pinPos(i); E(p.x, p.z, 1.6, 1.8, '#d8362a'); }); if (S.mode === 'drive') { g.strokeStyle = '#fff'; g.setLineDash([6, 5]); for (const s of [-22.9, 22.9]) { g.beginPath(); g.moveTo(...MP(s, -85)); g.lineTo(...MP(s, -288)); g.stroke(); } g.setLineDash([]); } for (const s of S.shots) E(s.end.x, s.end.z, 2, 2.2, s === last ? '#fff' : 'rgba(255,255,255,.55)'); if (shot?.pts.length && S.state !== 'address') { g.strokeStyle = '#ff6a2b'; g.lineWidth = 3; g.beginPath(); shot.pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...MP(p[0], p[1]))); g.stroke(); } }

  /* ---------------------------------------------------------------- camera */
  let snapCam = true; const cp = V(0, 3, 6), cl = V(0, 1, -20); let fov = 38;
  const over = (p, m) => { p.y = Math.max(p.y, top(p.x, p.z) + m); return p; };
  function soloCamera(teeH) {
    // Frame the golfer in the space above the form on phones, beside it on desktop.
    const rect = dlg.getBoundingClientRect(), above = innerWidth <= innerHeight || innerWidth < 480;
    const height = above ? .62 * innerHeight / Math.max(1, rect.top) : 2.22;
    const space = (innerWidth - rect.right) * height / innerHeight;
    const bagRoom = clamp(space / 2 - .46, 0, .23);
    const x = above ? 0 : -rect.right * height / (2 * innerHeight) - bagRoom;
    const y = teeH + (above ? 1.97 - height / 2 : .92);
    const z = height / (2 * Math.tan(16 * rad));
    return [V(.12, y + .15, z), V(x, y, 0), 32, 8];
  }
  function flyCamera() {
    const { route, length, back, stop, pin, green, preview } = tour;
    const u = clamp(S.t / S.flyT, 0, 1), t = smoothstep(u, 0, 1);
    if (preview) $('flyProgress').style.transform = `scaleX(${Math.min(1, S.t / (S.flyT + 1))})`;
    const point = s => {
      const p = route.getPointAt(clamp(s / length, 0, 1));
      if (s < 0) p.addScaledVector(route.getTangentAt(0), s);
      return p;
    };
    // Ease over the fairway, crest in the middle and descend looking at the cup.
    const d = lerp(-back, length - stop, t), p = point(d);
    const ahead = green ? length : Math.min(length, d + clamp(length * .5, 9, 74));
    const l = point(ahead), arc = Math.sin(Math.PI * t);
    const rise = green ? 1.1 + Math.min(length * .23, 2.7) : clamp(3 + length * .115, 3, 25);
    const start = green ? 1.65 : clamp(length * .08, 2.2, 6.5), end = green ? .88 : stop * .45 + 1.3;
    const floor = Math.max(top(p.x, p.z), lerp(S.at.y, pin.h, clamp(d / length, 0, 1)));
    p.y = floor + lerp(start, end, t) + rise * arc;
    l.y = ahead === length ? pin.h + (green ? .015 : Math.min(.9, stop * .18)) : top(l.x, l.z) + 1.2;
    return [p, l, (portrait ? 58 : 48) - 8 * smoothstep(t, .55, 1), 10];
  }
  function playingLens() {
    // Preserve the full swing on narrow displays and leave room for the
    // approach line on a steep uphill lie.
    if (portrait || innerHeight < 530 || S.cam === 2 || putting()) return 38;
    return lerp(38,32,smoothstep(cam.aspect,1.18,1.62));
  }
  function camTarget(dt) {
    if (S.eagle && S.t >= S.fwAt) return eagle.camera(S.t - S.fwAt, cam.aspect, innerHeight*dpr, R.toneMappingExposure);
    const h = head(S.aim), r = V(-h.z, 0, h.x), wide = portrait ? 1.5 : 1, o = S.at, teeH = o.y, putt = onCourse() && putting(); let p, l, f = 38, k = 6;
    W.fill.intensity = S.state === 'title' ? 2.45 : S.state === 'fly' ? 0 : Math.min(9.6, cp.distanceTo(o) ** 2 * .29);
    W.fill.position.copy(cp).add(S.state === 'title' ? V(1.35,1.08,.23) : V(.51,1,.1));
    if (S.state === 'scope') { W.fill.intensity = 0; return scope.pose; }
    if (soloPreview && dlg.open && S.state === 'title') return soloCamera(teeH);
    if (S.state === 'title') { const q = window.Wardrobe?.camera(teeH); if (q) return [...q, 7]; const a = Math.sin(W.uni.time.value * .12) * .10; const zoom = smoothstep(cam.aspect,1.18,1.65);
      p = V(-.59 + a * .68 - .06 * zoom, teeH + 1.48, 3.35);
      l = V(-.71 + .136 * zoom, teeH + 1.31 + .044 * zoom, 0);
      f = 30.5 - 5.7 * zoom; k = 3; if (portrait) { const u = clamp($('title').firstElementChild.getBoundingClientRect().top / innerHeight, .12, .5), H = clamp(.74 / u, 1.5, 3), y = teeH + 1.95 - H / 2; f = 34; p.set(.2 + a, y + .22, H / 2 / Math.tan(17 * rad)); l.set(0, y, 0); } } // held upright, his head and shoulders fill the space above the menu
    else if (S.state === 'load') { p = over(V(o.x - h.x * 5.5, teeH + 2, o.z - h.z * 5.5), 1); l = V(o.x + h.x * 20, teeH, o.z + h.z * 20); }
    else if (S.state === 'fly') return flyCamera();
    else if (ball && (S.state === 'flight' || S.state === 'result') && (save.follow || !putt)) {
      const b = V(ball.p.x, ball.p.y, ball.p.z), t = S.t + (S.state === 'result' ? 99 : 0), dist = flat(b, o);
      if (S.celebrate && S.state === 'result' && S.t > .9 && S.t < 3.4) { const c = matt.group.position, d = V(Math.sin((S.aim + 24) * rad), 0, -Math.cos((S.aim + 24) * rad)); p = over(V(c.x + d.x * 3.3, c.y + 1.35, c.z + d.z * 3.3), .9); l = V(c.x, c.y + 1.12, c.z); f = 38; k = S.cutM ? 4 : 1e9; S.cutM = true; return [p, l, f * wide, k]; }
      if (save.broadcast && save.follow && onCourse() && !S.skip) {
        const q = V(S.pin.x, S.pin.h, S.pin.z), pd = flat(b, q);
        const close = putt ? pd < 1.75 && t > .22 : pd < 12 && b.y < q.y + 3.5 && dist > 7;
        if (close) {
          const side = putt ? 1.06 : 4.5, back = putt ? .52 : 3.1;
          const eye = over(q.clone().addScaledVector(r, side).addScaledVector(h, back).addScaledVector(UP, putt ? .42 : 1.35), .28);
          const focus = 1 - smoothstep(pd, .12, putt ? 1 : 3);
          const target = b.clone().lerp(q, .19 + .65 * focus);
          target.y = Math.max(q.y + .01, target.y);
          const zoom = (putt ? 27 + 7 * pd - 5 * focus : 32 + pd - 13 * focus) * wide;
          const rate = S.greenCut ? 10 : 1e9; S.greenCut = true;
          return [eye, target, zoom, rate];
        }
      }
      if (putt) { // low behind the ball, easing up to the hole with it
        const to = V(S.pin.x - b.x, 0, S.pin.z - b.z), pd = to.length();
        const d = S.pd = pd > .5 && to.dot(h) > 0 ? (S.pd || h.clone()).lerp(to.normalize(), clamp(dt * 2, 0, 1)).normalize() : S.pd || h.clone();
        const focus = 1 - smoothstep(pd, .14, 1.7), m = clamp(pd * .25 + 1.5, 1.7, 2.6) - .55 * focus;
        p = over(b.clone().addScaledVector(d, -m).addScaledVector(V(-d.z, 0, d.x), .18 + .22 * focus).add(V(0, .85 - .31 * focus, 0)), .44);
        l = b.clone().lerp(V(S.pin.x, S.pin.h, S.pin.z), .45 + .37 * focus);
        f = 40 - 12 * focus; k = 3 + 2 * focus;
      }
      else if (!save.follow) {
        const s = teeCam(h, r);
        p = s[0]; l = b.clone().lerp(s[1], clamp(1 - dist / 40, 0, 1));
        f = clamp(playingLens() - dist * .13, 13, 38); k = 5;
        if (S.cam === 1 && t < .55) l = s[1];
      }
      else {
        // Start at impact. Ease the camera back as the ball travels, so a
        // short chip gets a close view and a drive opens up without a cut.
        const vh = V(ball.v.x, 0, ball.v.z), sp = vh.length();
        if (sp > 1 && (!ball.carry || vh.dot(h) > 0)) S.fd = (S.fd || h.clone()).lerp(vh.normalize(), clamp(dt * 3, 0, 1)).normalize();
        const d = S.fd || h, landed = ball.carry || S.state === 'result', travel = smoothstep(dist, 0, 35);
        const back = landed ? 5 : lerp(5.5, 13, travel), rise = landed ? 1.9 : lerp(1.6, 3.9, travel);
        p = over(b.clone().addScaledVector(d, -back).addScaledVector(UP, rise), 1.5);
        l = b.clone().addScaledVector(d, landed ? 1.5 : 2.5);
        l.y += .15; f = landed ? 40 : lerp(40, 46, travel); k = landed ? 5.5 : 9;
        if (landed && sp < 3) {
          const q = onCourse() ? S.pin : pinPos(S.target >= 0 ? S.target : S.near ?? 0);
          const to = V(q.x - b.x, 0, q.z - b.z), pd = to.length();
          // Keep the flag behind the ball without spinning around on an overshoot.
          if (pd > .3 && pd < 26 && to.dot(d) > 0) {
            p = over(b.clone().addScaledVector(to.normalize(), -3.6).addScaledVector(UP, 1.35), .9);
            l = b.clone().lerp(V(q.x, q.h + .5, q.z), Math.min(.3, 1.4 / pd));
            l.y += .25; f = 42; k = 2.2;
          }
        }
      }
    } else if (putt && S.cam !== 1) { const d = S.goalD, m = clamp(2.4 + d * .10, 2.5, 4); p = over(V(o.x - h.x * m + r.x * .42, teeH + (S.cam === 2 ? .5 : .78) + d * .03, o.z - h.z * m + r.z * .42), .4); l = V(lerp(o.x, S.pin.x, .5), lerp(teeH, S.pin.h, .5) + .05, lerp(o.z, S.pin.z, .5)); [p, l] = clearOfHint(p, l); f = 38; if (S.state !== 'address') k = 4; }
    else { [p, l] = teeCam(h, r); f = playingLens(); if (S.state === 'down' || S.state === 'back') k = 4; }
    if (S.state === 'result' && S.fw && S.fwSent && S.t - S.fwAt > .9) { const d = S.fwDir; l = p.clone().addScaledVector(d, 60).add(V(0, 19, 0)); f = 58; k = 2; }
    if (S.orbit.x || S.orbit.y) { const c = V(o.x, teeH + 1, o.z); p.sub(c).applyAxisAngle(UP, S.orbit.x * 1.6).add(c); p.y = Math.max(teeH + .4, p.y + S.orbit.y * 4); over(p, .4); l.lerp(c, clamp(Math.abs(S.orbit.x) * 1.5, 0, 1)); }
    return [p, l, f * (S.state === 'title' ? 1 : wide), k];
  }
  /** tip a view down until the ball sits clear above the hint line */
  function clearOfHint(p, l) {
    if (S.free == null) S.free = ($('hint').getBoundingClientRect().top || innerHeight * .8) / innerHeight - .045; const f = playingLens() * (portrait ? 1.5 : 1), o = S.at, hb = Math.hypot(o.x - p.x, o.z - p.z), hl = Math.hypot(l.x - p.x, l.z - p.z), tip = Math.atan2(p.y - o.y, hb) - Math.atan((2 * S.free - 1) * Math.tan(f * rad / 2));
    l.y = Math.min(l.y, p.y - Math.tan(tip) * hl); return [p, l];
  }
  function teeCam(h, r) {
    const o = S.at, at = (b, s, y) => V(o.x, o.y + y, o.z).addScaledVector(h, b).addScaledVector(r, s), tilt = onCourse() ? clamp((site.height(o.x + h.x * 50, o.z + h.z * 50) - o.y) * .4, -2, 5) : 0, see = onCourse() ? p => over(p, 1.1) : p => p; // look up or down the slope he is facing
    const tight = (38-playingLens()) / 6;
    if (S.cam === 1) return clearOfHint(see(at(.1, 3.7 + tight * .94, 1.25)), at(.05, -.4, .95));
    if (S.cam === 2) return clearOfHint(see(at(-3.1,.75,.55)), at(20,-.6,2.3+tilt));
    if (portrait) return clearOfHint(see(at(onCourse() ? -7 : -5.3,.15,2.1)), at(20,0,-1.2+tilt));
    const eye = see(at(onCourse() ? -5.45 : -5.3,.52 - .22*tight,1.72 - .20*tight));
    return clearOfHint(eye, at(20,.36 - .24*tight,-.76 - 1.04*tight + tilt));
  }

  /* ---------------------------------------------------------------- loop */
  const stand = matt.stand(); let prev = performance.now(), fpsT = 0, fpsN = 0, fpsC = 0, headroom = 0, lockedFrames = 0;
  function updateGolfer(dt) {
    if (!matt.group.visible) {
      if (S.state === 'title') window.Wardrobe?.turn(dt);
      return;
    }
    const { top: TOP, hit: HIT, end: END } = matt.T; matt.update(dt); const at = cam.position;
    if (S.state === 'title') {
      const mirror = dlg.open && window.Wardrobe?.open ? Wardrobe : null;
      matt.group.rotation.set(0, .205 + (mirror?.turn(dt) || 0), 0);
      matt.group.position.set(0, S.at.y, 0);
      matt.smile = damp(matt.smile, .8 + .054 * Math.sin(matt.time * .82), 4, dt);
      const to = at.clone().sub(matt.group.position).applyAxisAngle(UP, -matt.group.rotation.y);
      mirror?.look(to);
      matt.pose(stand, { lookAt: to, lookW: 1 });
      mirror?.after(matt);
      return;
    }
    if (S.state === 'address' || S.state === 'load') { if (S.ease) { S.pose = damp(S.pose, 0, 9, dt); if (S.pose < .004) { S.pose = 0; S.ease = false; } } else if (!meter) S.pose = 0; const t = matt.time % 9, w = smoothstep(t, 5.6, 6.1) * (1 - smoothstep(t, 7.4, 8.0)), wag = putting() ? 0 : Math.max(0, Math.sin((t - 2) * 3.1)) * (t > 2 && t < 4.05 ? 1 : 0) * .035, far = putting() ? S.goalD : 60; matt.smile = damp(matt.smile, .1, 3, dt); const settle = matt.sample(S.pose * TOP + (S.pose ? 0 : wag));
      if (!S.pose && !putting()) {
        const sway = Math.sin(t * 2.25);
        settle.p.x += .006 * sway;
        settle.p.y += .002 * Math.sin(t * 2.25 + 1);
        settle.cy += .88 * sway;
        settle.cl += .4 * Math.cos(t * 2.25);
        settle.h.x += .004 * sway;
        settle.fix.x -= .004 * sway;
      }
      matt.pose(settle, { lookAt: V(far, putting() ? 0 : 1.0, matt.ball.z - (putting() ? 0 : .3)), lookW: w * .85 }); return; }
    if (S.state === 'back') {
      if (meter) {
        meter.t += dt;
        S.want = meter.p = Math.min(1.12, meter.t / meter.fill);
        bar(meter.p);
        if (meter.t > 1.25 * meter.fill) return startReturn(true);
      }
      S.pose = damp(S.pose, Math.min(back(S.want), 1.04), meter ? 40 : 16, dt);
      matt.pose(matt.sample(S.pose * TOP));
      return;
    }
    if (S.state === 'down') {
      S.dt += dt; const u = clamp((S.dt - S.hang) / (HIT - TOP), 0, 1.0001); if (u > .12 && !S.whoosh) { S.whoosh = true; if (!putting()) Sound.whoosh(clamp(S.power, .25, 1)); } if (S.hang > 0 && S.dt < S.hang) { S.pose = damp(S.pose, Math.min(back(S.bar), 1.02), 7, dt); S.from = matt.sample(S.pose * TOP); }
      if (meter?.phase === 2) {
        const m = (meter.mark - S.dt) / meter.fill;
        bar(Math.max(0, m));
        if (!meter.hit) $('mDot').style.left = `${14 + m * 72}%`;
      }
      matt.pose(Golfer.mix(S.from, matt.sample(TOP + u * (HIT - TOP), S.pose), smoothstep(u, 0, .25))); if (u >= 1) { if (!S.out && !meter && drag?.d0) { const q = drag.pts.at(-1), len = Math.max(1, drag.max * drag.full); swung(performance.now(), clamp((drag.y + len - q[2]) / len, .25, 1)); } /* a slow hand is judged by how far up it has come */
        if (!S.out) { S.out = meter && save.assist === 'pro' ? outcome(.95, 1) : outcome(.6, .9); S.out.sw = meter ? { kind: 'meter', e: .6, missed: true } : null; } strike(); endMeter(); } S.after = HIT; return;
    }
    if (S.state === 'flight' || S.state === 'result') {
      if (S.celebrate && S.state === 'result' && S.t > .9 && S.t < 3.3) { matt.smile = damp(matt.smile, .86, 4, dt); matt.pose(matt.celebrate(Math.min(2.2, S.t - .9)), { lookAt: at.clone().sub(matt.group.position).applyAxisAngle(UP, -matt.group.rotation.y), lookW: .8 }); return; }
      S.after = Math.min(END, (S.after || HIT) + dt); const lim = matt.finish(S.power), t = Math.min(S.after, lim), w = clamp((S.after - HIT - (putting() ? .3 : .17)) / .5, 0, 1), b = ball ? V(ball.p.x, ball.p.y, ball.p.z) : V(0, 0, -50); if (S.wince && S.state === 'result' && S.t > .5) { matt.pose(matt.wince(Math.min(2.2, S.t - .5)), { lookAt: V(0, 1, 5), lookW: 0 }); return; } matt.smile = damp(matt.smile, S.state === 'result' ? (S.react > 0 ? .9 : .05) : .1, 3, dt); const l = b.sub(matt.group.position).applyAxisAngle(UP, -matt.group.rotation.y); matt.pose(matt.through(t, tape?.pull || S.pose || 1, shot), { lookAt: l, lookW: w * .9 });
    }
  }
  const endMeter = now => { meter = null; clearTimeout(endMeter.t); const off = () => { if (!meter) { $('mDot').style.display = $('mSet').style.display = 'none'; bar(0); } }; if (now) off(); else endMeter.t = setTimeout(off, 700); };
  function flight(dt) {
    if (S.state === 'fly') { S.t += dt; if (S.t > S.flyT + (tour.preview ? 1 : .5)) finishFlyover(); return; } if (!ball) return; S.t += dt; if (S.state === 'flight') {
      const c = onCourse(), steps = S.skip ? 14 : 1; for (let n = 0; n < steps && S.state === 'flight'; n++) {
        if (c) ball.pin = S.pin; else { const near = ball.p.z < -40 ? Range.GREENS.reduce((a, g, i) => flat(ball.p, { x: g.cx, z: g.cz }) < flat(ball.p, { x: Range.GREENS[a].cx, z: Range.GREENS[a].cz }) ? i : a, 0) : 0; ball.pin = pinPos(near); S.near = near; }
        const p0 = ball.p, spin = ball.w;
        ball.step(dt);
        const axis = V(spin.x, spin.y, spin.z), rate = axis.length();
        if (rate > .0001) ballM.quaternion.premultiply(spinQ.setFromAxisAngle(axis.divideScalar(rate), rate * dt)).normalize();
        shot.t += dt; if ((S.tr = (S.tr || 0) + dt) > .015) { S.tr = 0; trace(ball.p); shot.pts.push([ball.p.x, ball.p.z]); }
        if (ball.state === 'air') { const hit = obs?.hit(p0, ball, dt); if (hit) { shot.trees ||= hit !== 'building'; hit === 'leaves' ? Sound.leaves() : Sound.thunk?.(); } }
        if (c) track(p0); else if (ball.state === 'air' && W.pickerHit(ball.p)) { ball.v.x *= -.25; ball.v.z *= -.2; ball.v.y *= .3; W.pick.hit = 2.4; shot.picker = true; shot.bonus = 50; Sound.clank(); say('Clank', S.mode === 'target' ? 'Off the picker, +50' : 'You got the picker', 1500); }
        if (!c && !site.trees?.length && ball.state === 'air' && Math.abs(ball.p.x) > 75 && ball.p.y < site.height(ball.p.x, ball.p.z) + 9 && Math.random() < dt * 5) { ball.v = Phys.v3(ball.v.x * .12, ball.v.y * .3, ball.v.z * .12); shot.trees = true; Sound.leaves(); } // the range's tree belts have no data of their own
        while (ball.evN < ball.events.length) {
          const e = ball.events[ball.evN++], d = cam.position.distanceTo(ball.p);
          if (e.type === 'bounce') {
            const marksBefore = W.grounds.stampCount;
            if (!W.wearLayer || e.lie!=='green') W.grounds.land(e);
            W.wearLayer?.land(e);
            if (e.lie === 'green' && !tape.pitch && e.speed > 5 && shot.club.loft >= 37) {
              tape.pitch = Object.assign(V(e.p.x, e.p.y, e.p.z),
                { t: e.t, stamps: W.grounds.stampCount - marksBefore });
            }
            if (n === 0 || ball.evN < 3) Sound.land(e.lie, e.speed, d);
            if (e.lie === 'sand' || e.lie === 'beach') impacts.burst(e.p, e.lie, 44, 1.4, 2.6, .025);
            else if (e.lie === 'water') {
              const force = clamp(e.speed / 12, .26, 1);
              impacts.burst(e.p, 'water', Math.round(96 * force), 1.9 * force, 5 * force, .041);
            } else if (e.speed > 4) impacts.burst(e.p, 'grass', 10, .8, 1.3, .021);
          }
          if (e.type === 'pin') { Sound.pin(); say('Off the flagstick', '', 1500); }
          if (e.type === 'lip' || e.type === 'rim') Sound.rim(e.speed);
          if (e.type === 'holed') (Sound.drop || Sound.cup)();
        }
        W.wearLayer?.sample(ball);
        recordFrame();
        if (ball.state === 'rest' || ball.state === 'holed' || ball.state === 'water' || S.lost || (!c && (ball.p.z < -337 || Math.abs(ball.p.x) > 128))) finish();
      }
      if (S.state === 'flight') {
        if (shot.club.id !== 'PT') {
          const d = flat(ball.p, S.at) / YD;
          $('mCarry').textContent = U.n(ball.carry ? ball.carry.dist / YD : d);
          $('mTotal').textContent = U.n(d); shot.apexYd = (ball.apex - ball.start.y) / YD;
        }
        if ((S.mapT = (S.mapT || 0) + 1) % 8 === 1) { if (!c) monitor(shot); drawMap(); }
      }
    } else {
      S.skip = false; S.mapT = 0;
      if (S.fw && !S.fwSent && S.t > S.fwAt) show(head(S.aim));
      const base = S.eagle ? S.fwAt + eagle.duration : S.fw ? S.fwAt + 7.2 :
        S.over ? (S.celebrate ? 4.4 : 3.2) : onCourse() ? (shot.club.id === 'PT' ? 1.7 : 3.2) : 4.2;
      if (S.t > base && !dialogOpen && (S.t > base + 2 || !window.Commentary?.busy || !save.talk)) proceed();
    }
    if (ball) {
      visibleBall(ballM.position);
      // Keep the ball wider than its tracer on distant shots. This only
      // scales the visible mesh, never the ball used by the physics engine.
      const diameter = Phys.R * innerHeight / (cam.position.distanceTo(ballM.position) * Math.tan(cam.fov * rad / 2));
      const minPx = S.state === 'result' ? 3 : save.follow ? (ball.carry ? 6 : 9) : 2.1;
      ballM.scale.setScalar(putting() ? 1 : Math.max(1, minPx / diameter));
      ballM.visible = ball.state !== 'holed' && ball.state !== 'water';
      if (S.state === 'result') tm.uniforms.a.value = damp(tm.uniforms.a.value, putting() ? .15 : .35, 1.5, dt);
    }
  }
  /** rules watch the ball: the last dry playable ground it passed over, leaving the hole, and which side a putt missed */
  function track(p0) {
    const p = ball.p; if (!inside(p, 1)) { S.lost = true; shot.gone = site.type(p.x, p.z) !== 'water'; return; } const t = lieOf(p.x, p.z); if (SMOOTH.has(t) || t === 'green' || t === 'sand') { S.dry.x = p.x; S.dry.z = p.z; }
    if (shot.club.id === 'PT' && S.passed == null) { const f = head(heading(S.at, S.pin)), run = (p.x - S.at.x) * f.x + (p.z - S.at.z) * f.z; if (run >= S.goalD) S.passed = (p.x - S.at.x) * -f.z + (p.z - S.at.z) * f.x; }
  }
  function frame(dt) {
    if (playback) return replayFrame(dt);
    if (match?.end && !['load','back','down','flight'].includes(S.state)) {
      const msg = match.end;
      title();
      open(`<h2>Online round</h2><p>${esc(msg)}</p><footer><button data-open="online" class="go">Online menu</button><button data-act="close">Back</button></footer>`);
      return;
    }
    if (match?.next && !dialogOpen && S.state === 'address') { advanceOnline(); return; }
    if (S.state === 'address' && !dialogOpen) { const a = (HOLD.arrowright || HOLD.d || S.hold > 0 ? 1 : 0) - (HOLD.arrowleft || HOLD.a || S.hold < 0 ? 1 : 0); place.hold = !!a || !!drag?.aim; if (a) aim(a * dt * (putting() ? 3 : 7)); S.idle += dt; if (S.idle > 30) { S.idle = -60; talk('idle', { mode: S.mode }); } }
    if (!dialogOpen || S.state === 'title') { updateGolfer(dt); flight(dt); }
    const ft = S.t - (S.fwAt || 0);
    const lit = S.state === 'result' && (S.eagle ? ft > 0 && ft < 6.52 : S.fw && S.fwSent && ft > .35 && ft < 6.2);
    S.dim = damp(S.dim || 0, lit ? 1 : 0, 2.6, dt);
    const ex = 1 - (S.eagle ? .86 : .74) * S.dim; R.toneMappingExposure = (W.time?.exp || 1) * ex; grade.uniforms.sat.value = 1.22 * (W.time?.sat ?? 1); sky.m.uniforms.gain.value = 1 / ex; sky.update(dt, innerHeight * dpr / (2 * Math.tan(cam.fov * rad / 2))); impacts.update(dt, canvas.height, S.wind, top); if (S.state !== 'flight' && S.state !== 'result') { S.cutM = S.greenCut = false; S.fd = S.pd = null; }
    const [p, l, f, k] = camTarget(dt), e = snapCam || k > 1e8 ? 1 : 1 - Math.exp(-k * dt); cp.lerp(p, e); cl.lerp(l, snapCam || k > 1e8 ? 1 : 1 - Math.exp(-(k + 3) * dt)); fov = snapCam || k > 1e8 ? f : lerp(fov, f, e); snapCam = false; cam.position.copy(cp); cam.lookAt(cl); const near = S.state === 'scope' ? .4 : site.course && (S.state === 'fly' || (S.state === 'flight' && !putting())) ? .2 : .05; if (Math.abs(cam.fov - fov) > .01 || cam.near !== near) { cam.near = near; cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    if (S.state === 'scope') scope.updateMark();
    else if (marks.length && S.state !== 'fly') markBalls();
    const o = S.at, off = Math.hypot(cp.x - o.x, cp.z - o.z) > 22, c = ball ? V(ball.p.x, top(ball.p.x, ball.p.z), ball.p.z) : S.state === 'fly' ? V(cl.x, top(cl.x, cl.z), cl.z) : V(o.x, o.y, o.z); W.focus(off ? c : V(o.x, o.y, o.z), S.state === 'fly' ? 60 : off ? 22 : S.state === 'title' ? 7 : 12); W.ringDim = S.state === 'flight' || S.state === 'result'; W.update(dt, cam, S.wind); if (Q.reflect) W.grounds.mirror(cam, dpr); rain.update(dt, cam, S.wind); grid?.update(dt); if ((S.snd = (S.snd || 0) + dt) > .5) { S.snd = 0; sounds(); } grade.uniforms.t.value = (grade.uniforms.t.value + 1.7) % 97; R.getDrawingBufferSize(tm.uniforms.res.value); tm.uniforms.w.value = (putting() ? 2.4 : save.follow ? 3.2 : 5.5) * dpr; renderScene(dt);
  }
  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden || S.state === 'load') { prev = now; return; }
    const raw = (now - prev) / 1000;
    // The menu and its animated golfer stay responsive. A paused round only
    // needs an occasional background frame, never a quality adjustment.
    if (dialogOpen && S.state !== 'title' && !playback && raw < 1/15) return;
    prev = now;
    if (W.pendingSky && (S.state === 'title' || (S.state === 'address' && !drag && !meter))) W.useSky();
    frame(clamp(raw, .001, .12));
    if (dialogOpen || raw > .4 || !(save.quality === 'auto' || Q.ultra)) return;
    fpsT += raw; fpsN++;
    if (Math.abs(raw - 1/30) < .001) lockedFrames++;
    if (fpsT < 2.5) return;
    const fps = fpsN / fpsT, capped = lockedFrames > .92 * fpsN;
    fpsT = fpsN = lockedFrames = 0;
    if (++fpsC < 2) return;
    // A steady 30 Hz presentation cap cannot be improved by blurring the game.
    headroom = fps >= 56 || capped ? headroom + 1 : 0;
    if ((S.state !== 'address' && S.state !== 'title') || meter || drag || playback) return;
    const before = resolution;
    if (fps < 42 && !capped) {
      if (dpr > 1) resolution = Math.max(1, dpr * .84);
      else {
        if (W.blades.length && (S.thin || 1) > .125) {
          S.thin = (S.thin || 1) * .5;
          grassDensity(W, S.thin);
        }
        if (fps < 28 && dpr > .65) resolution = Math.max(.65, dpr * .85);
      }
    } else if (headroom >= 2 && S.thin < 1 && dpr >= 1) {
      // Restore inexpensive grass detail before the extra supersampling.
      S.thin = Math.min(1, S.thin * 2);
      grassDensity(W, S.thin);
      headroom = 0;
    } else if (headroom >= 4 && resolution < targetScale) {
      resolution = Math.min(targetScale, resolution * 1.08);
      headroom = 0;
    }
    if (resolution !== before) size();
  }
  /* Gets every shader and texture onto the graphics card behind the loading screen so play never stalls on one: shaders compile side by side
     (compileAsync uses KHR_parallel_shader_compile), textures upload a few at a time, then one frame with everything shown builds what is left
     (post-processing passes and anything three makes on first draw). */
  async function warm(report) {
    const scene = W.scene, tick = () => new Promise(r => setTimeout(r, 0)); await alive(); if (drawn !== losses) { drawn = losses; World.redraw(R); await setSky(); }
    await precompile(scene, cam, comp.renderTarget2, true); report(.4);
    const tex = new Set(); scene.traverse(o => { for (const m of [].concat(o.material || [])) { for (const k in m) if (m[k]?.isTexture) tex.add(m[k]); for (const u of Object.values(m.uniforms || {})) if (u?.value?.isTexture) tex.add(u.value); } });
    // Yield for expensive uploads only. Most textures are already resident on hole changes.
    let i = 0, start = performance.now();
    for (const t of tex) {
      R.initTexture(t); i++;
      if (performance.now() - start < 5) continue;
      report(.4 + .5 * i / tex.size);
      await (window.scheduler?.yield?.() ?? tick());
      start = performance.now();
    }
    const was = []; scene.traverse(o => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }); frame(.001); for (const [o, v, c] of was) { o.visible = v; o.frustumCulled = c; }
    if (drawn !== losses && (warm.again = (warm.again || 0) + 1) < 4) return warm(report); /* reset meanwhile: once more */ warm.again = 0; report(1); snapCam = true;
  }
  /** one draw of everything into a tiny target while the data downloads: geometry buffers go up and three builds its per-object state now, not on the first real frame */
  function prerender(scene) {
    const P = precompile, env = scene.environment, old = R.getRenderTarget(), was = []; if (!env) scene.environment = P.env; scene.traverse(o => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    try { R.setRenderTarget(P.rt); R.render(scene, P.cam); } catch { } finally { R.setRenderTarget(old); for (const [o, v, c] of was) { o.visible = v; o.frustumCulled = c; } if (!env) scene.environment = null; }
  }
  /** compiles the scene's shaders without drawing, into a render target like the composer's so the programs match the real ones.
      Before the sky is in, a blank light map of the same size stands in for it (same shader), so this can run while the data downloads.
      Stand-ins also get the shaders three would otherwise build one at a time on first draw: each shadow caster's depth version (with the
      settings three copies onto it) and, with post, the post-processing passes. */
  function precompile(scene, c, target, post) {
    const P = precompile, env = scene.environment, old = R.getRenderTarget(), proxies = new THREE.Group(), seen = new Set(), FLIP = [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide], jobs = [];
    c ??= P.cam ??= new THREE.PerspectiveCamera(); target ??= P.rt ??= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    if (R.shadowMap.enabled) scene.traverse(o => { if (!o.isMesh || !o.castShadow) return; for (const m of [].concat(o.material)) {
      const id = (o.customDepthMaterial?.uuid || '') + m.uuid + (o.isSkinnedMesh ? 's' : o.isInstancedMesh ? 'i' : ''); if (seen.has(id)) continue; seen.add(id);
      const d = o.customDepthMaterial || new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); Object.assign(d, { side: m.shadowSide ?? FLIP[m.side], alphaMap: m.alphaMap, alphaTest: m.alphaToCoverage ? .5 : m.alphaTest, map: m.map, displacementMap: m.displacementMap, displacementScale: m.displacementScale });
      let p; if (o.isSkinnedMesh) { p = new THREE.SkinnedMesh(o.geometry, d); p.bind(o.skeleton, o.bindMatrix); } else if (o.isInstancedMesh) { p = new THREE.InstancedMesh(o.geometry, d, 0); Object.assign(p, { count: o.count, instanceMatrix: o.instanceMatrix, instanceColor: o.instanceColor, morphTexture: o.morphTexture }); } else p = new THREE.Mesh(o.geometry, d);
      p.morphTargetInfluences = o.morphTargetInfluences; p.receiveShadow = o.receiveShadow; proxies.add(p); } });
    if (!env) {
      // Only the mapping and height affect the shader. A placeholder matching
      // the 256px PMREM avoids filtering an empty sky on the first visit.
      P.env ??= Object.assign(new THREE.Texture({ width: 768, height: 1024 }), { mapping: THREE.CubeUVReflectionMapping });
      scene.environment = P.env;
    }
    const fog = scene.fog;
    try {
      R.setRenderTarget(target); jobs.push(R.compileAsync(scene, c)); scene.fog = null; if (proxies.children.length) jobs.push(R.compileAsync(proxies, c, scene)); scene.fog = fog; // three draws shadows with the scene's lights but no fog
      if (post) { const on = comp.passes.filter(p => p.enabled), quad = new THREE.PlaneGeometry(); for (const p of on) { if (p instanceof THREE.OutputPass) continue; const s = new THREE.Scene(), ms = new Set(); for (const k in p) for (const m of [].concat(p[k])) if (m?.isShaderMaterial) ms.add(m); for (const m of ms) s.add(new THREE.Mesh(quad, m)); R.setRenderTarget(p === on.at(-1) ? null : target); if (ms.size) jobs.push(R.compileAsync(s, c)); } } // the last pass draws to the screen
    } finally { R.setRenderTarget(old); scene.fog = fog; if (!env) scene.environment = null; }
    return settle(Promise.all(jobs));
  }
  /* ---------------------------------------------------------------- commentators: loaded once the game is up, and never waited for */
  /** captions go wherever is free: under the score while he is over the ball, low on screen while it flies, up top during the fly-over; small sideways phones have no room at address */
  function seatCaption() {
    const c = $('caption'), rect = id => $(id).getBoundingClientRect(), fly = S.state === 'fly', busy = !document.body.classList.contains('flying') && !fly && S.state !== 'title'; c.hidden = false;
    c.style.top = fly ? '24px' : busy ? (portrait ? rect('mapBox').bottom : Math.max(62, rect('score').bottom, rect('turnBadge').bottom)) + 10 + 'px' : ''; c.style.bottom = fly || busy ? '' : $('swing').classList.contains('on') ? innerHeight - rect('swing').top + 8 + 'px' : '24px'; if (!busy) return; // in flight it sits above the swing strip
    const a = rect('caption'), b = rect('call'); c.hidden = innerHeight < 520 || ($('call').classList.contains('on') && a.bottom > b.top && a.top < b.bottom);
  }
  function caption(who, text) { const c = $('caption'); clearTimeout(caption.t); if (!text || !save.talk) { c.classList.remove('on'); c.textContent = ''; return; } c.innerHTML = `${who ? `<b>${esc(who)}</b> ` : ''}${esc(text)}`; c.classList.add('on'); seatCaption(); caption.t = setTimeout(() => c.classList.remove('on'), clamp(text.length * 75, 2200, 8000)); }
  async function voices() { if (!save.talk) { window.Commentary?.enable?.(false); window.Commentary?.stop?.(); caption(); return; } try { if (!window.Commentary) await loadScript('js/commentary.js', true); if (!save.talk) return Commentary.enable(false); syncCommentator(); Commentary.onCaption = caption; Commentary.volume?.(save.volume); Commentary.enable?.(true); if (S.state === 'title') Commentary.prime(); else Commentary.preload(onCourse() ? 'course' : 'range', round?.id); } catch { } }
  /** test hook: play the next shot with the suggested club, aim and power; putts are read properly */
  function autoplay(err = 0) {
    if (!canSwing()) return false; place(); if (onCourse() && putting()) { let dir = heading(S.at, S.pin), d = S.goalD + .3; for (let i = 0; i < 9; i++) { const { v, w } = Phys.putt(d, dir), b = new Phys.Ball({ x: S.at.x, y: S.at.y + Phys.R, z: S.at.z }, v, w, site), f = head(heading(S.at, S.pin)); b.state = 'roll'; let off = null, run = 0; for (let n = 0; n < 900 && b.state === 'roll'; n++) { b.step(.033); const x = b.p.x - S.at.x, z = b.p.z - S.at.z, s = x * f.x + z * f.z; run = Math.max(run, s); if (off == null && s >= S.goalD) off = x * -f.z + z * f.x; } if (off == null) off = (b.p.x - S.at.x) * -f.z + (b.p.z - S.at.z) * f.x; dir -= Math.atan2(off, S.goalD) / rad * .9; d *= clamp((S.goalD + .35) / Math.max(run, .2), .5, 1.8); } S.aim = dir; place(); S.out = null; down(Math.min(1.12, d / S.range)); S.out = { dist: d * (1 + gauss() * .03 * err), face: gauss() * .4 * err, aim: dir }; }
    else { const p = S.need || 1; down(p); S.out = outcome(gauss() * .25 * err, 1); } S.auto = true; return true;
  }
  window.GAME = { nowSeason, setSeason: k => { save.season = k; save.seasonPick = k !== nowSeason(); store(); return changeSeason(); }, setLeaves: (a, b) => { Season.leaves = { trees: save.leaves = a, ground: save.litter = b }; W.setLeaves(); plant(); }, S, matt, cam, save, begin, title, frame, ready, place, strike, outcome, click3, proceed, auto: autoplay, swing: { win, timing, tempo, snap, words: swingWords }, setup, loadHole, carry, total, rounds, stage, R, hud, get W() { return W; }, get site() { return site; }, get round() { return round; }, get seat() { return seat; }, get ball() { return ball; }, get meter() { return meter; } };
  conditions(); newWind(); enter(W); await Promise.all([setSky(), W.ready(), Boot.load('js/data/textures.js')]); Sound.volume(save.volume); title(); size(); progress(.7); gp.fill(0); await warm(x => progress(.7 + .3 * x)); started = true; title(); // enter() (obstacle maps) runs while the textures may still be downloading
  network.init();
  progress(1); prev = performance.now(); requestAnimationFrame(loop); voices(); if (soft) $('title').append(Object.assign(document.createElement('p'), { id: 'soft', textContent: 'Your browser’s graphics acceleration is off, so the game is in a simplified mode. Turn on “Use graphics acceleration” in browser settings for the full picture.' })); setTimeout(() => { S.live = true; W.sharpenSky(); }, 1500);
};
})();
