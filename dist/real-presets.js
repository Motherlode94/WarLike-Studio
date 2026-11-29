// Presets that are measured, not only named.
// The earlier vocal templates moved the level by up to 13 dB and the tone by about 1 dB; the earlier master
// templates all landed within 1 dB of each other. These chains are written to be heard, and applying one is
// followed by a measurement of the track or of the mix:
// - a vocal chain is level-matched to the unprocessed voice (its last stage is the trim), so what changes is
//   the tone, the dynamics and the space, and the result is reported in dB;
// - a master chain is driven to its loudness target with a true-peak ceiling.
// Pure data and helpers; app.js renders the audio and applies the correction.
import {averageSpectrum,bandLevel,toneProfile,toneMatchEq} from './vocal-tone.js';
const stage=(id,values)=>({id,values});
// First stage of the vocal chains: a six-band EQ set from the measured tone of the take (see vocal-tone.js).
export const TONE_STAGE='vectoreq';
// Last stage of every vocal chain: a neutral tilt EQ whose output is the level-match trim.
export const TRIM_STAGE='tilteq';
// `press` is how far below the measured loudness of the raw voice the compressor threshold is set: the same preset
// then compresses a quiet take and a loud take alike. De-essers follow the same measurement.
const vocal=(id,name,description,stages,extra={})=>({id:'real-'+id,name,genre:'Vocal',category:'Voix',description,real:true,calibrate:'level',press:5,tone:true,stages:[...(extra.tone===false?[]:[stage(TONE_STAGE,toneMatchEq(null))]),...stages.map(([effect,values])=>stage(effect,values)),stage(TRIM_STAGE,{tilt:0,pivot:1000,mix:1,output:0})],...extra});
export const REAL_VOCAL_PRESETS=Object.freeze([
 vocal('clear-pop','VOIX CLAIRE · POP','Voix nette et brillante : grave nettoyé, 3 à 6 dB de compression, présence et air relevés, plate courte.',[
  ['voxclean',{highpass:95,threshold:-28,range:5}],['vectorcomp',{threshold:-24,ratio:3.5,attack:12,release:140,knee:10,mix:1,output:4}],
  ['voxaireq',{highpass:90,presenceFreq:3800,presence:3.5,airFreq:12500,air:5}],['sibil',{frequency:6800,threshold:-28,range:7}],['exospace',{predelay:35,decay:1.4,damping:7000,width:.9,mix:.14}]],{press:5}),
 vocal('studio-lead','CHAÎNE STUDIO · LEAD','Montage de studio complet : égalisation sur ta prise, deux compresseurs en série (rapide 4:1 puis lent 2,5:1), dé-esseur, présence et air, saturation légère. L’espace vient de retours partagés créés avec le preset : plate, slap, délai et compression parallèle.',[
  ['voxclean',{highpass:90,range:4}],['vectorcomp',{threshold:-24,ratio:4,attack:3,release:60,knee:4,mix:1,output:3}],['circuitbus',{threshold:-20,ratio:2.5,attack:30,release:300,knee:12,mix:1,output:1}],
  ['sibil',{frequency:7000,threshold:-28,range:6}],['voxaireq',{highpass:80,presenceFreq:4000,presence:2,airFreq:11000,air:3,mix:1}],['circuitcolor',{drive:4,bias:.1,tone:14000,mix:.25,output:0}]],{press:6,glue:2,studio:true}),
 vocal('rap-front','RAP DEVANT · TRAP','Voix collée devant le beat : compression rapide 5:1, saturation parallèle, médiums creusés, présence +4,5 dB, écho court qui s’efface sous la voix.',[
  ['voxclean',{highpass:105,range:4}],['vectorcomp',{threshold:-26,ratio:5,attack:6,release:90,knee:6,mix:1,output:5}],['circuitcolor',{drive:8,bias:.2,tone:14000,mix:.4,output:-1}],
  ['circuiteq',{lowFreq:120,low:-2,bodyFreq:350,body:-2.5,presenceFreq:3200,presence:4.5,airFreq:10000,air:3}],['sibil',{threshold:-27,range:6}],['alterecho',{beats:.5,feedback:.22,tone:4200,duck:.8,mix:.12}]],{press:9}),
 vocal('rnb-velvet','R&B VELOURS','Voix chaude et large : compression douce 2,5:1, chaleur à lampes, air +4,5 dB, doublage discret, longue plate.',[
  ['voxclean',{highpass:75,range:3}],['vectorcomp',{threshold:-22,ratio:2.5,attack:25,release:220,knee:14,mix:1,output:3}],['voxwarm',{drive:6,bias:.15,tone:9000,mix:.4,output:-1}],
  ['voxaireq',{presenceFreq:3000,presence:1.5,airFreq:13000,air:4.5}],['voxdoubler',{voices:2,detune:9,delay:26,width:.8,mix:.18}],['exospace',{predelay:45,decay:2.6,damping:6000,width:1,mix:.24}]],{press:3}),
 vocal('drill-dry','DRILL SEC ET DUR','Voix sèche et agressive : compression 7:1 très rapide, bas-médiums retirés, présence +5 dB, écrêtage doux, slap à peine audible.',[
  ['voxclean',{highpass:115,range:6}],['vectorcomp',{threshold:-28,ratio:7,attack:4,release:80,knee:4,mix:1,output:6}],['circuiteq',{bodyFreq:400,body:-3,presenceFreq:2800,presence:5,air:2}],
  ['forgeclip',{drive:3,ceiling:-1,shape:.3}],['sibil',{range:8}],['slap',{time:85,feedback:.08,mix:.1}]],{press:12}),
 vocal('afro-bright','AFRO LUMINEUX','Voix aérée qui danse avec le rythme : compression 3:1, air +5,5 dB, écho à la croche pointée, petite pièce.',[
  ['voxclean',{highpass:85,range:3}],['vectorcomp',{threshold:-23,ratio:3,attack:15,release:160,mix:1,output:3.5}],['voxaireq',{presence:2.5,airFreq:12000,air:5.5}],
  ['alterecho',{beats:.75,feedback:.32,tone:5200,duck:.6,mix:.18}],['voxambience',{slap:100,room:.35,mix:.22}]],{press:5}),
 vocal('choir-wide','CHŒURS LARGES','Harmonies étalées dans la stéréo : quatre voix doublées, grave coupé à 130 Hz, médiums adoucis, grande salle.',[
  ['voxclean',{highpass:130,range:4}],['vectorcomp',{threshold:-24,ratio:3,mix:1,output:3}],['voxdoubler',{voices:4,detune:14,delay:30,width:1,mix:.45}],
  ['voxaireq',{presence:-1,air:3}],['exospace',{decay:3.2,width:1,mix:.3}]],{press:5}),
 vocal('telephone','TÉLÉPHONE · RADIO','Effet de passage : bande réduite à 450 Hz – 3,2 kHz, saturation franche, compression écrasée.',[
  ['sculpt',{highpass:450,cutoff:3200,resonance:1.2}],['circuitcolor',{drive:14,bias:.25,tone:6000,mix:.7,output:-2}],['vectorcomp',{threshold:-28,ratio:6,attack:5,release:100,mix:1,output:5}]],{press:10,tone:false}),
 vocal('adlib-far','AD-LIBS LOINTAINS','Réponses placées derrière la voix : grave et aigu rabotés, écho long, grande réverbe.',[
  ['sculpt',{highpass:250,cutoff:7000,resonance:.7}],['vectorcomp',{threshold:-24,ratio:3,mix:1,output:3}],['alterecho',{beats:.75,feedback:.45,tone:3800,duck:.3,mix:.35}],['exospace',{predelay:60,decay:3.5,width:1,mix:.38}]],{press:5}),
 vocal('intimate','INTIME · CHUCHOTÉ','Voix très proche : compression forte à seuil bas, air +6 dB, sifflantes tenues, presque pas d’espace.',[
  ['voxclean',{highpass:70,range:2}],['vectorcomp',{threshold:-32,ratio:4,attack:10,release:200,mix:1,output:8}],['voxaireq',{presence:1,airFreq:12000,air:6}],['sibil',{threshold:-30,range:9}],['exospace',{decay:1,mix:.08}]],{press:11}),
 vocal('tuned','AUTO-TUNE DUR · MÉLODIQUE','Correction de justesse instantanée dans la tonalité de la session, compression, air, écho à la noire.',[
  ['voxtune',{speed:0,amount:1,mix:1}],['vectorcomp',{threshold:-25,ratio:4,attack:8,release:120,mix:1,output:4}],['voxaireq',{presence:2,air:4}],['alterecho',{beats:1,feedback:.28,tone:4500,duck:.7,mix:.16}],['exospace',{decay:2,mix:.18}]],{sessionKey:'voxtune',press:7})
]);
const master=(id,name,description,target,stages)=>({id:'real-'+id,name,genre:'Master',category:'Master',description,real:true,calibrate:'loudness',target,stages:stages.map(([module,values])=>stage(module,values))});
export const REAL_MASTER_PRESETS=Object.freeze([
 master('streaming','MASTER RÉEL · STREAMING −14 LUFS','Équilibré pour Spotify et YouTube : compression 2:1 légère, un peu de couleur, limiteur à −1 dBTP, niveau calé sur −14 LUFS.',{lufs:-14,truePeak:-1},[
  ['balance',{cut:28,low:.5,mid:0,high:1}],['press',{threshold:-20,ratio:2,attack:30,release:220,makeup:1}],['circuitcolor',{drive:2,bias:.12,tone:16000,mix:.25,output:0}],['peak',{drive:6,ceiling:-1,release:120}]]),
 master('loud','MASTER RÉEL · FORT · RAP / CLUB −9 LUFS','Dense et en avant : grave et aigu relevés, compression 3:1, saturation, limiteur poussé jusqu’à −9 LUFS.',{lufs:-9,truePeak:-1},[
  ['balance',{cut:30,low:1.5,mid:-.5,high:1.5}],['press',{threshold:-24,ratio:3,attack:20,release:160,makeup:2}],['circuitcolor',{drive:5,bias:.15,tone:15000,mix:.35,output:0}],['peak',{drive:12,ceiling:-1,release:90}]]),
 master('dynamic','MASTER RÉEL · DYNAMIQUE −16 LUFS','Respire : compression 1,5:1 lente, pas de couleur, limiteur qui ne retient que les crêtes.',{lufs:-16,truePeak:-1},[
  ['balance',{cut:25,low:0,mid:0,high:.5}],['press',{threshold:-16,ratio:1.5,attack:40,release:300,makeup:0}],['peak',{drive:3,ceiling:-1,release:160}]]),
 master('warm','MASTER RÉEL · CHAUD · BANDE −12 LUFS','Rond et épais : grave +2 dB, aigu −1,5 dB, bande saturée, compression lente.',{lufs:-12,truePeak:-1},[
  ['balance',{cut:26,low:2,mid:0,high:-1.5}],['harditape',{drive:6,tone:9000,mix:.5,output:-1,bump:1.5}],['press',{threshold:-21,ratio:2.2,attack:35,release:260,makeup:1}],['peak',{drive:8,ceiling:-1,release:140}]]),
 master('bright','MASTER RÉEL · BRILLANT · POP −11 LUFS','Ouvert et moderne : aigu +3 dB, excitation des harmoniques hautes, compression 2,5:1.',{lufs:-11,truePeak:-1},[
  ['balance',{cut:30,low:-.5,mid:.5,high:3}],['exoair',{frequency:5000,drive:6,mix:.2,output:0}],['press',{threshold:-22,ratio:2.5,attack:25,release:180,makeup:1.5}],['peak',{drive:9,ceiling:-1,release:110}]]),
 master('vocal-front','MASTER RÉEL · VOIX DEVANT −13 LUFS','Pour un titre porté par la voix : médiums +2,5 dB, grave tenu, compression qui garde les consonnes.',{lufs:-13,truePeak:-1},[
  ['balance',{cut:30,low:-1,mid:2.5,high:1.5}],['press',{threshold:-20,ratio:2.2,attack:35,release:200,makeup:1}],['peak',{drive:7,ceiling:-1,release:120}]])
]);

