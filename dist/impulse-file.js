// AE.13 — Imported impulse responses for EXO SPACE (pure, tested in Node).
// A user IR (WAV, AIFF, MP3… decoded by the browser) is prepared for a ConvolverNode:
//  - resampled to the context rate (a ConvolverNode refuses a buffer at another rate; offline exports may
//    run at another rate than the live context);
//  - trimmed: « start » skips the beginning (an IR recorded with silence before the direct sound),
//    « length » keeps that many seconds (0 = everything, up to IMPULSE_MAX_SECONDS);
//  - optionally reversed;
//  - faded out over the last FADE_MS (a hard cut at the trim point clicks in every tail).
// Channel layouts follow the ConvolverNode: 1 (mono), 2 (stereo) or 4 (true stereo: LL, LR, RL, RR).
// Any other count keeps its first two channels. The level is left to the ConvolverNode's normalisation,
// as for the computed responses, so an imported IR sits at the same level as Classique.
export const IMPULSE_MAX_SECONDS=10,FADE_MS=20;
export function impulseChannelCount(n){return n===1||n===2||n===4?n:Math.min(2,Math.max(1,n))}

/**
 * @param {Float32Array[]} channels source channels
 * @param {number} sourceRate @param {number} targetRate
 * @param {{start?:number,length?:number,reverse?:boolean}} options start in ms, length in s
 * @returns {Float32Array[]} prepared channels at targetRate (at least one sample)
 */
export function prepareImpulse(channels,sourceRate,targetRate,{start=0,length=0,reverse=false}={}){
 if(!channels?.length||!(sourceRate>0)||!(targetRate>0))throw Error('Réponse impulsionnelle invalide.');
 const used=channels.slice(0,impulseChannelCount(channels.length));
 const total=used[0].length,from=Math.min(total-1,Math.max(0,Math.round(Math.max(0,start)/1000*sourceRate)));
 const maxSeconds=length>0?Math.min(length,IMPULSE_MAX_SECONDS):IMPULSE_MAX_SECONDS;
 const to=Math.min(total,from+Math.max(1,Math.round(maxSeconds*sourceRate)));
 const ratio=targetRate/sourceRate,count=Math.max(1,Math.round((to-from)*ratio));
 const fade=Math.min(count,Math.round(FADE_MS/1000*targetRate));
 return used.map(src=>{
  const out=new Float32Array(count);
  for(let i=0;i<count;i++){
   // Linear interpolation; at equal rates this reads the samples as they are.
   const p=from+i/ratio,k=Math.floor(p),f=p-k,a=src[Math.min(to-1,k)]??0,b=src[Math.min(to-1,k+1)]??a;
   out[i]=Number.isFinite(a+(b-a)*f)?a+(b-a)*f:0;
  }
  // Fade the trimmed end of the tail, then reverse: a reversed IR then swells in from silence and keeps
  // its direct sound intact at the end.
  for(let i=0;i<fade;i++)out[count-1-i]*=i/fade;
  if(reverse)out.reverse();
  return out;
 });
}

// How long the prepared IR rings, in seconds, for a source of this duration: used to size export tails.
export function impulseTailSeconds({irStart=0,irLength=0}={},sourceSeconds=0){
 const available=Math.max(0,(Number(sourceSeconds)||0)-Math.max(0,Number(irStart)||0)/1000);
 return Math.min(available,irLength>0?Math.min(irLength,IMPULSE_MAX_SECONDS):IMPULSE_MAX_SECONDS);
}

// Summary shown on the face: duration and channel layout of the prepared IR.
export function describeImpulse(buffer){
 if(!buffer)return '';
 const layout={1:'mono',2:'stéréo',4:'true stereo'}[impulseChannelCount(buffer.numberOfChannels)];
 return `${buffer.duration.toFixed(2)} s · ${layout}`;
}
