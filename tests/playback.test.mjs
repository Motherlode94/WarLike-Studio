import test from 'node:test';
import assert from 'node:assert/strict';
import {AudioEngine,emptyProject} from '../dist/audio.js';
test('waking from a background tab skips overdue events instead of scheduling a backlog',()=>{
 const p=emptyProject(),e=new AudioEngine(()=>p,()=>new Map());e.ctx={currentTime:3600};e.playing=true;e.latencyNeed=()=>'interactive';// the 0.14 s live margin these counts assume
 e.startTime=0;e.scheduledStep=0;e.loop=true;
 let scheduled=0,resumed=0;e.scheduleStep=()=>{if(++scheduled>4)throw Error('unbounded backlog');};e.schedulePartialAudio=()=>resumed++;e.scheduleAutomation=()=>{};
 e.scheduler();assert.ok(scheduled<=2);assert.equal(resumed,1);assert.equal(e.voices.size,0);
});
test('changing sessions clears PAT and clip auditions and disposes every previous channel',()=>{
 const p=emptyProject(),e=new AudioEngine(()=>p,()=>new Map());e.patternMode='old';e.clipPreview={trackId:'old'};let disposed=0;e.channels.set('old',{});e.graph={};e.disposeChannel=()=>disposed++;e.resetSession();
 assert.equal(e.playing,false);assert.equal(e.patternMode,null);assert.equal(e.clipPreview,null);assert.equal(e.position,0);assert.equal(e.channels.size,0);assert.equal(disposed,1);
});
test('voice cleanup waits for all sources and releases the velocity and envelope nodes',()=>{
 const e=new AudioEngine(()=>emptyProject(),()=>new Map());let disconnected=0;const scope=e.voiceScope({createGain:()=>({disconnect(){disconnected++;}})});scope.node('createGain');scope.node('createGain');
 const listeners=[];for(let i=0;i<2;i++)scope.watch({addEventListener:(event,cb)=>listeners.push(cb)});
 listeners[0]();assert.equal(disconnected,0);listeners[1]();assert.equal(disconnected,2);
});
test('concurrent audio initialisation shares one operation and retries after a failure',async()=>{
 const e=new AudioEngine(()=>emptyProject(),()=>new Map());let calls=0,release;e.initialiseContext=()=>{calls++;return new Promise(resolve=>release=resolve);};
 const a=e.init(),b=e.init();assert.equal(calls,1);release('ready');assert.deepEqual(await Promise.all([a,b]),['ready','ready']);
 e.initialiseContext=async()=>{throw Error('audio unavailable');};await assert.rejects(e.init(),/audio unavailable/);
 e.initialiseContext=async()=> 'recovered';assert.equal(await e.init(),'recovered');
});
test('stop during pending initialisation cancels playback before loading instruments',async()=>{
 const e=new AudioEngine(()=>emptyProject(),()=>new Map());let release,prepared=0;e.init=()=>new Promise(resolve=>release=resolve);e.prepareInstruments=async()=>prepared++;
 const pending=e.play();e.stop();release();await pending;assert.equal(prepared,0);assert.equal(e.playing,false);assert.equal(e.position,0);
});


test('short scheduler stalls keep sustaining voices and skip overdue drum attacks',()=>{
 const p=emptyProject(),e=new AudioEngine(()=>p,()=>new Map());e.ctx={currentTime:.37};e.playing=true;e.startTime=0;e.scheduledStep=0;e.loop=true;
 let stopped=0;const tail={stop(){stopped++;}};e.voices.add(tail);
 const scheduled=[],underruns=[];e.scheduleStep=(...args)=>scheduled.push(args);e.scheduleAutomation=()=>{};e.onAudioUnderrun=x=>underruns.push(x);
 e.scheduler();
 assert.equal(stopped,0,'a 370ms main-thread stall must not cut a sustained audio clip');
 assert.equal(e.voices.has(tail),true);
 assert.equal(underruns.length,1);assert.equal(underruns[0].hardRecovery,false);
 assert.equal(e.audioUnderruns,1);
 assert.ok(scheduled.length>=1);
 assert.ok(scheduled.every(args=>args[3]>=e.ctx.currentTime+.004-1e-9),'never fire a late event in the past');
 assert.ok(scheduled.every(args=>args[5]>=e.ctx.currentTime+.004-1e-9),'pass minimumTime to the per-note scheduler');
});

