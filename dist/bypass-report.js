// PLUG-S.03: plug-ins left in bypass. A session can open with every insert switched off (a session built
// elsewhere, a chain saved in bypass): the engine rightly skips them, but nothing on screen said so
// clearly, so the plug-ins looked active and "did nothing". This lists them, and switches them back on.
import {effectDefinition} from './plugins.js?v=0.14.0';
const MASTER_BASE=['balance','press','peak','color','sculpt','prism','glue'];
export function bypassedInserts(project){
 const tracks=[];let count=0;
 for(const t of project?.tracks||[]){
  const ids=(t.inserts||[]).filter(id=>id&&effectDefinition(id)&&t.effects?.[id]&&t.effects[id].enabled===false);
  if(ids.length){tracks.push({id:t.id,name:t.name,inserts:ids});count+=ids.length;}
 }
 const m=project?.mastering,masterIds=(m?.inserts||[]).filter(id=>id&&m[id]&&typeof m[id]==='object');
 const masterOff=masterIds.filter(id=>m[id].enabled===false);
 return {count,tracks,master:{bypass:!!(m?.bypass&&masterIds.length),inserts:masterOff}};
}
// Switch every listed insert on, and lift the master bypass. Returns how many plug-ins now act.
export function enableBypassedInserts(project){
 const r=bypassedInserts(project);let n=0;
 for(const {id,inserts} of r.tracks){const t=project.tracks.find(t=>t.id===id);for(const i of inserts){t.effects[i].enabled=true;n++;}}
 if(r.master.bypass||r.master.inserts.length){const m=project.mastering;m.bypass=false;for(const i of r.master.inserts){m[i].enabled=true;n++;}}
 return n;
}
export function bypassSummary(r){
 const parts=[];if(r.count)parts.push(r.count+' plugin'+(r.count>1?'s':'')+' en bypass sur '+r.tracks.length+' piste'+(r.tracks.length>1?'s':''));
 if(r.master.bypass)parts.push('chaîne master en bypass'+(r.master.inserts.length?' ('+r.master.inserts.length+' module'+(r.master.inserts.length>1?'s':'')+')':''));else if(r.master.inserts.length)parts.push(r.master.inserts.length+' module'+(r.master.inserts.length>1?'s':'')+' master en bypass');
 return parts.join(' · ');
}
