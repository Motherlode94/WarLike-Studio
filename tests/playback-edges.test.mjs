import test from 'node:test';
import assert from 'node:assert/strict';
import {AudioEngine,emptyProject} from '../dist/audio.js';

// Capture the real scheduler's linear Web Audio events, without a sound device.
function session() {
  const p=emptyProject(),track=p.tracks[0],buffer={duration:1};
  const e=new AudioEngine(()=>p,()=>new Map([['asset',{buffer}]])),sources=[];
  e.ctx={currentTime:0,
    createBufferSource(){
      const src={playbackRate:{value:1},connect(g){this.envelope=g.gain.events;},addEventListener(){},
        start(time,offset,duration){this.startAt=time;this.endAt=time+duration/this.playbackRate.value;},
        stop(time=0){this.endAt=time;}};
      sources.push(src);return src;
    },
    createGain(){
      const events=[],point=(v,t)=>events.push([t,v]);
      return {connect(){},gain:{events,setValueAtTime:point,linearRampToValueAtTime:point,
        cancelScheduledValues(t){while(events.length&&events.at(-1)[0]>=t)events.pop();}}};
    }};
  e.channels.set(track.id,{input:{}});e.loop=false;
  return {e,p,track,sources,buffer};
}
function near(a,b){assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);}
test('resuming a clip starts softly and preserves the original fade and gain',()=>{
  const {e,sources,buffer}=session();
  e.audioVoice(e.ctx,{},buffer,1,.2,.3,true,-6,'a',{elapsed:.2,total:.5,fadeOut:.05});
  const pts=sources[0].envelope;
  assert.equal(pts[0][1],0);near(pts[1][0],1.004);near(pts[1][1],1);
  near(pts.at(-2)[0],1.25);near(pts.at(-1)[1],0);
  near([...e.audioLevels.get('a')][0].gain.value,10**(-6/20));
});
test('short source at double speed fades at the actual end and keeps short clips audible',()=>{
  const {e,sources,buffer}=session();
  e.audioVoice(e.ctx,{},buffer,1,.992,.3,true,0,'a',{elapsed:.2,total:.5,rate:2});
  const src=sources[0];near(src.endAt,1.004);
  near(src.envelope.at(-1)[0],src.endAt);near(src.envelope.at(-1)[1],0);
  assert.ok(src.envelope.some(([,v])=>v>.9));
});
test('pause during a ramp preserves the current level and cancels future clips',()=>{
  const {e,sources,buffer}=session();
  for(const t of [1,2])e.audioVoice(e.ctx,{},buffer,t,0,.4,true,0,'a',{fadeIn:.1});
  e.ctx.currentTime=1.05;e.killVoices();
  const [a,b]=sources;near(a.endAt,1.054);near(a.envelope.at(-2)[1],.5);
  near(a.envelope.at(-1)[1],0);assert.ok(b.endAt<=b.startAt);
  assert.equal(e.voices.size,0);assert.equal(e.audioLevels.size,0);
});
test('loop cuts sustained audio before each restart, including multiple turns scheduled ahead',()=>{
  const {e,p,track,sources}=session();
  track.clips=[{id:'a',audioId:'asset',start:0,length:.5}];
  p.loopRange={start:1/16,end:2/16};e.loop=e.playing=true;e.startTime=.01-.125;
  e.scheduledStep=1;e.scheduleAutomation=()=>{};e.schedulePartialAudio(1);e.scheduler();
  assert.ok(sources.length>=3);
  for(let i=1;i<sources.length;i++){
    near(sources[i-1].endAt,sources[i].startAt);near(sources[i-1].envelope.at(-1)[1],0);
    near(sources[i].envelope[0][1],0);
  }
  e.ctx.currentTime=.05;e.killVoices();near(sources[0].endAt,.054);
});
test('offline rendering and explicit gapless clip boundaries retain their original gain',()=>{
  const {e,buffer,sources}=session();
  e.audioVoice(e.ctx,{},buffer,0,.2,.1,false,0,'a',{elapsed:.2,total:.5});
  e.audioVoice(e.ctx,{},buffer,0,0,.1,true,0,'a',{fadeIn:0,fadeOut:0});
  assert.ok(sources.every(src=>src.envelope.every(([,v])=>v===1)));
});
test('separate output underruns widen the next stable playback only, never a take',()=>{
  const {e}=session();
  e.ctx.playbackStats={underrunEvents:1};e.playbackBuffer=.1;e.ctxLatencyHint='stable';
  assert.equal(e.checkDropouts(),1);assert.equal(e.checkDropouts(),0);
  assert.equal(e.playbackBuffer,.1);
  e.ctx.playbackStats.underrunEvents=2;
  assert.equal(e.checkDropouts(),1);assert.equal(e.playbackBuffer,.2);
  assert.equal(e.latencySwitchPending('stable'),true);
  e.recordingTrackId='mic';assert.equal(e.latencySwitchPending('stable'),false);
  const {e:mic}=session();mic.ctxLatencyHint='interactive';mic.playbackBuffer=.1;
  mic.ctx.playbackStats={underrunEvents:6};mic.checkDropouts();
  assert.equal(mic.playbackBuffer,.1);
});
