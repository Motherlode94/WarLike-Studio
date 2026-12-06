import test from 'node:test';
import assert from 'node:assert/strict';
import {duplicateTrack,MAX_TRACKS} from '../dist/track-duplicate.js';

const ids=()=>{let n=0;return ()=>'new'+(++n);};
const session=()=>({
 tracks:[
  {id:'t1',name:'Voix',solo:true,recordArm:true,soloSafe:true,output:'bus1',volume:.7,initialVolume:.8,
   inserts:[{type:'eq',params:{gain:3}}],
   clips:[{id:'c1',audioId:'a1',start:0,playlistId:'p1',groupId:'cg1'},{id:'c3',audioId:'a3',start:4,groupId:'cg1'}],
   playlists:[{id:'p1',name:'Prise 1',clips:[{id:'c1',audioId:'a1'},{id:'c2',audioId:'a2'}]}],
   sends:[{id:'s1',bus:'bus1',level:.5}],
   automation:{volume:[{t:0,v:.5}],'send:s1':[{t:0,v:.3}]},
   frozenTrack:{clips:[{id:'c1',audioId:'a1'}]}},
  {id:'t2',name:'Beat',clips:[]}],
 groups:[{id:'g1',members:['t1','t2']}],vcas:[{id:'v1',members:['t2']}]});

test('copie la piste juste après la source avec des ids neufs',()=>{
 const p=session(),copy=duplicateTrack(p,'t1',ids());
 assert.deepEqual(p.tracks.map(t=>t.id),['t1','new1','t2']);
 assert.equal(copy.name,'Voix · copie');
 const old=new Set(['t1','c1','c2','c3','p1','s1','cg1']),c=copy.clips[0];
 for(const id of [copy.id,c.id,copy.clips[1].id,copy.playlists[0].id,copy.sends[0].id,c.groupId])assert.ok(id.startsWith('new')&&!old.has(id));
 assert.equal(c.playlistId,copy.playlists[0].id);
 assert.equal(copy.playlists[0].clips[0].id,c.id,'a clip shared by a playlist keeps one id');
 assert.notEqual(copy.playlists[0].clips[1].id,'c2');
 assert.equal(copy.frozenTrack.clips[0].id,c.id);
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

test('groupes de clips et automation des envois suivent les nouveaux ids',()=>{
 const p=session(),copy=duplicateTrack(p,'t1',ids());
 const g=copy.clips.map(c=>c.groupId);
 assert.equal(g[0],g[1]);assert.notEqual(g[0],'cg1');
 assert.equal(p.tracks[0].clips[0].groupId,'cg1');
 assert.deepEqual(Object.keys(copy.automation).sort(),['send:'+copy.sends[0].id,'volume'].sort());
 assert.ok('send:s1' in p.tracks[0].automation);
});

test('options : parties laissées de côté, ordre de plusieurs copies',()=>{
 const p=session();p.tracks[0].inserts=['eq','glue'];p.tracks[0].effects={eq:{gain:3},glue:{threshold:-20}};
 p.tracks[0].automation={mode:'read',curves:{volume:[{bar:0,value:-3}],'send:s1':[{bar:0,value:.2}],'glue:threshold':[{bar:0,value:-20}]}};
 delete p.tracks[0].frozenTrack;
 const a=duplicateTrack(p,'t1',ids(),{clips:false,sends:false});
 assert.deepEqual(a.clips,[]);assert.ok(!('playlists' in a));assert.deepEqual(a.sends,[]);
 assert.deepEqual(a.inserts,['eq','glue']);assert.deepEqual(Object.keys(a.automation.curves).sort(),['glue:threshold','volume']);
 const b=duplicateTrack(p,'t1',ids(),{inserts:false,after:a.id});
 assert.deepEqual(b.inserts,[]);assert.deepEqual(b.effects,{});assert.deepEqual(Object.keys(b.automation.curves).sort(),['send:'+b.sends[0].id,'volume'].sort());
 assert.deepEqual(p.tracks.map(t=>t.id).slice(0,3),['t1',a.id,b.id],'the second copy lands after the first');
 const c=duplicateTrack(p,'t1',ids(),{automation:false});
 assert.deepEqual(c.automation,{mode:'off',curves:{}});assert.equal(c.clips.length,2);
});

test('une piste gelée est dégelée dans la copie quand une partie est retirée',()=>{
 const p=session();p.tracks[0].frozenTrack={type:'keys',clips:[{id:'c9',notes:[]}],inserts:['eq'],effects:{eq:{}},automation:{mode:'off',curves:{}}};
 const full=duplicateTrack(p,'t1',ids());assert.ok(full.frozenTrack,'all kept: frozen copy');
 const part=duplicateTrack(p,'t1',ids(),{sends:false});
 assert.ok(!part.frozenTrack);assert.equal(part.type,'keys');assert.equal(part.clips.length,1);assert.notEqual(part.clips[0].id,'c9');
});
