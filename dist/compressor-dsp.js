import {dynamicsFrames} from './dynamics-timing.js';

// Feedforward soft knee and smooth decoupled detector in the log domain.
// Giannoulis, Massberg & Reiss, JAES 60(6), 2012, equations (4), (17), (23).
// Original implementation; the displayed transfer uses this same function.
export function compressorCurve(input,threshold,ratio,knee){
 const slope=1/Math.max(1,ratio)-1,delta=input-threshold,k=Math.max(0,knee);
 if(k===0)return input+(delta>0?slope*delta:0);
 if(delta<=-k/2)return input;
 if(delta>=k/2)return input+slope*delta;
 return input+slope*(delta+k/2)**2/(2*k);
}

// AE.07 — Characters of the shared compressor. 0 = Clean (the transparent feedforward law above, unchanged).
// 1 = FET, after the 1176: peak detector, harder knee, program-dependent release (fast after a short
//     transient, slower when compression lasts) and odd harmonics growing with the gain reduction.
// 2 = Optical, after the LA-2A's T4 cell: averaged (RMS-like) detection, soft knee of at least 10 dB, fixed
//     10 ms attack, two-stage release (about 60 ms for the first half, then 0.5 to 5 s in all depending on how long
//     and how hard the cell was lit). Like the original, Attack and Release do not apply in this mode.
// AE.08 —
// 3 = VCA bus, after the SSL G-series bus compressor: stereo-linked detection on a short (2 ms) average, the knee
//     as set, and a two-stage "auto" release: a fast stage (Release) recovers transients, a slow stage
//     (about 0.6 s) charged only by sustained compression holds the bus together. No added colour.
// 4 = Vari-Mu, after the Fairchild 670 / Manley Variable-Mu: the ratio grows with the level (gentle just above
//     the threshold, reaching the set ratio about 12 dB above), averaged detection, attack of at least 1 ms,
//     release slowed by sustained compression (up to 4 × Release), and even harmonics growing with the reduction
//     (the tube's bias moves as the gain is pulled down).
// These are behavioural models of published characteristics, not circuit simulations.
export const COMPRESSOR_CHARACTERS=Object.freeze(['Clean','FET','Optique','VCA','Vari-Mu']);
const clamp01=x=>x<0?0:x>1?1:x;
export const characterModel=model=>{const m=Math.round(Number(model)||0);return m<0?0:m>4?4:m;};
// Knee actually used by each character (the transfer display draws this same law).
export const characterKnee=(knee,model=0)=>{const m=characterModel(model);return m===2?Math.max(10,knee):m===1?knee*.25:knee;};
// Vari-Mu: the reduction grows as d²/(d+12) above the threshold, so the ratio rises with the level.
const VARIMU_WIDTH=12;
export function variMuReduction(level,threshold,ratio){const d=level-threshold;return d<=0?0:(1-1/Math.max(1,ratio))*d*d/(d+VARIMU_WIDTH);}
// Static output level of each character for a steady input level (dB); the transfer display draws this.
export function characterCurve(input,threshold,ratio,knee,model=0){const m=characterModel(model);return m===4?input-variMuReduction(input,threshold,ratio):compressorCurve(input,threshold,ratio,characterKnee(knee,m));}

