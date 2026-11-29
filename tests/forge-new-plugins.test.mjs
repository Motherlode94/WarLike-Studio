import test from 'node:test';
import assert from 'node:assert/strict';
import {effectLatency} from '../dist/dynamics-timing.js';
import {clipTransfer,inflateTransfer} from '../dist/forge-audio.js';
test('latency reported to the mixer for CLEAN (1024 frames) and LOFI (6 ms)',()=>{
 assert.equal(effectLatency('forgeclean',48000),1024/48000);assert.equal(effectLatency('forgeclean__2',44100),1024/44100);
 assert.equal(effectLatency('forgelofi',48000),288/48000);assert.equal(effectLatency('forgeclip',48000),0);
});
test('clip transfer: identity under the knee, never above full scale, monotonic',()=>{
 for(const w of [0,.1,.5]){let last=-Infinity;for(let u=-3;u<=3;u+=.001){const y=clipTransfer(u,w);assert.ok(Math.abs(y)<=1+1e-9);assert.ok(y>=last-1e-12);last=y;}assert.equal(clipTransfer(.4,w),.4);}
});
test('inflate transfer: unity at 0 and ±1, lifts mid levels, clip holds full scale',()=>{
 for(const c of [-50,0,50]){assert.ok(Math.abs(inflateTransfer(1,1,c,true)-1)<1e-9);assert.ok(inflateTransfer(.3,1,c,true)>.3);assert.equal(inflateTransfer(.3,0,c,true),.3);assert.equal(inflateTransfer(1.5,1,c,true),1);assert.equal(inflateTransfer(1.5,1,c,false),1.5);}
});
test('FORGE ALTER reports its 2048-frame STFT latency',()=>{assert.equal(effectLatency('forgealter',48000),2048/48000);assert.equal(effectLatency('forgealter__3',44100),2048/44100);});
test('FORGE TUNE follows the session key by default, explicit key/scale win',async()=>{
 const {tuneKeyScale}=await import('../dist/forge-audio.js'),{FORGE_EFFECTS}=await import('../dist/forge-pack.js');
 const def=Object.fromEntries(FORGE_EFFECTS.forgetune.controls.map(c=>[c.key,c.default]));
 assert.deepEqual(tuneKeyScale(def,{key:7,scale:'major'}),{key:7,scale:1});
 assert.deepEqual(tuneKeyScale(def,null),{key:9,scale:0});
 assert.deepEqual(tuneKeyScale({...def,key:2,scale:2},{key:7,scale:'major'}),{key:2,scale:2});
 assert.equal(effectLatency('forgetune',48000),2048/48000);
});
test('Low Latency Monitoring bypasses only latent inserts, on a copy',async()=>{
 const {latentInserts,lowLatencyEffects}=await import('../dist/dynamics-timing.js');
 const tr={inserts:['forgetune','glue','forgeclean',null,'forgealter__2'],effects:{forgetune:{enabled:true},glue:{enabled:true},forgeclean:{enabled:false},forgealter__2:{enabled:true}}};
 assert.deepEqual(latentInserts(tr,48000),['forgetune','forgealter__2']);
 const e=lowLatencyEffects(tr,48000);assert.equal(e.forgetune.enabled,false);assert.equal(e.glue.enabled,true);assert.equal(tr.effects.forgetune.enabled,true,'session untouched');
 assert.equal(lowLatencyEffects({inserts:['glue'],effects:{glue:{enabled:true}}}).glue.enabled,true);
});
