// Playback survives a busy page: the scheduler (main thread) plans notes 0.45 s ahead during playback, so a
// 400 ms stall of the page (mixer, meters, plugin windows) no longer skips notes ("le son se coupe").
// Recording / live monitoring keep the short 0.14 s margin.
import assert from 'node:assert/strict';import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 const r=await page.evaluate(async()=>{
  const {AudioEngine,emptyProject,SCHEDULE_AHEAD_LIVE,SCHEDULE_AHEAD_PLAYBACK}=await import('/audio.js');
  // Every source start: how late it is against the audio clock (a late or skipped note is the audible cut).
  const late=[];const start=AudioScheduledSourceNode.prototype.start;AudioScheduledSourceNode.prototype.start=function(when=0,...a){if(when>0&&this.context instanceof AudioContext)late.push(this.context.currentTime-when);return start.call(this,when,...a);};
  const busy=ms=>{const end=performance.now()+ms;while(performance.now()<end){}};
  async function run(need,stallMs){
   const p=emptyProject();p.bpm=120;p.bars=8;const tr=p.tracks[0];tr.type='keys';tr.clips=[{id:'d',name:'d',start:0,length:8,patternSteps:128,notes:Array.from({length:128},(_,i)=>({id:'n'+i,step:i,midi:60+i%12,len:1,velocity:.7}))}];
   const engine=new AudioEngine(()=>p,()=>new Map());engine.latencyNeed=()=>need;await engine.init();await engine.ctx.resume();engine.loop=true;
   let underruns=0;engine.onAudioUnderrun=()=>underruns++;
   // Every step actually scheduled: a skipped note leaves a gap in this sequence (skips are silent otherwise).
   const steps=[],schedule=engine.scheduleStep.bind(engine);engine.scheduleStep=(ctx,channels,step,...rest)=>{steps.push(step);return schedule(ctx,channels,step,...rest);};
   await engine.play();await new Promise(r=>setTimeout(r,800));
   late.length=0;busy(stallMs);await new Promise(r=>setTimeout(r,600));const lateStarts=late.filter(x=>x>.005).length;
   const ahead=engine.scheduleAhead();engine.pause();await engine.ctx.close();let gaps=0;for(let i=1;i<steps.length;i++)if(steps[i]!==steps[i-1]+1)gaps+=steps[i]-steps[i-1]-1;return {underruns,ahead,lateStarts,starts:late.length,steps:steps.length,gaps};
  }
  return {live:SCHEDULE_AHEAD_LIVE,playback:SCHEDULE_AHEAD_PLAYBACK,playbackStall:await run('playback',400),liveStall:await run('interactive',400)};
 });
 console.log(JSON.stringify(r));
 assert.equal(r.playbackStall.ahead,.45);assert.equal(r.liveStall.ahead,.14);
 assert.ok(r.playbackStall.steps>12);assert.equal(r.playbackStall.gaps,0,'a 400 ms stall during playback: every step scheduled, none skipped');assert.equal(r.playbackStall.underruns+r.playbackStall.lateStarts,0);
 assert.ok(r.liveStall.gaps>0,'with the short live margin the same stall skips steps (the test sees the cut: '+r.liveStall.gaps+')');
 assert.deepEqual(errors,[]);console.log('PASS: playback rides through a 400 ms page stall; live margin unchanged');
}finally{await browser.close();}
