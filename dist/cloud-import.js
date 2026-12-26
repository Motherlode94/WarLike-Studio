import {expandProjectFiles} from './project-archive.js';
import {validateProject} from './project-validation.js';
import {audioAssetIds} from './studio-model.js';

// Cloud restoration does not require an IndexedDB copy. Validate the same media and
// project structure as a normal local import, and never trust ownership or cloud mappings
// embedded in a backup.
export async function readCloudBackup(file,{decodeAudio}={}){
 const data=JSON.parse(await file.text());
 if(data.format!=='chayah-studio')throw Error('Ce fichier n’est pas un projet Warlike Studio.');
 if(data.assets!==undefined&&!Array.isArray(data.assets))throw Error('Liste audio invalide.');
 const project=data.project;
 validateProject(project);
 delete project.__cloudAssets;delete project.__cloudUploadPending;
 if(Number.isFinite(data.masterVolume))project.masterVolume=data.masterVolume;
 // Preserve explicit numbered backup versions instead of obscuring them under one name.
 const backup=file.name.replace(/\.chayah$/i,'');
 if(backup.startsWith(project.name+' (')&&/ \(\d+\)$/.test(backup))project.name=backup;
 validateProject(project);
 const ids=new Set(),assets=[];
 for(const a of data.assets||[]){
  if(!a||typeof a.id!=='string'||ids.has(a.id)||typeof a.name!=='string'||typeof a.data!=='string')throw Error('Audio invalide ou dupliqué.');
  ids.add(a.id);const binary=atob(a.data),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  if(!bytes.byteLength)throw Error('Fichier audio vide : '+a.name);
  if(decodeAudio)await decodeAudio(bytes.buffer.slice(0));
  assets.push({id:a.id,name:a.name,data:bytes.buffer});
 }
 if([...audioAssetIds(project)].some(id=>!ids.has(id)))throw Error('Fichiers audio manquants dans cette session.');
 return {project,assets};
}
export async function restoreCloudBackups({files,cloud,owner,read=readCloudBackup,onProgress=()=>{}}){
 const selected=await expandProjectFiles(files),done=[],failed=[];
 for(let i=0;i<selected.length;i++){
  const file=selected[i];let pendingId=null;
  try{
   if((await cloud.verifyIdentity())?.userId!==owner)throw Error('Compte cloud modifié. Import interrompu.');
   onProgress({index:i+1,total:selected.length,name:file.name});
   const data=await read(file);
   // Each imported backup is a NEW private cloud copy; no earlier revision is overwritten.
   const resume=cloud.recoverPending?await cloud.recoverPending({...data,ownerId:owner}):null;
   if(resume){pendingId=resume.cloudId;data.project.__cloudAssets=resume.cloudAssets;}
   const result=await cloud.push({...data,...(resume?{cloudId:resume.cloudId,revision:resume.revision}:{}),ownerId:owner,onCreated:created=>{pendingId=created.cloudId;},onProgress:part=>onProgress({index:i+1,total:selected.length,name:file.name,part})});
   if(result.cloudOwner!==owner||!result.cloudId)throw Error('Enregistrement cloud non confirmé.');
   done.push({name:data.project.name,id:result.cloudId});
  }catch(error){failed.push({file:file.name,error:error.message,pendingId});if(error.status===429||!cloud.identity()||cloud.identity().userId!==owner)break;}
 }
 return {done,failed,total:selected.length};
}

// A cloud project written straight to a .chayah file, without creating a local copy. Same format as
// “Télécharger le projet”, so it opens with a normal import.
export function cloudBackupFile(remote){
 const project=structuredClone(remote.project);delete project.__cloudAssets;delete project.__cloudUploadPending;
 const ids=new Set(remote.media.map(a=>a.id));
 if([...audioAssetIds(project)].some(id=>!ids.has(id)))throw Error('Fichiers audio manquants dans le cloud : fichier non créé.');
 const assets=remote.media.map(a=>{const bytes=new Uint8Array(a.data);let text='';for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));return {id:a.id,name:a.name,data:btoa(text)};});
 const name=String(project.name||'').replace(/[^\p{L}\p{N}\-_ ]/gu,'').trim()||'Warlike-session';
 return {name:name+'.chayah',text:JSON.stringify({format:'chayah-studio',project,masterVolume:Number.isFinite(project.masterVolume)?project.masterVolume:0,assets})};
}
