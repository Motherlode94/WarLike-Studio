// Moves every recorded take by the same delay, in one action: a voice recorded late on the instrumental is
// late by the same amount on every take made with the same setup. Positive = earlier.
import {barsForSeconds} from './tempo-map.js';
import {saveActivePlaylist} from './studio-model.js';
// With clipIds, only those clips move (one take, or a selection), whatever their origin.
export function realignTakes(project,ms,{trackId=null,clipIds=null}={}){
 let moved=0;const seconds=ms/1000;
 const shift=clip=>{
  const barSeconds=1/barsForSeconds(project,clip.start,1),target=clip.start-seconds/barSeconds,cut=Math.max(0,-target);
  if(cut>=clip.length)return false;
  if(cut){clip.sourceOffset=(clip.sourceOffset||0)+cut*barSeconds;clip.length-=cut;}
  clip.start=Math.max(0,target);return true;
 };
 const take=clip=>clip.audioId&&(clip.recorded||/^Prise /.test(clip.name||''));
 for(const track of project.tracks){
  if(clipIds){
   if(track.frozenTrack)continue;
   let changed=0;for(const clip of track.clips)if(clip.audioId&&clipIds.has(clip.id)&&shift(clip))changed++;
   if(changed){moved+=changed;saveActivePlaylist(track);}
   continue;
  }
  if(trackId&&track.id!==trackId||track.frozenTrack)continue;
  saveActivePlaylist(track);
  // The visible clips first (counted), then the takes kept in the other playlists of the track.
  for(const clip of track.clips)if(take(clip)&&shift(clip))moved++;
  for(const list of track.playlists||[])if(list.id!==track.activePlaylist)for(const clip of list.clips)if(take(clip))shift(clip);
  saveActivePlaylist(track);
 }
 return {moved};
}
