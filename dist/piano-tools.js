// Piano roll Tools, after FL Studio's Piano roll Tools menu: Quick legato, Articulate,
// Quick quantize start times, Quick chop / Chop, Glue, Arpeggiate, Strum, Flam, Limit,
// Flip, Randomize and Scale levels. Every function is pure: it takes the clip notes and
// the ids to process (selection, or all notes when nothing is selected) and returns the
// new note list. Steps are 1/16 notes; fractional steps are allowed.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
let counter=0;const uid=()=>'t'+Date.now().toString(36)+(counter++).toString(36);
const pick=(notes,ids)=>ids?notes.filter(n=>ids.has(n.id)):notes;
const replace=(notes,ids,fn)=>{const set=ids||new Set(notes.map(n=>n.id));return notes.flatMap(n=>set.has(n.id)?fn(n):[n]);};
const MIN_LEN=1/96;

// Start times grouped as chords (notes starting within `tolerance` steps).
export function chords(notes,tolerance=.05){const sorted=[...notes].sort((a,b)=>a.step-b.step||a.midi-b.midi),out=[];for(const n of sorted){const last=out[out.length-1];if(last&&n.step-last.step<=tolerance)last.notes.push(n);else out.push({step:n.step,notes:[n]});}return out;}

// Articulate: each note lasts `percent` % of the gap to the next start (100 = legato).
export function articulate(notes,ids,{percent=100,steps=Infinity}={}){
  // The gap runs to the next start among all notes, so a single selected note reaches its neighbour.
  const starts=[...new Set(notes.map(n=>n.step))].sort((a,b)=>a-b),next=new Map();for(const n of pick(notes,ids))next.set(n.id,starts.find(x=>x>n.step+.05)??null);
  return replace(notes,ids,n=>{const end=next.get(n.id);if(end===null||end===undefined)return [n];return [{...n,len:Math.max(MIN_LEN,Math.min(steps-n.step,(end-n.step)*percent/100))}];});
}
export const quickLegato=(notes,ids,steps)=>articulate(notes,ids,{percent:100,steps});
export function quantizeStarts(notes,ids,grid){if(!grid)return notes;return replace(notes,ids,n=>[{...n,step:Math.max(0,Math.round(n.step/grid)*grid)}]);}
// Chop: cut each note into pieces of `length` steps (Quick chop uses the snap value).
export function chop(notes,ids,{length=1,gate=1}={}){
  if(!(length>0))return notes;
  return replace(notes,ids,n=>{if(n.len<=length+1e-9)return [n];const out=[];for(let s=0;s<n.len-1e-9;s+=length)out.push({...n,id:s?uid():n.id,step:n.step+s,len:Math.max(MIN_LEN,Math.min(length,n.len-s)*gate)});return out;});
}
// Glue: join touching notes of the same pitch.
export function glue(notes,ids,tolerance=.02){
  const set=ids||new Set(notes.map(n=>n.id)),keep=notes.filter(n=>!set.has(n.id)),work=notes.filter(n=>set.has(n.id)).sort((a,b)=>a.midi-b.midi||a.step-b.step),out=[];
  for(const n of work){const last=out[out.length-1];if(last&&last.midi===n.midi&&Math.abs(last.step+last.len-n.step)<=tolerance)last.len=n.step+n.len-last.step;else out.push({...n});}
  return [...keep,...out];
}
// Arpeggiate chords: pattern up / down / updown / random, one note every `rate` steps, gate %.
export function arpeggiate(notes,ids,{pattern='up',rate=1,gate=90,octaves=1,seed=1}={}){
  const set=ids||new Set(notes.map(n=>n.id)),keep=notes.filter(n=>!set.has(n.id)),out=[];let s=seed>>>0||1;const rnd=()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296;};
  for(const g of chords(notes.filter(n=>set.has(n.id)))){
    const len=Math.max(...g.notes.map(n=>n.len)),base=[...g.notes].sort((a,b)=>a.midi-b.midi);let seq=[];for(let o=0;o<octaves;o++)seq.push(...base.map(n=>({...n,midi:clamp(n.midi+12*o,0,127)})));
    if(pattern==='down')seq.reverse();else if(pattern==='updown'&&seq.length>2)seq=[...seq,...seq.slice(1,-1).reverse()];
    for(let t=0,k=0;t<len-1e-9;t+=rate,k++){const src=pattern==='random'?seq[Math.floor(rnd()*seq.length)]:seq[k%seq.length];out.push({...src,id:k<g.notes.length?g.notes[k].id:uid(),step:g.step+t,len:Math.max(MIN_LEN,Math.min(rate,len-t)*gate/100)});}
  }
  return [...keep,...out];
}
// Strum: delay each chord note by `time` steps (down = low to high), lowering velocity.
export function strum(notes,ids,{time=.25,direction='down',tension=0,velocity=0}={}){
  const set=ids||new Set(notes.map(n=>n.id)),moved=new Map();
  for(const g of chords(notes.filter(n=>set.has(n.id)))){const order=[...g.notes].sort((a,b)=>direction==='up'?b.midi-a.midi:a.midi-b.midi),count=order.length;
    order.forEach((n,i)=>{const x=count>1?i/(count-1):0,curve=tension>=0?x**(1+tension*3):1-(1-x)**(1-tension*3);const delay=curve*time*(count-1);moved.set(n.id,{...n,step:n.step+delay,len:Math.max(MIN_LEN,n.len-delay),velocity:clamp(n.velocity*(1-velocity*x),.02,1)});});}
  return notes.map(n=>moved.get(n.id)||n);
}
// Flam: add a grace hit `offset` steps before each note at `velocity` × the note velocity.
export function flam(notes,ids,{offset=.25,velocity=.6}={}){
  return replace(notes,ids,n=>n.step-offset<0?[n]:[{...n,id:uid(),step:n.step-offset,len:Math.min(offset,n.len),velocity:clamp(n.velocity*velocity,.02,1)},n]);
}
// Limit: fold notes by octaves into [low, high] (MIDI numbers).
export function limit(notes,ids,{low=36,high=84}={}){if(high-low<11)throw Error('La plage doit couvrir au moins une octave.');return replace(notes,ids,n=>{let m=n.midi;while(m<low)m+=12;while(m>high)m-=12;return [{...n,midi:m}];});}
// Flip: vertical mirror around the middle pitch, and/or horizontal (time) mirror inside the selection span.
export function flip(notes,ids,{vertical=true,horizontal=false}={}){
  const work=pick(notes,ids);if(!work.length)return notes;
  const lo=Math.min(...work.map(n=>n.midi)),hi=Math.max(...work.map(n=>n.midi)),start=Math.min(...work.map(n=>n.step)),end=Math.max(...work.map(n=>n.step+n.len));
  return replace(notes,ids,n=>[{...n,midi:vertical?clamp(lo+hi-n.midi,0,127):n.midi,step:horizontal?start+end-(n.step+n.len):n.step}]);
}
// Randomize existing notes: velocity, timing (steps) and length jitter, seeded.
export function randomize(notes,ids,{velocity=.2,timing=0,length=0,seed=1,steps=Infinity}={}){
  let s=seed>>>0||1;const r=()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296*2-1;};
  return replace(notes,ids,n=>{const step=clamp(n.step+r()*timing,0,steps-MIN_LEN);return [{...n,velocity:clamp(n.velocity+r()*velocity,.02,1),step,len:clamp(n.len*(1+r()*length),MIN_LEN,steps-step)}];});
}
// Randomizer "generate": new notes from a scale over a range of steps.
export function generateRandom({start=0,length=16,rate=1,low=60,high=72,key=0,scale=[0,2,3,5,7,8,10],density=.7,seed=1}={}){
  let s=seed>>>0||1;const r=()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296;};
  const pitches=[];for(let m=low;m<=high;m++)if(scale.includes(((m-key)%12+12)%12))pitches.push(m);const out=[];
  for(let t=0;t<length;t+=rate)if(r()<density)out.push({id:uid(),step:start+t,midi:pitches[Math.floor(r()*pitches.length)]??low,len:rate,velocity:.55+r()*.4});
  return out;
}
// Scale levels (velocity): multiply, offset, invert, optional curve (exponent).
export function scaleLevels(notes,ids,{multiply=1,offset=0,invert=false,curve=1}={}){
  return replace(notes,ids,n=>{let v=n.velocity;if(invert)v=1-v;v=v**curve*multiply+offset;return [{...n,velocity:clamp(v,.02,1)}];});
}
