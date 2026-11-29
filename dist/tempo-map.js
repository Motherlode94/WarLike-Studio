// Tempo and meter changes along the song (Pro Tools Tempo and Meter rulers, FL Studio tempo automation and
// time-signature markers). Pure functions, no DOM.
//
// Positions are stored like every clip: in session bars of 16 sixteenth-note steps. `project.bpm` is the tempo
// from the start; `project.tempoMap` lists later changes [{bar,bpm}]. `project.meterMap` lists meters
// [{bar,numerator,denominator}]; without an entry at bar 0 the song starts in 4/4. A meter only changes how bars
// are counted, drawn and clicked: clips and notes keep their positions.
// Projects without these arrays behave exactly as before.
export const MIN_BPM=20,MAX_BPM=400;
const round16=bar=>Math.round(bar*16)/16;
export function normaliseTempoMap(list){
 const seen=new Map();
 for(const e of Array.isArray(list)?list:[]){const bar=round16(Number(e?.bar)),bpm=Number(e?.bpm);if(!(bar>0)||!Number.isFinite(bpm))continue;seen.set(bar,{bar,bpm:Math.round(Math.max(MIN_BPM,Math.min(MAX_BPM,bpm))*100)/100});}
 return [...seen.values()].sort((a,b)=>a.bar-b.bar);
}
export const hasTempoMap=project=>Array.isArray(project?.tempoMap)&&project.tempoMap.length>0;
// Tempo segments in steps: [{start,end,bpm,seconds}] where seconds is the time at the segment start.
export function tempoSegments(project){
 const out=[];let start=0,bpm=Number(project.bpm)||120,seconds=0;
 for(const e of hasTempoMap(project)?project.tempoMap:[]){
  const at=e.bar*16;if(!(at>start)){bpm=e.bpm;continue;}
  out.push({start,end:at,bpm,seconds});seconds+=(at-start)*15/bpm;start=at;bpm=e.bpm;
 }
 out.push({start,end:Infinity,bpm,seconds});return out;
}
export function tempoAtStep(project,step){
 if(!hasTempoMap(project))return project.bpm;
 let bpm=project.bpm;for(const e of project.tempoMap){if(e.bar*16<=step+1e-9)bpm=e.bpm;else break;}return bpm;
}
export const tempoAt=(project,bar)=>tempoAtStep(project,bar*16);
export function secondsAtStep(project,step){
 if(!hasTempoMap(project))return step*15/project.bpm;
 const segments=tempoSegments(project);let s=segments[0];for(const next of segments){if(next.start<=step)s=next;else break;}
 return s.seconds+(step-s.start)*15/s.bpm;
}
export function stepAtSeconds(project,seconds){
 if(!hasTempoMap(project))return seconds*project.bpm/15;
 const segments=tempoSegments(project);let s=segments[0];for(const next of segments){if(next.seconds<=seconds)s=next;else break;}
 return s.start+(seconds-s.seconds)*s.bpm/15;
}
export const spanSeconds=(project,fromStep,toStep)=>secondsAtStep(project,toStep)-secondsAtStep(project,fromStep);
// Length in bars of audio lasting `seconds` when it starts at `startBar`: audio keeps its real duration.
export const barsForSeconds=(project,startBar,seconds)=>stepAtSeconds(project,secondsAtStep(project,startBar*16)+seconds)/16-startBar;
// After a tempo edit, audio clips keep their duration in seconds: their length in bars is recomputed.
export function refitAudioClips(before,after){
 let changed=0;
 for(const track of after.tracks||[])for(const clip of track.clips||[]){
  if(!clip.audioId||!Number.isFinite(clip.start)||!Number.isFinite(clip.length))continue;
  const seconds=spanSeconds(before,clip.start*16,(clip.start+clip.length)*16),length=barsForSeconds(after,clip.start,seconds);
  if(Math.abs(length-clip.length)>1e-9){clip.length=length;changed++;}
 }
 return changed;
}

