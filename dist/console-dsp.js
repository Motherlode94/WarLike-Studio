// AE.18 — WAR Analog Console: the mixer's channel strip (pan law and optional analog color).
//
// Pan law. Web Audio's StereoPannerNode adds the left channel into the right when a stereo signal is
// panned right: a correlated stereo track panned hard right gains +6 dB (audit AE.01, finding 9).
// From DSP revision 7 the console pans like a real desk or a DAW's balance control:
//  - mono signal: equal-power pan (−3 dB at the centre), the same law as before;
//  - stereo signal: balance, the opposite side is attenuated and nothing is summed.
// Sessions saved before revision 7 keep the Web Audio law (LAW_LEGACY), so their mixes do not move.
//
// Color. Each channel strip can model the electronics of an analog desk: a unity-gain saturation
// whose odd and even harmonics grow with level (0 VU = −18 dBFS), and capacitive crosstalk between
// the two sides of the strip. Model 0 (Numérique) is transparent. Changes of model and drive glide
// over ~20 ms, so switching never clicks.
export const CONSOLE_REVISION=7;
export const LAW_LEGACY=0,LAW_BALANCE=1;
export const CONSOLE_MODELS=Object.freeze([
 Object.freeze({name:'Numérique',odd:0,even:0,crosstalkDb:-Infinity}),
 // Transformer-coupled class A desk: rounder, more second harmonic.
 Object.freeze({name:'Britannique',odd:.3,even:.09,crosstalkDb:-74}),
 // Discrete op-amp desk: punchier, mostly odd harmonics.
 Object.freeze({name:'Américaine',odd:.45,even:.025,crosstalkDb:-70}),
 // VCA desk: clean, light odd harmonics, the most crosstalk.
 Object.freeze({name:'VCA',odd:.16,even:.012,crosstalkDb:-62})
]);
export const consoleModel=v=>Math.max(0,Math.min(CONSOLE_MODELS.length-1,Math.round(Number(v)||0)));
export const CONSOLE_DRIVE_MAX=12;
export const consoleDrive=v=>Math.max(0,Math.min(CONSOLE_DRIVE_MAX,Number(v)||0));
// Project setting, with defaults for sessions that have none.
export function consoleSettings(value){const v=value&&typeof value==='object'?value:{};return {model:consoleModel(v.model),drive:consoleDrive(v.drive)};}
// The strip replaces the StereoPannerNode from revision 7, or in an older session once a color is chosen.
export const usesConsoleStrip=(revision,settings)=>(revision||1)>=CONSOLE_REVISION||consoleSettings(settings).model>0;
export const consoleLaw=revision=>(revision||1)>=CONSOLE_REVISION?LAW_BALANCE:LAW_LEGACY;

const HALF_PI=Math.PI/2;
/** Gains of the pan stage. Mono: [left,right]. Stereo: [LL,RL,RR,LR] = left→left, right→left, right→right, left→right. */
export function panGains(pan,stereo,law){
 const p=Math.max(-1,Math.min(1,Number(pan)||0));
 if(!stereo){const x=(p+1)/2;return [Math.cos(x*HALF_PI),Math.sin(x*HALF_PI)];}
 if(law===LAW_BALANCE)return p<=0?[1,0,Math.cos(-p*HALF_PI),0]:[Math.cos(p*HALF_PI),0,1,0];
 // Web Audio StereoPannerNode, stereo input (the legacy law).
 if(p<=0){const x=p+1;return [1,Math.cos(x*HALF_PI),Math.sin(x*HALF_PI),0];}
 const x=p;return [Math.cos(x*HALF_PI),0,1,Math.sin(x*HALF_PI)];
}

// Harmonic stage, in units where 1 = +6 dBFS before drive. Small-signal gain is exactly 1, so the
// level does not move with the model: y = (1−m)·u + m·tanh(u) (odd), plus e·tanh(u)² high-passed (even).
export function colorSample(u,odd,even){const t=Math.tanh(u);return [(1-odd)*u+odd*t,even*t*t];}

export class ConsoleStrip {
 constructor(sampleRate){
  this.sr=sampleRate;
  // ~20 ms glide for model and drive changes.
  this.glide=1-Math.exp(-1/(.02*sampleRate));
  this.odd=0;this.even=0;this.xt=0;this.drive=1;
  // Even-harmonic DC blocker (5 Hz) per side; crosstalk high-pass (1 kHz) per side.
  this.dcA=Math.exp(-2*Math.PI*5/sampleRate);this.dcX=[0,0];this.dcY=[0,0];
  this.xtA=Math.exp(-2*Math.PI*1000/sampleRate);this.xtX=[0,0];this.xtY=[0,0];
 }
 get active(){return this.odd>1e-6||this.even>1e-6||this.xt>1e-9;}
 /**
  * @param {Float32Array|null} l @param {Float32Array|null} r input (r null = mono)
  * @param {Float32Array} ol @param {Float32Array} or outputs
  * @param {Float32Array|number[]} pan a-rate pan values (length 1 or n)
  */
 process(l,r,ol,or,pan,law,model,driveDb){
  const n=ol.length,stereo=!!r,target=CONSOLE_MODELS[consoleModel(model)],to=target.odd,te=target.even,tx=Number.isFinite(target.crosstalkDb)?10**(target.crosstalkDb/20):0,td=10**(consoleDrive(driveDb)/20),g=this.glide;
  let gains=panGains(pan[0],stereo,law);
  const still=Math.abs(this.odd-to)<1e-7&&Math.abs(this.even-te)<1e-7&&Math.abs(this.xt-tx)<1e-10&&Math.abs(this.drive-td)<1e-7;
  if(still){this.odd=to;this.even=te;this.xt=tx;this.drive=td;}
  for(let i=0;i<n;i++){
   if(pan.length>1&&i>0)gains=panGains(pan[i],stereo,law);
   const a=l?l[i]:0,b=r?r[i]:0;
   let L,R;
   if(stereo){L=a*gains[0]+b*gains[1];R=b*gains[2]+a*gains[3];}else{L=a*gains[0];R=a*gains[1];}
   if(!still){this.odd+=(to-this.odd)*g;this.even+=(te-this.even)*g;this.xt+=(tx-this.xt)*g;this.drive+=(td-this.drive)*g;}
   if(this.active){
    const k=this.drive/2,inv=1/k;
    const [lo,le]=colorSample(L*k,this.odd,this.even),[ro,re]=colorSample(R*k,this.odd,this.even);
    // Even harmonics without their DC: y[n] = x[n] − x[n−1] + a·y[n−1].
    const dl=le-this.dcX[0]+this.dcA*this.dcY[0];this.dcX[0]=le;this.dcY[0]=dl;
    const dr=re-this.dcX[1]+this.dcA*this.dcY[1];this.dcX[1]=re;this.dcY[1]=dr;
    L=(lo+dl)*inv;R=(ro+dr)*inv;
    // Capacitive crosstalk: each side leaks a high-passed copy into the other.
    const hl=this.xtA*(this.xtY[0]+L-this.xtX[0]);this.xtX[0]=L;this.xtY[0]=hl;
    const hr=this.xtA*(this.xtY[1]+R-this.xtX[1]);this.xtX[1]=R;this.xtY[1]=hr;
    const x=this.xt;L+=x*hr;R+=x*hl;
   }
   ol[i]=Number.isFinite(L)?L:0;or[i]=Number.isFinite(R)?R:0;
  }
 }
}
