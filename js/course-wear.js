/* Round-local wear. Each stroke is a list of [kind, time ms, x mm, z mm,
   heading mrad, length mm, strength in thousandths]. No per-frame network
   traffic. Only visible ground cells are split, leaving the course and the
   calibrated collision surface unchanged. */
(() => {
const CUT = 0, BLAST = 1, SOLE = 2, STEP = 3, PITCH = 4, PLUG = 5, FURROW = 6, ROLL = 7;
const { clamp } = THREE.MathUtils, mm = x => Math.round(x * 1000);
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const sand = t => t === 'sand' || t === 'beach';
const grass = t => ['tee','fairway','fringe','rough','heavy','green'].includes(t);
const norm = (x,z) => Math.sqrt(x*x + z*z);
const fall = x => Math.max(0, 1 - x*x);
const up = new THREE.Vector3(0,1,0);

// Quads in courseGround use the same south-west to north-east diagonal at
// every level. Subdivide only under a brush, interpolating the actual rendered
// triangles even at a LOD seam. Adjacent cells share the same edge profile.
function patch(cell, brushes) {
  const { geo, original } = cell, ids = [original[0],original[2],original[1],original[5]];
  const base = ids.map(i => new THREE.Vector3().fromBufferAttribute(geo.attributes.position,i));
  const ns = ids.map(i => new THREE.Vector3().fromBufferAttribute(geo.attributes.normal,i));
  const [a,b,c] = base, dx = b.x-a.x, dz = c.z-a.z;
  const pos = [], normal = [], wear = [], indices = [], cache = new Map();
  function vertex(u,v) {
    const key = u*4096+v;
    if (cache.has(key)) return cache.get(key);
    const id = pos.length/3;
    cache.set(key,id);
    const x = a.x+u*dx, z = a.z+v*dz;
    const blend = (arr,k) => u+v <= 1 ? arr[0][k]*(1-u-v)+arr[1][k]*u+arr[2][k]*v :
      arr[3][k]*(u+v-1)+arr[1][k]*(1-v)+arr[2][k]*(1-u);
    const h = blend(base,'y');
    let y = 0, shade = 1, soil = 0, grain = 0;
    for (const r of brushes) {
      const px = x-r.x, pz = z-r.z;
      if (Math.abs(px)>r.rx || Math.abs(pz)>r.rz) continue;
      const s = (px*r.cos-pz*r.sin)/r.w, t = (px*r.sin+pz*r.cos)/r.d;
      const e = Math.sin(232*x+121*z)*Math.sin(385*z-74*x);
      const k = r.k, f = r.f;
      if (k === CUT || k === BLAST) {
        const dirt = k === CUT;
        const rad = norm(s*(1-.14*t), t) + (dirt ? .105 : .053)*e;
        const core = dirt ? clamp((1-rad)*5,0,1) : fall(rad);
        // A cut has a sharp broken wall and exposed roots. The displaced
        // sand piles up on the edges, especially on the target side.
        const lip = fall((rad-1.02)/.21);
        y += f*(lip*(dirt?.004:.009)*(1+.52*t) - core*(dirt?.022:.036)*(1-.52*rad*rad+.11*e));
        if (!dirt && t>0) {
          // Irregular splash fan in front of the trough.
          const fan = fall((t-1.08)/.22)*fall(s/1.36);
          y += f*fan*(.009+.006*e);
        }
        shade *= 1+lip*.11-core*(dirt?.25:.32);
        if (dirt) { soil = Math.max(soil,core); grain = .88+.32*e+.15*Math.sin(380*x+210*z); }
      } else if (k === SOLE || k === STEP) {
        // Rounded toe, offset arch, separate heel and rows of cleats.
        const toe = norm(s,(t-.39)/.61), heel = norm((s+.08)/.83,(t+.69)/.32);
        const arch = norm((s-.14)/.58,(t+.29)/.42);
        const edge = Math.min(toe,heel,arch);
        const inside = clamp((1-edge)*5,0,1);
        const tread = .5+.5*Math.cos(26*t+3.7*Math.abs(s));
        const cleat = fall((Math.abs(s)-.55)/.24)*fall(1.6*Math.sin(t*12));
        const rim = fall((edge-1.04)/.15);
        y += f*((k === SOLE?.004:.001)*rim - inside*(.006+.004*tread+.006*cleat));
        shade *= 1+.08*rim*f-inside*f*(.18+.18*tread+.24*cleat);
      } else if (k === PLUG || k === PITCH) {
        const radius = norm(s,t)+.045*e, basin = fall(radius);
        const rim = fall((radius-.97)/.29);
        y += f*((k === PLUG?.012:.003)*rim*(1+.4*t)-(k === PLUG?.025:.006)*basin);
        shade *= 1-f*(.38*basin-.09*rim);
      } else {
        const along = clamp((r.d+.012-Math.abs(t*r.d))/.016,0,1);
        const channel = fall(s)*along, ridge = fall((Math.abs(s)-1)/.48)*along;
        y += f*((k === FURROW?.003:.00055)*ridge-(k === FURROW?.006:.0014)*channel);
        shade *= 1+f*(.06*ridge-.24*channel);
      }
    }
    pos.push(x,h+clamp(y,-.05,.025),z);
    normal.push(blend(ns,'x'),blend(ns,'y'),blend(ns,'z'));
    wear.push(clamp(shade,.38,1.25),soil,grain);
    return id;
  }
  function split(u,v,size) {
    const x0 = a.x+u*dx, z0 = a.z+v*dz, w = dx*size, d = dz*size;
    if (brushes.some(r => w > r.step && x0 < r.x+r.rx && x0+w > r.x-r.rx &&
      z0 < r.z+r.rz && z0+d > r.z-r.rz &&
      Math.abs((x0+w*.5-r.x)*r.cos-(z0+d*.5-r.z)*r.sin) < r.w*1.6+w*.72)) {
      const q = size*.5;
      split(u,v,q); split(u+q,v,q); split(u,v+q,q); split(u+q,v+q,q);
    } else {
      const A=vertex(u,v), B=vertex(u+size,v), C=vertex(u,v+size), D=vertex(u+size,v+size);
      indices.push(A,C,B,B,C,D);
    }
  }
  split(0,0,1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('wear',new THREE.Float32BufferAttribute(wear,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  // Blend the patch normals back to the course's smooth ones at its perimeter.
  const n = g.attributes.normal;
  for (let i=0; i<n.count; i++) {
    const q = i*3, f = Math.min(1, Math.abs(1-wear[q])*8+wear[q+1]);
    n.setXYZ(i,normal[q]*(1-f)+n.getX(i)*f,normal[q+1]*(1-f)+n.getY(i)*f,normal[q+2]*(1-f)+n.getZ(i)*f);
  }
  return g;
}

// A torn strip of turf seen edge-on as it rotates. Brown undercut, roots,
// folded green top and individual blades all share one instanced draw.
function sod() {
  const p=[], colors=[], rng=Flora.rng(5289);
  function triangle(a,b,c,col) {
    p.push(...a,...b,...c);
    const v = new THREE.Color(col).multiplyScalar(.76+rng()*.52);
    for (let j=0;j<3;j++) colors.push(v.r,v.g,v.b);
  }
  let prev;
  for (let i=0;i<=19;i++) {
    const t=i/9.5-1, d=.076*t, h=.016*t*t+.002*Math.sin(i);
    const w=(.027+.012*rng())*(1-.78*t*t);
    const row=[];
    for (let j=0;j<=7;j++) {
      const x=w*(j/3.5-1)+rng()*.004, y=h+rng()*.003;
      const z=d+.005*rng(), underside=h-.005-rng()*.013;
      const top=[x,y,z], base=[x*(.8+.2*rng()),underside,z];
      row.push([top,base]);
      const quad=(a,b,c,e,col)=>{
        triangle(a,b,c,col); triangle(a,c,e,col);
      };
      if (j) {
        const [left,lower]=row[j-1];
        if (prev) {
          quad(left,top,prev[j][0],prev[j-1][0],rng()<.35?0x698632:0x587926);
          quad(base,lower,prev[j-1][1],prev[j][1],0x6f4a2c);
        }
        if (i===0 || i===19) quad(left,lower,base,top,0x674324);
      }
      if (prev && (j===0 || j===7)) quad(top,base,prev[j][1],prev[j][0],0x69492b);
      for (let b=0;b<4;b++) {
        const u=x-rng()*.007,v=z-rng()*.005;
        triangle([u,y-.002,v],[u+.002,y-.002,v+.001],
          [u+.008*rng()-.004,y+.004+rng()*.009,v+.009*rng()],rng()<.4?0x688f27:0x91b843);
      }
      if (rng()<.6) triangle(base,[base[0]+.002,underside,z],[x-.005,underside-.012*rng(),z+.004],0xb39255);
    }
    prev=row;
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3)); g.computeVertexNormals();
  return g;
}

class CourseWear {
  constructor(world) {
    this.world=world; this.site=world.site;
    this.blocks=new Map(); this.cells=new Map(); this.history=[]; this.marks=[];
    this.time=Infinity;
    this.cuts={value:Array.from({length:4},()=>new THREE.Vector4())};
    const mat = new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.97});
    this.sods=new THREE.InstancedMesh(sod(),mat,80);
    this.sods.count=0; this.sods.frustumCulled=false;
    this.sods.receiveShadow=true; this.sods.castShadow=!world.q.flat;
    this.pose=new THREE.Object3D();
    world.scene.add(this.sods); world.gone.push(mat);
  }
  register(blocks,geo,size) {
    this.size=size;
    for (const b of blocks) {
      b.geo=geo;
      this.blocks.set(this.blockKey(b.x0,b.z0),b);
    }
  }
  blockKey(x,z) {
    return Math.floor((x-this.site.X0)/this.size)+4096*Math.floor((z-this.site.Z0)/this.size);
  }
  material(base) {
    const m = this.mat = base.clone();
    m.defines={...base.defines};
    m.onBeforeCompile = sh => {
      base.onBeforeCompile(sh);
      sh.vertexShader = 'attribute vec3 wear; varying vec3 vWear;\n'+
        sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = wear;');
      sh.fragmentShader = 'varying vec3 vWear;\n'+
        sh.fragmentShader.replace('if (rake > .01)', 'rake *= 1.-smoothstep(.01,.12,abs(vWear.x-1.)); if (rake > .01)')
        .replace('float roughnessFactor = mix(', `
          vec3 soilHue = vec3(.178,.087,.034) * vWear.z * (.68+.63*texture2D(turfN,wp.xz*3.).r);
          diffuseColor.rgb = mix(diffuseColor.rgb,soilHue,vWear.y)*vWear.x;
          float roughnessFactor = mix(`);
    };
    this.world.gone.push(m);
    // Warm this material alongside the ground instead of at first contact.
    const empty=new THREE.BufferGeometry();
    for (const attr of ['position','normal','wear']) empty.setAttribute(attr,new THREE.Float32BufferAttribute([],3));
    const proxy=new THREE.Mesh(empty,m);
    proxy.visible=false;
    this.world.scene.add(proxy);
  }
  // The same encoded brush drives live play, replays and a restored round.
  decode(row) {
    if (!Array.isArray(row) || row.length!==7 || !row.every(Number.isInteger)) return null;
    const [k,ms,X,Z,A,L,F]=row;
    if (k<0 || k>7 || L<1 || L>[200,300,300,300,50,125,800,800][k] || F<=0 || F>1200 || ms<0 || ms>120000) return null;
    const x=X*.001,z=Z*.001,a=A*.001,d=L*.0005,f=F*.001;
    if (x<this.site.X0 || z<this.site.Z0 || x>this.site.X0+this.site.W || z>this.site.Z0+this.site.D) return null;
    const w=[.041,.077,.055,.055,d*.86,.044,.021,.019][k];
    const sin=Math.sin(a), cos=Math.cos(a);
    const step=(k===PITCH?.00395:k>=FURROW?.0158:.0079)*(this.world.q.flat && k<PITCH?2:1);
    const rx=Math.abs(cos)*w*1.6+Math.abs(sin)*(d*1.35+.016);
    const rz=Math.abs(sin)*w*1.6+Math.abs(cos)*(d*1.35+.016);
    return { k,ms,x,z,a,d,w,f,sin,cos,rx,rz,step };
  }
  load(shots) {
    this.history=shots.slice(-80).map(shot=>Array.isArray(shot)?shot.slice(0,24).map(row=>this.decode(row)).filter(Boolean):[]);
    this.current=null; this.time=Infinity; this.redraw=true;
    // Rebuild the fine broken grass around each pitch crater after rejoining.
    const grounds=this.world.grounds;
    grounds.scars.length=0;
    grounds.dirty=true;
    for (const shot of this.history) for (const r of shot) {
      if (r.k===PITCH) grounds.land({p:r,lie:'green',speed:r.f/.045,direction:r.a});
    }
    grounds.flushMarks();
  }
  begin(at,heading,lie,type,power,golfer,high=0) {
    this.current=[]; this.marks=[]; this.time=0; this.trail=null;
    const a=Math.atan2(heading.x,heading.z), soft=sand(lie);
    if (soft || grass(lie)) {
      for (const [side,foot] of Object.entries(golfer.feet())) {
        const q = new THREE.Vector3(foot[0],0,foot[1]).applyQuaternion(golfer.group.quaternion).add(golfer.group.position);
        const t=this.site.ground(q.x,q.z).type;
        if (sand(t) || grass(t)) this.record(sand(t)?SOLE:STEP,0,q.x,q.z,
          golfer.group.rotation.y+(side==='L'?-.19:.09),.277,sand(t)?.96:t==='green'?.18:.39);
      }
    }
    if ((soft && type!=='putter') || (grass(lie) && lie!=='green' && ['iron','wedge'].includes(type) && high<=.38)) {
      const f=clamp(power*(1-high),.18,1.2), len=(soft?.255:.164)*Math.sqrt(f);
      const center=(soft?-.065:.028+Math.min(0,high)*.13)+len*.5;
      this.record(soft?BLAST:CUT,0,at.x+heading.x*center,at.z+heading.z*center,a,len,f);
    }
  }
  record(k,t,x,z,a,length,f) {
    const row=[k,mm(t),mm(x),mm(z),mm(angle(a)),mm(length),mm(f)];
    const brush=this.decode(row);
    if (!brush || this.marks.length>=24) return;
    this.marks.push(row); this.current.push(brush);
    this.redraw=true;
    return brush;
  }
  land(e) {
    const {x,z}=e.p;
    if (sand(e.lie) && e.speed>2) this.record(PLUG,e.t,x,z,e.direction||0,.11,clamp(e.speed*.06,.23,1));
    if (e.lie==='green' && e.speed>5 && !this.world.pins.some(p=>norm(x-p.pos.x,z-p.pos.z)<.095)) {
      const r=this.record(PITCH,e.t,x,z,e.direction||0,.042,clamp(e.speed*.045,.24,1));
      if (r) this.world.grounds.land({p:r,lie:'green',speed:r.f/.045,direction:r.a});
    }
    if (sand(e.lie)) this.trail={x,z,k:FURROW};
  }
  sample(ball) {
    this.time=ball.t;
    if (ball.state!=='roll' && ball.state!=='rest' && ball.state!=='holed') return;
    const {x,z}=ball.p, t=this.site.ground(x,z).type;
    const k=sand(t)?FURROW:grass(t)?ROLL:-1;
    if (k<0) { this.trail=null; return; }
    const prev=this.trail;
    if (!prev || prev.k!==k) { this.trail={x,z,k}; return; }
    const dx=x-prev.x,dz=z-prev.z,d=norm(dx,dz);
    if (d<.018 || (d<(k===FURROW?.13:.43) && ball.state==='roll')) return;
    this.trail={x,z,k};
    if (d>.8) return;
    // Keep a bounded section of the actual line in the direction of travel.
    // Reserve space for sand entry and the run-out, even after long drives.
    if (k===ROLL && this.marks.length>15) {
      // Preserve the last part of a long run without drawing a detached
      // dash just under the ball. Sparse marks in between aren't visible.
      const i=this.current.findIndex((r,i)=>i>7 && r.k===ROLL);
      if (i<0) return;
      this.current.splice(i,1); this.marks.splice(i,1);
    }
    this.record(k,ball.t,x-dx*.5,z-dz*.5,Math.atan2(dx,dz),d,k===FURROW?1:
      t==='rough'||t==='heavy'?.65:this.world.uni.dew.value>.1?.59:t==='green'?.16:.29);
  }
  finish() {
    this.history.push(this.current);
    this.current=null; this.time=Infinity; this.redraw=true;
    return this.marks;
  }
  replay(seconds) {
    if (seconds===Infinity) this.redraw=true;
    this.time=seconds;
  }
  animate(r,age,index) {
    const d=Math.sqrt(r.f), duration=.42*d, u=clamp(age/duration,0,1);
    const x=r.x+(r.sin*1.08+r.cos*.085)*r.f*u,z=r.z+(r.cos*1.08-r.sin*.085)*r.f*u;
    const g=this.site.ground(x,z);
    if (g.type==='water' && u===1) return index;
    const q=this.pose;
    q.position.set(x,g.h+.013*d+4.905*duration*duration*u*(1-u),z);
    q.quaternion.setFromUnitVectors(up,new THREE.Vector3(g.nx,g.ny,g.nz));
    q.rotateY(r.a+.6*u); q.rotateX(2*Math.PI*u); q.rotateZ(.13*u);
    q.scale.set(.7+.3*d,d,d); q.updateMatrix(); this.sods.setMatrixAt(index,q.matrix);
    return index+1;
  }
  update(cam) {
    const p=cam.position;
    if (!this.redraw && this.time===Infinity && this.eye && this.eye.distanceToSquared(p)<1) return;
    this.redraw=false;
    (this.eye??=p.clone()).copy(p);
    const nearby=[], cuts=[];
    let count=0;
    const collect=(list,time)=>{
      for (const r of list) {
        if (r.ms>time*1000) continue;
        const d=(r.x-p.x)**2+(r.z-p.z)**2;
        if (d>28*28) continue;
        if (r.k===CUT) {
          if (count<80) count=this.animate(r,time,count);
          cuts.push(r);
        }
        if (d < (r.k===STEP || r.k===ROLL ? 11*11 : 20*20)) {
          r.distance=d; nearby.push(r);
        }
      }
    };
    for (const batch of this.history) collect(batch,!this.current && batch===this.history.at(-1)?this.time:Infinity);
    if (this.current) collect(this.current,this.time);
    this.sods.count=count; this.sods.instanceMatrix.needsUpdate=true;
    const focus=this.world.uni.ball.value;
    cuts.sort((a,b)=>norm(a.x-focus.x,a.z-focus.z)-norm(b.x-focus.x,b.z-focus.z));
    this.cuts.value.forEach((v,i)=>{
      const r=cuts[i];
      if (r) v.set(r.x,r.z,r.sin*r.d,r.cos*r.d); else v.set(0,0,0,0);
    });
    nearby.sort((a,b)=>a.distance-b.distance);
    this.remesh(nearby.slice(0,this.world.q.flat?32:64));
  }
  remesh(brushes) {
    const pending=new Map(),s=this.site;
    for (const r of brushes) {
      const x0=r.x-r.rx, x1=r.x+r.rx,z0=r.z-r.rz,z1=r.z+r.rz;
      for (let x=x0;x<x1+this.size;x+=this.size) for (let z=z0;z<z1+this.size;z+=this.size) {
        const b=this.blocks.get(this.blockKey(x,z));
        if (!b) continue;
        const {st,n,start,geo}=b, i0=Math.max(0,Math.floor((x0-b.x0)/st)), j0=Math.max(0,Math.floor((z0-b.z0)/st));
        for (let j=j0;j<n && b.z0+j*st<z1;j++) for (let i=i0;i<n && b.x0+i*st<x1;i++) {
          const at=start+(j*n+i)*6, key=(b.x0+i*st)+','+(b.z0+j*st);
          if (!pending.has(key)) pending.set(key,{geo,at,brushes:[]});
          pending.get(key).brushes.push(r);
        }
      }
    }
    for (const [key,c] of this.cells) {
      const next=pending.get(key);
      if (next && next.brushes.length===c.brushes.length && next.brushes.every(r=>c.brushes.includes(r))) {
        pending.delete(key); continue;
      }
      c.geo.index.array.set(c.original,c.at);
      c.geo.index.addUpdateRange(c.at,6);
      c.geo.index.needsUpdate=true;
      c.mesh.removeFromParent(); c.mesh.geometry.dispose(); this.cells.delete(key);
    }
    for (const [key,c] of pending) {
      const index=c.geo.index;
      c.original=index.array.slice(c.at,c.at+6);
      const g=patch(c,c.brushes);
      // Degenerate the two coarse triangles only while the replacement exists.
      index.array.fill(c.original[0],c.at,c.at+6);
      index.addUpdateRange(c.at,6); index.needsUpdate=true;
      c.mesh=new THREE.Mesh(g,this.mat); c.mesh.receiveShadow=true;
      this.world.ground.add(c.mesh); this.cells.set(key,c);
    }
  }
}
window.CourseWear=CourseWear;
})();
