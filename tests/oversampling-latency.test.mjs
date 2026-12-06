import test from 'node:test';import assert from 'node:assert/strict';
import {oversampleFrames,dryAlignment,oversamplingCompensated,OVERSAMPLING_REVISION} from '../dist/oversampling-latency.js';
import {effectLatency} from '../dist/dynamics-timing.js';
import {compensationDelays,routingLatency} from '../dist/studio-model.js';
import {DSP_REVISION} from '../dist/filter-q.js';
test('oversampled shapers declare their delay from DSP revision 4; older sessions keep 0',()=>{
 assert.ok(DSP_REVISION>=OVERSAMPLING_REVISION);
 for(const [id,mode] of [['color','2x'],['ember','4x'],['circuitcolor','2x'],['harditape','2x'],['voxwarm','4x'],['forgeclip','4x'],['forgeinflate','4x'],['forgeheat','4x']]){
  assert.equal(effectLatency(id,48000,DSP_REVISION),oversampleFrames(mode)/48000,id);
  assert.equal(effectLatency(id+'__2',44100,DSP_REVISION),oversampleFrames(mode)/44100,'second instance of '+id);
  for(const old of [undefined,1,2,3])assert.equal(effectLatency(id,48000,old),0,id+' revision '+old);
 }
 // AE.03: EMBER was 2x through revision 8.
 for(const r of [4,8])assert.equal(effectLatency('ember',48000,r),oversampleFrames('2x')/48000,'EMBER revision '+r);
 assert.equal(oversampleFrames('2x'),128);assert.equal(oversampleFrames('4x'),192);assert.equal(oversampleFrames('none'),0);
 // Other processors are unchanged by the revision.
 assert.equal(effectLatency('glue',48000,DSP_REVISION),effectLatency('glue',48000,1));
});
test('dry paths are delayed only in revision 4 sessions',()=>{
 assert.equal(dryAlignment({__dspRevision:DSP_REVISION,sampleRate:48000},'4x'),192/48000);
 assert.equal(dryAlignment({__dspRevision:3,sampleRate:48000},'4x'),0);assert.equal(dryAlignment({sampleRate:48000},'2x'),0);
 assert.equal(oversamplingCompensated({__dspRevision:4}),true);assert.equal(oversamplingCompensated({}),false);
});
test('delay compensation aligns a track behind FORGE CLIP, only in revision 4 sessions',()=>{
 const tracks=[{id:'a',type:'audio',inserts:['forgeclip'],effects:{forgeclip:{enabled:true}},output:'master'},{id:'b',type:'audio',inserts:[],effects:{},output:'master'}];
 assert.equal(compensationDelays(tracks,48000,DSP_REVISION).get('b'),192/48000);assert.equal(routingLatency(tracks,48000,DSP_REVISION),192/48000);
 assert.equal(compensationDelays(tracks,48000,3).get('b'),0);assert.equal(compensationDelays(tracks,48000).get('b'),0);
});
test('the master rack declares the oversampling delay of its modules in revision 4 sessions',async()=>{
 const {masterRackLatency}=await import('../dist/master-rack-model.js');
 const rack={inserts:['color'],color:{enabled:true},splits:{}};
 assert.equal(masterRackLatency(rack,48000,DSP_REVISION),128/48000);assert.equal(masterRackLatency(rack,48000,3),0);assert.equal(masterRackLatency(rack,48000),0);
});
