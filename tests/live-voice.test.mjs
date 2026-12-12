import test from 'node:test';
import assert from 'node:assert/strict';
import {AudioEngine} from '../dist/audio.js';
import {pluginDefaults} from '../dist/plugins.js';
function context(){
 const nodes=[],sources=[],ctx={currentTime:0,sampleRate:48000,nodes,sources};
 const param=()=>({value:0,setValueAtTime(v,t){this.value=v;},linearRampToValueAtTime(v,t){this.ramp=[v,t];},exponentialRampToValueAtTime(){},setTargetAtTime(){},cancelScheduledValues(){}});
 for(const kind of ['createOscillator','createBufferSource','createGain','createStereoPanner','createBiquadFilter','createWaveShaper','createDelay'])ctx[kind]=()=>{
  const listeners=[],n={kind,connect(){},disconnect(){this.disconnected=true;},start(){},stop(t){this.stopAt=t;},addEventListener(type,fn){if(type==='ended')listeners.push(fn);},end(){for(const fn of listeners)fn();}};
  for(const name of ['gain','frequency','detune','Q','pan','delayTime'])n[name]=param();nodes.push(n);if(['createOscillator','createBufferSource'].includes(kind))sources.push(n);return n;
 };
 ctx.createPeriodicWave=()=>({});ctx.createBuffer=(channels,length,rate)=>{const data=new Float32Array(length);return {duration:length/rate,length,sampleRate:rate,numberOfChannels:channels,copyToChannel(values){data.set(values);},getChannelData(){return data;}};};return ctx;
}
function engine(type='pad'){
 const ctx=context(),track={id:'played',type,instrument:pluginDefaults(type).instrument};
 const e=new AudioEngine(()=>({tracks:[track],masterVolume:0}),()=>new Map());e.ctx=ctx;e.channels.set(track.id,{input:ctx.createGain()});e.init=async()=>{};return {e,ctx,track};
}
test('live oscillators remain held beyond old preview and instrument duration caps',async()=>{
 for(const type of ['pad','keys','lead','exo','wlvirtual','wlimperial','hardiambient','hardireed','wlvox']){
  const {e,ctx,track}=engine(type);assert.equal(await e.noteOn('held',type,60,track.id,.8),true,type);
  assert.ok(ctx.sources.some(s=>s.stopAt>3600),type+' expires early');
  ctx.currentTime=35;e.noteOff('held');assert.equal(e.liveNotes.size,0);
  assert.ok(ctx.sources.every(s=>s.stopAt<40),type+' release does not stop every source');
  for(const source of ctx.sources)source.end();assert.ok(ctx.nodes.filter(n=>n.kind==='createGain').some(n=>n.disconnected));
 }
});
test('note off while the audio context initializes cancels the pending note',async()=>{
 const {e,ctx,track}=engine();let resume;e.init=()=>new Promise(resolve=>resume=resolve);
 const pending=e.noteOn('pending','pad',60,track.id);e.noteOff('pending');resume();assert.equal(await pending,false);assert.equal(ctx.sources.length,0);
});
test('imported note metadata cannot turn a scheduled note into a held runtime voice',()=>{
 const {e,ctx,track}=engine('lead');e.synth(ctx,ctx.createGain(),'lead',60,0,.4,true,track.instrument,1,null,{liveVoice:{}});
 assert.ok(ctx.sources.length>0);assert.ok(ctx.sources.every(s=>s.stopAt<3));
});
test('retrigger and polyphony limit release abandoned sources',async()=>{
 const {e,ctx,track}=engine('lead');await e.noteOn('same','lead',60,track.id);ctx.currentTime=1;
 const old=ctx.sources.slice();await e.noteOn('same','lead',60,track.id);assert.ok(old.every(s=>s.stopAt<1.1));
 for(let i=0;i<36;i++)await e.noteOn('key:'+i,'lead',48+i,track.id);
 assert.equal(e.liveNotes.size,32);e.stopLiveNotes();assert.equal(e.liveNotes.size,0);assert.ok(ctx.sources.every(s=>s.stopAt<1.1));
});
