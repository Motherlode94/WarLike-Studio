import {noteIgnored} from './ignored-errors.js';
// A safety horizon bounds abandoned keys. Natural one-shot samples still decay.
export const LIVE_NOTE_SECONDS=3600;
export const LIVE_VOICE=Symbol('liveVoice');
export function createLiveVoice(ctx,out,{release=.12,onEnded=()=>{}}={}){
 const gate=ctx.createGain(),sources=new Set();gate.gain.value=1;gate.connect(out);
 const fade=Number.isFinite(release)?Math.max(.015,Math.min(4,release)):.12;
 let stopped=false,finished=false;
 const finish=()=>{if(finished)return;finished=true;gate.disconnect();onEnded();};
 return {input:gate,sources,
  watch(source){sources.add(source);source.addEventListener('ended',()=>{sources.delete(source);if(!sources.size)finish();},{once:true});},
  stop(immediate=false){if(finished||stopped&&!immediate)return;stopped=true;if(!sources.size){finish();return;}
   const now=ctx.currentTime,seconds=immediate?.015:fade;
   gate.gain.cancelScheduledValues(now);gate.gain.setValueAtTime(gate.gain.value,now);gate.gain.linearRampToValueAtTime(0,now+seconds);
   for(const source of sources)try{source.stop(now+seconds+.005);}catch(ignoredError){noteIgnored(ignoredError,'live-voice · stop')}
  }
 };
}
