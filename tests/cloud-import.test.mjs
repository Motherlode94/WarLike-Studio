import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyProject} from '../dist/audio.js';
import {readCloudBackup,restoreCloudBackups} from '../dist/cloud-import.js';
const backup=(p,name=p.name+'.chayah',assets=[])=>new File([JSON.stringify({format:'chayah-studio',project:p,masterVolume:-4,assets})],name);
test('restoration validates audio references, removes remote mappings and preserves numbered versions',async()=>{
 const p=emptyProject();p.name='PETALE';p.__cloudAssets={x:'untrusted'};p.__cloudUploadPending=true;
 const value=await readCloudBackup(backup(p,'PETALE (4).chayah'));
 assert.equal(value.project.name,'PETALE (4)');assert.equal(value.project.masterVolume,-4);assert.equal(value.project.__cloudAssets,undefined);assert.equal(value.project.__cloudUploadPending,undefined);
 await assert.rejects(readCloudBackup(backup(p,'bad.chayah',[{id:'one',name:'test.wav',data:''}])),/vide/);
});
test('direct cloud restoration creates new copies without accessing local project storage',async()=>{
 const p=emptyProject(),calls=[];p.name='Test cloud';
 const cloud={identity:()=>({userId:'owner'}),verifyIdentity:async()=>({userId:'owner'}),push:async args=>{calls.push(args);return {cloudId:'new-id',cloudOwner:'owner'};}};
 const result=await restoreCloudBackups({files:[backup(p)],cloud,owner:'owner'});
 assert.equal(result.done.length,1);assert.equal(calls[0].cloudId,undefined);assert.equal(calls[0].ownerId,'owner');
 const other=await restoreCloudBackups({files:[backup(p)],cloud,owner:'other'});assert.equal(other.done.length,0);assert.equal(other.failed.length,1);assert.equal(calls.length,1);
});
