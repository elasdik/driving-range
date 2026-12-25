/* An eagle on the card. Fly over the green in the course scene, timed by
   the result clock so pausing, skipping and replay work like any other shot. */
(() => {
const { sin, cos, PI } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

// The bird flies along +X. Z is span, Y is up. Build the surfaces once, in
// metres, and batch the feathers with the rest of the body in one draw.
function plumage() {
  const points = [], colors = [], uv = [], faces = [];
  function patch(n, m, color, shape, feather = false) {
    const start = points.length / 3;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const u = i / n, v = j / m, [x, y, z, shade = 1] = shape(u, v);
      points.push(x, y, z);
      colors.push((color >> 16) * shade / 255, ((color >> 8) & 255) * shade / 255, (color & 255) * shade / 255);
      uv.push(feather ? u : -1, v * 2 - 1);
      if (i && j) {
        const k = start + j * (n + 1) + i;
        faces.push(k - n - 2, k - 1, k, k, k - n - 1, k - n - 2);
      }
    }
  }
  // Each station is x, centre height, vertical radius, lateral radius.
  function loft(stations, color) {
    const path = new THREE.CatmullRomCurve3(stations.map(([x,y,h]) => new THREE.Vector3(x,y,h)), false, 'catmullrom');
    patch((stations.length - 1) * 4, 28, color, (t, v) => {
      const k = t * (stations.length - 1), i = Math.min(stations.length - 2, Math.floor(k));
      const {x, y, z: h} = path.getPoint(t), r = mix(stations[i][3], stations[i + 1][3], k - i);
      return [x, y + h * sin(v * PI * 2), r * cos(v * PI * 2)];
    });
  }
  function oval(x, y, z, a, b, c, color, tilt = 0) {
    patch(12, 16, color, (u, v) => {
      const dx = cos(u * PI) * a, dy = sin(u * PI) * sin(v * 2 * PI) * b;
      return [x + dx * cos(tilt) - dy * sin(tilt), y + dy * cos(tilt) + dx * sin(tilt), z + sin(u * PI) * cos(v * 2 * PI) * c];
    });
  }
  // Cambered vanes. The long outer primaries narrow into separate fingers.
  function vane(x, z, X, Z, width, y, tip, color, finger = 0) {
    const dx = X - x, dz = Z - z, length = Math.hypot(dx, dz);
    patch(11, 6, color, (u, v) => {
      const w = v * 2 - 1, arch = sin(PI * u);
      const span = width * Math.pow(Math.max(0, arch), .21) * (1 - finger * smooth((u - .55) * 3));
      const offset = w * span;
      return [x + dx * u - dz / length * offset + finger * .038 * arch,
        mix(y, tip, u) + span * (.19 * (1 - w * w) + w * Math.sign(Z) * .13),
        z + dz * u + dx / length * offset, .69 + .32 * u];
    }, true);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const u = (i + .5) / 6;
      vane(-.236, s * .047 * u, -.588 + .048 * u * u, s * .152 * u, .03, .007, .002 + u * .008, 0xfffcf6);
    }
    const leading = z => .111 - .071 * sin(z * 5.8) + .028 * z;
    // Secondaries fan back behind the elbow. Primaries rotate out from the wrist.
    for (let i = 0; i < 16; i++) {
      const t = i / 15, z = mix(.072, .54, t);
      vane(leading(z) - .035, s * z, -.29 - .055 * sin(t * PI) + t * .028, s * (.09 + .54 * t), .041,
        .045, -.016 + .021 * t, i % 3 === 0 ? 0x594842 : 0x51423e);
    }
    const tips = [[-.254,.676],[-.24,.737],[-.221,.805],[-.201,.878],[-.168,.952],[-.127,1.019],[-.066,1.054],[.006,1.066],[.077,1.035],[.15,.964]];
    tips.forEach(([x, z], i) => {
      const t = i / 9;
      vane(.052 + .096 * t, s * (.504 + .146 * t), x, s * z, .056 - .009 * t,
        .055, .005 + t * .055, i % 2 ? 0x44383a : 0x4a3d3a, .49 * smooth(t * 2));
    });
    // The leading edge and two layers of coverts wrap both faces of the wing.
    patch(28, 20, 0x473632, (u, v) => {
      const z = .047 + u * .65, a = v * 2 * PI, taper = 1 - .95 * u ** 6;
      return [leading(z) - .091 * (1 - cos(a)) * taper, .053 + .051 * sin(a) * taper, s * z];
    });
    for (const side of [-1, 1]) for (let row = 0; row < 3; row++) {
      const count = 22 + row * 3;
      for (let i = 0; i < count; i++) {
        const u = i / count, z = .063 + u * .593, x = leading(z), wrist = smooth((z - .38) * 3.5);
        const reach = (.306 - .082 * row) * (1 - .77 * wrist);
        vane(x - .012, s * z, x - reach, s * (z + (.06 + wrist * .144) * (1 - .24 * row)),
          .039 - .005 * row, .054 + side * (.03 + .005 * row),
          .051 + side * (.022 + row * .021 - .023 * wrist), [0x604c40, 0x574137, 0x513b32][row]);
      }
    }
  }

  loft([[-.35,0,.001,.002],[-.25,-.007,.073,.069],[-.12,0,.104,.105],[.038,.01,.122,.119],
    [.127,.015,.099,.09],[.19,.025,.057,.057],[.201,.027,.005,.005]], 0x49352e);
  loft([[.061,.024,.043,.05],[.127,.025,.094,.096],[.206,.039,.079,.081],[.251,.047,.069,.066],
    [.282,.046,.051,.047],[.3,.042,.019,.017]], 0xfffcf4);
  // Stagger the pointed hackles around the white collar and down the breast.
  for (let row = 0; row < 6; row++) {
    const head = row < 2, x = [.21,.166,.092,.026,-.038,-.11][row];
    const radius = [.082,.096,.114,.124,.12,.111][row];
    for (let i = 0; i < 28; i++) {
      const angle = 2 * PI * (i + row * .5) / 28;
      patch(5, 4, head ? 0xfffdf8 : 0x574238, (t, v) => {
        const a = angle + (v - .5) * .39 * (1 - (head ? t * t : t ** 4));
        const r = radius + (.012 + .005 * sin(i * 4)) * t - .019 * t * t * (row / 3);
        return [x - t * ((head ? .081 : .098) + .009 * cos(7 * i + row)), (head ? .029 : .006) + r * sin(a),
          r * cos(a), .93 + .07 * sin(v * PI) - .04 * cos(i * 2)];
      }, true);
    }
  }
  // Rounded cere, recurved upper bill and the dark gape between mandibles.
  loft([[.231,.031,.002,.003],[.275,.027,.016,.041],[.307,.022,.013,.03],[.339,.018,.004,.008]], 0xe89322);
  loft([[.238,.045,.003,.01],[.278,.041,.006,.045],[.32,.034,.005,.024],[.339,.026,.002,.009]], 0x492317);
  loft([[.252,.052,.005,.01],[.281,.061,.023,.042],[.315,.053,.022,.032],
    [.337,.037,.018,.017],[.344,.017,.014,.008],[.338,.003,.001,.001]], 0xffb421);
  for (const s of [-1, 1]) {
    oval(.293,.062,.038*s,.008,.003,.003,0x713619,-.17);
    oval(.238,.064,.066*s,.023,.015,.009,0x493930,-.15);
    oval(.241,.064,.073*s,.011,.01,.004,0xfccc56);
    oval(.243,.064,.076*s,.0058,.006,.0027,0x130e0d);
    oval(.246,.067,.078*s,.0018,.0018,.001,0xffffff);
    oval(.237,.079,.066*s,.036,.009,.013,0xf7f4e8,-.23);
    // Feet trail tucked against the body, toes curled under.
    oval(-.147,-.049,.054*s,.108,.054,.049,0x443430,.16);
    oval(-.247,-.074,.051*s,.049,.016,.015,0xd68b1d,.1);
    for (let i = -1; i < 2; i++) {
      const z = .054*s + i*.012;
      oval(-.289,-.076,z,.022,.013,.007,0xd7952e);
      oval(-.292,-.086,z,.017,.006,.004,0x291e1c,-.21);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

function baldEagle(gain) {
  return new THREE.Mesh(plumage(), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, vertexColors: true,
    uniforms: { gain, shoulder: {value:0}, wrist: {value:0}, tail: {value:0}, head: {value:0} },
    vertexShader: `
      uniform float shoulder, wrist, tail, head;
      varying vec3 tint, n;
      varying vec2 vane;
      mat2 turn(float a) { return mat2(cos(a), -sin(a), sin(a), cos(a)); }
      void main() {
        vec3 p = position, norm = normal;
        float span = abs(p.z);
        if (span > .09 && p.x > -.37) {
          float side = sign(p.z);
          // Bend through the wrist first so it inherits the shoulder stroke.
          mat2 hand = turn(side * wrist * smoothstep(.44,.78,span));
          vec2 joint = vec2(.05, .54 * side);
          p.yz = joint + hand * (p.yz - joint);
          mat2 arm = turn(side * shoulder * smoothstep(.09,.23,span));
          joint = vec2(.04, .088 * side);
          p.yz = joint + arm * (p.yz - joint);
          norm.yz = arm * hand * norm.yz;
        }
        // Keep the gaze level as the body rolls into a bank.
        if (p.x > .11 && span < .11) {
          mat2 neck = turn(head * smoothstep(.11,.19,p.x));
          p.yz = neck * (p.yz - vec2(.032,0.)) + vec2(.032,0.);
          norm.yz = neck * norm.yz;
        }
        if (p.x < -.31) p.y += tail * (-p.x - .31);
        tint = color;
        n = normalMatrix * norm;
        vane = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform float gain;
      varying vec3 tint, n;
      varying vec2 vane;
      void main() {
        vec3 N = normalize(n);
        if (N.z < 0.) N = -N;
        float key = dot(N, vec3(.55,.73,.40));
        float rim = pow(1. - N.z, 3.);
        vec3 c = tint * (.84 + .29*key) + vec3(.05,.078,.116) * max(0.,-N.y);
        if (vane.x >= 0.) {
          float d = abs(vane.y);
          float barbs = (vane.x - d*.095)*227.;
          float detail = 1. - smoothstep(1.,3.,fwidth(barbs));
          c *= .98 + .055*sin(barbs)*detail + .13*smoothstep(.81,1.,d);
          c += .046 * (1. - smoothstep(.0,.075,d));
        }
        c += vec3(1.,.71,.37) * (rim * (.14 + .32*max(key,0.)) + .09*pow(max(key,0.),8.));
        // The sky darkens for the fireworks. Keep highlights on the face
        // and a warm edge light along the feathers as the bird passes.
        c += vec3(.52,.30,.12)*pow(1. - N.z,2.)*max(0.,N.y);
        gl_FragColor = vec4(pow(max(c,0.),vec3(2.1))*gain,1.);
      }`
  }));
}

// Positions are fractions of the flag's width, at the far end of the green.
// A single draw batches the rockets, their falling sparks and the flag itself.
const red = [1,.012,.025], white = [1,.95,.86], blue = [.013,.125,1], gold = [1,.52,.106];
const shells = [
  // burst time, horizontal position, height, colour, radius
  [1.1,-.37,.04,gold,.17], [1.35,.38,.04,white,.17],
  [1.91,-.64,.025,red,.25], [2.28,.61,-.075,blue,.27],
  [3.36,-.68,-.22,white,.18], [3.72,.67,.02,red,.22],
  [4.75,-.66,.055,blue,.27], [5.08,.61,-.18,white,.24],
  [5.65,-.42,.08,red,.24], [5.8,.42,.08,gold,.26]
];
function pyrotechnics(gain) {
  const position = [], tint = [], params = [], movement = [];
  let seed = 14;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const spark = (x, y, color, kind, time, size, dx = 0, dy = 0, dz = 0, lag = 0) => {
    position.push(x,y,0);
    tint.push(...color);
    params.push(kind, time, size, rnd());
    movement.push(dx,dy,dz,lag);
  };
  const height = 1/1.9, stripe = height/13;
  for (let i = 0; i < 13; i++) {
    for (let j = 0; j < 154; j++) {
      const x = (j+.5)/154, canton = i < 7 && x < .4;
      const y = height/2 - (i+.5)*stripe, start = 1.4 + .79*x;
      for (let k = 0; k < 3; k++) {
        spark(x-.5 + (rnd()-.5)*.006, y + (rnd()-.5)*stripe*(canton ? 1 : .56),
          canton ? blue : i % 2 ? white : red, 0, start + rnd()*.16, canton ? .048 : .014 + .018*rnd());
      }
    }
  }
  for (let row = 1; row <= 9; row++) for (let j = row%2 ? 1 : 2; j < 12; j+=2) {
    spark(-.5 + .4*j/12, height/2 - stripe*7*row/10, white, 1, 1.65+.033*j, .034);
  }
  for (const [time,x,y,color,radius] of shells) {
    for (let k = 0; k < 42; k++) spark(x,y,gold,3,time,.021,0,0,0,k/42);
    for (let i = 0; i < 150; i++) {
      const h = (i+.5)/75-1, a = i*2.39996, r = radius * (.72 + rnd()*.28);
      const dx = Math.sqrt(1-h*h)*cos(a)*r, dz = Math.sqrt(1-h*h)*sin(a)*r;
      const c = rnd() < .16 ? gold : color;
      for (let k = 0; k < 6; k++) spark(x,y,c,2,time,.018,dx,h*r,dz,k/6);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  g.setAttribute('params', new THREE.Float32BufferAttribute(params, 4));
  g.setAttribute('motion', new THREE.Float32BufferAttribute(movement, 4));
  const sparks = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    uniforms: { gain, gaze: {value:new THREE.Vector3()}, time: {value:0}, width: {value:0}, pixels: {value:0}, altitude: {value:0}, narrow: {value:0} },
    vertexShader: `
      uniform float time, width, pixels, gain, altitude, narrow;
      uniform vec3 gaze;
      attribute vec4 motion, params;
      varying vec3 light;
      varying float star;
      void main() {
        float kind = params.x, t = time - params.y, size = params.z, seed = params.w;
        float twinkle = .71 + .29*sin(time*(8.+14.*seed) + 493.*seed);
        float energy = 0.;
        vec3 p = position;
        star = 0.;
        if (kind < 1.5) {
          // A ripple of charges traces each stripe, then rains down from it.
          float fall = max(0.,time - 5.38 - .86*seed);
          float burst = 1. - smoothstep(0.,.42,t);
          p.y += .018*sin(p.x*11.-2.4*time) + .005*sin(22.*p.x-3.*time);
          p.y += (seed-.5)*.16*burst - fall*fall*(.16+.21*seed);
          p.x += fall*.05*sin(seed*197.);
          energy = smoothstep(0.,.085,t) * (1. - smoothstep(0.,.89,fall));
          star = kind;
          energy *= kind > .5 ? 3. : (size > .04 ? .21 : 1.56) * twinkle * (1. + 2.*burst);
        } else {
          // Move the framing shells in and down for narrower skies.
          p.x *= 1. - .34*narrow;
          p.y -= .43 * narrow;
          float lag = motion.w;
          if (kind > 2.5) {
            float u = t + 1. - .31*lag;
            p.y = mix(-altitude/width,p.y,u*(1.42-.42*u));
            p.x *= .72 + .28*u;
            energy = step(0.,u) * step(u,1.) * (1. - lag) * 3.;
            size *= 1. - .7*lag;
          } else {
            float age = t - lag*.21;
            float travel = 1. - exp(-max(age,0.)*2.7);
            p += motion.xyz * travel;
            p.y -= .095*age*age;
            size *= 1. - .62*lag;
            energy = step(0.,age) * (1.-smoothstep(.47,1.76,age)) * (1.-lag) * (2.6*twinkle + 4.*(1.-travel));
          }
        }
        vec4 eye = modelViewMatrix * vec4(p*width,1.);
        // Hold back the glare just behind the bird's white head.
        vec4 head = modelViewMatrix * vec4(gaze,1.);
        energy *= mix(.04, 1., smoothstep(.08, .235, length(eye.xy * (head.z / eye.z) - head.xy)));
        gl_Position = projectionMatrix * eye;
        if (energy < .001) gl_Position = vec4(2.,2.,2.,1.);
        gl_PointSize = max(1.5,pixels * size * width / -eye.z);
        light = gain * color * energy;
      }`,
    fragmentShader: `
      varying vec3 light;
      varying float star;
      void main() {
        vec2 p = gl_PointCoord*2.-1.;
        float d = length(p);
        if (d > 1.) discard;
        float a = .93*exp(-18.*d*d) + .17*(1.-d);
        if (star > .5) {
          float angle = mod(atan(p.x,-p.y) + .628319, 1.256637) - .628319;
          a += 1. - smoothstep(.27,.36,d*cos(abs(angle)-1.256637));
        }
        gl_FragColor = vec4(light*a,1.);
      }`
  }));
  sparks.frustumCulled = false;
  return sparks;
}

