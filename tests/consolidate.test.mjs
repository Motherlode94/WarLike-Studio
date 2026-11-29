import test from 'node:test';
import assert from 'node:assert/strict';
import {consolidationRange,consolidationProject} from '../dist/consolidate.js';
import {emptyProject} from '../dist/audio.js';
test('range spans the selected clips including gaps',()=>{
 assert.deepEqual(consolidationRange([{start:2,length:1},{start:4.5,length:.5}]),{start:2,end:5});
 assert.equal(consolidationRange([]),null);
});
test('render copy is dry and isolated, the session is untouched',()=>{
 const p=emptyProject(),t=p.tracks[0];
 t.clips=[{id:'a',start:0,length:1,audioId:'x'},{id:'b',start:2,length:1,audioId:'y'},{id:'c',start:4,length:1,audioId:'z'}];
 t.volume=-6;t.pan=.4;t.effects.glue.enabled=true;t.inserts=[{id:'i'}];t.automation={curves:{volume:[[0,0]]}};
 p.tracks.push({...structuredClone(t),id:'other'});
 const before=JSON.stringify(p),copy=consolidationProject(p,t.id,['a','b']);
 assert.equal(JSON.stringify(p),before,'original project not mutated');
 const ct=copy.tracks.find(x=>x.id===t.id);
 assert.deepEqual(ct.clips.map(c=>c.id),['a','b']);assert.equal(ct.volume,0);assert.equal(ct.pan,0);assert.equal(ct.effects.glue.enabled,false);assert.deepEqual(ct.inserts,[]);assert.deepEqual(ct.automation.curves,{});
 assert.deepEqual(copy.tracks.find(x=>x.id==='other').clips,[]);
});
