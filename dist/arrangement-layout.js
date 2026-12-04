import {MAX_BARS,fitSession,saveActivePlaylist} from './studio-model.js?v=0.14.0';
export function arrangementShift(items,desired,bars){
 const min=Math.min(...items.map(c=>c.start)),end=Math.max(...items.map(c=>c.start+c.length));
 const shift=Math.max(-min,Math.min(MAX_BARS-end,desired));
 return {shift,bars:fitSession(bars,end+shift)};
}
export function arrangementWidth(available,zoom,bars){
 return Math.max(320,available*zoom,bars*18*zoom);
}

// Why a clip cannot go onto another track, in words the user reads while dragging (null: it can).
export function transferRefusal(source,target,clip){
 if(!source||!target||source===target)return 'même piste';
 if(target.type==='bus'||source.type==='bus')return 'un bus ne contient pas de clips';
 if(source.frozenTrack||target.frozenTrack)return 'piste gelée : dégèle-la d’abord';
 if(!source.clips.includes(clip)||target.clips.some(c=>c.id===clip.id))return 'clip déjà présent sur cette piste';
 if(target.clips.length>=512)return 'piste pleine (512 clips)';
 if(clip.audioId){
  if(target.type!=='audio')return 'un clip audio va sur une piste audio';
  if(source.type!=='audio')return 'un clip audio va sur une piste audio';
  return clip.groupId?'clip audio groupé : dégroupe-le d’abord':null;
 }
 if(target.type==='audio')return 'un clip MIDI va sur une piste d’instrument';
 if(source.type==='audio')return 'un clip MIDI va sur une piste d’instrument';
 if((source.type==='drums')!==(target.type==='drums'))return source.type==='drums'?'un motif de batterie va sur une piste de batterie':'des notes mélodiques ne vont pas sur une piste de batterie';
 return null;
}
export function canTransferClip(source,target,clip){
 return !!source&&!!target&&source!==target&&transferRefusal(source,target,clip)===null;
}
// A shared pattern is track-addressed. Moving a single occurrence must preserve
// its resolved notes without redirecting the original pattern's other channels.
export function transferClip(project,source,target,clip){
 if(!canTransferClip(source,target,clip))return false;
 const pattern=project.patterns?.find(p=>p.id===clip.patternId);
 const channel=pattern?.channels?.[source.id];
 if(clip.patternId){if(channel){Object.assign(clip,structuredClone(channel),{patternSteps:pattern.bars*16});}delete clip.patternId;}
 source.clips.splice(source.clips.indexOf(clip),1);target.clips.push(clip);
 saveActivePlaylist(source);saveActivePlaylist(target);
 return true;
}
