import test from 'node:test';
import assert from 'node:assert/strict';
import {analyseInstrumental} from '../dist/autokey-face.js';
import {autoKeySource} from '../dist/session-helpers.js';
import {cloudBackupFile,readCloudBackup} from '../dist/cloud-import.js';
import {pluginDefaults,ensurePlugins} from '../dist/plugins.js';

// La mineur, 100 BPM: a chord and a click on every beat.
function loop(rate=22050,seconds=24,bpm=100){
 const out=new Float32Array(rate*seconds),beat=60/bpm,chords=[[45,57,60,64],[50,57,62,65],[52,59,64,67],[45,57,60,64]];
 for(let i=0;i<out.length;i++){
  const t=i/rate,chord=chords[Math.floor(t/(beat*4))%4],phase=t%beat,env=Math.exp(-phase*3);
  for(const midi of chord)out[i]+=.08*env*Math.sin(2*Math.PI*440*2**((midi-69)/12)*t);
  if(phase<.02)out[i]+=.5*Math.sin(2*Math.PI*1800*t)*(1-phase/.02);
 }
 return out;
}
test('AUTOKEY reads tempo and key of an instrumental',()=>{
 const data=loop(),r=analyseInstrumental([data],22050,{seconds:24});
 assert.ok(Math.abs(r.tempo.bpm-100)<1,'bpm '+r.tempo.bpm);
 assert.equal(r.key.root,9);assert.equal(r.key.scale,'minor');
});
test('AUTOKEY reads its own track first, then the prod of the session',()=>{
 const clip=id=>({id,audioId:id,start:0,length:16}),vox={id:'v',type:'audio',clips:[]},prod={id:'p',type:'audio',clips:[clip('beat')]},project={bpm:100,tracks:[prod,vox]};
 assert.equal(autoKeySource(project,prod,()=>60).clip.id,'beat');
 assert.equal(autoKeySource(project,vox,()=>60).clip.id,'beat');
 assert.equal(autoKeySource({bpm:100,tracks:[vox]},vox,()=>60),null);
});
test('a cloud project is written as a .chayah file that imports back with its audio',async()=>{
 const track={id:'t',name:'Prod',type:'audio',color:'#ffffff',volume:.8,pan:0,mute:false,solo:false,clips:[{id:'c',audioId:'a',name:'beat',start:0,length:4}]};
 track.instrument=pluginDefaults('audio').instrument;ensurePlugins(track);
 const data=new Uint8Array([82,73,70,70,1,2,3]).buffer;
 const project={version:1,bars:8,name:'Mon son !',bpm:100,swing:0,tracks:[track],__cloudAssets:{a:'remote'},masterVolume:-3};
 const file=cloudBackupFile({project,media:[{id:'a',name:'beat.wav',data}]});
 assert.equal(file.name,'Mon son.chayah');
 const saved=JSON.parse(file.text);
 assert.equal(saved.format,'chayah-studio');assert.equal(saved.project.__cloudAssets,undefined);
 assert.deepEqual([...Buffer.from(saved.assets[0].data,'base64')],[...new Uint8Array(data)]);
 assert.throws(()=>cloudBackupFile({project,media:[]}),/manquants/);
 try{const back=await readCloudBackup({name:file.name,text:async()=>file.text});assert.equal(back.assets[0].name,'beat.wav');}
 catch(error){assert.fail('import refused: '+error.message);}
});
