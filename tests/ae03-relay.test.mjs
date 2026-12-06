// AE.03 — RELAY computed sample by sample (relay-dsp.js) and EMBER's oversampling by revision.
import test from 'node:test';import assert from 'node:assert/strict';
import {RelayDelay,lowpassCoefficients,RELAY_REVISION,RELAY_SUM} from '../dist/relay-dsp.js';
import {emberOversample,EMBER_4X_REVISION} from '../dist/oversampling-latency.js';
import {DSP_REVISION} from '../dist/filter-q.js';
const RATE=48000;
function run(seconds,{tL=.25,tR=.375,feedback=.5,tone=23000,stereo=true,at=100}={}){
 const n=Math.round(seconds*RATE),relay=new RelayDelay(RATE),l=new Float32Array(n),r=stereo?new Float32Array(n):null,ol=new Float32Array(n),or=new Float32Array(n);l[at]=1;if(r)r[at]=1;
 for(let i=0;i<n;i+=128)relay.process(l.subarray(i,i+128),r?r.subarray(i,i+128):null,ol.subarray(i,i+128),or.subarray(i,i+128),[tL],[tR],feedback,tone,-3.0103);
 return {ol,or};
}
const peak=(x,from,to)=>{let at=from;for(let i=from;i<to;i++)if(Math.abs(x[i])>Math.abs(x[at]))at=i;return at;};
test('revision 9 brings the RELAY processor and EMBER 4x',()=>{
 assert.ok(DSP_REVISION>=9);assert.equal(RELAY_REVISION,9);assert.equal(EMBER_4X_REVISION,9);
 assert.equal(emberOversample(8),'2x');assert.equal(emberOversample(undefined),'2x');assert.equal(emberOversample(9),'4x');
});
test('repeats land exactly on time, crossing sides',()=>{
 const {ol,or}=run(1.6),L=.25*RATE,R=.375*RATE;
 assert.equal(peak(ol,0,L+500),100+L,'first repeat, left');assert.ok(Math.abs(ol[100+L]-2*RELAY_SUM)<1e-6,'stereo input summed (L+R), then ×0.7');
 assert.ok(Math.abs(peak(or,0,L+R+600)-(100+L+R))<=2,'second repeat, right');assert.ok(Math.abs(peak(ol,L+R+600,ol.length)-(100+2*L+R))<=3,'third repeat, left again');
 assert.equal(or.subarray(0,L+R).reduce((a,b)=>a+Math.abs(b),0),0,'nothing on the right before its repeat');
});
test('mono input is not doubled; feedback 0 gives a single repeat',()=>{
 const {ol,or}=run(1,{stereo:false,feedback:0});assert.ok(Math.abs(ol[100+.25*RATE]-RELAY_SUM)<1e-6);assert.equal(or.reduce((a,b)=>a+Math.abs(b),0),0);
});
test('identical every time; fractional delays interpolate linearly',()=>{
 const a=run(.8),b=run(.8);assert.deepEqual(Array.from(a.ol),Array.from(b.ol));
 const {ol}=run(.5,{tL:(.25*RATE+.5)/RATE,feedback:0});const i=100+.25*RATE;assert.ok(Math.abs(ol[i]-RELAY_SUM)<1e-6&&Math.abs(ol[i+1]-RELAY_SUM)<1e-6,'half a sample: split over two samples');
});
test('tone filter = Web Audio lowpass (unity at DC, −3 dB at the cutoff with Butterworth Q)',()=>{
 const c=lowpassCoefficients(1000,-3.0103,RATE),dc=(c.b0+c.b1+c.b2)/(1+c.a1+c.a2);assert.ok(Math.abs(dc-1)<1e-12);
 const w=2*Math.PI*1000/RATE,re=(z)=>z,mag=(()=>{const num=[c.b0+c.b1*Math.cos(w)+c.b2*Math.cos(2*w),-(c.b1*Math.sin(w)+c.b2*Math.sin(2*w))],den=[1+c.a1*Math.cos(w)+c.a2*Math.cos(2*w),-(c.a1*Math.sin(w)+c.a2*Math.sin(2*w))];return Math.hypot(...num)/Math.hypot(...den);})();
 assert.ok(Math.abs(20*Math.log10(mag)+3.01)<.02,String(20*Math.log10(mag)));
});
test('high feedback stays bounded',()=>{const {ol}=run(4,{feedback:.98,tL:.01,tR:.015});assert.ok(ol.every(Number.isFinite));assert.ok(ol.reduce((m,v)=>Math.max(m,Math.abs(v)),0)<5);});
