// Encodes a rendered buffer to an MP3 Blob in a worker, so the interface stays responsive.
export function encodeMp3Blob(buffer,{kbps=320,signal}={}){
 signal?.throwIfAborted();
 const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i).slice());
 const worker=new Worker(new URL('./mp3-worker.js',import.meta.url),{type:'module'});
 let abort;
 return new Promise((resolve,reject)=>{
  abort=()=>reject(new DOMException('Export annulé.','AbortError'));signal?.addEventListener('abort',abort,{once:true});
  worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.blob);
  worker.onerror=()=>reject(Error('Encodage MP3 interrompu.'));
  worker.postMessage({channels,sampleRate:buffer.sampleRate,kbps},channels.map(c=>c.buffer));
 }).finally(()=>{signal?.removeEventListener('abort',abort);worker.terminate();});
}
