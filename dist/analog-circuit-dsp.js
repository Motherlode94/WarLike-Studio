// AE.10 — Analog saturation circuits. Behavioural models of three families of hardware, run at 4× the
// sample rate (own polyphase oversampler) so that the dynamic and frequency-dependent parts work on a clean
// signal. A static WaveShaper (the "Classique" circuit, unchanged) cannot do any of this: its output depends
// only on the present sample.
//
// 1 Lampe (triode stage): asymmetric transfer (even harmonics), and grid conduction: positive peaks charge
//   the coupling capacitor, which shifts the bias for the next hundred milliseconds. Loud passages therefore
//   change the colour and soften the attacks ("blocking" / "sag"), then recover.
// 2 Bande (tape): pre-emphasis before the magnetic layer and de-emphasis after (the highs saturate first
//   and are compressed by a hard drive), a hysteresis loop (magnetisation lags the field: phase lag and odd
//   harmonics growing with level), and the head bump around 60 Hz.
// 3 Transformateur (iron core): the core saturates on the flux, the integral of the voltage. The distortion
//   is therefore strongest at low frequencies and falls by about 6 dB per octave above ~40 Hz, mostly odd.
// These are behavioural models of published characteristics, not circuit simulations of a given unit.
export const CIRCUIT_MODELS=Object.freeze(['Classique','Lampe','Bande','Transformateur']);
export const circuitModel=v=>{const m=Math.round(Number(v)||0);return m<0?0:m>3?3:m;};
export const OVERSAMPLE=4,FIR_TAPS=97;
// Frames of delay of the oversampler alone (up then down), at the base rate.
export const CIRCUIT_FIR_FRAMES=(FIR_TAPS-1)/OVERSAMPLE;

// Kaiser-windowed sinc lowpass at 4× the rate, cut at 0.45 of the base rate.
function besselI0(x){let s=1,t=1;for(let k=1;k<30;k++){t*=(x/(2*k))**2;s+=t;}return s;}
const FIR=(()=>{const n=FIR_TAPS,mid=(n-1)/2,fc=.45/OVERSAMPLE,beta=9,out=new Float64Array(n);let sum=0;
 for(let i=0;i<n;i++){const t=i-mid,sinc=t===0?2*fc:Math.sin(2*Math.PI*fc*t)/(Math.PI*t),w=besselI0(beta*Math.sqrt(1-(t/mid)**2))/besselI0(beta);out[i]=sinc*w;sum+=out[i];}
 for(let i=0;i<n;i++)out[i]/=sum;return out;})();

