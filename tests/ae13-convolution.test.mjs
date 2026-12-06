// AE.13 — Imported impulse responses (impulse-file.js) and how they travel with the project.
import test from 'node:test';import assert from 'node:assert/strict';
import {prepareImpulse,impulseChannelCount,IMPULSE_MAX_SECONDS,FADE_MS,describeImpulse} from '../dist/impulse-file.js';
import {audioAssetIds,impulseAssetIds} from '../dist/studio-model.js';import {masteringSettings,MASTER_MODULES} from '../dist/mastering.js';
import {EFFECTS,formatParam,ensurePlugins} from '../dist/plugins.js';import {LATER_CONTROLS} from '../dist/control-compat.js';
const R=48000,tap=(n,at,v=1)=>{const a=new Float32Array(n);a[at]=v;return a};
const peak=a=>{let at=0;for(let i=1;i<a.length;i++)if(Math.abs(a[i])>Math.abs(a[at]))at=i;return at};
test('EXO SPACE: Importée type and the three IR controls, neutral by default, older states valid',()=>{
 const c=Object.fromEntries(EFFECTS.exospace.controls.map(x=>[x.key,x]));
 assert.equal(c.type.max,5);assert.equal(formatParam(c.type,5),'Importée');assert.equal(formatParam(c.irLength,0),'Entière');assert.equal(formatParam(c.irLength,2.5),'2.5 s');
 for(const k of ['irStart','irLength','irReverse']){assert.equal(c[k].default,0);assert.ok(LATER_CONTROLS.has('exospace.'+k))}
});
test('same rate, no trim: the IR is kept sample for sample, apart from the 20 ms fade-out',()=>{
 const src=new Float32Array(R).map((_,i)=>Math.sin(i*.01)*.5),[out]=prepareImpulse([src],R,R);
 assert.equal(out.length,R);const fade=Math.round(FADE_MS/1000*R);
 for(let i=0;i<R-fade;i++)assert.ok(Math.abs(out[i]-src[i])<1e-6);assert.equal(out[R-1],0);
});
test('start skips the silence before the direct sound; length keeps that many seconds',()=>{
 const [a]=prepareImpulse([tap(R,R/4)],R,R,{start:100});assert.equal(peak(a),R/4-R/10);
 const [b]=prepareImpulse([tap(R,1000)],R,R,{length:.5});assert.equal(b.length,R/2);assert.equal(peak(b),1000);
 const [c]=prepareImpulse([new Float32Array(R*15).fill(.1)],R,R);assert.equal(c.length,IMPULSE_MAX_SECONDS*R,'10 s at most');
});
test('reverse: the direct sound ends the response and the trimmed tail swells in from silence',()=>{
 const src=tap(R/2,0);for(let i=1;i<src.length;i++)src[i]=.3*Math.exp(-i/4000);
 const [r]=prepareImpulse([src],R,R,{reverse:true});assert.equal(peak(r),r.length-1,'direct sound last');assert.equal(r[0],0,'starts from silence');
});
test('resampled to the context rate (a ConvolverNode refuses another rate)',()=>{
 const [x]=prepareImpulse([tap(44100,4410)],44100,R);assert.equal(x.length,R);assert.ok(Math.abs(peak(x)-4800)<=1);
});
test('channel layouts follow the ConvolverNode: 1, 2, 4 kept; others keep two',()=>{
 for(const [n,expected] of [[1,1],[2,2],[3,2],[4,4],[6,2]]){assert.equal(impulseChannelCount(n),expected);assert.equal(prepareImpulse(Array.from({length:n},()=>tap(100,1)),R,R).length,expected)}
 assert.throws(()=>prepareImpulse([],R,R));const [z]=prepareImpulse([new Float32Array([NaN,1,2])],R,R);assert.ok(z.every(Number.isFinite));
 assert.equal(describeImpulse({duration:2.345,numberOfChannels:4}),'2.35 s · true stereo');
});
test('an imported IR travels with the project, never blocks it when missing, and survives rack normalisation',()=>{
 const tr={type:'audio',clips:[{audioId:'clip'}],inserts:['exospace'],effects:{exospace:{enabled:true,type:5,irAssetId:'ir1',irName:'hall.wav'}}};ensurePlugins(tr);
 const p={tracks:[tr],mastering:{rackVersion:2,inserts:['exospace'],exospace:{...Object.fromEntries(MASTER_MODULES.exospace.controls.map(c=>[c.key,c.default])),enabled:true,irAssetId:'ir2',irName:'plate.wav'}}};
 assert.deepEqual([...impulseAssetIds(p)].sort(),['ir1','ir2']);
 assert.deepEqual([...audioAssetIds(p)],['clip'],'clip audio stays strict; IR media is optional');
 const s=masteringSettings(p.mastering);assert.equal(s.exospace.irAssetId,'ir2');assert.equal(s.exospace.irName,'plate.wav');
 assert.equal(tr.effects.exospace.irAssetId,'ir1');
 const long=masteringSettings({...p.mastering,exospace:{...p.mastering.exospace,irName:'x'.repeat(500)}});assert.equal(long.exospace.irName,undefined,'bounded strings only');
});

test('export tails cover imported responses (start, length, predelay)', async()=>{
 const {impulseTailSeconds}=await import('../dist/impulse-file.js');const {packTail}=await import('../dist/packs.js');
 assert.equal(impulseTailSeconds({},8),8);assert.equal(impulseTailSeconds({irStart:500},8),7.5);assert.equal(impulseTailSeconds({irLength:2},8),2);
 assert.equal(impulseTailSeconds({},25),10,'capped like the prepared response');assert.equal(impulseTailSeconds({irStart:900},.5),0);
 const fx={enabled:true,mix:1,decay:1,predelay:200,type:5,irAssetId:'a'};const p={bpm:120,tracks:[{effects:{exospace:fx}}],mastering:{}};
 assert.equal(packTail(p),4.5,'without a resolvable file the computed tail stands');
 assert.ok(Math.abs(packTail(p,()=>8)-8.3)<1e-9,'IR length plus predelay');
 assert.equal(packTail({...p,tracks:[{effects:{exospace:{...fx,type:0}}}]},()=>8),4.5,'only the Importée type uses the file');
 const rack={bpm:120,tracks:[],mastering:{exospace__x1:{...fx}}};assert.ok(packTail(rack,()=>6)>6,'additional rack instances too');
});
