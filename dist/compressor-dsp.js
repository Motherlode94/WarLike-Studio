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
// These are behavioural models of published characteristics, not circuit simulations.
export const COMPRESSOR_CHARACTERS=Object.freeze(['Clean','FET','Optique']);
const clamp01=x=>x<0?0:x>1?1:x;
// Knee actually used by each character (the transfer display draws this same law).
export const characterKnee=(knee,model=0)=>model>=1.5?Math.max(10,knee):model>=.5?knee*.25:knee;

export class StereoCompressor {
 constructor(rate){
  this.rate=rate;this.delayFrames=dynamicsFrames(rate);
  this.leftDelay=new Float32Array(this.delayFrames);this.rightDelay=new Float32Array(this.delayFrames);
  this.index=0;this.released=0;this.envelope=0;this.gain=1;this.reduction=0;this.left=0;this.right=0;
  this.attack=this.release=NaN;
  // Character state (FET / Optical); untouched in Clean.
  this.memory=0;this.peakReduction=0;this.rms=0;
 }
 process(left,right,threshold=-20,ratio=3,knee=6,attack=.02,release=.18,_frequency,model=0){
  if(model>=.5)return this.processCharacter(left,right,threshold,ratio,knee,attack,release,model>=1.5?2:1);
  left=Number.isFinite(left)?left:0;right=Number.isFinite(right)?right:0;
  if(attack!==this.attack){this.attack=attack;this.attackCoefficient=Math.exp(-1/(Math.max(.0001,attack)*this.rate));}
  if(release!==this.release){this.release=release;this.releaseCoefficient=Math.exp(-1/(Math.max(.005,release)*this.rate));}
  // External side-chain: when a key sample is supplied the detector follows the key (mono peak),
  // the audio path is unchanged. Without a key the detector follows the input as before.
  const key=this.key;this.key=undefined;
  const level=20*Math.log10(Math.max(1e-12,key===undefined?Math.max(Math.abs(left),Math.abs(right)):Math.abs(key)));
  const requested=Math.max(0,level-compressorCurve(level,threshold,ratio,knee));
  this.released=Math.max(requested,this.releaseCoefficient*this.released+(1-this.releaseCoefficient)*requested);
  this.envelope=this.attackCoefficient*this.envelope+(1-this.attackCoefficient)*this.released;
  if(this.released<1e-10)this.released=0;
  if(this.envelope<1e-10)this.envelope=0;
  this.reduction=this.envelope>0?-this.envelope:0;this.gain=10**(-this.envelope/20);
  const delayedLeft=this.leftDelay[this.index],delayedRight=this.rightDelay[this.index];
  this.leftDelay[this.index]=left;this.rightDelay[this.index]=right;
  if(++this.index===this.delayFrames)this.index=0;
  this.left=delayedLeft*this.gain;this.right=delayedRight*this.gain;
 }
 processCharacter(left,right,threshold,ratio,knee,attack,release,model){
  left=Number.isFinite(left)?left:0;right=Number.isFinite(right)?right:0;const rate=this.rate,key=this.key;this.key=undefined;
  const peak=key===undefined?Math.max(Math.abs(left),Math.abs(right)):Math.abs(key);let level,requested;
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
}
