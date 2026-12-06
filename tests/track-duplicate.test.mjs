import test from 'node:test';
import assert from 'node:assert/strict';
import {duplicateTrack,MAX_TRACKS} from '../dist/track-duplicate.js';

const ids=()=>{let n=0;return ()=>'new'+(++n);};
const session=()=>({
 tracks:[
  {id:'t1',name:'Voix',solo:true,recordArm:true,soloSafe:true,output:'bus1',volume:.7,initialVolume:.8,
   inserts:[{type:'eq',params:{gain:3}}],
   clips:[{id:'c1',audioId:'a1',start:0,playlistId:'p1'}],
   playlists:[{id:'p1',name:'Prise 1',clips:[{id:'c1',audioId:'a1'},{id:'c2',audioId:'a2'}]}],
   sends:[{id:'s1',bus:'bus1',level:.5}],
   automation:{volume:[{t:0,v:.5}]},
   frozenTrack:{clips:[{id:'c1',audioId:'a1'}]}},
  {id:'t2',name:'Beat',clips:[]}],
 groups:[{id:'g1',members:['t1','t2']}],vcas:[{id:'v1',members:['t2']}]});

test('copie la piste juste après la source avec des ids neufs',()=>{
 const p=session(),copy=duplicateTrack(p,'t1',ids());
 assert.deepEqual(p.tracks.map(t=>t.id),['t1','new1','t2']);
 assert.equal(copy.name,'Voix · copie');
 assert.equal(copy.clips[0].id,'new2');
 assert.equal(copy.clips[0].playlistId,'new3');
 assert.equal(copy.playlists[0].id,'new3');
 assert.deepEqual(copy.playlists[0].clips.map(c=>c.id),['new2','new4']);
 assert.equal(copy.sends[0].id,'new5');
 assert.equal(copy.frozenTrack.clips[0].id,'new2');
 assert.equal(copy.clips[0].audioId,'a1');
 assert.equal(copy.output,'bus1');
 assert.equal(copy.sends[0].bus,'bus1');
 assert.equal(copy.volume,.7);assert.equal(copy.initialVolume,.8);
 assert.deepEqual(copy.inserts,p.tracks[0].inserts);assert.notEqual(copy.inserts,p.tracks[0].inserts);
 assert.equal(copy.solo,false);assert.equal(copy.recordArm,false);assert.ok(!('soloSafe' in copy));
 assert.equal(p.tracks[0].clips[0].id,'c1');assert.equal(p.tracks[0].solo,true);
});

test('suit les groupes et VCA de la source',()=>{
 const p=session(),copy=duplicateTrack(p,'t1',ids());
 assert.deepEqual(p.groups[0].members,['t1','t2',copy.id]);
 assert.deepEqual(p.vcas[0].members,['t2']);
});

test('numérote les copies successives',()=>{
 const p=session(),f=ids();
 duplicateTrack(p,'t1',f);const b=duplicateTrack(p,'t1',f);
 assert.equal(b.name,'Voix · copie 2');
});

test('refuse au-delà de la limite et pour une piste inconnue',()=>{
 const p={tracks:Array.from({length:MAX_TRACKS},(_,i)=>({id:'t'+i,name:'P'+i,clips:[]}))};
 assert.throws(()=>duplicateTrack(p,'t0',ids()),/limitée/);
 assert.throws(()=>duplicateTrack(session(),'zz',ids()),/introuvable/);
});

test('copier une copie reprend le nom de base',()=>{
 const p=session(),f=ids(),a=duplicateTrack(p,'t1',f),b=duplicateTrack(p,a.id,f);
 assert.equal(b.name,'Voix · copie 2');
});
