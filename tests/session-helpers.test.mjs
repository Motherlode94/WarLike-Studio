import test from 'node:test';
import assert from 'node:assert/strict';
import {pickProdClip,tunerValuesForKey,chainOverlap} from '../dist/session-helpers.js';

test('the instrumental is the longest audible audio clip on another track',()=>{
 const project={bpm:120,tracks:[
  {id:'beat',type:'audio',clips:[{id:'b',name:'Prod',audioId:'prod',start:0,length:60}]},
  {id:'vox',type:'audio',clips:[{id:'v',name:'Voix',audioId:'take',start:0,length:90}]},
  {id:'other',type:'audio',mute:true,clips:[{id:'m',audioId:'long',start:0,length:200}]},
  {id:'short',type:'audio',clips:[{id:'s',audioId:'short',start:0,length:4},{id:'x',audioId:'long',start:0,length:200,muted:true}]},
  {id:'synth',type:'synth',clips:[{id:'n',start:0,length:100,notes:[]}]}]};
 const durations={prod:150,take:300,long:400,short:8},pick=pickProdClip(project,'vox',id=>durations[id]);
 assert.equal(pick.clip.id,'b');assert.equal(pick.seconds,120,'60 bars at 120 BPM');
 assert.equal(pickProdClip(project,'beat',id=>durations[id]).clip.id,'v','from the beat track, the voice is the longest other clip');
 assert.equal(pickProdClip({bpm:120,tracks:[project.tracks[3]]},'vox',id=>durations[id]),null,'nothing long enough');
 const offset={bpm:120,tracks:[{id:'b',type:'audio',clips:[{id:'c',audioId:'prod',start:0,length:100,sourceOffset:140}]}]};assert.equal(pickProdClip(offset,'vox',id=>durations[id]),null,'only 10 s left after the offset');
});
test('tuner values',()=>{
 assert.deepEqual(tunerValuesForKey('voxtune',{root:8,scale:'minor'}),{key:8,scale:0});assert.deepEqual(tunerValuesForKey('forgetune',{root:11,scale:'major'}),{key:11,scale:1});
 assert.deepEqual(tunerValuesForKey('voxtune',{root:-1,scale:'minor'}),{key:11,scale:0});assert.equal(tunerValuesForKey('glue',{root:0,scale:'major'}),null);
});
test('appending the same chain twice is recognised',()=>{
 const template={stages:['voxclean','voxlevel','voxaireq','voxambience'].map(id=>({id}))};
 const track={inserts:['voxclean','voxtune','voxlevel','voxaireq','voxambience',null],effects:{voxclean:{enabled:true},voxtune:{enabled:true},voxlevel:{enabled:true},voxaireq:{enabled:true},voxambience:{enabled:true}}};
 const twice=chainOverlap(track,template);assert.equal(twice.doubled,true);assert.deepEqual(twice.names,['voxclean','voxlevel','voxaireq','voxambience']);
 assert.equal(chainOverlap({inserts:['voxclean',null],effects:{voxclean:{enabled:true}}},template).doubled,false,'one shared stage is not a doubled chain');
 assert.equal(chainOverlap({inserts:['voxclean','voxlevel','voxaireq'],effects:{voxclean:{enabled:false},voxlevel:{enabled:false},voxaireq:{enabled:true}}},template).doubled,false,'bypassed stages do not count');
 assert.equal(chainOverlap({inserts:['voxclean__a','voxlevel__b','voxaireq__c'],effects:{voxclean__a:{},voxlevel__b:{},voxaireq__c:{}}},template).doubled,true,'instances count by type');
});
