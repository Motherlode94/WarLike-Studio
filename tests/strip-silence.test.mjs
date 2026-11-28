import test from 'node:test';import assert from 'node:assert/strict';
import {detectRegions,stripClip} from '../dist/strip-silence.js';
const rate=8000,sig=new Float32Array(rate*3);for(const [a,b] of [[.5,1],[1.1,1.3],[2,2.5]])for(let i=a*rate;i<b*rate;i++)sig[i]=.5*Math.sin(i/5);
test('regions follow threshold, minimum strip duration and pads',()=>{const r=detectRegions([sig],rate,{thresholdDb:-30,minStripMs:50,startPadMs:0,endPadMs:0});assert.equal(r.length,3);assert.ok(Math.abs(r[0][0]-.5)<.01&&Math.abs(r[0][1]-1)<.01);
 assert.equal(detectRegions([sig],rate,{thresholdDb:-30,minStripMs:200,startPadMs:0,endPadMs:0}).length,2);const padded=detectRegions([sig],rate,{thresholdDb:-30,minStripMs:50,startPadMs:100,endPadMs:100});assert.ok(Math.abs(padded[0][0]-.4)<.01);
 assert.equal(detectRegions([sig],rate,{thresholdDb:0}).length,0);});
test('strip keeps positions in the timeline and source offsets',()=>{let n=0;const clip={id:'c',name:'Vox',start:2,length:1.5,sourceOffset:0,audioId:'a'};const out=stripClip(clip,[[.5,1],[2,2.5]],{barSeconds:2,newId:()=>'n'+(++n)});
 assert.deepEqual(out.map(c=>[c.id,c.start,c.length,c.sourceOffset]),[['c',2.25,.25,.5],['n1',3,.25,2]]);const st=stripClip(clip,[[.5,1]],{barSeconds:2,stretch:2,newId:()=>'x'});assert.deepEqual([st[0].start,st[0].length],[2.5,.5]);});
