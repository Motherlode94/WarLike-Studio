// AE.12 — Algorithmic reverberation models (pure DSP, also run by reverb-worklet.js).
// The historical reverbs (AURA, EXO SPACE) convolve a fixed impulse: decaying noise, the same at every
// frequency, with no early reflections, no build-up and no character. These models simulate how each
// kind of space or device produces its reverberation:
//
// 1 Salle (hall)      sparse, wide early reflections, then a large feedback delay network (8 lines,
//                     Householder matrix) whose decay is longer in the lows than in the highs, with slow
//                     slow modulation of four lines so long tails neither ring metallically nor build up
//                     sharp low-frequency modes on held notes.
// 2 Chambre (chamber) a medium echo chamber: dense early reflections, medium lines, moderate HF damping.
// 3 Plaque (plate)    a steel plate (EMT 140 style): no early reflections, very fast echo density through
//                     strong input diffusion and short lines, bright and almost flat decay across frequency.
// 4 Ressort (spring)  two springs (Accutronics / Fender style): each loop is a dispersive allpass chain
//                     (low frequencies travel slower than highs, the « chirp »), the transit delay of the
//                     spring, and band limiting between about 150 Hz and 4.5 kHz.
// Decay bands: lows below 300 Hz, the midrange, highs above 3 kHz, each with its own RT60.
//
// These are behavioural models of published characteristics, not physical simulations of a given unit.
// The Decay control is the RT60 in the midrange (about 1 kHz); the lows and highs follow each type's
// ratios. Output level is matched at the nominal level to the Classique convolver (REVERB_TRIM).
export const REVERB_TYPES=Object.freeze(['Classique','Salle','Chambre','Plaque','Ressort']);
export const reverbType=v=>{const t=Math.round(Number(v)||0);return t<0?0:t>4?4:t;};

const TYPES={
 1:{lines:[37.1,43.7,51.1,58.3,66.7,74.9,83.3,97.1],low:1.35,high:.45,diffusion:[.6,.6,.5,.5],mod:[.9,1.7,.53,1.31],
   er:[[11,.6,.3],[17,.3,.6],[23,.45,.35],[31,.3,.45],[41,.35,.25],[53,.2,.3],[67,.22,.18]],erGain:.5},
 2:{lines:[19.1,23.9,28.7,33.1,37.9,43.3,47.9,53.1],low:1.15,high:.6,diffusion:[.68,.68,.55,.55],mod:[.6,1.1,.77,1.43],
   er:[[4.3,.55,.4],[6.1,.4,.55],[8.9,.5,.42],[11.3,.38,.5],[14.2,.42,.33],[17.9,.3,.4],[21.6,.32,.26],[26.4,.22,.28]],erGain:.6},
 3:{lines:[7.9,10.3,13.1,15.7,18.3,21.9,25.7,29.3],low:1,high:.85,diffusion:[.75,.75,.625,.625,.7,.7,.6,.6],mod:[.37,.61],er:[],erGain:0}
};
// Input diffusers (Schroeder allpasses), lengths in ms.
const DIFFUSERS=[4.77,3.59,12.73,9.3,1.93,2.71,6.07,7.31];
// Absorption bands: lows below 300 Hz, highs above 3 kHz, the midrange between (one-pole splits).
const SPLIT_LOW=300,SPLIT_HIGH=3000;
// Internal output scale per type (1 = as designed); each plug-in matches its own Classique level in
// reverb-audio.js (its convolver's level depends on its impulse).
export const REVERB_TRIM={1:1,2:1,3:1,4:1};
// Decay calibration: the three-band absorption and the diffusion shorten the measured RT60 a little;
// these factors make the RT60 measured at 1 kHz match the Decay control (Chromium, engine path).
export const DECAY_CAL={1:1.02,2:1.03,3:1,4:1.39};

class Delay{
 constructor(n){this.buf=new Float64Array(Math.max(2,n|0));this.i=0}
 read(d){let k=this.i-d;while(k<0)k+=this.buf.length;return this.buf[k|0]}
 // d must stay below the buffer length − 1 (the caller sizes every buffer for its longest read).
 readFrac(d){let p=this.i-d;while(p<0)p+=this.buf.length;const k=Math.floor(p),f=p-k,a=this.buf[k],b=this.buf[(k+1)%this.buf.length];return a+(b-a)*f}
 write(x){this.buf[this.i]=x;this.i=this.i+1===this.buf.length?0:this.i+1}
}
const flush=x=>x>1e-18||x< -1e-18?x:0;

