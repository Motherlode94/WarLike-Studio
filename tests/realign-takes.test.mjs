import test from 'node:test';
import assert from 'node:assert/strict';
import {realignTakes} from '../dist/realign-takes.js';

const take=(id,start)=>({id,audioId:id,recorded:true,name:'Prise',start,length:4,sourceOffset:0});
const session=()=>({bpm:120,tracks:[{id:'vox',type:'audio',activePlaylist:'a',clips:[take('one',1),take('two',0)],playlists:[{id:'a',clips:[take('one',1),take('two',0)]},{id:'b',clips:[take('old',3)]}]},
 {id:'prod',type:'audio',clips:[{id:'beat',audioId:'beat',name:'beat',start:1,length:8}]}]});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' != '+b);
test('every recorded take moves earlier by the same time, the instrumental stays',()=>{
 const p=session(),r=realignTakes(p,200);assert.equal(r.moved,2);
 const [one,two]=p.tracks[0].clips;near(one.start,.9);
 near(two.start,0);near(two.sourceOffset,.2);near(two.length,3.9);
 near(p.tracks[0].playlists[1].clips[0].start,2.9);near(p.tracks[0].playlists[0].clips[0].start,.9);
 assert.equal(p.tracks[1].clips[0].start,1);
});
test('a negative value moves takes later, and one track can be chosen',()=>{
 const p=session();assert.equal(realignTakes(p,-200,{trackId:'vox'}).moved,2);near(p.tracks[0].clips[0].start,1.1);
 assert.equal(realignTakes(p,200,{trackId:'prod'}).moved,0);
});
test('one selected take moves alone',()=>{
 const p=session();assert.equal(realignTakes(p,200,{clipIds:new Set(['one'])}).moved,1);
 near(p.tracks[0].clips[0].start,.9);assert.equal(p.tracks[0].clips[1].start,0);assert.equal(p.tracks[0].playlists[1].clips[0].start,3);
 near(p.tracks[0].playlists[0].clips[0].start,.9);
});
