// AE.03 — RELAY ping-pong delay, computed sample by sample (relay-worklet.js), DSP revision 9.
//
// RELAY used to be a native feedback cycle (DelayNode → gain → biquad → DelayNode). Chromium does not
// process the nodes of such a cycle in a fixed order, so two renders of the same session could differ
// (−18.5 dB from the first crossed repeat on; audit AE.01, finding 6). This is the same circuit in one
// processor, so every render is identical:
//   left  = delayL( in + toneL( feedback · right ) )
//   right = delayR( toneR( feedback · left ) )
//   out   = 0.7 · [left, right]
// The input is summed to mono (L+R), as the native version's hard-panned StereoPanners did. Delays read
// with linear interpolation like DelayNode; the tone filters are Web Audio 'lowpass' biquads (Q in dB).
export const RELAY_REVISION=9,RELAY_MAX_SECONDS=6,RELAY_SUM=.7;
// Web Audio BiquadFilterNode 'lowpass' coefficients (Q in dB), normalised by a0.
export function lowpassCoefficients(frequency,qDb,sampleRate){
 const f=Math.max(1,Math.min(sampleRate/2-1,frequency)),w=2*Math.PI*f/sampleRate,cos=Math.cos(w),alpha=Math.sin(w)/(2*10**(qDb/20)),a0=1+alpha;
 return {b0:(1-cos)/2/a0,b1:(1-cos)/a0,b2:(1-cos)/2/a0,a1:-2*cos/a0,a2:(1-alpha)/a0};
}
class Lowpass{constructor(){this.x1=this.x2=this.y1=this.y2=0;this.c=null;this.key='';}
 set(f,q,rate){const key=f+'|'+q;if(key!==this.key){this.key=key;this.c=lowpassCoefficients(f,q,rate);}}
 run(x){const c=this.c,y=c.b0*x+c.b1*this.x1+c.b2*this.x2-c.a1*this.y1-c.a2*this.y2;this.x2=this.x1;this.x1=x;this.y2=this.y1;this.y1=Number.isFinite(y)?y:0;return this.y1;}}
class Line{constructor(n){this.buf=new Float32Array(n);this.w=0;}
 write(x){this.buf[this.w]=x;this.w=(this.w+1)%this.buf.length;}
 // Value written `d` samples ago (d ≥ 1), linear interpolation.
 read(d){const n=this.buf.length,dd=Math.max(1,Math.min(n-2,d)),i=Math.floor(dd),f=dd-i,a=this.buf[(this.w-i+n*2)%n],b=this.buf[(this.w-i-1+n*2)%n];return a+(b-a)*f;}}
export class RelayDelay{
 constructor(sampleRate){this.rate=sampleRate;const n=Math.ceil(RELAY_MAX_SECONDS*sampleRate)+4;this.l=new Line(n);this.r=new Line(n);this.toneL=new Lowpass();this.toneR=new Lowpass();this.outL=0;this.outR=0;}
 /** @param {ArrayLike<number>} timeL a-rate seconds @param {ArrayLike<number>} timeR */
 process(inL,inR,outL,outR,timeL,timeR,feedback,tone,qDb){
  this.toneL.set(tone,qDb,this.rate);this.toneR.set(tone,qDb,this.rate);
  const n=outL.length,rate=this.rate;
  for(let i=0;i<n;i++){
   const dl=(timeL.length>1?timeL[i]:timeL[0])*rate,dr=(timeR.length>1?timeR[i]:timeR[0])*rate;
   // Read the delayed outputs, then write this sample's inputs (feedback uses the previous outputs).
   const left=this.l.read(dl),right=this.r.read(dr);
   const m=inR?inL[i]+inR[i]:inL?inL[i]:0;
   this.l.write(m+this.toneL.run(feedback*right));this.r.write(this.toneR.run(feedback*left));
   outL[i]=RELAY_SUM*left;outR[i]=RELAY_SUM*right;
  }
 }
}
