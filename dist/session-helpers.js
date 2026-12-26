// Small decisions about a session, kept pure so they can be tested without the page.
// The instrumental of a session: the longest audible audio clip that is not on the given track (at least 20 s).
export function pickProdClip(project,exceptTrackId,durationOf,minimum=20){
 let best=null;const barSeconds=240/(project.bpm||120);
 for(const track of project.tracks||[]){
  if(track.id===exceptTrackId||track.type!=='audio'||track.mute)continue;
  for(const clip of track.clips||[]){
   if(!clip.audioId||clip.muted)continue;
   const available=Math.max(0,(durationOf(clip.audioId)||0)-(clip.sourceOffset||0)),seconds=Math.min(available,clip.length*barSeconds);
   if(seconds>=minimum&&(!best||seconds>best.seconds))best={track,clip,seconds};
  }
 }
 return best;
}
// AUTOKEY reads the longest audio clip of its own track; on a track without audio, the prod of the session.
export function autoKeySource(project,track,durationOf){
 let best=null;const barSeconds=240/(project.bpm||120);
 for(const clip of track.clips||[]){
  if(!clip.audioId||clip.muted)continue;
  const seconds=Math.min(Math.max(0,(durationOf(clip.audioId)||0)-(clip.sourceOffset||0)),clip.length*barSeconds);
  if(seconds>=2&&(!best||seconds>best.seconds))best={track,clip,seconds};
 }
 return best||pickProdClip(project,track.id,durationOf);
}
// Key and Scale values of each pitch corrector for a detected key ({root:0..11, scale:'major'|'minor'}).
// Both use 0 = minor, 1 = major.
export function tunerValuesForKey(type,key){
 const root=((Math.round(key.root)%12)+12)%12,scale=key.scale==='major'?1:0;
 return ['voxtune','forgetune'].includes(type)?{key:root,scale}:null;
}
// Would appending this template put the same processors on the track a second time?
// Doubled when at least two of its stages, and most of them, are already inserted and active.
export function chainOverlap(track,template,typeOf=id=>String(id).split('__')[0]){
 const present=new Set((track.inserts||[]).filter(id=>id&&track.effects?.[id]?.enabled!==false).map(typeOf)),stages=[...new Set((template.stages||[]).map(s=>typeOf(s.id)))],names=stages.filter(t=>present.has(t));
 return {names,doubled:names.length>=2&&names.length>=Math.ceil(stages.length*.6)};
}