export class StereoCompressor {
 constructor(rate){
  this.rate=rate;this.delayFrames=dynamicsFrames(rate);
  this.leftDelay=new Float32Array(this.delayFrames);this.rightDelay=new Float32Array(this.delayFrames);
  this.index=0;this.released=0;this.envelope=0;this.gain=1;this.reduction=0;this.left=0;this.right=0;
  this.attack=this.release=NaN;
  // Character state (FET / Optical); untouched in Clean.
  this.memory=0;this.peakReduction=0;this.rms=0;this.slow=0;this.evenL=0;this.evenR=0;
 }
 process(left,right,threshold=-20,ratio=3,knee=6,attack=.02,release=.18,_frequency,model=0){
  if(model>=.5)return this.processCharacter(left,right,threshold,ratio,knee,attack,release,characterModel(model));
  left=Number.isFinite(left)?left:0;right=Number.isFinite(right)?right:0;
  if(attack!==this.attack){this.attack=attack;this.attackCoefficient=Math.exp(-1/(Math.max(.0001,attack)*this.rate));}
  if(release!==this.release){this.release=release;this.releaseCoefficient=Math.exp(-1/(Math.max(.005,release)*this.rate));}
  // External side-chain: when a key sample is supplied the detector follows the key (mono peak),
  // the audio path is unchanged. Without a key the detector follows the input as before.
  const key=this.key;this.key=undefined;
  const peak=key===undefined?Math.max(Math.abs(left),Math.abs(right)):Math.abs(key);
  // Below the knee the curve requests exactly 0 dB: skip the logarithm there (same result, far less work).
  if(threshold!==this.quietThreshold||knee!==this.quietKnee){this.quietThreshold=threshold;this.quietKnee=knee;this.quietBelow=10**((threshold-Math.max(0,knee)/2)/20)*.999;}
  let requested=0;
  if(peak>this.quietBelow){const level=20*Math.log10(Math.max(1e-12,peak));requested=Math.max(0,level-compressorCurve(level,threshold,ratio,knee));}
  this.released=Math.max(requested,this.releaseCoefficient*this.released+(1-this.releaseCoefficient)*requested);
  this.envelope=this.attackCoefficient*this.envelope+(1-this.attackCoefficient)*this.released;
  if(this.released<1e-10)this.released=0;
  if(this.envelope<1e-10)this.envelope=0;
  this.reduction=this.envelope>0?-this.envelope:0;this.gain=this.envelope>0?10**(-this.envelope/20):1;
  this.silentRun=left===0&&right===0?(this.silentRun||0)+1:0;
  const delayedLeft=this.leftDelay[this.index],delayedRight=this.rightDelay[this.index];
  this.leftDelay[this.index]=left;this.rightDelay[this.index]=right;
  if(++this.index===this.delayFrames)this.index=0;
  this.left=delayedLeft*this.gain;this.right=delayedRight*this.gain;
 }
 // Clean mode at rest: no reduction pending and the look-ahead line holds only silence. Fed silence, it outputs silence.
 idle(){return this.released===0&&this.envelope===0&&(this.silentRun||0)>=this.delayFrames;}
 processCharacter(left,right,threshold,ratio,knee,attack,release,model){
  // Character modes write the shared look-ahead line too: the Clean idle shortcut must wait for it to drain again.
  this.silentRun=0;
  left=Number.isFinite(left)?left:0;right=Number.isFinite(right)?right:0;const rate=this.rate,key=this.key;this.key=undefined;
  const peak=key===undefined?Math.max(Math.abs(left),Math.abs(right)):Math.abs(key);let level,requested;
  if(model===3||model===4){
   // VCA / Vari-Mu: averaged detection (2 ms for the VCA, 5 ms for the tube's side-chain).
   const a=Math.exp(-1/((model===3?.002:.005)*rate));this.rms=a*this.rms+(1-a)*peak*peak;level=10*Math.log10(Math.max(1e-24,this.rms*2));
   requested=model===3?Math.max(0,level-compressorCurve(level,threshold,ratio,knee)):variMuReduction(level,threshold,ratio);
   return this.processBus(left,right,requested,attack,release,model);
  }
  if(model===2){
   // T4: the cell responds to the averaged power (10 ms), soft knee of at least 10 dB.
   const a=Math.exp(-1/(.01*rate));this.rms=a*this.rms+(1-a)*peak*peak;level=10*Math.log10(Math.max(1e-24,this.rms*2));
   requested=Math.max(0,level-compressorCurve(level,threshold,ratio,characterKnee(knee,2)));
  }else{level=20*Math.log10(Math.max(1e-12,peak));requested=Math.max(0,level-compressorCurve(level,threshold,ratio,characterKnee(knee,1)));}
  // Memory of the compression (0..1): charges while more than 2 dB are taken, then slowly discharges.
  const lit=requested>2?1:0,charge=Math.exp(-1/((lit?(model===2?2:.4):(model===2?4:1.2))*rate));this.memory=charge*this.memory+(1-charge)*lit;
  this.peakReduction=Math.max(this.envelope,this.peakReduction*Math.exp(-1/(3*rate)));
  let attackTime,releaseTime;
  if(model===2){attackTime=.01;releaseTime=this.released>this.peakReduction*.5?.06:.25+2.25*this.memory;}
  else{attackTime=Math.max(.00002,attack);releaseTime=Math.max(.005,release)*(.35+1.65*this.memory);}
  const ac=Math.exp(-1/(attackTime*rate)),rc=Math.exp(-1/(releaseTime*rate));
  this.released=Math.max(requested,rc*this.released+(1-rc)*requested);
  this.envelope=ac*this.envelope+(1-ac)*this.released;
  if(this.released<1e-10)this.released=0;if(this.envelope<1e-10)this.envelope=0;
  this.reduction=this.envelope>0?-this.envelope:0;this.gain=10**(-this.envelope/20);
  const delayedLeft=this.leftDelay[this.index],delayedRight=this.rightDelay[this.index];
  this.leftDelay[this.index]=left;this.rightDelay[this.index]=right;if(++this.index===this.delayFrames)this.index=0;
  let l=delayedLeft,r=delayedRight;
  if(model===1){
   // FET coloration: the FET works as a variable resistor across the signal, and bends it more the more it
   // conducts, i.e. the deeper the reduction. Odd harmonics, unity gain for small signals.
   const k=1.2*clamp01(this.envelope/24)**1.5;if(k>1e-4){l=Math.tanh(k*l)/k;r=Math.tanh(k*r)/k;}
  }
  this.left=l*this.gain;this.right=r*this.gain;
 }

