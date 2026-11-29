// Clips that are the same audio on two tracks at the same time.
// An exact copy does not double a voice: the two tracks add up to the same sound 6 dB louder (and comb-filter as
// soon as their inserts differ). A copy shifted by a few milliseconds is heard as an echo or a hollow sound.
// A real double is another take. Pure functions; app.js marks the clips and offers to mute the copies.
const EXACT_MS=1,SHIFT_MS=300;
// Position of the source file on the timeline, in seconds: two clips with the same anchor play the same samples together.
const anchor=(clip,barSeconds,stretch=1)=>clip.start*barSeconds-(clip.sourceOffset||0)/stretch;
export function findDuplicateClips(project){
 const barSeconds=240/(project?.bpm||120),tracks=(project?.tracks||[]).filter(t=>t.type==='audio'&&!t.mute),found=[];
 const bySource=new Map();
 tracks.forEach((track,order)=>{for(const clip of track.clips||[]){if(!clip.audioId||clip.muted)continue;const list=bySource.get(clip.audioId)||[];list.push({track,clip,order});bySource.set(clip.audioId,list);}});
 for(const list of bySource.values()){
  for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
   const a=list[i],b=list[j];if(a.track===b.track)continue;
   if((a.clip.stretch||1)!==(b.clip.stretch||1)||!!a.clip.reverse!==!!b.clip.reverse)continue;
   const overlap=Math.min(a.clip.start+a.clip.length,b.clip.start+b.clip.length)-Math.max(a.clip.start,b.clip.start);
   if(overlap*barSeconds<.05)continue;
   const shift=(anchor(b.clip,barSeconds)-anchor(a.clip,barSeconds))*1000,size=Math.abs(shift);
   if(size>SHIFT_MS)continue;
   found.push({kind:size<=EXACT_MS?'exact':'shifted',shift,overlapSeconds:Math.round(overlap*barSeconds*100)/100,a,b});
  }
 }
 // Which of the two tracks holds the copies? The double is normally the quieter one; failing that, the track with
 // less material of its own; failing that, the lower one. Decided once per pair of tracks so a track is never
 // both the original and the copy of the same partner.
 const involved=new Set(found.flatMap(d=>[d.a.clip,d.b.clip])),own=track=>(track.clips||[]).filter(c=>c.audioId&&!c.muted&&!involved.has(c)).reduce((sum,c)=>sum+c.length,0);
 const copyIsB=(a,b)=>{const va=a.track.volume??0,vb=b.track.volume??0;if(Math.abs(va-vb)>=1)return vb<va;const oa=own(a.track),ob=own(b.track);if(Math.abs(oa-ob)>1e-9)return ob<oa;return b.order>a.order;};
 return found.map(d=>{const flip=!copyIsB(d.a,d.b),[original,copy]=flip?[d.b,d.a]:[d.a,d.b];return {kind:d.kind,shiftMs:Math.round((flip?-d.shift:d.shift)*10)/10,overlapSeconds:d.overlapSeconds,original:{track:original.track,clip:original.clip},copy:{track:copy.track,clip:copy.clip}};});
}
// One line per pair of tracks.
export function summariseDuplicates(list){
 const pairs=new Map();
 for(const d of list){const key=d.original.track.id+'>'+d.copy.track.id,p=pairs.get(key)||{from:d.original.track,to:d.copy.track,exact:0,shifted:0,maxShiftMs:0,seconds:0,clips:[]};
  p[d.kind]++;p.maxShiftMs=Math.max(p.maxShiftMs,Math.abs(d.shiftMs));p.seconds=Math.round((p.seconds+d.overlapSeconds)*100)/100;if(!p.clips.includes(d.copy.clip))p.clips.push(d.copy.clip);pairs.set(key,p);}
 return [...pairs.values()];
}
export const duplicateKey=d=>d.original.clip.id+'='+d.copy.clip.id+':'+d.kind;
const plural=(n,one,many)=>n+' '+(n>1?many:one);
export function describePair(p){
 const parts=[];if(p.exact)parts.push(plural(p.exact,'copie exacte','copies exactes'));if(p.shifted)parts.push(plural(p.shifted,'copie décalée','copies décalées')+' (jusqu’à '+String(Math.round(p.maxShiftMs)).replace('-','−')+' ms)');
 return p.to.name+' rejoue '+p.from.name+' : '+parts.join(', ');
}
export const DUPLICATE_ADVICE='Une copie exacte ne double pas la voix : elle monte seulement le volume de 6 dB. Décalée de quelques millisecondes, elle fait un écho ou un son creux. Pour un vrai doublage, enregistre une autre prise.';
// Mutes the copies (reversible: Ctrl+M on a clip brings it back). Returns how many clips were muted.
export function muteDuplicateCopies(list){let n=0;for(const d of list)if(!d.copy.clip.muted){d.copy.clip.muted=true;n++;}return n;}
