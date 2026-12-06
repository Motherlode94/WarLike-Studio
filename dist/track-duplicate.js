// Duplicate a track (Pro Tools Track > Duplicate): same type, instrument, inserts and their settings, sends,
// output, automation, clips and take playlists. Fresh ids everywhere so the copy is independent; audio clips
// keep pointing at the same media (nothing is copied twice). The copy goes right after the source, joins the
// same mix groups and VCAs, and is never soloed or record-armed.
export const MAX_TRACKS=64;
export function duplicateTrack(project,trackId,idFactory){
 const tracks=project?.tracks||[],index=tracks.findIndex(t=>t.id===trackId);
 if(index<0)throw Error('Piste introuvable.');
 if(tracks.length>=MAX_TRACKS)throw Error('La session est limitée à '+MAX_TRACKS+' pistes.');
 const source=tracks[index],ids=new Map([[source.id,idFactory()]]);
 const fresh=id=>{if(typeof id==='string'&&id&&!ids.has(id))ids.set(id,idFactory());};
 // Clip edit groups are local to the clips: a copy must not drag the source's clips along.
 const clip=c=>{fresh(c?.id);fresh(c?.groupId);};
 const walk=t=>{for(const c of t?.clips||[])clip(c);for(const l of t?.playlists||[]){fresh(l?.id);for(const c of l?.clips||[])clip(c);}for(const s of t?.sends||[])fresh(s?.id);};
 walk(source);if(source.frozenTrack)walk(source.frozenTrack);
 // Replace the ids as whole JSON strings: media ids (audioId), send targets and outputs are left as they are.
 // Send automation is keyed 'send:<send id>' (automation.js, studio-workflow.js).
 const sendIds=new Set();for(const t of [source,source.frozenTrack])for(const s of t?.sends||[])if(ids.has(s?.id))sendIds.add(s.id);
 const swaps=[...ids,...[...sendIds].map(id=>['send:'+id,'send:'+ids.get(id)])];
 let json=JSON.stringify(source);for(const [from,to] of swaps)json=json.split(JSON.stringify(from)).join(JSON.stringify(to));
 const copy=JSON.parse(json),names=new Set(tracks.map(t=>t.name));
 const base=String(source.name||'Piste').replace(/ · copie(?: \d+)?$/,'');
 let name=base+' · copie';for(let n=2;names.has(name);n++)name=base+' · copie '+n;
 Object.assign(copy,{name:name.slice(0,60),solo:false,recordArm:false});delete copy.soloSafe;
 tracks.splice(index+1,0,copy);
 for(const group of [...(project.groups||[]),...(project.vcas||[])])if(Array.isArray(group?.members)&&group.members.includes(source.id))group.members.push(copy.id);
 return copy;
}
