import test from 'node:test';
import assert from 'node:assert/strict';
import {tapTempo,detectTempo} from '../dist/tempo-tools.js';
const sr=22050;
const beat=(bpm,seconds=12,{swingNoise=0,hats=false}={})=>{const d=new Float32Array(sr*seconds),step=60/bpm;let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
 for(let t=0,k=0;t<seconds;t+=step,k++){const s=Math.floor((t+(rnd()-.5)*swingNoise)*sr);const level=k%4===0?.9:.5;for(let i=0;i<.12*sr&&s+i<d.length;i++)d[s+i]+=level*Math.sin(2*Math.PI*(k%2?200:60)*i/sr)*Math.exp(-i/(.03*sr));
  if(hats){const h=Math.floor((t+step/2)*sr);for(let i=0;i<.02*sr&&h+i<d.length;i++)d[h+i]+=.15*(rnd()*2-1)*Math.exp(-i/(.004*sr));}}
 return [d];};
test('tap tempo averages taps and resets after a pause',()=>{
 let r={taps:[]};for(const t of [0,.5,1,1.5,2])r=tapTempo(r.taps,t);assert.equal(r.bpm,120);
 r=tapTempo(r.taps,10);assert.equal(r.bpm,null);assert.equal(r.taps.length,1);
});
for(const bpm of [90,120,140,160,75])test('detects '+bpm+' BPM (or an octave of it is offered)',()=>{
 const r=detectTempo(beat(bpm,12,{swingNoise:.004,hats:true}),sr);
 const hit=[r.bpm,r.half,r.double].some(v=>Math.abs(v-bpm)<=1);assert.ok(hit,JSON.stringify(r));
 assert.ok(Math.abs(r.bpm-bpm)<=1||Math.abs(r.bpm*2-bpm)<=1||Math.abs(r.bpm/2-bpm)<=1);
});
test('too short returns null',()=>{assert.equal(detectTempo([new Float32Array(sr)],sr),null);});
test('trap-style pattern (16th hats, syncopated kicks) at 140 → 140 or 70',()=>{
 const bpm=140,seconds=12,d=new Float32Array(sr*seconds),six=60/bpm/4;let seed=3;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
 const hit=(t,f,lvl,dec)=>{const s=Math.floor(t*sr);for(let i=0;i<.2*sr&&s+i<d.length;i++)d[s+i]+=lvl*(f?Math.sin(2*Math.PI*f*i/sr):(rnd()*2-1))*Math.exp(-i/(dec*sr));};
 for(let k=0;k*six<seconds;k++){const t=k*six,pos=k%16;hit(t,0,.12,.006);if([0,6,10].includes(pos))hit(t,50,.9,.08);if([4,12].includes(pos))hit(t,0,.6,.04);}
 const r=detectTempo([d],sr);assert.ok([140,70].some(v=>Math.abs(r.bpm-v)<=1),JSON.stringify(r));
});