const DENOMINATORS=[2,4,8,16];
export function normaliseMeterMap(list){
 const seen=new Map();
 for(const e of Array.isArray(list)?list:[]){const bar=round16(Number(e?.bar)),n=Math.round(Number(e?.numerator)),d=Number(e?.denominator);if(!(bar>=0)||!(n>=1&&n<=32)||!DENOMINATORS.includes(d))continue;seen.set(bar,{bar,numerator:n,denominator:d});}
 const out=[...seen.values()].sort((a,b)=>a.bar-b.bar);
 // A lone 4/4 at the start says nothing: keep such projects free of a meter map.
 return out.length===1&&out[0].bar===0&&out[0].numerator===4&&out[0].denominator===4?[]:out;
}
export const hasMeterMap=project=>Array.isArray(project?.meterMap)&&project.meterMap.length>0;
// Meter segments in steps: [{start,end,numerator,denominator,barSteps,beatSteps,firstBar}] (firstBar is 1-based).
export function meterSegments(project){
 const out=[];let current={start:0,numerator:4,denominator:4},number=1;
 const close=end=>{const barSteps=current.numerator*16/current.denominator,segment={...current,end,barSteps,beatSteps:16/current.denominator,firstBar:number};out.push(segment);if(Number.isFinite(end))number+=Math.ceil((end-current.start)/barSteps-1e-9);};
 for(const e of hasMeterMap(project)?project.meterMap:[]){const at=e.bar*16;if(at<=current.start){current={start:current.start,numerator:e.numerator,denominator:e.denominator};continue;}close(at);current={start:at,numerator:e.numerator,denominator:e.denominator};}
 close(Infinity);return out;
}
const segmentAt=(segments,step)=>{let s=segments[0];for(const next of segments){if(next.start<=step+1e-9)s=next;else break;}return s;};
// 1-based bar, beat and sixteenth at a step, counted through the meter changes.
export function musicalPosition(project,step){
 if(!hasMeterMap(project)){const s=Math.max(0,step);return {bar:Math.floor(s/16)+1,beat:Math.floor(s%16/4)+1,sixteenth:Math.floor(s%4)+1,numerator:4,denominator:4};}
 const s=segmentAt(meterSegments(project),step),local=Math.max(0,step-s.start),inBar=local%s.barSteps;
 return {bar:s.firstBar+Math.floor(local/s.barSteps+1e-9),beat:Math.floor(inBar/s.beatSteps+1e-9)+1,sixteenth:Math.floor(inBar%s.beatSteps+1e-9)+1,numerator:s.numerator,denominator:s.denominator};
}
// Every bar line up to totalSteps: [{step,number,meterChange}].
export function barLines(project,totalSteps){
 const out=[];
 for(const s of meterSegments(project)){
  const end=Math.min(s.end,totalSteps);
  for(let step=s.start,number=s.firstBar;step<end-1e-9;step+=s.barSteps,number++)out.push({step,number,meterChange:step===s.start&&s.start>0});
 }
 return out;
}
// Metronome: is this step a beat, and is it the first beat of a bar?
export function clickAt(project,step){
 if(!hasMeterMap(project))return step%4===0?{accent:step%16===0}:null;
 const s=segmentAt(meterSegments(project),step),local=step-s.start,inBar=local%s.barSteps;
 if(Math.abs(inBar%s.beatSteps)>1e-9)return null;
 return {accent:inBar<1e-9};
}
// Position (in session bars) of a musical bar number, for "go to bar" and for placing events.
export function barStart(project,number){
 const segments=meterSegments(project);let s=segments[0];for(const next of segments){if(next.firstBar<=number)s=next;else break;}
 return (s.start+Math.max(0,number-s.firstBar)*s.barSteps)/16;
}
// Snap a session-bar position to the nearest musical bar line.
export function snapToBarLine(project,bar){
 if(!hasMeterMap(project))return Math.round(bar);
 const step=bar*16,s=segmentAt(meterSegments(project),step),local=step-s.start,snapped=s.start+Math.round(local/s.barSteps)*s.barSteps;
 return Math.min(snapped,s.end)/16;
}
export const meterLabel=e=>e.numerator+'/'+e.denominator;
