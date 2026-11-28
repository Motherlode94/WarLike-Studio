// Trim mode and VCA Masters, after Pro Tools.
// - Trim: a second, gold fader that offsets the track's level on top of its volume
//   automation without rewriting it. "Coalesce" folds the offset into the volume
//   automation (or the fader when there is none) and resets the trim to 0 dB.
// - VCA Master: a fader that carries no audio (no inputs, outputs, inserts or sends).
//   It offsets the level of every member track; a muted VCA mutes its members.
//   Coalescing a VCA moves its level into the members and returns it to 0 dB.
// Old projects have no `trim`, no `vca` and no `project.vcas`: the offset is 0 dB, so
// they sound exactly as before.
export const TRIM_MIN=-24,TRIM_MAX=12,VCA_MIN=-48,VCA_MAX=12,VOLUME_MIN=-48,VOLUME_MAX=12,MAX_VCAS=16;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const finite=(v,fallback=0)=>Number.isFinite(Number(v))?Number(v):fallback;

export function trimDb(track){return clamp(finite(track?.trim),TRIM_MIN,TRIM_MAX);}
export function trimMode(track){return track?.automation?.trim===true;}
export function projectVcas(project){return Array.isArray(project?.vcas)?project.vcas:[];}
export function trackVca(project,track){return track?.vca?projectVcas(project).find(v=>v.id===track.vca)||null:null;}

// Combined level offset applied after the pan stage and before the volume fader.
export function trackOffset(project,track){
  const vca=trackVca(project,track);
  return {db:trimDb(track)+(vca?clamp(finite(vca.volume),VCA_MIN,VCA_MAX):0),muted:vca?.mute===true};
}
export function trackOffsetGain(project,track){const {db,muted}=trackOffset(project,track);return muted?0:10**(db/20);}

export function normaliseVcas(project){
  if(!Array.isArray(project.vcas)){if(project.vcas!==undefined)delete project.vcas;}
  else project.vcas=project.vcas.filter(v=>v&&typeof v.id==='string').slice(0,MAX_VCAS).map(v=>({id:v.id,name:String(v.name||'VCA').slice(0,40),volume:clamp(finite(v.volume),VCA_MIN,VCA_MAX),mute:v.mute===true,color:typeof v.color==='string'?v.color:'#7d8a96'}));
  const ids=new Set(projectVcas(project).map(v=>v.id));
  for(const t of project.tracks||[])if(t.vca!==undefined&&!ids.has(t.vca))delete t.vca;
  return project;
}

export function createVca(project,id,name){
  project.vcas??=[];if(project.vcas.length>=MAX_VCAS)throw Error('Maximum '+MAX_VCAS+' VCA.');
  const vca={id,name:name||'VCA '+(project.vcas.length+1),volume:0,mute:false,color:'#7d8a96'};project.vcas.push(vca);return vca;
}
export function removeVca(project,id){
  project.vcas=projectVcas(project).filter(v=>v.id!==id);
  for(const t of project.tracks||[])if(t.vca===id)delete t.vca;
  if(!project.vcas.length)delete project.vcas;
}
export function assignVca(project,track,id){if(!id)delete track.vca;else if(projectVcas(project).some(v=>v.id===id)&&track.type!=='vca')track.vca=id;}
export function vcaMembers(project,id){return (project.tracks||[]).filter(t=>t.vca===id);}

// Add `db` to the track's level: every volume automation point when the track has a
// volume curve (the curve is what plays in Read), and the fader as well, so switching
// the automation off keeps the same balance.
export function addToVolume(track,db){
  if(!db)return;
  const curve=track.automation?.curves?.volume;
  if(Array.isArray(curve))for(const p of curve)p.value=clamp(finite(p.value)+db,VOLUME_MIN,VOLUME_MAX);
  track.volume=clamp(finite(track.volume)+db,VOLUME_MIN,VOLUME_MAX);
}
export function coalesceTrim(track){const db=trimDb(track);addToVolume(track,db);delete track.trim;return db;}
export function coalesceVca(project,id){
  const vca=projectVcas(project).find(v=>v.id===id);if(!vca)return 0;
  const db=clamp(finite(vca.volume),VCA_MIN,VCA_MAX);
  for(const t of vcaMembers(project,id)){addToVolume(t,db);if(vca.mute)t.mute=true;}
  vca.volume=0;vca.mute=false;return db;
}
export function setTrim(track,value){const v=clamp(finite(value),TRIM_MIN,TRIM_MAX);if(v)track.trim=v;else delete track.trim;return v;}
