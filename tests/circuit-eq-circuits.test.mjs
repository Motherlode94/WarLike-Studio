import test from 'node:test';import assert from 'node:assert/strict';
import {circuitEqFilters,CIRCUIT_EQ_CIRCUITS,proportionalQ} from '../dist/circuit-eq-model.js';
import {EFFECTS,formatParam} from '../dist/plugins.js';
// Magnitude (dB) of the Web Audio biquads (Audio EQ Cookbook, as specified by Web Audio) at frequency f.
function biquadDb({type,frequency,gain,Q},f,rate=48000){
 const A=10**(gain/40),w0=2*Math.PI*frequency/rate,cw=Math.cos(w0),sw=Math.sin(w0);let b0,b1,b2,a0,a1,a2;
 if(type==='peaking'){const alpha=sw/(2*Q);b0=1+alpha*A;b1=-2*cw;b2=1-alpha*A;a0=1+alpha/A;a1=-2*cw;a2=1-alpha/A;}
 else{const alpha=sw/2*Math.SQRT2,s=2*Math.sqrt(A)*alpha;// shelves: Web Audio uses S = 1
  if(type==='lowshelf'){b0=A*((A+1)-(A-1)*cw+s);b1=2*A*((A-1)-(A+1)*cw);b2=A*((A+1)-(A-1)*cw-s);a0=(A+1)+(A-1)*cw+s;a1=-2*((A-1)+(A+1)*cw);a2=(A+1)+(A-1)*cw-s;}
  else{b0=A*((A+1)+(A-1)*cw+s);b1=-2*A*((A-1)+(A+1)*cw);b2=A*((A+1)+(A-1)*cw-s);a0=(A+1)-(A-1)*cw+s;a1=2*((A-1)-(A+1)*cw);a2=(A+1)-(A-1)*cw-s;}}
 const w=2*Math.PI*f/rate,re=x=>[Math.cos(w)*0,0],z1=[Math.cos(-w),Math.sin(-w)],z2=[Math.cos(-2*w),Math.sin(-2*w)];
 const num=[b0+b1*z1[0]+b2*z2[0],b1*z1[1]+b2*z2[1]],den=[a0+a1*z1[0]+a2*z2[0],a1*z1[1]+a2*z2[1]];
 return 10*Math.log10((num[0]**2+num[1]**2)/(den[0]**2+den[1]**2));
}
const response=(state,f)=>circuitEqFilters(state).reduce((sum,filter)=>sum+biquadDb(filter,f),0);
const base={lowFreq:100,low:0,bodyFreq:600,body:0,presenceFreq:3000,presence:0,airFreq:10000,air:0,output:0};
test('a Circuit control with the four circuits; Proportionnel by default',()=>{
 const c=EFFECTS.circuiteq.controls.find(c=>c.key==='circuit');assert.equal(c.default,0);assert.deepEqual([0,1,2,3].map(v=>formatParam(c,v)),[...CIRCUIT_EQ_CIRCUITS]);
});
test('Proportionnel is the former law exactly; shape filters are inert',()=>{
 const s={...base,low:4,body:-6,presence:3,air:-2};const f=circuitEqFilters(s);
 assert.deepEqual(f.slice(0,4).map(x=>[x.type,x.frequency,x.gain,x.Q]),[['lowshelf',100,4,proportionalQ(4)],['peaking',600,-6,proportionalQ(-6)],['peaking',3000,3,proportionalQ(3)],['highshelf',10000,-2,proportionalQ(-2)]]);
 assert.deepEqual(f.slice(4).map(x=>x.gain),[0,0]);
 for(const circuit of [0,1,2,3])for(const f of [30,200,1000,5000,15000])assert.ok(Math.abs(response({...base,circuit},f))<1e-9,'flat at 0 dB, circuit '+circuit);
});
test('each circuit has its own curve',()=>{
 // Bell bandwidth at a small boost: proportional is wide (Q 1.1), console constant (0.9), inductor narrow (1.6), passive broad (0.45).
 const width=circuit=>response({...base,body:3,circuit},600*1.6);
 assert.ok(width(3)>width(1)&&width(1)>width(0)&&width(0)>width(2),[0,1,2,3].map(width).join(' '));
 // Constant Q: at 12 dB the console bell stays wider than the proportional one.
 assert.ok(response({...base,body:12,circuit:1},600*1.6)>response({...base,body:12,circuit:0},600*1.6)+1);
 // Passive low boost: the dip just above it.
 const pultec={...base,low:8,circuit:3};assert.ok(response(pultec,220)<response({...base,low:8,circuit:0},220)-1.5,'passive dip at 220 Hz');assert.ok(response(pultec,40)>6,'still a low boost');
 // Linear in the band gain (exact automation through 0 dB): the shape of −g mirrors the shape of +g.
 {const f=g=>circuitEqFilters({...base,low:g,circuit:3})[4].gain;assert.equal(f(-4),-f(4));assert.ok(f(0)===0);assert.ok(Math.abs((f(-2)+f(6))/2-f(2))<1e-12);}
 // Inductor shelves: dip above a low boost, broad lift under the high shelf.
 assert.ok(response({...base,low:8,circuit:2},180)<response({...base,low:8,circuit:0},180)-.8);assert.ok(response({...base,air:8,circuit:2},5500)>response({...base,air:8,circuit:0},5500)+.8);
});