const db=x=>10*Math.log10(x+1e-12);
// What a stem sounds like, in numbers: gated loudness, peak, crest factor, four bands relative to the whole,
// stereo width and how much sound remains in the gaps (a measure of reverb and echo).
export function stemStats(channels,sampleRate){
 const L=channels[0],R=channels[1]||channels[0],n=L.length,block=Math.max(1,Math.round(sampleRate*.1)),blocks=[];
 let peak=0;
 for(let start=0;start+block<=n;start+=block){let s=0,side=0;for(let i=start;i<start+block;i++){const m=(L[i]+R[i])/2,d=(L[i]-R[i])/2;s+=m*m;side+=d*d;const a=Math.max(Math.abs(L[i]),Math.abs(R[i]));if(a>peak)peak=a;}blocks.push({s:s/block,side:side/block});}
 if(!blocks.length||!(peak>0))return null;
 const loudest=Math.max(...blocks.map(b=>b.s)),gate=loudest*1e-3,active=blocks.filter(b=>b.s>=gate),quiet=blocks.filter(b=>b.s<gate);
 const mean=list=>list.reduce((a,b)=>a+b.s,0)/Math.max(1,list.length),level=mean(active);
 // Bands are read on an FFT: simple filters leak so much that a +6 dB shelf looked like +0,1 dB.
 const spectrum=averageSpectrum([L,R],sampleRate),total=spectrum?bandLevel(spectrum,60,16000):0,band=(lo,hi)=>spectrum?bandLevel(spectrum,lo,hi):0,whole=total;
 const round=v=>Math.round(v*10)/10,levels=active.map(b=>db(b.s)).sort((x,y)=>x-y),at=q=>levels[Math.min(levels.length-1,Math.floor(q*levels.length))];
 // range: how far apart the quiet and the loud syllables are (10th to 95th percentile); compression narrows it.
 return {loudness:round(db(level)),peak:round(20*Math.log10(peak)),crest:round(20*Math.log10(peak)-db(level)),range:round(at(.95)-at(.1)),
  bands:{low:round(db(band(60,250))-db(whole)),body:round(db(band(250,2000))-db(whole)),presence:round(db(band(2000,6000))-db(whole)),air:round(db(band(6000,16000))-db(whole))},
  tone:toneProfile([L,R],sampleRate),
  width:round(db(active.reduce((a,b)=>a+b.side,0)/Math.max(1,active.length))-db(level)),space:quiet.length?round(db(mean(quiet))-db(level)):null};
}
// Trim that brings the processed voice back to the loudness of the unprocessed one.
export const levelMatchTrim=(dry,wet,{min=-12,max=12}={})=>!dry||!wet?0:Math.round(Math.max(min,Math.min(max,dry.loudness-wet.loudness))*10)/10;
const signed=v=>(v>0?'+':'−')+Math.abs(v).toFixed(1).replace('.',',')+' dB';
// The audible differences between two measurements, in words and numbers. Differences under 1 dB are not listed.
export function describeChange(dry,wet){
 if(!dry||!wet)return [];
 const out=[],d=(a,b)=>Math.round((b-a)*10)/10;
 for(const [key,label] of [['low','grave'],['body','médiums'],['presence','présence'],['air','air']]){const v=d(dry.bands[key],wet.bands[key]);if(Math.abs(v)>=1)out.push(label+' '+signed(v));}
 const range=d(dry.range,wet.range);if(range<=-1)out.push('dynamique resserrée de '+Math.abs(range).toFixed(1).replace('.',',')+' dB');else if(range>=1)out.push('dynamique élargie de '+range.toFixed(1).replace('.',',')+' dB');
 if(wet.width>dry.width+3&&wet.width>-30)out.push('stéréo élargie');
 if(dry.space!==null&&wet.space!==null&&wet.space>dry.space+3)out.push('espace '+signed(d(dry.space,wet.space)));
 return out;
}
// Thresholds that follow the voice: the compressor sits `press` dB under the measured loudness, de-essers 8 dB under.
export function adaptThresholds(preset,dryLoudness){
 const clamp=(v,lo,hi)=>Math.round(Math.max(lo,Math.min(hi,v))*10)/10;
 // Compressors detect peaks; syllables peak about 8 dB above the average level of a voice.
 const peaks=dryLoudness+8;
 return {vectorcomp:{threshold:clamp(peaks-(preset.press??5),-60,0)},...(Number.isFinite(preset.glue)?{circuitbus:{threshold:clamp(peaks-preset.glue,-60,0)}}:{}),sibil:{threshold:clamp(dryLoudness-8,-48,-6)},voxclean:{threshold:clamp(dryLoudness-8,-48,-6)}};
}
// Make-up for the compressor: the loudness it took away, within its output range.
export const makeupFor=(dry,compressed,current=0,{min=-18,max=18}={})=>!dry||!compressed?current:Math.round(Math.max(min,Math.min(max,current+dry.loudness-compressed.loudness))*10)/10;