 processBus(left,right,requested,attack,release,model){
  const rate=this.rate;
  // Memory of sustained compression (more than 2 dB taken), as for the FET.
  const lit=requested>2?1:0,charge=Math.exp(-1/((lit?.4:1.2)*rate));this.memory=charge*this.memory+(1-charge)*lit;
  const attackTime=model===4?Math.max(.001,attack):Math.max(.0001,attack);
  const releaseTime=model===4?Math.max(.005,release)*(1+3*this.memory):Math.max(.005,release);
  const ac=Math.exp(-1/(attackTime*rate)),rc=Math.exp(-1/(releaseTime*rate));
  this.released=Math.max(requested,rc*this.released+(1-rc)*requested);
  let target=this.released;
  if(model===3){
   // Auto release: a slow stage follows the reduction (charges in about 1 s, lets go in about 0.6 s);
   // the gain never recovers faster than it.
   const up=Math.exp(-1/(1*rate)),down=Math.exp(-1/(.6*rate)),c=requested>this.slow?up:down;this.slow=c*this.slow+(1-c)*requested;
   if(this.slow<1e-10)this.slow=0;target=Math.max(target,this.slow);
  }
  this.envelope=ac*this.envelope+(1-ac)*target;
  if(this.released<1e-10)this.released=0;if(this.envelope<1e-10)this.envelope=0;
  this.reduction=this.envelope>0?-this.envelope:0;this.gain=10**(-this.envelope/20);
  const delayedLeft=this.leftDelay[this.index],delayedRight=this.rightDelay[this.index];
  this.leftDelay[this.index]=left;this.rightDelay[this.index]=right;if(++this.index===this.delayFrames)this.index=0;
  let l=delayedLeft,r=delayedRight;
  if(model===4){
   // Tube: second harmonic proportional to the reduction. x² minus its slow average (5 Hz) keeps the output
   // free of DC; unity gain and no colour when nothing is taken.
   const h=.06*clamp01(this.envelope/20)**1.5,dc=1-Math.exp(-2*Math.PI*5/rate);
   this.evenL+=dc*(l*l-this.evenL);this.evenR+=dc*(r*r-this.evenR);
   if(h>1e-5){l+=h*(l*l-this.evenL);r+=h*(r*r-this.evenR);}
  }
  this.left=l*this.gain;this.right=r*this.gain;
 }
}
