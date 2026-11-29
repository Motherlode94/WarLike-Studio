import test from 'node:test';
import assert from 'node:assert/strict';
import {toneProfile,toneMatchGains,toneMatchEq,describeTone,TONE_BANDS,VOCAL_TONE_TARGET} from '../dist/vocal-tone.js';
import {REAL_VOCAL_PRESETS,TONE_STAGE,stemStats} from '../dist/real-presets.js';

const rate=44100,noise=(seconds=3)=>{const x=new Float32Array(rate*seconds);let s=7;for(let i=0;i<x.length;i++){s=(s*16807)%2147483647;x[i]=(s/1073741823-1)*.2;}return x;};
const lowpass=(x,hz)=>{let y=0;const k=Math.exp(-2*Math.PI*hz/rate);return x.map(v=>y=k*y+(1-k)*v);};
test('a dark take is measured as dark and gets its highs back',()=>{
 const dark=toneProfile([lowpass(lowpass(noise(),500),500)],rate),bright=toneProfile([noise()],rate);
 assert.ok(dark.air<bright.air-20,'the FFT bands separate a dark take from a bright one');
 const gains=toneMatchGains(dark);
 assert.equal(gains.length,6);assert.ok(gains[4]>3&&gains[5]>3,'presence and air are raised: '+gains);
 assert.ok(gains[5]<=9&&Math.min(...gains)>=-6,'bounded');
 assert.ok(toneMatchGains(bright)[5]<0,'a bright source is not brightened');
});
test('lows are never boosted hard and a second pass corrects the remainder',()=>{
 const thin={...VOCAL_TONE_TARGET,chest:-30,warmth:-20};
 const gains=toneMatchGains(thin,{amount:1});assert.ok(gains[0]<=3&&gains[1]<=4,String(gains));
 const balanced=toneMatchGains({...VOCAL_TONE_TARGET});assert.ok(balanced.every(g=>Math.abs(g)<.05),'a balanced voice is left alone');
 const second=toneMatchGains({...VOCAL_TONE_TARGET,air:VOCAL_TONE_TARGET.air-4},{previous:[0,0,0,0,2,5]});
 assert.ok(second[5]>5&&second[4]===2,'the residual adds to the first pass: '+second);
 assert.equal(toneMatchGains(null),null);
});
test('EQ values and report',()=>{
 const eq=toneMatchEq([1,2,3,4,5,6]);TONE_BANDS.forEach((b,i)=>{assert.equal(eq['f'+i],b.centre);assert.equal(eq['g'+i],i+1);});
 assert.ok(Object.keys(toneMatchEq(null)).every(k=>!k.startsWith('g')||toneMatchEq(null)[k]===0),'neutral without a measurement');
 assert.deepEqual(describeTone({...VOCAL_TONE_TARGET},{...VOCAL_TONE_TARGET,air:VOCAL_TONE_TARGET.air+6.2}),['air +6,2 dB']);
});
test('vocal presets start with the tone stage, except the telephone effect; statistics carry the tone',()=>{
 for(const p of REAL_VOCAL_PRESETS)assert.equal(p.stages[0].id===TONE_STAGE,p.id!=='real-telephone',p.id);
 const s=stemStats([noise(2)],rate);assert.ok(s.tone&&Number.isFinite(s.tone.presence));
 // +6 dB above 6 kHz must read as about +6 dB of air relative to the rest, not +0,1 dB.
 const x=lowpass(noise(2),800),lp=lowpass(lowpass(x,6000),6000),boosted=x.map((v,i)=>lp[i]+(v-lp[i])*2),a=stemStats([x],rate),b=stemStats([boosted],rate);
 assert.ok(b.bands.air-a.bands.air>2.5,'air change is visible: '+(b.bands.air-a.bands.air));
});
