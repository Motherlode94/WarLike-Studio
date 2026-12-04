import test from 'node:test';
import assert from 'node:assert/strict';
import {createDirectMonitor} from '../dist/direct-monitor.js';
test('direct return follows track/master levels and mute, without traversing effects or delays',()=>{
 const nodes=[],make=kind=>{const param=()=>({value:0,setTargetAtTime(v){this.value=v;}});const n={kind,gain:param(),pan:param(),outputs:[],connect(target){this.outputs.push(target);},disconnect(){this.outputs=[];this.disconnected=true;}};nodes.push(n);return n;};
 const ctx={currentTime:0,createGain:()=>make('gain'),createStereoPanner:()=>make('pan')},destination={kind:'speaker'};
 const track={id:'mic',type:'audio',volume:-6,pan:.3,trim:-3,output:'bus',effects:{voxshift:{enabled:true}},inserts:['voxshift']};
 const project={tracks:[track,{id:'bus',type:'bus',inserts:['forgetune']}],masterVolume:-6,mastering:{inserts:['voxshift']}};
 const snapshot=structuredClone(project),monitor=createDirectMonitor(ctx,destination,()=>project),input=monitor.target('mic');
 assert.equal(nodes.length,3);assert.equal(input.outputs[0].kind,'pan');assert.equal(nodes[2].outputs[0],destination);
 assert.ok(Math.abs(nodes[2].gain.value-10**(-15/20))<1e-12);assert.equal(nodes[1].pan.value,.3);assert.deepEqual(project,snapshot);
 track.mute=true;monitor.sync();assert.equal(nodes[2].gain.value,0);track.mute=false;track.polarity=true;monitor.sync();assert.equal(input.gain.value,-1);
 project.tracks=[];monitor.sync();assert.equal(nodes[2].gain.value,0);
 monitor.dispose();assert.ok(nodes.every(n=>n.disconnected));assert.throws(()=>monitor.target('mic'),/terminé/);
});
