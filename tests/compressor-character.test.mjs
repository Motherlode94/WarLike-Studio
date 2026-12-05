import test from 'node:test';import assert from 'node:assert/strict';
import {StereoCompressor,COMPRESSOR_CHARACTERS} from '../dist/compressor-dsp.js';
import {EFFECTS,formatParam} from '../dist/plugins.js';
const R=48000,tone=i=>.5*Math.sin(2*Math.PI*1000*i/R);
// Recovery after a burst of `seconds` of a -6 dBFS tone, threshold -30 dB, ratio 4.
function recovery(model,seconds){const c=new StereoCompressor(R);let peak=0;for(let i=0;i<seconds*R;i++){c.process(tone(i),tone(i),-30,4,6,.005,.18,6500,model);peak=Math.max(peak,-c.reduction);}
 let half=null;for(let j=0;j<12*R;j++){c.process(0,0,-30,4,6,.005,.18,6500,model);const gr=-c.reduction;if(half===null&&gr<peak/2)half=j/R;if(gr<1)return {peak,half,full:j/R};}return {peak,half,full:Infinity};}
test('characters are offered on VECTOR COMP and HARDI VOCALCOMP, Clean by default',()=>{
 assert.deepEqual(COMPRESSOR_CHARACTERS,['Clean','FET','Optique','VCA','Vari-Mu']);
 for(const id of ['vectorcomp','hardivocalcomp']){const c=EFFECTS[id].controls.find(c=>c.key==='character');assert.equal(c.default,0);assert.equal(formatParam(c,1),'FET');assert.equal(formatParam(c,2),'Optique');}
});
test('FET: program-dependent release — quick after a transient, slower after sustained compression',()=>{
 const clean=[recovery(0,.05),recovery(0,3)],fet=[recovery(1,.05),recovery(1,3)];
 assert.equal(clean[0].full,clean[1].full,'Clean release does not depend on the programme');
 assert.ok(fet[0].full<clean[0].full*.7,'FET short: '+fet[0].full);assert.ok(fet[1].full>fet[0].full*2.2,'FET long: '+fet[1].full+' vs '+fet[0].full);
});
test('Optical: about 60 ms for the first half, then a slow tail that lengthens with the compression',()=>{
 const short=recovery(2,.05),long=recovery(2,3);
 for(const r of [short,long])assert.ok(r.half>.05&&r.half<.13,'first half in '+r.half);
 assert.ok(short.full>.5&&short.full<1.5,'short tail '+short.full);assert.ok(long.full>2.5&&long.full<5.5,'long tail '+long.full);
 // Fixed 10 ms attack of the cell, whatever the Attack setting.
 const c=new StereoCompressor(R),g=[];for(let i=0;i<R/2;i++){c.process(tone(i),tone(i),-30,4,6,.0001,.18,6500,2);g.push(-c.reduction);}const fin=g.at(-1),t=g.findIndex(x=>x>=.63*fin)/R;assert.ok(t>.008&&t<.025,'attack '+t);
});
test('FET colours more as it compresses harder; Clean and Optical stay clean',()=>{
 const thd=(model,threshold)=>{const c=new StereoCompressor(R),out=[];for(let i=0;i<R;i++){c.process(tone(i),tone(i),threshold,8,6,.005,.18,6500,model);if(i>=R/2)out.push(c.left);}
  // Energy of harmonics 2..7 relative to the fundamental (DFT at exact bins, 24000 samples = 500 cycles).
  const bin=f=>{let re=0,im=0;for(let i=0;i<out.length;i++){const a=2*Math.PI*f*i/R;re+=out[i]*Math.cos(a);im+=out[i]*Math.sin(a);}return re*re+im*im;};let h=0;for(let k=2;k<=7;k++)h+=bin(1000*k);return 10*Math.log10(h/bin(1000));};
 const light=thd(1,-10),hard=thd(1,-40);assert.ok(hard>light+10,'FET THD light '+light.toFixed(1)+' hard '+hard.toFixed(1));assert.ok(hard>-45&&hard<-20,'FET hard THD '+hard.toFixed(1));
 assert.ok(thd(0,-40)<-80,'Clean');assert.ok(thd(2,-40)<-60,'Optical');
});
test('the transfer display draws the knee each character really uses',async()=>{
 const {characterKnee}=await import('../dist/compressor-dsp.js');assert.equal(characterKnee(12,0),12);assert.equal(characterKnee(12,1),3);assert.equal(characterKnee(4,2),10);assert.equal(characterKnee(14,2),14);
 const src=(await import('node:fs')).readFileSync(new URL('../dist/vector-comp-face.js',import.meta.url),'utf8');assert.match(src,/characterCurve\(v,s\.threshold,s\.ratio,s\.knee,model\)/);assert.match(src,/s\.character\?\?0\]\.join/);
});
