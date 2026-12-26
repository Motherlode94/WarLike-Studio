// MP3 encoding with LAME (dist/vendor/lamejs, LGPL-3.0), on the device.
import {Mp3Encoder} from './vendor/lamejs/lamejs.js';
export const MP3_BITRATES=[320,256,192,128];
export function encodeMp3Bytes(channels,sampleRate,kbps=320){
 if(![44100,48000].includes(sampleRate))throw Error('MP3 : 44,1 ou 48 kHz uniquement.');
 if(!MP3_BITRATES.includes(kbps))throw Error('Débit MP3 non pris en charge.');
 const encoder=new Mp3Encoder(channels.length>1?2:1,sampleRate,kbps),parts=[],size=1152;
 const pcm=channels.slice(0,2).map(data=>{const out=new Int16Array(data.length);for(let i=0;i<data.length;i++){const v=Math.max(-1,Math.min(1,data[i]||0));out[i]=Math.round(v<0?v*32768:v*32767);}return out;});
 for(let start=0;start<pcm[0].length;start+=size){
  const block=encoder.encodeBuffer(...pcm.map(data=>data.subarray(start,start+size)));
  if(block.length)parts.push(new Uint8Array(block));
 }
 const last=encoder.flush();if(last.length)parts.push(new Uint8Array(last));
 return parts;
}
