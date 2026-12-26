import test from 'node:test';import assert from 'node:assert/strict';
import {findInsertedSilence,repairInsertedSilence,wavForDecoding} from '../dist/capture-gap-repair.js';
import {encodeWav} from '../dist/wav.js';
const RATE=48000,voice=(n,f=180)=>Float32Array.from({length:n},(_,i)=>.3*Math.sin(2*Math.PI*f*i/RATE+.3)+.1*Math.sin(4*Math.PI*f*i/RATE));
// What the browser does: silence is inserted, the voice resumes where it stopped.
const inserted=(data,at,size)=>{const out=new Float32Array(data.length+size);out.set(data.subarray(0,at));out.set(data.subarray(at),at+size);return out;};
const step=(data,from,to)=>{let m=0;for(let i=from;i<to;i++)m=Math.max(m,Math.abs(data[i]-data[i-1]));return m;};
const wav=(channels,bits)=>encodeWav({numberOfChannels:channels.length,length:channels[0].length,sampleRate:RATE,getChannelData:c=>channels[c]},{bits});
test('fills an inserted 10 ms block without moving anything else',()=>{
 for(const f of [90,180,440,700]){
  const clean=voice(24000,f),take=inserted(clean,12010,480),before=take.slice();
  assert.deepEqual(findInsertedSilence([take],RATE),[{start:12010,end:12490}]);
  assert.equal(repairInsertedSilence([take],RATE).length,1);assert.equal(take.length,before.length);
  assert.deepEqual(take.subarray(0,12010),before.subarray(0,12010));assert.deepEqual(take.subarray(12490),before.subarray(12490));
  assert.ok(step(take,12005,12496)<step(clean,1,24000)*1.6,f+' Hz: no jump left');
  assert.equal(findInsertedSilence([take],RATE).length,0);
 }
});
test('leaves real pauses, gates, short zeros and long silences alone',()=>{
 const base=voice(24000);
 const pause=base.slice();for(let i=11000;i<13000;i++)pause[i]*=Math.min(1,Math.max(0,Math.abs(i-12000)-240)/760)**2;for(let i=11760;i<12240;i++)pause[i]=0;
 const quiet=Float32Array.from(inserted(base,12010,480),v=>v*.0005);
 for(const [name,data] of [['faded pause',pause],['inaudible',quiet],['4 ms',inserted(base,12010,192)],['100 ms',inserted(base,12010,4800)],['12 ms',inserted(base,12010,576)],['start',inserted(base,100,480)]])assert.deepEqual(findInsertedSilence([data],RATE),[],name);
 assert.deepEqual(findInsertedSilence([inserted(base,12010,480),voice(24480)],RATE),[],'stereo: the other channel carries on');
});
test('WAV: 16, 24 and 32 bits, source bytes untouched, other files returned as they are',()=>{
 for(const bits of [16,24,32]){
  const source=wav([inserted(voice(24000),12010,480)],bits),copy=source.slice(0),result=wavForDecoding(source);
  assert.equal(result.repaired,1,bits+' bits');assert.deepEqual(new Uint8Array(source),new Uint8Array(copy));assert.equal(result.data.byteLength,source.byteLength);
  const a=new Uint8Array(source),b=new Uint8Array(result.data),frame=bits/8;let first=-1,last=-1;for(let i=0;i<a.length;i++)if(a[i]!==b[i]){if(first<0)first=i;last=i;}
  assert.ok(first>=44+12010*frame&&last<44+12490*frame,'only the hole changes');
 }
 const clean=wav([voice(4800)],24),same=wavForDecoding(clean);assert.equal(same.repaired,0);assert.notEqual(same.data,clean,'a copy: decoding detaches it');assert.deepEqual(new Uint8Array(same.data),new Uint8Array(clean));
 const mp3=Uint8Array.from({length:200},(_,i)=>i).buffer;assert.equal(wavForDecoding(mp3).repaired,0);assert.equal(wavForDecoding(new ArrayBuffer(3)).data.byteLength,3);
});
