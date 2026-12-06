// AE.12 — Salle, Chambre, Plaque, Ressort (reverb-dsp.js), measured on the pure DSP.
import test from 'node:test';import assert from 'node:assert/strict';
import {AlgorithmicReverb,REVERB_TYPES,reverbType} from '../dist/reverb-dsp.js';
import {EFFECTS,formatParam} from '../dist/plugins.js';import {LATER_CONTROLS} from '../dist/control-compat.js';import {REVERB_LEVEL_DB} from '../dist/reverb-audio.js';
const R=48000;
function ir(type,decay,seconds,input=i=>i===0?1:0){const r=new AlgorithmicReverb(R,type),n=Math.round(seconds*R),L=new Float64Array(n),Rt=new Float64Array(n);for(let i=0;i<n;i++){const [a,b]=r.process(input(i),input(i),decay);L[i]=a;Rt[i]=b}return [L,Rt]}
const band=(x,f)=>{const w=2*Math.PI*f/R,al=Math.sin(w)/2.8,c=Math.cos(w),a0=1+al;const y=new Float64Array(x.length);let x1=0,x2=0,y1=0,y2=0;for(let i=0;i<x.length;i++){const v=(al*x[i]-al*x2)/a0-(-2*c/a0)*y1-((1-al)/a0)*y2;x2=x1;x1=x[i];y2=y1;y1=v;y[i]=v}return y};
// Normalised echo density (Abel & Huang): share of samples beyond one standard deviation, / 0.3173 for Gaussian noise.
const ned=(x,a,b)=>{const w=x.slice(Math.round(a*R),Math.round(b*R)),sd=Math.sqrt(w.reduce((s,v)=>s+v*v,0)/w.length);return w.filter(v=>Math.abs(v)>sd).length/w.length/.3173};
test('AURA and EXO SPACE offer the five types, Classique by default, older states stay valid',()=>{
 assert.deepEqual(REVERB_TYPES,['Classique','Salle','Chambre','Plaque','Ressort']);
 const aura=EFFECTS.aura.controls.find(c=>c.key==='type'),exo=EFFECTS.exospace.controls.find(c=>c.key==='type');
 for(const c of [aura,exo]){assert.equal(c.default,0);assert.equal(formatParam(c,3),'Plaque')}
 assert.equal(aura.max,4);assert.equal(exo.max,5,'EXO SPACE adds the imported response (AE.13)');
 assert.ok(LATER_CONTROLS.has('aura.type')&&LATER_CONTROLS.has('exospace.type'));
 assert.equal(reverbType(9),4);assert.equal(reverbType('x'),0);
 for(const plugin of ['aura','exospace'])for(const t of [1,2,3,4])assert.ok(Math.abs(REVERB_LEVEL_DB[plugin][t])<=8);
});
test('every type decays to silence and stays finite, even at the longest decay with a loud input',()=>{
 for(const t of [1,2,3,4]){
  const [L]=ir(t,12,20,i=>i<R?Math.sin(i*.05)*.9:0);let peak=0,tail=0;for(let i=0;i<L.length;i++){assert.ok(Number.isFinite(L[i]));peak=Math.max(peak,Math.abs(L[i]));if(i>19*R)tail=Math.max(tail,Math.abs(L[i]))}
  assert.ok(peak<3,'type '+t+' bounded: '+peak);
  const [S]=ir(t,1,4);let late=0;for(let i=3*R;i<S.length;i++)late=Math.max(late,Math.abs(S[i]));assert.ok(late<1e-4,'type '+t+' silent 3 s after a 1 s decay: '+late);
 }
});
test('plate: dense from the first milliseconds; hall: sparse early reflections, then a dense tail',()=>{
 const [plate]=ir(3,2,1),[hall]=ir(1,2,1);
 assert.ok(ned(plate,.01,.03)>.6,'plate density 10-30 ms '+ned(plate,.01,.03).toFixed(2));
 assert.ok(ned(hall,.01,.03)<.3,'hall early reflections stay distinct '+ned(hall,.01,.03).toFixed(2));
 assert.ok(ned(hall,.2,.4)>.6,'hall tail dense by 200 ms '+ned(hall,.2,.4).toFixed(2));
});
test('spring: dispersion — the lows of the first echo arrive well after the highs (the chirp)',()=>{
 const [L]=ir(4,2,1),arrival=f=>{const y=band(L,f);let best=0,at=0;for(let i=0;i<R*.12;i++)if(Math.abs(y[i])>best){best=Math.abs(y[i]);at=i}return at/R*1000};
 assert.ok(arrival(300)-arrival(3000)>4,'300 Hz '+arrival(300).toFixed(1)+' ms vs 3 kHz '+arrival(3000).toFixed(1)+' ms');
});
test('stereo tails are decorrelated',()=>{
 for(const t of [1,2,3,4]){const [L,Rt]=ir(t,2,1.5);let c=0,a=0,b=0;for(let i=R*.2;i<R*1.2;i++){c+=L[i]*Rt[i];a+=L[i]*L[i];b+=Rt[i]*Rt[i]}assert.ok(Math.abs(c/Math.sqrt(a*b))<.35,'type '+t)}
});
test('held notes do not excite isolated resonances, and the level does not climb with the decay',()=>{
 for(const t of [1,2,3]){
  const level=decay=>{const r=new AlgorithmicReverb(R,t);let s=5,e=0,n=0;for(let i=0;i<R*3;i++){s=(s*16807)%2147483647;const v=(s/2147483647*2-1)*.5;const [a]=r.process(v,v,decay);if(i>2*R){e+=a*a;n++}}return Math.sqrt(e/n)};
  const n6=level(6);assert.ok(Math.abs(20*Math.log10(level(.5)/n6))<3,'type '+t+' level 0.5 s vs 6 s');
  let worst=0;for(let f=60;f<=1000;f*=1.12){const r=new AlgorithmicReverb(R,t);let peak=0;for(let i=0;i<R*3;i++){const v=Math.sin(2*Math.PI*f*i/R)*.5;const [a]=r.process(v,v,6);if(i>2*R)peak=Math.max(peak,Math.abs(a))}worst=Math.max(worst,peak)}
  const db=20*Math.log10(worst/Math.SQRT2/n6);assert.ok(db<18,'type '+t+' held sine vs noise at a 6 s decay: '+db.toFixed(1)+' dB');
 }
});
test('every delay buffer holds its longest modulated read, at any sample rate',()=>{
 for(const rate of [44100,48000,88200,96000,192000])for(const t of [1,2,3]){
  const r=new AlgorithmicReverb(rate,t);
  for(let i=0;i<8;i++){const longest=r.len[i]+(i<r.modRate.length&&r.modRate[i]>0?r.modDepth:0)+1;assert.ok(longest<r.lines[i].buf.length,`${rate} Hz type ${t} line ${i}: ${longest} in ${r.lines[i].buf.length}`)}
  for(const ap of r.loopAp)assert.ok(ap.n<ap.d.buf.length);
 }
});