export class AlgorithmicReverb{
 constructor(rate,type){
  this.rate=rate;this.type=reverbType(type);this.decay=-1;
  if(this.type===4){this.initSpring();return}
  const t=TYPES[this.type],ms=v=>Math.max(2,Math.round(v*rate/1000));
  this.len=t.lines.map(ms);
  // Room for the modulation (0.6 ms at any sample rate) plus interpolation: a too-short buffer wrapped
  // modulated reads onto a few-sample delay (Codex review).
  this.modDepth=Math.round(.0006*rate);this.lines=this.len.map(n=>new Delay(n+this.modDepth+4));
  // In-loop allpass on every line (Dattorro-style tank): many more modes for the same delay, so held notes
  // do not excite isolated sharp resonances. Lengths are a fixed fraction of each line, mutually different.
  this.loopAp=this.len.map((n,i)=>{const m=Math.max(3,Math.round(n*(.19+.023*i)));return {d:new Delay(m+1),n:m}});this.loopApGain=.6;
  this.lo=new Float64Array(8);this.hi=new Float64Array(8);this.gl=new Float64Array(8);this.gm=new Float64Array(8);this.gh=new Float64Array(8);
  this.aLow=1-Math.exp(-2*Math.PI*SPLIT_LOW/rate);this.aHigh=1-Math.exp(-2*Math.PI*SPLIT_HIGH/rate);
  this.diffGain=t.diffusion;this.diff=DIFFUSERS.slice(0,t.diffusion.length).map(v=>({d:new Delay(ms(v)+1),n:ms(v)}));
  const erMax=t.er.length?Math.max(...t.er.map(e=>e[0])):0;this.er=new Delay(ms(erMax)+2);this.taps=t.er.map(([m,l,r])=>[ms(m),l,r]);this.erGain=t.erGain;
  this.modRate=t.mod;this.phase=t.mod.map((_,k)=>k*Math.PI/2);
  // Output taps: two sign patterns for decorrelated left and right.
  this.cl=[1,-1,1,-1,1,1,-1,-1];this.cr=[1,1,-1,-1,1,-1,1,-1];
  // Tank input high-pass (60 Hz): the longest low-frequency modes of a small network otherwise build up.
  this.hpA=Math.exp(-2*Math.PI*60/rate);this.hpY=0;this.hpX=0;
  this.levelScale=1;
 }
 initSpring(){
  const rate=this.rate,ms=v=>Math.max(2,Math.round(v*rate/1000));
  // Two springs of slightly different length (left and right).
  // Stretched allpasses (z^-M): the dispersion is M times longer, in the range of a real spring's chirp.
  this.apStretch=Math.max(1,Math.round(9*rate/48000));
  this.springs=[36.3,41.9].map(t=>({delay:new Delay(ms(t)+2),n:ms(t),apx:Array.from({length:16},()=>new Delay(this.apStretch+1)),apy:Array.from({length:16},()=>new Delay(this.apStretch+1)),lp:0,hp:0,hpx:0,fb:0}));
  this.apCoef=.62;this.lpCoef=1-Math.exp(-2*Math.PI*4500/rate);this.hpCoef=Math.exp(-2*Math.PI*150/rate);
 }
 // RT60 (s) of a line of n samples → its loop gain; two-band (DC / Nyquist) one-pole absorption filter.
 setDecay(decay){
  decay=Math.min(12,Math.max(.1,decay));if(Math.abs(decay-this.decay)<1e-6)return;this.decay=decay;
  // Like the Classique convolver (normalised impulse), the level does not climb with the decay: the tail
  // energy grows about as decay^0.8, so the output is scaled by (1.8 / decay)^0.4 (1 at the nominal 1.8 s).
  this.levelScale=Math.pow(1.8/decay,this.type===4?.1:.4);
  decay*=DECAY_CAL[this.type];
  if(this.type===4){
   // The spring loop gain sets the decay: one transit per loop.
   for(const s of this.springs)s.fb=Math.pow(10,-3*s.n/(decay*this.rate));
   return;
  }
  const t=TYPES[this.type],g=(n,rt)=>Math.pow(10,-3*n/(rt*this.rate));
  // One pass of a line = its delay plus its in-loop allpass.
  for(let i=0;i<8;i++){const n=this.len[i]+this.loopAp[i].n;this.gl[i]=g(n,decay*t.low);this.gm[i]=g(n,decay);this.gh[i]=g(n,decay*t.high)}
 }
 // One stereo sample in, one stereo sample out (wet only).
 process(l,r,decay){
  this.setDecay(decay);
  l=Number.isFinite(l)?l:0;r=Number.isFinite(r)?r:0;
  if(this.type===4)return this.processSpring(l,r);
  const mono=(l+r)*.5;
  // Early reflections from a tapped delay of the input.
  let erl=0,err=0;if(this.taps.length){this.er.write(mono);for(const [d,gl,gr] of this.taps){const v=this.er.read(d);erl+=v*gl;err+=v*gr}}
  // Input diffusion.
  const hp=this.hpA*(this.hpY+mono-this.hpX);this.hpX=mono;this.hpY=flush(hp);let x=hp;
  for(let k=0;k<this.diff.length;k++){const ap=this.diff[k],g=this.diffGain[k],delayed=ap.d.read(ap.n),v=x+g*delayed;ap.d.write(flush(v));x=delayed-g*v}
  // Feedback delay network.
  const o=this.out||(this.out=new Float64Array(8)),damp=this.damp||(this.damp=new Float64Array(8));let sum=0;
  for(let i=0;i<8;i++){
   let d=this.len[i];
   if(i<this.modRate.length&&this.modRate[i]>0){this.phase[i]+=2*Math.PI*this.modRate[i]/this.rate;if(this.phase[i]>2*Math.PI)this.phase[i]-=2*Math.PI;d+=this.modDepth*(1+Math.sin(this.phase[i]))*.5}
   const raw=i<this.modRate.length&&this.modRate[i]>0?this.lines[i].readFrac(d):this.lines[i].read(d);o[i]=raw;
   // Absorption in three bands: each band loses what its own RT60 asks for on one pass of the line.
   this.lo[i]=flush(this.lo[i]+this.aLow*(raw-this.lo[i]));this.hi[i]=flush(this.hi[i]+this.aHigh*(raw-this.hi[i]));
   let v=this.gl[i]*this.lo[i]+this.gm[i]*(this.hi[i]-this.lo[i])+this.gh[i]*(raw-this.hi[i]);
   const ap=this.loopAp[i],g=this.loopApGain,delayed=ap.d.read(ap.n),w=v+g*delayed;ap.d.write(flush(w));v=delayed-g*w;
   o[i]=raw;this.damp[i]=v;sum+=v;
  }
  const h=sum*2/8;let wl=0,wr=0;
  for(let i=0;i<8;i++){this.lines[i].write(flush(this.damp[i]-h+x*(i&1?-.5:.5)));wl+=o[i]*this.cl[i];wr+=o[i]*this.cr[i]}
  // The decay scale applies to the tail only: the early reflections do not depend on the decay.
  const trim=REVERB_TRIM[this.type]*.5,tail=.35*this.levelScale;
  return [(wl*tail+erl*this.erGain)*trim,(wr*tail+err*this.erGain)*trim];
 }
 processSpring(l,r){
  const out=[0,0],ins=[l,r];
  for(let c=0;c<2;c++){
   const s=this.springs[c],a=this.apCoef;
   // Loop: input + feedback → dispersive allpass chain → transit delay → band limiting.
   let x=ins[c]*.6+s.delay.read(s.n)*s.fb;
   const M=this.apStretch;
   for(let k=0;k<16;k++){const y=-a*x+s.apx[k].read(M)+a*s.apy[k].read(M);s.apx[k].write(x);s.apy[k].write(flush(y));x=y}
   s.lp+=this.lpCoef*(x-s.lp);const hp=this.hpCoef*(s.hp+s.lp-s.hpx);s.hpx=s.lp;s.hp=flush(hp);
   s.delay.write(flush(hp));out[c]=hp*REVERB_TRIM[4]*.9*this.levelScale;
  }
  return out;
 }
}
