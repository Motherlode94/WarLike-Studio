import test from 'node:test';
import assert from 'node:assert/strict';
import {loopPasses,commitOrder,sliceBuffer} from '../dist/loop-record.js';
import {recordingSettings} from '../dist/recording.js';
import {audibleIds} from '../dist/studio-model.js';

test('a continuous capture is cut at every loop point',()=>{
 assert.deepEqual(loopPasses(3000,1000),[{index:0,from:0,to:1000,complete:true},{index:1,from:1000,to:2000,complete:true},{index:2,from:2000,to:3000,complete:true}]);
});
test('non-integer pass lengths never drift: boundaries are rounded from the start',()=>{
 const passes=loopPasses(441000,61052.63);
 assert.equal(passes.length,8);
 assert.equal(passes[6].from,Math.round(6*61052.63));
 assert.ok(passes.slice(0,7).every(p=>p.complete));
 for(let i=1;i<passes.length;i++)assert.equal(passes[i].from,passes[i-1].to,'no gap and no overlap');
});
test('input latency is skipped once, so each pass starts on the loop start',()=>{
 const passes=loopPasses(2600,1000,{offsetFrames:100,minFrames:400});
 assert.deepEqual(passes.map(p=>[p.from,p.to,p.complete]),[[100,1100,true],[1100,2100,true],[2100,2600,false]]);
});
test('a short last pass is dropped, a long one is kept as partial, a lone short take is kept',()=>{
 assert.equal(loopPasses(2200,1000,{minFrames:400}).length,2);
 assert.equal(loopPasses(2500,1000,{minFrames:400}).at(-1).complete,false);
 assert.deepEqual(loopPasses(300,1000,{minFrames:400}),[{index:0,from:0,to:300,complete:false}]);
 assert.deepEqual(loopPasses(0,1000),[]);assert.deepEqual(loopPasses(1000,0),[]);
});
test('the last complete pass ends on the track; an unfinished pass stays an alternate take',()=>{
 const passes=loopPasses(3500,1000,{minFrames:400});
 assert.deepEqual(commitOrder(passes).map(p=>p.index),[0,1,3,2]);
 assert.deepEqual(commitOrder(loopPasses(3000,1000)).map(p=>p.index),[0,1,2]);
 assert.deepEqual(commitOrder(loopPasses(500,1000)).map(p=>p.index),[0]);
});
test('slices copy every channel',()=>{
 const make=(channels,length,sampleRate)=>{const data=Array.from({length:channels},()=>new Float32Array(length));return {numberOfChannels:channels,length,sampleRate,getChannelData:c=>data[c]};};
 const ctx={createBuffer:make},source=make(2,10,48000);source.getChannelData(0).set([0,1,2,3,4,5,6,7,8,9]);source.getChannelData(1).set([9,8,7,6,5,4,3,2,1,0]);
 const out=sliceBuffer(ctx,source,3,7);
 assert.deepEqual([...out.getChannelData(0)],[3,4,5,6]);assert.deepEqual([...out.getChannelData(1)],[6,5,4,3]);assert.equal(out.sampleRate,48000);
});
test('Loop Record is stored only when on',()=>{
 assert.equal('loopRecord' in recordingSettings({}),false);
 assert.equal(recordingSettings({loopRecord:true}).loopRecord,true);
 assert.equal('loopRecord' in recordingSettings({loopRecord:'yes'}),false);
});
test('Solo Safe: a safed track and the bus it feeds stay audible under another solo',()=>{
 const tracks=[{id:'lead',type:'audio',solo:true,output:'master'},{id:'kick',type:'drums',output:'master'},{id:'verb',type:'bus',soloSafe:true,output:'master'},{id:'pad',type:'keys',soloSafe:true,output:'music'},{id:'music',type:'bus',output:'master'}];
 assert.deepEqual([...audibleIds(tracks)].sort(),['lead','music','pad','verb']);
 assert.equal(audibleIds(tracks.map(t=>({...t,solo:false}))).size,5,'without any solo everything plays');
 assert.deepEqual([...audibleIds(tracks.map(t=>({...t,soloSafe:false})))],['lead']);
});
