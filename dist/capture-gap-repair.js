// A microphone block that arrives late makes the browser insert blocks of digital silence in the captured
// stream: the waveform stops dead, 10 ms of exact zeros, then resumes where it stopped. It is heard as a click.
// The hole is filled from the audio on both sides, in place: the length and the timing of the take do not move,
// so clips already cut stay aligned. Only a short run of EXACT zeros between two audible sides qualifies; a
// real pause has a noise floor, and a gated or edited silence is longer or falls to zero before it starts.
const MAX_BLOCKS=3,EDGE_SECONDS=.005,FLOOR=10**(-62/20);
const rms=(data,from,to)=>{let sum=0,n=0;for(let i=Math.max(0,from);i<Math.min(data.length,to);i++){sum+=data[i]*data[i];n++;}return n?Math.sqrt(sum/n):0;};

export function findInsertedSilence(channels,sampleRate){
 const length=channels[0]?.length||0,block=sampleRate/100,edge=Math.round(sampleRate*EDGE_SECONDS),near=Math.round(edge*.4),found=[];
 if(!length||!(sampleRate>0))return found;
 const zero=i=>channels.every(data=>data[i]===0);
 for(let i=0;i<length;i++){
  if(!zero(i))continue;
  const start=i;while(i<length&&zero(i))i++;
  const size=i-start,blocks=Math.round(size/block);
  // A sample of the voice itself can be exactly zero beside the hole: one sample of tolerance on each side.
  if(blocks<1||blocks>MAX_BLOCKS||Math.abs(size-blocks*block)>2||start<edge*2||i+edge*2>length)continue;
  // Audible right up to both edges, on the same channel, and continuous across the hole.
  const cut=channels.some(data=>{
   const before=rms(data,start-edge,start),after=rms(data,i,i+edge);
   // Fades towards the silence on both sides are an edit, not a hole.
   if(rms(data,start-near,start)<before*.4&&rms(data,i,i+near)<after*.4)return false;
   if(before<FLOOR||after<FLOOR||Math.max(before,after)>8*Math.min(before,after))return false;
   return Math.abs(data[i]-data[start-1])<=Math.max(before,after)*1.5;
  });
  if(cut)found.push({start,end:i});
 }
 return found;
}
// Period of the sound just before the hole, for a fill that carries on the same note.
function period(data,start,sampleRate){
 const low=Math.round(sampleRate/900),high=Math.min(Math.round(sampleRate/70),Math.floor(start/2)),n=Math.min(high,start-high);
 const scores=new Float32Array(high+2);let best=0;
 for(let p=low;p<=high;p++){
  let cross=0,a=0,b=0;for(let i=start-n;i<start;i++){cross+=data[i]*data[i-p];a+=data[i]*data[i];b+=data[i-p]*data[i-p];}
  scores[p]=cross/Math.sqrt(a*b+1e-20);if(scores[p]>best)best=scores[p];
 }
 if(best<.75)return 0;
 // The shortest lag that is a true peak and nearly the best one: the period itself, not two of them.
 for(let p=low+1;p<=high;p++)if(scores[p]>=best-.03&&scores[p]>=scores[p-1]&&scores[p]>=scores[p+1])return p;
 return 0;
}
// One period repeated: reading past its end comes back to its start, never into the hole.
const cycle=(data,from,lag,x)=>{const t=((x%lag)+lag)%lag,i=Math.floor(t),f=t-i;return data[from+i%lag]*(1-f)+data[from+(i+1)%lag]*f;};
export function repairInsertedSilence(channels,sampleRate){
 const holes=findInsertedSilence(channels,sampleRate);
 for(const {start,end} of holes)for(const data of channels){
  const size=end-start,lag=period(data,start,sampleRate),fill=new Float32Array(size);
  // Held note: carry on the period, and resume at the phase where the sound stopped (a whole number of periods
  // fits in the hole). Breath or consonant: mirror each side, which has no seam.
  const scale=lag?lag*Math.max(1,Math.round(size/lag))/size:0;
  for(let i=0;i<size;i++){
   const forward=lag?cycle(data,start-lag,lag,i*scale):data[Math.max(0,start-1-i)];
   const backward=lag?cycle(data,end,lag,(i-size)*scale):data[Math.min(data.length-1,end+size-1-i)];
   const w=.5-.5*Math.cos(Math.PI*(i+.5)/size);fill[i]=forward*(1-w)+backward*w;
  }
  data.set(fill,start);
 }
 return holes;
}

// Decoding may resample, which blurs the edges of the hole: the repair is made on the PCM of the WAV file.
// Returns bytes to decode. The file given is never modified, and is returned as is when there is nothing to do.
export function wavForDecoding(bytes){
 const keep=()=>({data:bytes.slice(0),repaired:0});
 if(bytes.byteLength<44)return keep();
 const view=new DataView(bytes),tag=at=>String.fromCharCode(view.getUint8(at),view.getUint8(at+1),view.getUint8(at+2),view.getUint8(at+3));
 if(tag(0)!=='RIFF'||tag(8)!=='WAVE')return keep();
 let at=12,format=null,offset=0,size=0;
 while(at+8<=bytes.byteLength){
  const id=tag(at),length=view.getUint32(at+4,true);
  if(id==='fmt '&&length>=16&&at+24<=bytes.byteLength)format={kind:view.getUint16(at+8,true),channels:view.getUint16(at+10,true),rate:view.getUint32(at+12,true),frame:view.getUint16(at+20,true),bits:view.getUint16(at+22,true)};
  if(id==='data'){offset=at+8;size=Math.min(length,bytes.byteLength-offset);break;}
  at+=8+length+(length&1);
 }
 if(!format||!offset||![1,2].includes(format.channels)||format.frame!==format.channels*format.bits/8||!(format.kind===3&&format.bits===32||format.kind===1&&[16,24].includes(format.bits)))return keep();
 const {channels:count,bits,rate,frame}=format,frames=Math.floor(size/frame),step=bits/8;
 const get=bits===32?p=>view.getFloat32(p,true):bits===16?p=>view.getInt16(p,true)/32768:p=>(view.getUint8(p)|view.getUint8(p+1)<<8|view.getInt8(p+2)<<16)/8388608;
 const channels=Array.from({length:count},(_,c)=>{const data=new Float32Array(frames);for(let i=0;i<frames;i++)data[i]=get(offset+i*frame+c*step);return data;});
 const holes=repairInsertedSilence(channels,rate);
 if(!holes.length)return keep();
 const data=bytes.slice(0),out=new DataView(data);
 for(const {start,end} of holes)for(let i=start;i<end;i++)for(let c=0;c<count;c++){
  const p=offset+i*frame+c*step,x=Math.max(-1,Math.min(1,channels[c][i]));
  if(bits===32)out.setFloat32(p,channels[c][i],true);
  else if(bits===16)out.setInt16(p,Math.round(x*32767),true);
  else{const v=Math.round(x*8388607);out.setUint8(p,v&255);out.setUint8(p+1,v>>8&255);out.setUint8(p+2,v>>16&255);}
 }
 return {data,repaired:holes.length};
}
