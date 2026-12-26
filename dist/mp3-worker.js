import {encodeMp3Bytes} from './mp3-encode.js';
self.onmessage=({data})=>{
 try{self.postMessage({blob:new Blob(encodeMp3Bytes(data.channels,data.sampleRate,data.kbps),{type:'audio/mpeg'})});}
 catch(error){self.postMessage({error:error.message});}
};
