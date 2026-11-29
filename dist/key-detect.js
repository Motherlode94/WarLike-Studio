// Key and chord detection for an audio clip (a beat, a prod, an instrumental).
// Pure functions, no DOM. The method is the classic one: a chromagram (energy of each of the twelve pitch
// classes over time), compared with the Krumhansl-Kessler key profiles for the key, and with major / minor
// triad templates bar by bar for the chords, the bass register weighing on the choice of the root.
// It reads harmony, not notation: results are a strong hint to check by ear, and say so in the interface.
export const NOTE_NAMES=['Do','Do♯','Ré','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si'];
const MAJOR=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],MINOR=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];

function fft(re,im){
 const n=re.length;
 for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){const a=re[i];re[i]=re[j];re[j]=a;const b=im[i];im[i]=im[j];im[j]=b;}}
 for(let size=2;size<=n;size<<=1){
  const half=size>>1,step=-2*Math.PI/size;
  for(let start=0;start<n;start+=size)for(let k=0;k<half;k++){
   const c=Math.cos(step*k),s=Math.sin(step*k),a=start+k,b=a+half,xr=re[b]*c-im[b]*s,xi=re[b]*s+im[b]*c;
   re[b]=re[a]-xr;im[b]=im[a]-xi;re[a]+=xr;im[a]+=xi;
  }
 }
}
// Mono mix decimated to about 11 kHz, then one chroma vector per frame for the full range (62 Hz - 1.2 kHz)
// and one for the bass (40 - 260 Hz). Each spectral peak adds to the pitch class it is closest to.
export function chromagram(channels,sampleRate,{from=0,to=Infinity,maxSeconds=180,size=4096,tilt=500,power=1.2,bassFrom=40,top=1200,separate=true}={}){
 const total=channels[0]?.length||0,a=Math.max(0,Math.floor(from*sampleRate)),b=Math.min(total,Math.floor(Math.min(to,from+maxSeconds,total/sampleRate)*sampleRate));
 const factor=Math.max(1,Math.round(sampleRate/11025)),rate=sampleRate/factor,length=Math.floor((b-a)/factor),hop=2048;
 if(length<size)return null;
 const mono=new Float32Array(length);
 for(let i=0;i<length;i++){let s=0;const at=a+i*factor;for(const c of channels)for(let k=0;k<factor;k++)s+=c[at+k]||0;mono[i]=s/(factor*channels.length);}
 const window=Float32Array.from({length:size},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(size-1))),re=new Float32Array(size),im=new Float32Array(size);
 const lowBin=Math.max(2,Math.floor(40*size/rate)),highBin=Math.min(size/2-2,Math.ceil(top*size/rate)),width=highBin-lowBin+1,bins=[];
 for(let k=lowBin;k<=highBin;k++){
  const hz=k*rate/size,midi=69+12*Math.log2(hz/440),pc=((Math.round(midi)%12)+12)%12,off=Math.abs(midi-Math.round(midi));
  // Fundamentals count more than overtones: the fifth harmonic of a low note is a major third that nobody played.
  bins.push({at:k-lowBin,pc,weight:Math.cos(off*Math.PI)**2/(1+(hz/tilt)**power),bass:hz<=260&&hz>=bassFrom,full:hz>=62});
 }
 // Magnitude spectrogram of the useful band.
 const raw=[];
 for(let start=0;start+size<=length;start+=hop){
  for(let i=0;i<size;i++){re[i]=mono[start+i]*window[i];im[i]=0;}
  fft(re,im);
  const row=new Float32Array(width);for(let k=lowBin;k<=highBin;k++)row[k-lowBin]=Math.hypot(re[k],im[k]);raw.push(row);
 }
 // Harmonic / percussive separation by median filtering: a held note is a horizontal line in the spectrogram,
 // a drum hit a vertical one. Each bin keeps the share that behaves like a held note, so kicks, toms and snares
 // stop passing for bass notes and chords.
 const median=values=>{values.sort();return values[values.length>>1];},spectra=!separate?raw:raw.map((row,t)=>{
  const kept=new Float32Array(width),across=[],along=[];
  for(let k=0;k<width;k++){
   across.length=0;for(let d=-3;d<=3;d++){const u=t+d;if(u>=0&&u<raw.length)across.push(raw[u][k]);}
   along.length=0;for(let d=-8;d<=8;d++){const q=k+d;if(q>=0&&q<width)along.push(row[q]);}
   const h=median(Float32Array.from(across)),v=median(Float32Array.from(along));kept[k]=row[k]*(h*h/(h*h+v*v+1e-12));
  }
  return kept;
 });
 const frames=[],bass=[],energy=[];
 for(const row of spectra){
  const full=new Float32Array(12),low=new Float32Array(12);let e=0;
  for(const bin of bins){
   // Only local peaks count: the skirts of a loud partial must not leak into its neighbours.
   if(bin.at<1||bin.at>=width-1)continue;const m=row[bin.at];if(m<row[bin.at-1]||m<row[bin.at+1])continue;
   const value=Math.sqrt(m)*bin.weight;if(bin.full)full[bin.pc]+=value;if(bin.bass)low[bin.pc]+=value;e+=m;
  }
  frames.push(full);bass.push(low);energy.push(e);
 }
 return {frames,bass,energy,hopSeconds:hop/rate,frameSeconds:size/rate};
}
const sum=(list,from=0,to=list.length)=>{const out=new Float64Array(12);for(let i=Math.max(0,from);i<Math.min(list.length,to);i++)for(let p=0;p<12;p++)out[p]+=list[i][p];return out;};
function correlation(a,b){let ma=0,mb=0;for(let i=0;i<12;i++){ma+=a[i];mb+=b[i];}ma/=12;mb/=12;let num=0,da=0,db=0;for(let i=0;i<12;i++){const x=a[i]-ma,y=b[i]-mb;num+=x*y;da+=x*x;db+=y*y;}return da&&db?num/Math.sqrt(da*db):0;}
export const keyName=(root,scale)=>NOTE_NAMES[root]+(scale==='major'?' majeur':' mineur');
// Best key for a chroma total: {root,scale,name,confidence,relative,candidates}.
export function detectKey(chroma){
 if(!chroma||![...chroma].some(v=>v>0))return null;
 const scores=[];
 for(let root=0;root<12;root++)for(const [scale,profile] of [['major',MAJOR],['minor',MINOR]])scores.push({root,scale,score:correlation(chroma,profile.map((_,i)=>profile[((i-root)%12+12)%12]))});
 scores.sort((a,b)=>b.score-a.score);
 const best=scores[0],second=scores.find(s=>!(s.scale!==best.scale&&s.root===(best.scale==='major'?(best.root+9)%12:(best.root+3)%12))&&s!==best)||scores[1];
 const relativeRoot=best.scale==='major'?(best.root+9)%12:(best.root+3)%12,relativeScale=best.scale==='major'?'minor':'major';
 return {root:best.root,scale:best.scale,name:keyName(best.root,best.scale),score:Math.round(best.score*1000)/1000,
  confidence:Math.round(Math.max(0,Math.min(1,(best.score-second.score)*4+best.score*.5))*100)/100,
  relative:{root:relativeRoot,scale:relativeScale,name:keyName(relativeRoot,relativeScale)},
  candidates:scores.slice(0,4).map(s=>({name:keyName(s.root,s.scale),score:Math.round(s.score*1000)/1000}))};
}
export const chordName=(root,quality)=>NOTE_NAMES[root]+(quality==='minor'?'m':'');
// One chord per bar: the triad whose three notes hold the most energy, the bass note favouring its root.
// Bars with almost no pitched energy (drums alone, silence) get no chord.
export function detectChords(analysis,{barSeconds,offset=0,maxBars=128}={}){
 if(!analysis||!(barSeconds>0))return [];
 const {frames,bass,energy,hopSeconds,frameSeconds}=analysis,out=[],mean=energy.reduce((a,b)=>a+b,0)/Math.max(1,energy.length);
 const bars=Math.min(maxBars,Math.floor((frames.length*hopSeconds+frameSeconds-hopSeconds-offset)/barSeconds+.25));
 for(let bar=0;bar<bars;bar++){
  const a=Math.round((offset+bar*barSeconds)/hopSeconds),b=Math.max(a+1,Math.round((offset+(bar+1)*barSeconds-frameSeconds*.5)/hopSeconds)),full=sum(frames,a,b),low=sum(bass,a,b);
  let level=0;for(let i=Math.max(0,a);i<Math.min(energy.length,b);i++)level+=energy[i];level/=Math.max(1,b-a);
  const total=full.reduce((x,y)=>x+y,0),lowTotal=low.reduce((x,y)=>x+y,0);
  if(!(total>0)||level<mean*.08){out.push({bar,name:null,root:null,quality:null,strength:0});continue;}
  let best=null;
  for(let root=0;root<12;root++)for(const quality of ['major','minor']){
   const third=(root+(quality==='major'?4:3))%12,fifth=(root+7)%12,other=(root+(quality==='major'?3:4))%12;
   // Root, third and fifth present, the wrong third absent, and the bass sitting on the root.
   const score=(full[root]+full[third]*.9+full[fifth]*.8-full[other]*.6)/total+(lowTotal>0?.45*low[root]/lowTotal:0);
   if(!best||score>best.score)best={root,quality,score};
  }
  out.push({bar,name:chordName(best.root,best.quality),root:best.root,quality:best.quality,strength:Math.round(Math.min(1,best.score)*100)/100});
 }
 return out;
}
// The progression as it would be written: consecutive bars on the same chord are merged.
export function progression(chords){
 const out=[];for(const c of chords){const last=out.at(-1);if(last&&last.name===c.name)last.bars++;else out.push({bar:c.bar,name:c.name,root:c.root,quality:c.quality,bars:1});}
 return out;
}
// A key and its relative share the same seven notes, so the note profile alone cannot always tell La mineur from
// Do majeur. The chords can: the tonic is the chord the music starts on and returns to most.
export function settleRelative(key,chords){
 if(!key||!chords?.length)return key;
 const first=chords.find(c=>c.name),count=(root,scale)=>chords.reduce((n,c)=>n+(c.root===root&&c.quality===scale?1:0),0),weight=(root,scale)=>count(root,scale)+(first&&first.root===root&&first.quality===scale?1.5:0);
 const as=(root,scale,settled)=>{const relativeRoot=scale==='major'?(root+9)%12:(root+3)%12,relativeScale=scale==='major'?'minor':'major';return {...key,root,scale,name:keyName(root,scale),relative:{root:relativeRoot,scale:relativeScale,name:keyName(relativeRoot,relativeScale)},settledByChords:settled};};
 let out=key;
 if(weight(key.relative.root,key.relative.scale)>weight(key.root,key.scale))out=as(key.relative.root,key.relative.scale,true);
 // Same tonic, other mode: a minor piece with its major dominant has the notes of both; the tonic chord tells.
 const other=out.scale==='major'?'minor':'major';
 if(count(out.root,other)>count(out.root,out.scale))out=as(out.root,other,true);
 return out;
}
// Full analysis of a clip: key over the whole excerpt, chords bar by bar at the given tempo.
export function analyseHarmony(channels,sampleRate,{from=0,to=Infinity,bpm=120,offset=0,...tuning}={}){
 const analysis=chromagram(channels,sampleRate,{from,to,...tuning});if(!analysis)return null;
 const chords=detectChords(analysis,{barSeconds:240/bpm,offset}),key=settleRelative(detectKey(sum(analysis.frames)),chords);
 // Spelling follows the key: in flat keys Do♯ and Fa♯ are written Ré♭ and Sol♭.
 const majorRoot=key?(key.scale==='major'?key.root:(key.root+3)%12):0,flats=[5,10,3,8,1,6].includes(majorRoot),spell=root=>flats&&root===1?'Ré♭':flats&&root===6?'Sol♭':NOTE_NAMES[root];
 for(const c of chords)if(c.name)c.name=spell(c.root)+(c.quality==='minor'?'m':'');
 if(key){key.name=spell(key.root)+(key.scale==='major'?' majeur':' mineur');key.relative.name=spell(key.relative.root)+(key.relative.scale==='major'?' majeur':' mineur');}
 // How far to trust the reading: clear chords and a key that stands out, or a dense, distorted or drum-heavy mix
 // where the pitch classes blur (measured on Studio's own demos: about 0.4 and 1 when right, 0.3 and 0.4 when not).
 const heard=chords.filter(c=>c.name),clarity=heard.length?heard.reduce((n,c)=>n+c.strength,0)/heard.length:0,sure=!!key&&key.confidence>=.5&&clarity>=.33;
 return {key,chords,progression:progression(chords),seconds:analysis.frames.length*analysis.hopSeconds,clarity:Math.round(clarity*100)/100,sure};
}
