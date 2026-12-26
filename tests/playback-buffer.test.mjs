import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {AudioEngine,emptyProject,latencyHintFor,PLAYBACK_BUFFER,PLAYBACK_BUFFER_MAX} from '../dist/audio.js';
const engine=()=>{const p=emptyProject(),e=new AudioEngine(()=>p,()=>new Map());e.playbackBuffer=PLAYBACK_BUFFER;return e;};
test('listening asks for a real buffer; recording keeps the small one',()=>{
 assert.equal(latencyHintFor('stable'),.1);assert.equal(latencyHintFor('stable',.2),.2);assert.equal(latencyHintFor('interactive'),'interactive');assert.equal(latencyHintFor('playback'),'playback');
});
test('an armed track does not put listening on the recording buffer',async()=>{
 const source=await readFile(new URL('../dist/app.js',import.meta.url),'utf8'),line=source.split('\n').find(l=>l.startsWith('engine.latencyNeed='));
 const need=new Function('engine','recording','recordFinalizing','micPending','project','selectedTrack',line+'return engine.latencyNeed();');
 const session=(extra={},type='audio')=>({tracks:[{id:'a',type,recordArm:true}],...extra});
 assert.equal(need({},null,false,false,session(),'a'),'stable');
 assert.equal(need({},{},false,false,session(),'a'),'interactive');assert.equal(need({},null,false,true,session(),'a'),'interactive');
 assert.equal(need({},null,false,false,session({audioSetup:{monitor:true}}),'a'),'interactive');
 assert.equal(need({},null,false,false,session({},'keys'),'a'),'playback','an instrument played live');
});
test('dropouts counted by the browser widen the next playback, once',()=>{
 const e=engine();e.ctxLatencyHint='stable';e.ctx={state:'running',playbackStats:{underrunEvents:0}};
 assert.equal(e.checkDropouts(),0);e.ctx.playbackStats.underrunEvents=5;assert.equal(e.checkDropouts(),5);assert.equal(e.playbackBuffer,PLAYBACK_BUFFER_MAX);
 e.latencyNeed=()=>'stable';assert.equal(e.latencySwitchPending(),true);assert.equal(e.checkDropouts(),0,'counted once');
 const old=engine();old.ctx={state:'running'};assert.equal(old.checkDropouts(),0,'a browser without statistics');
});
test('the playhead follows what is heard, not what is queued',()=>{
 const e=engine();e.playing=true;e.loop=false;e.ctx={currentTime:10,outputLatency:.1};e.playStartAt=0;e.startTime=0;
 assert.ok(Math.abs(e.getPosition()-e.getHeardPosition()-.1/e.stepDuration)<1e-9);
 e.recordingTrackId='a';assert.equal(e.getHeardPosition(),e.getPosition());
});
