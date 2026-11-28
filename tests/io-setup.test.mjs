import test from 'node:test';import assert from 'node:assert/strict';
import {inputLabel,setInputLabel,normaliseIo,busSources,patchState,setMainOutput,togglePatchSend} from '../dist/io-setup.js';
const proj=()=>({tracks:[{id:'k',type:'drums',output:'master',sends:[]},{id:'v',type:'audio',output:'b1',sends:[]},{id:'b1',type:'bus',output:'master',sends:[]},{id:'b2',type:'bus',output:'master',sends:[]}]});
let n=0;const id=()=>'s'+(++n);
test('input labels default and round-trip without touching old projects',()=>{const p=proj();assert.equal(inputLabel(p,'1'),'IN 1');setInputLabel(p,'1','Kick');assert.equal(inputLabel(p,'1'),'Kick');setInputLabel(p,'1','');assert.equal('io' in p,false);normaliseIo(p);assert.equal('io' in p,false);});
test('patchbay sets outputs, toggles sends and refuses loops',()=>{const p=proj();assert.ok(togglePatchSend(p,'k','b2',id));assert.equal(patchState(p,p.tracks[0],'b2').letter,'A');assert.deepEqual(busSources(p,'b2').map(s=>s.kind),['send']);assert.ok(togglePatchSend(p,'k','b2',id));assert.equal(p.tracks[0].sends.length,0);
 assert.ok(setMainOutput(p,'b1','b2'));assert.equal(patchState(p,p.tracks[3],'b1').allowed,false);assert.equal(setMainOutput(p,'b2','b1'),false);assert.equal(togglePatchSend(p,'b2','b1',id),false);assert.equal(patchState(p,p.tracks[1],'b1').out,true);});