// One channel of one circuit.
export class AnalogCircuit{
 constructor(rate){
  this.rate=rate;const fs=rate*OVERSAMPLE;this.fs=fs;
  this.up=new Float64Array(FIR_TAPS);this.upIndex=0;this.down=new Float64Array(FIR_TAPS);this.downIndex=0;
  const pole=f=>1-Math.exp(-2*Math.PI*f/fs);
  // Tube: coupling capacitor (charges in ~2 ms on grid current, discharges in ~150 ms).
  this.grid=0;this.gridCharge=pole(80);this.gridLeak=pole(1);
  // Tape: emphasis shelves (one pole at 2.5 kHz), hysteresis state.
  this.emph=0;this.deemph=0;this.prevM=0;this.emphPole=pole(2500);this.play=0;this.prevTape=0;
  // Transformer: flux = leaky integral of the voltage (corner 40 Hz).
  this.flux=0;this.fluxPole=pole(40);
  // Base-rate filters: DC blocker (10 Hz) and the tape head bump (peaking +2.5 dB at 60 Hz, Q 1).
  this.dcX=0;this.dcY=0;this.dcR=Math.exp(-2*Math.PI*10/rate);
  const w=2*Math.PI*60/rate,A=10**(2.5/40),alpha=Math.sin(w)/2,c=Math.cos(w),a0=1+alpha/A;
  this.bump=[(1+alpha*A)/a0,-2*c/a0,(1-alpha*A)/a0,-2*c/a0,(1-alpha/A)/a0];this.bz=[0,0,0,0];
 }
 // x: input sample; drive: linear gain into the circuit; bias: 0..1; model 1..3.
 process(x,drive,bias,model){
  x=Number.isFinite(x)?x:0;
  // Upsample: zero-stuffing then the polyphase lowpass (gain ×4 restores the level).
  let acc=0;const ups=this.up;// The output is taken on phase 0, so the delay is exactly CIRCUIT_FIR_FRAMES.
  for(let p=0;p<OVERSAMPLE;p++){
   this.up[this.upIndex]=p===0?x*OVERSAMPLE:0;
   let y=0,k=this.upIndex;for(let i=0;i<FIR_TAPS;i++){y+=FIR[i]*ups[k];k=k===0?FIR_TAPS-1:k-1;}
   this.upIndex=this.upIndex+1===FIR_TAPS?0:this.upIndex+1;
   const s=this.core(y*drive,bias,model);
   this.down[this.downIndex]=s;
   if(p===0){let k2=this.downIndex;for(let i=0;i<FIR_TAPS;i++){acc+=FIR[i]*this.down[k2];k2=k2===0?FIR_TAPS-1:k2-1;}}
   this.downIndex=this.downIndex+1===FIR_TAPS?0:this.downIndex+1;
  }
  // DC blocker, then the head bump for tape.
  const dc=acc-this.dcX+this.dcR*this.dcY;this.dcX=acc;this.dcY=dc;let out=dc;
  if(model===2){const b=this.bump,z=this.bz,y=b[0]*out+b[1]*z[0]+b[2]*z[1]-b[3]*z[2]-b[4]*z[3];z[1]=z[0];z[0]=out;z[3]=z[2];z[2]=y;out=y;}
  return out;
 }
 core(u,bias,model){
  if(model===1){
   // Triode: soft on the positive side, harder towards cut-off. Static bias from the Bias control,
   // dynamic bias from the grid current (positive excursions charge the coupling capacitor).
   // The grid conducts once the signal drives it past the operating point (0.3 above rest); at rest
   // nothing flows, so engaging the circuit makes no thump.
   const b0=.15+.35*bias,conduct=u>.3?(u-.3)*.8:0;
   this.grid+=(conduct>this.grid?this.gridCharge:this.gridLeak)*(conduct-this.grid);const v=u+b0-this.grid;
   const f=t=>t>=0?Math.tanh(t):Math.tanh(1.8*t)/1.8;return f(v)-f(b0);
  }
  if(model===2){
   // Pre-emphasis: x + 1·(high part); hysteresis via a play operator of width growing with level.
   this.emph+=this.emphPole*(u-this.emph);const pre=u+(u-this.emph);
   const width=.08*(.5+bias);this.play=Math.min(pre+width,Math.max(pre-width,this.play));
   const m=Math.tanh(.7*pre+.3*this.play);
   // De-emphasis: the exact inverse of the pre-emphasis (2 − H, H the one-pole lowpass), so the tape is flat
   // at low level and only the saturation itself changes the highs.
   const a=this.emphPole,y=(m-(1-a)*this.prevM+2*(1-a)*this.deemph)/(2-a);this.prevM=m;this.deemph=y;return y;
  }
  // Transformer: the core bends the flux; the voltage keeps its shape where the flux is small (highs).
  this.flux+=this.fluxPole*(u-this.flux);const phi=this.flux,k=1+bias;
  return u+(Math.tanh(k*phi)/k-phi)+.04*bias*(phi*phi);
 }
}

// Level of the circuit for a 1 kHz sine at the nominal level (−18 dBFS RMS), for the AE.04 calibration.
const NOMINAL=10**(-18/20)*Math.SQRT2,cache=new Map();
export function circuitNominalGain(model,drive,bias,rate=48000){
 model=circuitModel(model);const key=[model,+drive.toFixed(4),+bias.toFixed(4),rate].join('|');if(cache.has(key))return cache.get(key);
 const c=new AnalogCircuit(rate),n=Math.round(rate*.12),start=Math.round(rate*.08);let power=0,count=0;
 for(let i=0;i<n;i++){const y=c.process(NOMINAL*Math.sin(2*Math.PI*1000*i/rate),drive,bias,model);if(i>=start){power+=y*y;count++;}}
 const g=Math.sqrt(power/count)/(NOMINAL/Math.SQRT2);if(cache.size>512)cache.clear();cache.set(key,g);return g;
}
// Static part of each circuit, for the faces' transfer graph (x and result in −1..1, normalised at x = ±1).
// Only the memoryless core: the grid current of the tube, the hysteresis and emphasis of the tape and the
// frequency dependence of the transformer (drawn here for the low end, where it acts) are not in this curve.
export function circuitStaticTransfer(model,driveDb,bias=.5){
 const k=10**(driveDb/20),tube=t=>t>=0?Math.tanh(t):Math.tanh(1.8*t)/1.8,b0=.15+.35*bias,kk=1+bias;
 const raw=model===1?x=>tube(k*x+b0)-tube(b0):model===2?x=>Math.tanh(k*x):model===3?x=>Math.tanh(kk*k*x)/kk:x=>x;
 const norm=Math.max(1e-6,Math.abs(raw(1)),Math.abs(raw(-1)));return x=>raw(x)/norm;
}
