// node tests/voices.test.cjs [game URL] with Chrome and Playwright. Isolated save and muted output.
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
(async () => {
  const browser = await chromium.launch({channel:'chrome',args:['--use-angle=d3d11','--ignore-gpu-blocklist','--mute-audio']});
  const p = await browser.newPage({ viewport:{width:1024,height:720} });
  const errors = [];
  try {
    p.on('pageerror',e=>errors.push(e.message));
    p.on('requestfailed',r=>{if(/voice-/.test(r.url()))errors.push(r.url())});
    await p.addInitScript(() => {
      localStorage.setItem('lojko-range-v1',JSON.stringify({quality:'low',assist:'normal',talk:true,asked:true}));
      window.starts=[];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args) {
        const caption=document.querySelector('#caption');
        if(caption?.classList.contains('on') && this.buffer) starts.push([caption.textContent,this.buffer.duration,this.context.state]);
        return start.apply(this,args);
      };
    });
    await p.goto(process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await p.waitForFunction(()=>window.GAME && window.Commentary?.ready('range') && !document.body.classList.contains('loading'), null, {timeout:120000});
    await p.click('[data-open=practice]'); await p.click('[data-mode=practice]');
    await p.waitForFunction(()=>window.starts.length>0, null,{timeout:15000});
    // Drive the normal meter at low power. Fix only the booth's random choice
    // so we can check the delivery of both halves of the Graham joke.
    await p.waitForFunction(() => GAME.S.state === 'address' && Commentary.ready('core'));
    await p.evaluate(() => {
      Commentary.env.rnd = () => .01;
      const press = () => window.dispatchEvent(new KeyboardEvent('keydown', {key: ' '}));
      press();
      const timer = setInterval(() => {
        if (GAME.meter?.phase === 1 && GAME.meter.p > .3) press();
        if (GAME.meter?.phase === 2 && GAME.S.dt >= 0) {
          clearInterval(timer);
          press();
        }
      }, 5);
    });
    await p.waitForFunction(() => GAME.S.shots.length > 0, null, {timeout:60000});
    await p.waitForFunction(() => starts.some(([line]) => line.includes('Yikes')), null, {timeout:12000});
    const shot=await p.evaluate(()=>({yards:GAME.S.shots[0].total,lines:starts.map(e=>e[0])}));
    console.log('Short shot',shot);
    assert.ok(shot.yards < 98 && shot.lines.some(t=>t.includes('grandson Graham could have hit it further')));
    const result=await p.evaluate(async()=>{
      const C=Commentary;
      const initial=Object.keys(VOICES);
      C.say('swing');
      await Promise.all(['gillespie','pebble','pine'].map(id=>C.preload('course',id)));
      const clips=Object.values(VOICES).flatMap(p=>Object.values(p.clips));
      const bad=[];
      let maxDiff=0;
      for(let i=0;i<clips.length;i+=8) {
        await Promise.all(clips.slice(i,i+8).map(async clip=>{
          try {
            const a=await C.env.fetch(clip), x=a.getChannelData(0);
            const diff=Math.abs(a.duration-clip[2]);
            maxDiff=Math.max(maxDiff,diff);
            if(!x.some(s=>Math.abs(s)>.02)||diff>.16||a.numberOfChannels!==1) bad.push([clip[1],clip[2],a.duration]);
          } catch {bad.push([clip[1],'decode failed']);}
        }));
      }
      return {initial,all:Object.keys(VOICES),clips:clips.length,bad,maxDiff,starts:starts.slice(0,2)};
    });
    console.log('Decoded',JSON.stringify(result));
    assert.equal(result.starts[0][2],'running');
    assert.match(result.starts[0][0],/Rupert|Walt/);
    assert.ok(!result.initial.includes('play'));
    assert.equal(result.all.length,8);
    assert.equal(result.bad.length,0);
    await p.evaluate(()=>{ Commentary.say('swing'); Commentary.say('welcome',{course:'pine',mode:'course'}); });
    await p.waitForFunction(()=>starts.some(([text])=>text.includes('Pine Knolls')),null,{timeout:12000});
    await p.evaluate(()=>{Commentary.say('swing');Commentary.say('result',{mode:'course',course:'pine',quality:'poor',ob:true});});
    await p.waitForFunction(()=>starts.some(([text])=>/bounds|stake|out of play|over the line|property|off the course|that's out/i.test(text)),null,{timeout:10000});
    const finish=await p.evaluate(()=>{Commentary.enable(false); return {calls:starts.slice(-2),clear:!document.querySelector('#caption').classList.contains('on'),quiet:!Commentary.busy};});
    console.log('In-game',JSON.stringify(finish));
    assert.ok(finish.quiet&&finish.clear);
    assert.deepEqual(errors,[]);
  } catch (err) {
    console.error('Browser errors',errors,await p.evaluate(()=>({calls:window.starts,state:window.GAME?.S.state})));
    throw err;
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
