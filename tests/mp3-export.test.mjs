import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeMp3Bytes} from '../dist/mp3-encode.js';
const tone=Float32Array.from({length:44100},(_,i)=>.5*Math.sin(2*Math.PI*440*i/44100));
test('one second of stereo becomes MP3 frames at the chosen bit rate',()=>{
 for(const kbps of [128,320]){
  const parts=encodeMp3Bytes([tone,tone],44100,kbps),size=parts.reduce((n,p)=>n+p.length,0);
  assert.equal(parts[0][0],0xff);assert.equal(parts[0][1]&0xe0,0xe0);
  assert.ok(Math.abs(size-kbps*125)<kbps*125*.08,kbps+' kbit/s: '+size+' bytes');
 }
});
test('unsupported rates are refused',()=>{assert.throws(()=>encodeMp3Bytes([tone],96000,320));assert.throws(()=>encodeMp3Bytes([tone],44100,111));});
