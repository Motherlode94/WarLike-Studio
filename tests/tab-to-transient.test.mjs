import test from 'node:test';
import assert from 'node:assert/strict';
import {detectTransients,sourceToBar,nextStop} from '../dist/tab-to-transient.js';

const sr=48000;
const hits=(times,{seconds=2,level=.5}={})=>{const d=new Float32Array(sr*seconds);for(const t of times){const s=Math.floor(t*sr);for(let i=0;i<.25*sr&&s+i<d.length;i++)d[s+i]+=level*Math.sin(2*Math.PI*200*i/sr)*Math.exp(-i/(.05*sr));}return d;};

test('detects each attack within 10 ms, once',()=>{
  const times=[.1,.6,1.1,1.45],found=detectTransients([hits(times)],sr);
  assert.equal(found.length,times.length,JSON.stringify(found));
  found.forEach((t,i)=>assert.ok(Math.abs(t-times[i])<.01,`onset ${i}: ${t}`));
});
test('ignores noise under the floor and a steady tone',()=>{
  const noise=Float32Array.from({length:sr},()=>(Math.random()-.5)*1e-4);assert.deepEqual(detectTransients([noise],sr),[]);
  const tone=Float32Array.from({length:sr},(_,i)=>.3*Math.sin(2*Math.PI*220*i/sr));assert.ok(detectTransients([tone],sr,{},.1,1).length===0);
});
test('limits to the clip source range and maps to bars with stretch',()=>{
  const found=detectTransients([hits([.1,.6,1.1])],sr,{},.5,1);assert.equal(found.length,1);
  const clip={start:4,sourceOffset:.5};assert.ok(Math.abs(sourceToBar(clip,.6,2,1)-4.05)<1e-9);assert.ok(Math.abs(sourceToBar(clip,.6,2,2)-4.1)<1e-9);
});
test('next / previous stop from the playhead',()=>{
  const stops=[1,1.5,2];assert.equal(nextStop(stops,1,1),1.5);assert.equal(nextStop(stops,1.5,-1),1);assert.equal(nextStop(stops,2,1),null);assert.equal(nextStop(stops,.5,-1),null);
});