test('small late events are skipped rather than played as an immediate burst',()=>{
 const p=emptyProject(),e=new AudioEngine(()=>p,()=>new Map());e.ctx={currentTime:.124};e.playing=true;e.latencyNeed=()=>'interactive';// the 0.14 s live margin these counts assume
 e.startTime=0;e.scheduledStep=0;e.loop=true;
 const scheduled=[];e.scheduleStep=(...args)=>scheduled.push(args);e.scheduleAutomation=()=>{};
 e.scheduler();
 assert.equal(scheduled.length,1);
 assert.equal(scheduled[0][2],2,'both past note-on steps must be skipped');
 assert.ok(scheduled[0][3]>.124);
});

test('large background wake-up bounds backlog and reports hard recovery',()=>{
 const p=emptyProject(),e=new AudioEngine(()=>p,()=>new Map());e.ctx={currentTime:100};e.playing=true;e.startTime=0;e.scheduledStep=0;e.loop=true;
 const events=[];let resumed=0;e.onAudioUnderrun=e=>events.push(e);e.scheduleStep=()=>{};e.schedulePartialAudio=()=>resumed++;e.scheduleAutomation=()=>{};
 e.scheduler();assert.equal(events.length,1);assert.equal(events[0].hardRecovery,true);assert.equal(resumed,1);
 assert.equal(e.audioUnderruns,1);
});

test('without loop, the transport stops at the audible end, not when the last step is scheduled',()=>{
 const p=emptyProject();p.bars=1;p.bpm=120;const e=new AudioEngine(()=>p,()=>new Map());e.playing=true;e.startTime=0;e.loop=false;e.scheduledStep=16;
 let paused=0,ended=0;e.pause=()=>{paused++;e.playing=false;};e.onEnded=()=>ended++;e.scheduleStep=()=>{};e.scheduleAutomation=()=>{};
 e.ctx={currentTime:1.7};e.scheduler();assert.equal(paused,0,'0.3 s before the end: the scheduled notes keep playing');
 e.ctx={currentTime:2.001};e.scheduler();assert.equal(paused,1);assert.equal(ended,1);
});
test('Clean idle shortcut waits again after a character mode wrote the look-ahead line',async()=>{
 const {StereoCompressor}=await import('../dist/compressor-dsp.js');const c=new StereoCompressor(48000);
 for(let i=0;i<c.delayFrames+10;i++)c.process(0,0,-20,3,6,.02,.18);assert.ok(c.idle());
 for(let i=0;i<20;i++)c.process(.001,.001,-20,3,6,.02,.18,undefined,1);assert.equal(c.idle(),false,'FET wrote audio into the line');
});

test('song without loop resumes the remaining long audio clip after a stall',()=>{
 const p=emptyProject();p.bars=32;p.bpm=120;const e=new AudioEngine(()=>p,()=>new Map());
 e.ctx={currentTime:12.03};e.startTime=0;e.scheduledStep=0;e.playing=true;e.loop=false;
 let stopped=0;e.voices.add({stop(){stopped++;}});let resumed;
 e.schedulePartialAudio=position=>resumed=position;e.scheduleAutomation=()=>{};const steps=[];e.scheduleStep=(...a)=>steps.push(a);
 e.scheduler();
 assert.equal(stopped,1);assert.ok(Math.abs(resumed-96.24)<.00001);
 assert.ok(steps.every(a=>a[3]>=12.034));assert.ok(e.playing);
 assert.ok(e.startTime+resumed*e.stepDuration>=12.06-1e-8);
});
test('a late callback after the end of a non-looping song does not restart audio',()=>{
 const p=emptyProject();p.bars=1;p.bpm=120;const e=new AudioEngine(()=>p,()=>new Map());
 e.ctx={currentTime:10};e.playing=true;e.startTime=0;e.scheduledStep=0;e.loop=false;
 e.schedulePartialAudio=()=>assert.fail('must not restart finished audio');e.scheduleStep=()=>assert.fail('must not schedule beyond the end');e.scheduler();
 assert.equal(e.playing,false);assert.equal(e.position,0);
});
test('buffer mode rebuild preserves song position, pattern mode and pending play request',async()=>{
 const e=new AudioEngine(()=>emptyProject(),()=>new Map());e.ctx={state:'running',close:async()=>{}};e.ctxLatencyHint='interactive';e.position=48;e.patternMode='pattern';e.playRequest=8;
 assert.equal(await e.ensureLatency('playback'),true);assert.equal(e.position,48);assert.equal(e.patternMode,'pattern');assert.equal(e.playRequest,8);
});
