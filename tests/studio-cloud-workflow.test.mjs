import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStudioSync} from '../dist/studio-cloud-workflow.js';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
test('cloud autosave serializes revisions and never invents an owner',async()=>{
 const calls=[];
 const api={
  identity:async()=>({userId:'alice',studioAccess:true}),
  createProject:async()=>({id,revision:1}),
  saveProject:async(_id,project,revision)=>{calls.push({revision,name:project.name});return {revision:revision+1}},
  uploadAsset:async()=>{throw Error('unexpected media')},
  listProjects:async()=>[],
  getProject:async()=>({project:{name:'Test',tracks:[]},revision:4})
 };
 const sync=createStudioSync({api});await sync.connect();
 const initial=await sync.push({project:{name:'First',tracks:[]},assets:[]});
 assert.equal(initial.cloudId,id);assert.equal(initial.cloudOwner,'alice');assert.equal(initial.cloudRevision,2);
 const second=await sync.push({project:{name:'Updated',tracks:[]},assets:[],cloudId:id,revision:1,ownerId:'alice'});
 assert.equal(second.cloudRevision,3);
 assert.deepEqual(calls,[{revision:1,name:'First'},{revision:2,name:'Updated'}]);
});
test('cross-account reuse is rejected before any remote operation',async()=>{
 let writes=0;
 const sync=createStudioSync({api:{
  identity:async()=>({userId:'bob',studioAccess:true}),
  saveProject:async()=>{writes++;return {revision:2}}
 }});
 await sync.connect();
 await assert.rejects(sync.push({project:{name:'Other',tracks:[]},assets:[],cloudId:id,revision:1,ownerId:'alice'}),/autre compte/);
 assert.equal(writes,0);
});
test('remote 409 preserves conflict for user decision instead of overwriting',async()=>{
 const sync=createStudioSync({api:{
  identity:async()=>({userId:'alice',studioAccess:true}),
  saveProject:async()=>{const error=new Error('Conflit 409');error.status=409;throw error;}
 }});
 await sync.connect();
 await assert.rejects(sync.push({project:{name:'A',tracks:[]},assets:[],cloudId:id,revision:2,ownerId:'alice'}),error=>error.status===409);
});
test('cloud restore obtains all referenced private audio assets',async()=>{
 const data=new Uint8Array([82,73,70,70]).buffer;
 const sync=createStudioSync({api:{
  identity:async()=>({userId:'alice',studioAccess:true}),
  getProject:async()=>({project:{name:'Mix',tracks:[],__cloudAssets:{voice:id}},revision:6}),
  downloadAsset:async()=>data
 }});
 await sync.connect();
 const restore=await sync.fetchProject(id);
 assert.equal(restore.media.length,1);
 assert.equal(restore.media[0].id,'voice');
 assert.deepEqual(restore.cloudAssets,{voice:id});
 assert.equal(restore.cloudOwner,'alice');
 assert.equal(restore.cloudRevision,6);
});
test('a restored project retains its media association across a local metadata save',async()=>{
 let uploads=0,saved;
 const sync=createStudioSync({api:{identity:async()=>({userId:'alice',studioAccess:true}),getProject:async()=>({project:{name:'Restored',tracks:[],__cloudAssets:{voice:id}},revision:2}),downloadAsset:async()=>new ArrayBuffer(44),uploadAsset:async()=>{uploads++;return {id}},saveProject:async(_id,project,revision)=>{saved=project;return {revision:revision+1}}}});await sync.connect();
 const restored=await sync.fetchProject(id);
 // Same metadata assignment as rememberCloudState when opening a cloud project locally.
 const local={...restored.project,__cloudAssets:restored.cloudAssets};
 await sync.push({project:local,assets:restored.media,cloudId:restored.cloudId,revision:restored.cloudRevision,ownerId:restored.cloudOwner});
 assert.equal(uploads,0);assert.deepEqual(saved.__cloudAssets,{voice:id});
});
test('pending restore verifies bytes and resumes the same project without reuploading confirmed media',async()=>{
 const p={name:'PETALE (4)',tracks:[],bpm:92};
 const a={id:'a',name:'voice.wav',data:Uint8Array.of(1,2,3).buffer},b={id:'b',name:'voice.wav',data:Uint8Array.of(4,5,6).buffer};
 const assetId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',otherId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 let uploads=0,saved,created=0;
 const api={identity:async()=>({userId:'alice',studioAccess:true}),listProjects:async()=>[{id,name:p.name}],getProject:async()=>({project:{...p,__cloudUploadPending:true},revision:1,pendingAssets:[{id:assetId,filename:a.name,size:3}]}),
 downloadAsset:async()=>a.data,createProject:async()=>{created++;return {id,revision:1}},uploadAsset:async()=>{uploads++;return{id:otherId}},saveProject:async(_id,project,revision)=>{saved=project;return {revision:revision+1}}};
 const sync=createStudioSync({api});await sync.connect();const resume=await sync.recoverPending({project:p,assets:[a,b],ownerId:'alice'});
 assert.equal(resume.cloudId,id);assert.deepEqual(resume.cloudAssets,{a:assetId});
 await sync.push({project:{...p,__cloudAssets:resume.cloudAssets},assets:[a,b],cloudId:resume.cloudId,revision:resume.revision,ownerId:'alice'});
 assert.equal(created,0);assert.equal(uploads,1);assert.deepEqual(saved.__cloudAssets,{a:assetId,b:otherId});
 assert.equal(await sync.recoverPending({project:{...p,bpm:100},assets:[a,b],ownerId:'alice'}),null);
});
