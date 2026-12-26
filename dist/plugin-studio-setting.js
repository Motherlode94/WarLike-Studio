// "Réglage studio": a plug-in sets itself from the sound that reaches it, the way an engineer starts — listen to
// the source, then place the threshold under its level, cut and boost where its spectrum asks for it.
// Fixed presets cannot do this: a threshold of −24 dB compresses one take hard and never touches another.
// Pure functions; app.js measures the track at the plug-in's input and applies the result.
import {VOX_MIX_LEVEL,VOX_MIX_PRESETS,VOX_MIX_STYLES} from './vox-mix-model.js';
import {VOCAL_TONE_TARGET,toneMatchGains,toneMatchEq} from './vocal-tone.js';
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v)),round=(v,step=.1)=>Math.round(v/step)*step,r1=v=>Math.round(v*10)/10;
const f=v=>(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(1).replace('.',',');
// Peaks of what a de-esser listens to (everything above `frequency`, same first-order split as the processor):
// level reached by the loudest 2 % of the active 5 ms frames, in dBFS.
export function sibilancePeak(channels,sampleRate,frequency=6500){
 const L=channels[0],R=channels[1]||channels[0],g=Math.tan(Math.PI*frequency/sampleRate),k=g/(1+g),frame=Math.max(1,Math.round(sampleRate*.005)),peaks=[];
 let state=0,loudest=0;
 for(let start=0;start+frame<=L.length;start+=frame){let hi=0,full=0;for(let i=start;i<start+frame;i++){const x=(L[i]+R[i])/2,v=(x-state)*k,low=v+state;state=low+v;hi=Math.max(hi,Math.abs(x-low));full=Math.max(full,Math.abs(x));}peaks.push([hi,full]);if(full>loudest)loudest=full;}
 const active=peaks.filter(p=>p[1]>loudest*.03).map(p=>p[0]).sort((a,b)=>a-b);
 if(!active.length||!(loudest>0))return null;
 return r1(20*Math.log10(active[Math.min(active.length-1,Math.floor(active.length*.98))]+1e-9));
}
// Presets by source type and genre. Each one is a character — how hard and how fast to compress, where to lean the
// tone — not a list of fixed values: the values come from the character and from the measurement of the track.
// depth: how far under the average level the compressor threshold sits (dB) · tone: offsets added to the tone match
// for the six voice bands (125, 300, 700 Hz, 1,6, 3,6, 9 kHz) · deess: maximum sibilance reduction (dB).
export const STUDIO_STYLES=Object.freeze([
 {id:'pop-lead',genre:'Pop',source:'Voix lead',name:'Pop · voix lead',ratio:3,depth:6,attack:12,release:140,tone:[0,-.5,-.5,0,.5,1],deess:6},
 {id:'afro-lead',genre:'Afro / Amapiano',source:'Voix lead',name:'Afro / Amapiano · voix lead',ratio:3,depth:5,attack:15,release:160,tone:[-.5,0,-.5,0,.5,1.5],deess:5},
 {id:'rnb-lead',genre:'R&B / Soul',source:'Voix lead',name:'R&B / Soul · voix lead',ratio:2.5,depth:4,attack:25,release:220,tone:[0,1,0,-.5,-.5,1],deess:5},
 {id:'rap-lead',genre:'Rap / Trap',source:'Voix lead',name:'Rap / Trap · voix lead',ratio:5,depth:9,attack:5,release:80,tone:[-1,-.5,-1,.5,1.5,0],deess:6},
 {id:'drill-lead',genre:'Drill',source:'Voix lead',name:'Drill · voix lead',ratio:7,depth:11,attack:3,release:70,tone:[-1.5,-1.5,-1,1,2,0],deess:7},
 {id:'rock-lead',genre:'Rock',source:'Voix lead',name:'Rock · voix lead',ratio:4,depth:8,attack:8,release:100,tone:[-.5,0,0,1,1.5,0],deess:5},
 {id:'gospel-lead',genre:'Gospel',source:'Voix lead',name:'Gospel · voix lead',ratio:2.5,depth:5,attack:20,release:200,tone:[0,.5,0,0,.5,.5],deess:4},
 {id:'backs',genre:'Tous genres',source:'Chœurs',name:'Chœurs / backs',ratio:4,depth:8,attack:8,release:150,tone:[-2,-1.5,0,0,0,1],deess:7},
 {id:'adlibs',genre:'Tous genres',source:'Ad-libs',name:'Ad-libs',ratio:5,depth:8,attack:5,release:90,tone:[-3,-1,-1,.5,1,0],deess:6},
 {id:'speech',genre:'Podcast',source:'Voix parlée',name:'Voix parlée / podcast',ratio:3,depth:7,attack:10,release:150,tone:[-1,0,-.5,0,1,-1],deess:6}
]);
export const studioStyle=id=>STUDIO_STYLES.find(s=>s.id===id)||STUDIO_STYLES[0];
// Which plug-ins can set themselves, and whether their output must then be level-matched (`makeup` names the control).
export const STUDIO_SETTINGS=Object.freeze({
 vectoreq:{}, voxaireq:{}, sibil:{sibilance:true}, voxclean:{sibilance:true},
 hush:{}, forgeclean:{},
 voxmix:{makeup:'output'}, vectorcomp:{makeup:'output'}, circuitbus:{makeup:'output'}, glue:{makeup:'makeup'}, voxlevel:{makeup:'output'}
});
export const hasStudioSetting=type=>Object.hasOwn(STUDIO_SETTINGS,type);
export const SYLLABLE_PEAK=8;
// measurement: {loudness, peak, tone, sibilance, floor}. Returns {values, summary} or {values:null, summary} when there is nothing to do.
export function studioSetting(type,m,styleId){
 if(!hasStudioSetting(type)||!m||!Number.isFinite(m.loudness))return null;
 const style=studioStyle(styleId);
 // Compressors detect peaks: the syllables of a voice peak about 8 dB above its average level, so a threshold
 // `depth` dB under those syllable peaks takes roughly depth × (1 − 1/ratio) dB off them.
 const P=Number.isFinite(m.peak)?m.peak:m.loudness+12,L=m.loudness+SYLLABLE_PEAK;
 // The channel is written for a voice at VOX_MIX_LEVEL: bring the take there. A style also loads its preset; without
 // one ('keep') the current tone stays.
 if(type==='voxmix'){const row=VOX_MIX_PRESETS[VOX_MIX_STYLES[styleId]],input=r1(clamp(VOX_MIX_LEVEL-m.loudness,-18,24));return {values:{...(row?row[1]:{}),input,output:0},summary:(row?'preset « '+row[0]+' », ':'')+'prise mesurée à '+f(m.loudness)+' LUFS, entrée '+f(input)+' dB'};}
 if(type==='vectoreq'){
  if(!m.tone)return null;const gains=toneMatchGains(m.tone,{amount:.8}).map((g,i)=>r1(clamp(g+style.tone[i],-6,9)));
  return {values:toneMatchEq(gains),summary:'égalisation calée sur le spectre de la prise : '+['125 Hz','300 Hz','700 Hz','1,6 kHz','3,6 kHz','9 kHz'].map((n,i)=>Math.abs(gains[i])>=1?n+' '+f(gains[i])+' dB':'').filter(Boolean).join(', ')};
 }
 if(type==='voxaireq'){
  if(!m.tone)return null;
  const presence=r1(clamp((VOCAL_TONE_TARGET.presence-m.tone.presence)*.6+style.tone[4],-4,6)),air=r1(clamp((VOCAL_TONE_TARGET.air-m.tone.air)*.6+style.tone[5],-4,8));
  // The shelf starts at 9 kHz: on a dark take a 12 kHz shelf lifts almost nothing.
  return {values:{highpass:90,presenceFreq:3600,presence,airFreq:9000,air,mix:1,output:0},summary:'présence '+f(presence)+' dB à 3,6 kHz, air '+f(air)+' dB dès 9 kHz, d’après le spectre de la prise'};
 }
 if(type==='sibil'||type==='voxclean'){
  const s=m.sibilance;
  if(!Number.isFinite(s))return null;
  // Sibilants less than 26 dB under the peaks of the voice are worth treating; below that there is nothing to tame.
  const strong=s>P-26,threshold=r1(clamp(s-(strong?8:3),-48,-6)),range=strong?style.deess:3;
  const values=type==='sibil'?{frequency:6500,threshold,range,mix:1}:{frequency:6500,threshold,range};
  return {values,summary:(strong?'sifflantes mesurées à '+f(s)+' dBFS : seuil '+f(threshold)+' dB, jusqu’à '+range+' dB de réduction':'presque pas de sifflantes dans cette prise ('+f(s)+' dBFS) : réglage léger, seuil '+f(threshold)+' dB')};
 }
 // Noise: the level measured between the phrases (`floor`, dBFS) decides how much there is to remove.
 if(type==='hush'||type==='forgeclean'){
  const floor=m.floor;
  if(!Number.isFinite(floor))return {values:null,summary:'aucun silence dans le passage mesuré : place le curseur sur un passage avec des pauses pour mesurer le bruit'};
  const under=r1(m.loudness-floor);
  if(type==='hush'){const threshold=r1(clamp(floor+8,-70,-15));return {values:{threshold,range:floor<-65?12:20,response:18,keyFilter:20},summary:'bruit de fond mesuré à '+f(floor)+' dBFS ('+f(under).replace('+','')+' dB sous la voix) : la porte se ferme sous '+f(threshold)+' dB'};}
  const reduction=floor<-70?6:Math.round(clamp((floor+78)*.5+8,8,24));
  return {values:{reduction,sensitivity:3,smooth:.5,learn:0,output:0},summary:'bruit de fond mesuré à '+f(floor)+' dBFS ('+f(under).replace('+','')+' dB sous la voix) : '+(floor<-70?'prise déjà propre, réduction légère de 6 dB':'réduction de '+reduction+' dB')};
 }
 if(type==='vectorcomp'){const threshold=r1(clamp(L-style.depth,-60,0));return {values:{threshold,ratio:style.ratio,attack:style.attack,release:style.release,knee:style.ratio>=5?4:8,mix:1,output:0},summary:'seuil '+f(threshold)+' dB ('+style.depth+' dB sous les crêtes de syllabes), '+String(style.ratio).replace('.',',')+':1, attaque '+style.attack+' ms, relâchement '+style.release+' ms'};}
 if(type==='circuitbus'){const under=r1(Math.max(1.5,style.depth/3)),threshold=r1(clamp(L-under,-60,0)),ratio=Math.min(2.5,style.ratio);return {values:{threshold,ratio,attack:30,release:Math.max(200,style.release*1.6),knee:12,mix:1,output:0},summary:'seuil '+f(threshold)+' dB ('+f(under).replace('+','')+' dB sous les crêtes de syllabes), '+String(ratio).replace('.',',')+':1 lent'};}
 if(type==='glue'){const under=r1(style.depth*.7),threshold=r1(clamp(L-under,-60,0));return {values:{threshold,ratio:style.ratio,attack:style.attack,release:style.release,knee:6,mix:1,makeup:0},summary:'seuil '+f(threshold)+' dB ('+f(under).replace('+','')+' dB sous les crêtes de syllabes), '+String(style.ratio).replace('.',',')+':1'};}
 if(type==='voxlevel'){const peakThreshold=r1(clamp(P-4,-45,0)),levelThreshold=r1(clamp(L-style.depth,-50,0)),ratio=r1(clamp(style.ratio*.7,1.5,4));return {values:{peakThreshold,levelThreshold,ratio,release:Math.max(120,style.release*1.5),mix:1,output:0},summary:'crêtes au-dessus de '+f(peakThreshold)+' dB retenues, niveau égalisé à partir de '+f(levelThreshold)+' dB'};}
 return null;
}
// Output gain that brings the processed sound back to the loudness it had at the input.
export const matchedOutput=(inputLoudness,outputLoudness,current=0,{min=-12,max=18}={})=>![inputLoudness,outputLoudness].every(Number.isFinite)?current:r1(clamp(current+inputLoudness-outputLoudness,min,max));
