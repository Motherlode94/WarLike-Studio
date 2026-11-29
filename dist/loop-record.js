// Loop recording, after Pro Tools Loop Record: the transport cycles over the loop while one capture runs
// without a gap, and each pass becomes its own take. Pure helpers; studio-workflow.js does the capture.
// Split one continuous capture into loop passes.
// offsetFrames skips the input latency so every pass starts exactly on the loop start.
// A last pass shorter than minFrames (the user pressing Stop just after the loop point) is dropped.
export function loopPasses(totalFrames,passFrames,{offsetFrames=0,minFrames=0}={}){
 if(!(passFrames>0)||!(totalFrames>0))return [];
 const out=[];
 for(let index=0;;index++){
  const from=Math.round(offsetFrames+index*passFrames),to=Math.min(totalFrames,Math.round(offsetFrames+(index+1)*passFrames));
  if(from>=totalFrames)break;
  const complete=to-from>=Math.round(passFrames)-1;
  if(complete||to-from>=minFrames||!out.length)out.push({index,from,to,complete});
  if(!complete)break;
 }
 return out;
}
// Order in which passes are committed: the take left on the track is the last complete pass (the best guess at
// the keeper), and an unfinished last pass stays available as an alternate take just before it.
export function commitOrder(passes){
 const complete=passes.filter(p=>p.complete),partial=passes.filter(p=>!p.complete);
 if(!complete.length)return partial;
 return [...complete.slice(0,-1),...partial,complete.at(-1)];
}
export function sliceBuffer(ctx,buffer,from,to){
 const out=ctx.createBuffer(buffer.numberOfChannels,Math.max(1,to-from),buffer.sampleRate);
 for(let c=0;c<buffer.numberOfChannels;c++)out.getChannelData(c).set(buffer.getChannelData(c).subarray(from,to));
 return out;
}