// The camera cranes up from the cup facing back along the fairway. The
// fireworks sit 70 m down the hole. The eagle passes just in front of us.
class EagleShow {
  constructor() {
    this.group = new THREE.Group();
    this.gain = { value: 1 };
    this.bird = baldEagle(this.gain);
    this.sparks = pyrotechnics(this.gain);
    this.group.add(this.bird,this.sparks);
    this.right = new THREE.Vector3(1,0,0);
    this.title = document.getElementById('eagleTitle');
  }
  start(stage, pin, fairway, hole, strokes) {
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.duration = this.still ? 3.4 : 7.2;
    this.nextShell = 0;
    this.group.position.set(pin.x, pin.h, pin.z);
    this.group.rotation.y = Math.atan2(pin.x-fairway.x, pin.z-fairway.z);
    this.group.visible = false;
    stage.add(this.group);
    document.getElementById('eagleScore').textContent = 'Hole ' + hole + ' · ' + (strokes === 1 ? 'Hole in one' : 'Two under par');
  }
  stop() {
    this.group.removeFromParent();
    document.body.classList.remove('eagle');
  }
  camera(elapsed, aspect, pixelHeight, exposure) {
    const t = this.still ? 3.66 : elapsed;
    const narrow = 1 - smooth((aspect - .48)/.82);
    const zoom = smooth((t-.26)/2.68) * (1 - smooth((t-4.72)/2.48));
    const rise = smooth(t/2.68) * (1 - .78*smooth((t-5.25)/2.2));
    const close = 26 + 14*narrow, fov = mix(56 + 20*narrow, close, zoom);
    const height = 2*Math.tan(fov*PI/360);
    const pitch = mix(.146+.09*narrow,.069+.066*narrow,zoom);
    const eye = new THREE.Vector3(1.2 - 2.4*rise, 2.8 + 23.2*rise, 5 - 4*rise);
    const look = new THREE.Vector3(0,Math.sin(pitch),-Math.cos(pitch)).multiplyScalar(50).add(eye);

    this.group.visible = true;
    this.gain.value = 1 / exposure;
    // Scale the firework formation to keep all 50 stars in a phone's frame.
    const field = 142*Math.tan(close*PI/360);
    const fx = this.sparks.material.uniforms;
    fx.time.value = t;
    fx.width.value = field * Math.min(.97, .89*aspect);
    fx.altitude.value = 26 + field * (.365 + .1*narrow);
    fx.pixels.value = pixelHeight / height;
    fx.narrow.value = narrow;
    this.sparks.position.set(-1.2,fx.altitude.value,-70);
    while (!this.still && this.nextShell < shells.length && t + .88 >= shells[this.nextShell][0]) {
      Sound.firework(.88);
      this.nextShell++;
    }

    // Ease into a slow bank for the close pass. Use the camera's field of
    // view to leave room around the wings even after a phone rotates.
    const side = (t-3.66)/3.16, beat = t*7.65;
    const flap = 1 - smooth((t-1.84)/.84) + smooth((t-4.91)/1.14);
    const bird = this.bird, u = bird.material.uniforms;
    u.shoulder.value = .025 + flap * (.055 + .4*sin(beat));
    u.wrist.value = .02 - flap * (.095 + .29*cos(beat-.26));
    u.tail.value = .12 * cos(beat) * flap;
    // A slower stroke during the tracking shot, with the tips trailing.
    const glide = (1 - flap)*sin((t-3.55)*3.48);
    u.shoulder.value += .105 * glide;
    u.wrist.value -= .08 * (1-flap) * cos((t-3.55)*3.48);
    const bank = .11 - (.42 + .14*narrow)*zoom + .027*cos(t*3.2) + .042*Math.abs(glide);
    bird.rotation.set(pitch+bank, -.731+.36*side, .12*side, 'ZYX');
    u.head.value = .79 * (bird.rotation.x - pitch);
    const scale = mix(.06,Math.min(.68,aspect*(.513 + .068*narrow)),zoom);
    const pan = .18 - .13 * zoom * (1 - smooth((aspect-1)/.48));
    const x = (pan*side + .63*side**3)*aspect + .061*zoom*Math.min(1,aspect*.84);
    const y = .049 + .005*narrow - .054*flap*sin(beat-.3) - .041*glide;
    bird.position.set(x/scale,y/scale,-1/(height*scale)).applyAxisAngle(this.right,pitch).add(eye);

    fx.gaze.value.set(.235,.045,0).applyQuaternion(bird.quaternion).add(bird.position).sub(this.sparks.position);

    document.body.classList.add('eagle');
    const reveal = smooth((t-.98)/.45);
    this.title.style.opacity = reveal;
    this.title.style.setProperty('--glint', (100 - 100 * smooth((t-2.65)/1.28)) + '%');
    this.title.style.transform = 'translateY(-50%) scale(' + (.8 + .2*reveal) + ')';
    const world = p => p.applyQuaternion(this.group.quaternion).add(this.group.position);
    return [world(eye), world(look), fov, 1e9];
  }
}
window.EagleShow = EagleShow;
})();
