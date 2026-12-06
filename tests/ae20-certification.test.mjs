// AE.20 — export certification helpers (export-certification.js) and seeded dither (wav.js).
import test from 'node:test';import assert from 'node:assert/strict';
import {pcmDigest,seededTpdf,masterInputDestinations,createStemSum,masterInputProject,certificationReport,certificationText,renderDifferenceDb,isReproducible,REPRO_LIMIT_DB,NULL_TEST_LIMIT_DB} from '../dist/export-certification.js';
import {encodeWav} from '../dist/wav.js';
const buf=(chs,rate=48000)=>({numberOfChannels:chs.length,length:chs[0].length,sampleRate:rate,getChannelData:c=>chs[c]});
const tone=(n,f=440,a=.3)=>Float32Array.from({length:n},(_,i)=>a*Math.sin(2*Math.PI*f*i/48000));
test('PCM digest: stable, sensitive to one sample and to the layout',()=>{
 const a=tone(4800),b=tone(4800),d=pcmDigest(buf([a,b]));assert.match(d,/^[0-9a-f]{16}$/);assert.equal(pcmDigest(buf([tone(4800),tone(4800)])),d);
 const c=tone(4800);c[1234]+=1e-7;assert.notEqual(pcmDigest(buf([c,b])),d);assert.notEqual(pcmDigest(buf([a])),pcmDigest(buf([a,a])),'channel count is part of the digest');
 assert.notEqual(pcmDigest(buf([a,b],44100)),d,'sample rate is part of the digest');
});
test('render difference and the −120 dBFS reproducibility limit',()=>{
 const a=buf([tone(100)]),b=buf([tone(100)]);assert.equal(renderDifferenceDb(a,b),-Infinity);assert.ok(isReproducible(-Infinity));
 const c=tone(100);c[5]+=10**(-147/20);assert.ok(Math.abs(renderDifferenceDb(a,buf([c]))+147)<.5);assert.ok(isReproducible(-147));
 assert.equal(isReproducible(REPRO_LIMIT_DB+1),false);assert.equal(renderDifferenceDb(a,buf([tone(99)])),Infinity,'lengths differ');
});
test('seeded dither: reproducible WAV bytes, TPDF within ±1 LSB',()=>{
 const x=buf([tone(10000,440,.1),tone(10000,660,.1)]);const a=new Uint8Array(encodeWav(x,{bits:16,dither:true})),b=new Uint8Array(encodeWav(x,{bits:16,dither:true}));assert.deepEqual(a,b);
 const r=seededTpdf();let lo=0,hi=0,sum=0;for(let i=0;i<100000;i++){const v=r();lo=Math.min(lo,v);hi=Math.max(hi,v);sum+=v;}assert.ok(lo>=-1&&hi<=1&&Math.abs(sum/1e5)<.01);
 const plain=new Uint8Array(encodeWav(x,{bits:16}));assert.notDeepEqual(a,plain,'dither does change the PCM');
});
test('stems that feed the master, and the null test',()=>{
 const p={tracks:[{id:'a'},{id:'b',output:'bus'},{id:'bus',type:'bus'},{id:'c',output:'gone'}]};assert.deepEqual(masterInputDestinations(p),['a','bus','c']);
 const s=createStemSum(),x=tone(480),y=tone(480,880);s.add(buf([x,x]));s.add(buf([y,y]));const mix=buf([x.map((v,i)=>v+y[i]),x.map((v,i)=>v+y[i])]);
 assert.ok(s.residualDb(mix)<-120);assert.equal(s.count,2);const wrong=buf([x,x]);assert.ok(s.residualDb(wrong)>NULL_TEST_LIMIT_DB);
 const q=masterInputProject({masterVolume:-3,mastering:{inserts:['peak']}});assert.equal(q.masterVolume,0);assert.equal(q.mastering.bypass,true);
});
test('report: certified only when every check passes; text in French',()=>{
 const settings={mode:'stems',processing:'wet',sampleRate:48000,bits:24,startBar:0,endBar:2,tail:true,dither:true},file=(o={})=>({name:'a.wav',source:'A',frames:48000,digest:'0123456789abcdef',diffDb:-Infinity,reproducible:true,quality:{status:'measured',peakDb:-6,truePeakDb:-5.8,lufs:-20},...o});
 const ok=certificationReport({project:{name:'P',bpm:120},settings,files:[file()],nullTest:{stems:2,residualDb:-130},dspRevision:9});assert.equal(ok.status,'certified');assert.equal(ok.files[0].seconds,1);
 assert.equal(certificationReport({project:{},settings,files:[file({reproducible:false,diffDb:-60})]}).status,'not certified');
 assert.equal(certificationReport({project:{},settings,files:[file()],nullTest:{stems:2,residualDb:-40}}).status,'not certified');
 assert.equal(certificationReport({project:{},settings,files:[file({quality:{status:'blocked'}})]}).status,'not certified');
 const text=certificationText(ok);assert.match(text,/Statut : CERTIFIÉ/);assert.match(text,/Null test/);assert.match(text,/écart entre rendus -inf dBFS/);
});
