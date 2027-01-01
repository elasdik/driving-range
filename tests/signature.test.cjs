// Exercise the actual course loader, render all three landmarks, inspect
// terrain before/after a stroke, then rebuild the world from the saved round.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs');
const url = process.argv[2] || require('node:url').pathToFileURL(path.resolve(__dirname,'../index.html')).href;
(async()=>{
  const browser = await chromium.launch({channel:'chrome',args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
  try {
    const p = await browser.newPage({viewport:{width:1280,height:720},serviceWorkers:'block'});
    const errors=[];
    p.on('pageerror',e=>{errors.push(e.message); console.error(e.message);});
    p.on('console',m=>{if (/shader error|WebGL: INVALID|CONTEXT_LOST/i.test(m.text())) {
      errors.push(m.text().slice(-650)); console.error(errors.at(-1));
    }});
    await p.addInitScript(q=>localStorage.setItem('lojko-range-v1',JSON.stringify({
      v:4,asked:true,quality:q,season:'spring',seasonPick:true,time:'afternoon',
      talk:false,weather:'sunny',wind:'light',nine:false
    })),process.env.LEVEL || 'high');
    await p.goto(url);
    const wait = fn=>p.waitForFunction(fn,null,{timeout:90000});
    await wait(()=>window.GAME && !document.body.classList.contains('loading'));
    const tee = async()=>{
      await wait(()=>GAME.S.state==='fly');
      await p.click('#introSkip');
      await wait(()=>GAME.S.state==='address');
    };
    const picture = async name=>{
      if (!process.env.SHOTS) return;
      const data=await p.evaluate(name=>{
        const {S,W,R,cam,site}=GAME, c=cam.clone();
        const v=(...a)=>new THREE.Vector3(...a);
        const green=v(S.pin.x,S.pin.h,S.pin.z), tee=S.at.clone();
        const lens=(eye,focus,angle)=>{
          c.position.copy(eye); c.lookAt(focus); c.fov=angle; c.near=.014;
          c.updateProjectionMatrix(); c.updateMatrixWorld();
        };
        if (name==='bridge') lens(v(-17,51.2,-101),v(-26.5,50,-93.6),29);
        else if (name==='reef') lens(green.clone().add(v(-10,6,-3)),v(43,2,-153),28);
        else if (name.startsWith('green')) lens(green.clone().add(v(11,7,34)),green,37);
        else if (['cut','sand','foot'].includes(name)) {
          const r=W.wearLayer.history.at(-1).find(b=>b.k===({cut:0,sand:1,foot:2})[name]);
          const target=v(r.x,site.height(r.x,r.z),r.z);
          lens(target.clone().add(v(.46,.49,.62)),target,31);
        } else lens(tee.add(v(0,1.6,1)),green,15);
        GAME.stage.visible=false;
        W.update(.01,c,S.wind);
        W.grounds.refresh=0;
        W.grounds.mirror(c,1);
        R.render(W.scene,c); GAME.stage.visible=true;
        return R.domElement.toDataURL('image/jpeg',.95);
      },name);
      fs.writeFileSync(path.join(process.env.SHOTS,name+'.jpg'),Buffer.from(data.split(',')[1],'base64'));
    };
    for (const [id,n] of [['augusta',12],['sawgrass',17],['pebble',7]]) {
      await p.click('#play button'); await p.selectOption('#courses',id);
      await p.click('[data-act=start]'); await tee();
      await p.evaluate(n=>{GAME.round.n=n;GAME.loadHole();},n);
      await tee();
      assert.ok(await p.evaluate(()=>!!GAME.W.signature));
      await picture(id); await picture('green-'+id);
      if (id==='pebble') await picture('reef');
      if (id==='augusta') {
        await picture('bridge');
        const strike = async lie => p.evaluate(lie=>{
          const {W,S,site}=GAME;
          if (lie==='sand') {
            let at;
            for (let d=5;d<32 && !at;d+=.5) for (let a=0;a<6.28;a+=.08) {
              const x=S.pin.x+d*Math.cos(a),z=S.pin.z+d*Math.sin(a);
              if (site.ground(x,z).ny>.985 && [[0,0],[1,0],[-1,0],[0,1],[0,-1]].every(([u,v])=>site.ground(x+u,z+v).type==='sand')) {
                at={x,z,lie}; break;
              }
            }
            if (!at) throw Error('No flat sand');
            S.next=at; S.stroke=1; GAME.ready();
          }
          S.club=Golf.CLUBS.find(c=>c.id===(lie==='sand'?'54':'7i'));
          S.aim=0; GAME.place(); S.bar=S.power=.95;
          S.out={power:.95,pace:1,face:0,path:0,toe:0,high:-.14,height:0,aim:0,lie};
          GAME.strike(); S.skip=true;
          for (let i=0;i<145 && S.state==='flight';i++) GAME.frame(1/60);
          const b=W.wearLayer, row=GAME.round.wear[S.hole.n].at(-1);
          const camera={position:S.at.clone().add(new THREE.Vector3(0,1,1))};
          b.update(camera);
          const nodes=Array.from(b.cells.values()).map(c=>c.mesh.geometry.attributes.position.count);
          b.replay(-.1); b.update(camera);
          const hidden=Array.from(b.cells.values()).every(c=>c.brushes.every(r=>!b.history.at(-1).includes(r)));
          b.replay(Infinity); b.update(camera);
          return [row.map(r=>r[0]),nodes.length,hidden,b.sods.count];
        },lie);
        const a=await strike('tee');
        assert.ok(a[0].includes(0) && a[1] && a[2] && a[3]===1,JSON.stringify(a));
        await picture('cut');
        const impact = await p.evaluate(capture=>{
          const {W,cam,R,S}=GAME, layer=W.wearLayer;
          document.getElementById('replayShot').click();
          const count=layer.history.length;
          let frame;
          for (let i=0;i<160;i++) {
            GAME.frame(.04);
            if (layer.sods.count && cam.position.distanceTo(S.at)<2) {
              frame=capture?R.domElement.toDataURL('image/jpeg',.95):true;
              break;
            }
          }
          document.getElementById('replayStop').click();
          return count===layer.history.length && frame;
        },!!process.env.SHOTS);
        assert.ok(impact,'slow motion shows the divot without duplicating damage');
        if (process.env.SHOTS) fs.writeFileSync(path.join(process.env.SHOTS,'impact.jpg'),Buffer.from(impact.split(',')[1],'base64'));
        const b=await strike('sand');
        assert.ok(b[0].includes(1) && b[0].includes(2) && b[1] && b[2],JSON.stringify(b));
        await picture('sand');
        await picture('foot');
        await p.evaluate(()=>{GAME.loadHole();}); await tee();
        assert.deepEqual(await p.evaluate(()=>GAME.W.wearLayer.history.map(row=>row.map(r=>r.k))),[a[0],b[0]]);
        await p.evaluate(()=>GAME.setSeason('fall'));
        assert.equal(await p.evaluate(()=>GAME.W.season.key),'fall');
      }
      await p.evaluate(()=>GAME.title());
      console.log(id,n,'passed');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
