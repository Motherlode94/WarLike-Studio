// One engine for every session. A session saved by an older Studio is upgraded when it is opened: it runs the
// current DSP (DSP_REVISION) like a new one, and its data is migrated so its mix keeps its balance:
//  - instruments (AE.04 output trims, revision 8): each instrument fader is moved by the opposite of its new trim,
//    so the instrument sounds exactly as loud as before in that mix;
//  - recorded voice (revision 10): a take levelled by its peak is re-levelled on its sung loudness (0 VU),
//    keeping any gain the user added on the clip.
// Other revisions are corrections (pan law, latency, aliasing, reproducibility) and need no data change.
import {DSP_REVISION} from './filter-q.js';
import {initialTrackVolume} from './track-volume.js';
import {INSTRUMENT_TRIM_DB,LEVELS_REVISION} from './instrument-levels.js';
import {voiceLevelGain,normalisationGain,measureBuffer,clampClipGain,VOICE_LEVEL_REVISION} from './recording.js';
const TRACK_VOLUME_MIN=-48,TRACK_VOLUME_MAX=12;
export function upgradeProject(project,assets=new Map()){
 const from=Number(project?.dspRevision)||1;
 if(!project||from>=DSP_REVISION)return null;
 const report={from,to:DSP_REVISION,faders:0,takes:0};
 for(const track of project.tracks||[]){
  const trim=from<LEVELS_REVISION?INSTRUMENT_TRIM_DB[track.type]||0:0;
  if(trim){track.volume=Math.round(Math.max(TRACK_VOLUME_MIN,Math.min(TRACK_VOLUME_MAX,(Number(track.volume)||0)-trim))*10)/10;report.faders++;
   // Its starting volume moves the same way, so a reset returns to the same level in the mix.
   track.initialVolume=Math.round(Math.max(TRACK_VOLUME_MIN,Math.min(TRACK_VOLUME_MAX,initialTrackVolume(track)-trim))*10)/10;}
  if(from<VOICE_LEVEL_REVISION)for(const clip of track.clips||[]){
   const buffer=clip.recorded&&clip.audioId?assets.get(clip.audioId)?.buffer:null;if(!buffer)continue;
   const delta=voiceLevelGain(buffer).gainDb-normalisationGain(measureBuffer(buffer)).gainDb;
   if(Math.abs(delta)>=.1){clip.gainDb=Math.round(clampClipGain((Number(clip.gainDb)||0)+delta)*10)/10;report.takes++;}
  }
 }
 project.dspRevision=DSP_REVISION;
 return report;
}
