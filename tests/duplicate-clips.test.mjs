import test from 'node:test';
import assert from 'node:assert/strict';
import {findDuplicateClips,summariseDuplicates,describePair,muteDuplicateCopies,duplicateKey} from '../dist/duplicate-clips.js';

const session=()=>({bpm:120,tracks:[
 {id:'l1',name:'LEAD 1',type:'audio',clips:[{id:'a',audioId:'take1',start:4,length:2,sourceOffset:3},{id:'b',audioId:'take2',start:8,length:4,sourceOffset:0},{id:'c',audioId:'take3',start:16,length:4,sourceOffset:0}]},
 {id:'l2',name:'LEAD 1.2',type:'audio',clips:[{id:'a2',audioId:'take1',start:4,length:2,sourceOffset:3},{id:'b2',audioId:'take2',start:8.05,length:4,sourceOffset:0},{id:'d',audioId:'take4',start:16,length:4,sourceOffset:0}]},
 {id:'beat',name:'BEAT',type:'audio',clips:[{id:'p',audioId:'prod',start:0,length:32}]},
 {id:'keys',name:'KEYS',type:'synth',clips:[{id:'n',start:0,length:4,notes:[]}]}]});
test('an exact copy and a shifted copy are found; another take is a real double',()=>{
 const list=findDuplicateClips(session());
 assert.equal(list.length,2);
 const exact=list.find(d=>d.kind==='exact'),shifted=list.find(d=>d.kind==='shifted');
 assert.equal(exact.copy.clip.id,'a2');assert.equal(exact.original.track.name,'LEAD 1');assert.equal(exact.shiftMs,0);assert.equal(exact.overlapSeconds,4);
 assert.equal(shifted.copy.clip.id,'b2');assert.equal(shifted.shiftMs,100,'0,05 bar at 120 BPM');
 assert.ok(!list.some(d=>['c','d','p'].includes(d.copy.clip.id)),'different takes and the beat are left alone');
});
test('the same audio lined up through different trims is still an exact copy',()=>{
 const p=session();p.tracks[1].clips=[{id:'trim',audioId:'take1',start:4.5,length:1,sourceOffset:4}]; // half a bar later, one second further in the file
 const list=findDuplicateClips(p);assert.equal(list.length,1);assert.equal(list[0].kind,'exact');assert.equal(list[0].overlapSeconds,2);
});
test('not duplicates: muted clips, muted tracks, far apart, no overlap, stretched differently',()=>{
 const cases=[p=>{p.tracks[1].clips[0].muted=true;p.tracks[1].clips[1].muted=true;},p=>{p.tracks[1].mute=true;},
  p=>{p.tracks[1].clips=[{id:'far',audioId:'take1',start:4,length:2,sourceOffset:2}];},p=>{p.tracks[1].clips=[{id:'later',audioId:'take1',start:10,length:2,sourceOffset:15}];},
  p=>{p.tracks[1].clips=[{id:'slow',audioId:'take1',start:4,length:2,sourceOffset:3,stretch:.9}];}];
 for(const change of cases){const p=session();change(p);assert.deepEqual(findDuplicateClips(p),[]);}
 assert.deepEqual(findDuplicateClips({tracks:[]}),[]);
});
test('summary, wording and muting',()=>{
 const p=session(),list=findDuplicateClips(p),pairs=summariseDuplicates(list);
 assert.equal(pairs.length,1);assert.equal(pairs[0].exact,1);assert.equal(pairs[0].shifted,1);assert.equal(pairs[0].clips.length,2);
 assert.equal(describePair(pairs[0]),'LEAD 1.2 rejoue LEAD 1 : 1 copie exacte, 1 copie décalée (jusqu’à 100 ms)');
 assert.equal(new Set(list.map(duplicateKey)).size,2);
 assert.equal(muteDuplicateCopies(list),2);assert.ok(p.tracks[1].clips[0].muted&&p.tracks[1].clips[1].muted);assert.ok(!p.tracks[0].clips[0].muted,'the originals keep playing');
 assert.deepEqual(findDuplicateClips(p),[],'nothing left once the copies are muted');assert.equal(muteDuplicateCopies(list),0);
});
test('the copy is the quieter track, then the one with less material of its own, then the lower one',()=>{
 const p=session();p.tracks[0].volume=-9;p.tracks[1].volume=0; // LEAD 1 is now the quiet double
 for(const d of findDuplicateClips(p)){assert.equal(d.copy.track.name,'LEAD 1');assert.equal(d.original.track.name,'LEAD 1.2');}
 assert.equal(findDuplicateClips(p).find(d=>d.kind==='shifted').shiftMs,-100,'the shift is read from the original');
 const q=session();q.tracks[1].clips.push({id:'x',audioId:'take9',start:24,length:8},{id:'y',audioId:'take8',start:32,length:8});
 assert.ok(findDuplicateClips(q).every(d=>d.copy.track.name==='LEAD 1'),'LEAD 1.2 has more of its own, so LEAD 1 holds the copies');
 assert.ok(findDuplicateClips(session()).every(d=>d.copy.track.name==='LEAD 1.2'),'equal: the lower track');
});
