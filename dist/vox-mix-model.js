// VOX MIX — a complete vocal channel in one insert. It adds no new DSP: each control drives one or several WarLike
// processors already measured on their own (VOX CLEAN, VOX LEVEL, CIRCUIT EQ, VOX WARM, VOX DOUBLER, ALTER ECHO,
// EXO SPACE), wired in the order of a mix. Pure data and mapping; studio-pack-audio.js builds the graph.
const c=(key,name,min,max,step,value,unit='dB')=>({key,name,min,max,step,default:value,unit});
export const VOX_MIX_CONTROLS=[
 c('input','Entrée',-18,24,.5,0),c('highpass','Coupe-bas',40,300,5,90,'Hz'),c('deess','Sifflantes',0,12,.5,5),
 c('comp','Compression',0,1,.01,.5,'%'),c('character','Caractère',0,1,1,0,'levelchar'),
 c('body','Corps',-6,6,.5,0),c('mud','Boue',0,9,.5,2),c('presence','Présence',-6,9,.5,2),c('air','Air',-6,9,.5,2.5),c('warm','Chaleur',0,1,.01,.25,'%'),
 c('double','Doublage',0,1,.01,0,'%'),c('echo','Écho',0,1,.01,.15,'%'),c('beats','Temps écho',.125,2,.125,.5,'beat'),c('space','Espace',0,1,.01,.25,'%'),c('decay','Durée',.5,5,.1,1.6,'s'),
 c('output','Sortie',-18,18,.1,3.1)]; // +3.1: the default setting keeps the level of the recorded voices too
// The thresholds are written for a voice arriving at this level (LUFS); « Mesurer la piste et régler » brings it there.
export const VOX_MIX_LEVEL=-18;
export const VOX_MIX_PARTS=Object.freeze(['voxclean','voxlevel','circuiteq','voxwarm','voxdoubler','alterecho','exospace']);
export const VOX_MIX_BANKS=Object.freeze([['NIVEAU',['input','highpass','deess']],['DYNAMIQUE',['comp','character']],['TIMBRE',['body','mud','presence','air','warm']],['ESPACE',['double','echo','beats','space','decay']],['SORTIE',['output']]]);
// One function per derived value, so that automation and the static settings share the same law.
export const VOX_MIX_LAWS=Object.freeze({
 peakThreshold:x=>-2-12*x,levelThreshold:x=>-4-20*x,ratio:x=>1+3*x,release:x=>260-140*x,
 drive:x=>2+9*x,warmMix:x=>.6*x,doubleMix:x=>.45*x,echoMix:x=>.45*x,spaceMix:x=>.4*x
});
export function voxMixParts(s){
 const L=VOX_MIX_LAWS;
 return {
  voxclean:{highpass:s.highpass,frequency:6800,threshold:-32,range:s.deess,air:0,output:0,gate:-90,gateRange:12,listen:0},
  voxlevel:{peakThreshold:L.peakThreshold(s.comp),levelThreshold:L.levelThreshold(s.comp),ratio:L.ratio(s.comp),release:L.release(s.comp),mix:1,output:0,peakAttack:2,character:Math.round(s.character??0)},
  circuiteq:{lowFreq:150,low:s.body,bodyFreq:350,body:-s.mud,presenceFreq:3600,presence:s.presence,airFreq:10500,air:s.air,output:0,circuit:0},
  voxwarm:{drive:L.drive(s.warm),bias:.15,tone:15000,mix:L.warmMix(s.warm),output:0},
  voxdoubler:{voices:4,detune:9,delay:24,width:.9,lowcut:180,tone:12000,mix:L.doubleMix(s.double)},
  alterecho:{beats:s.beats,feedback:.3,tone:4500,duck:.75,mix:L.echoMix(s.echo)},
  exospace:{predelay:30,decay:s.decay,damping:7500,width:1,mix:L.spaceMix(s.space),output:0,type:0}
 };
}
// Seconds the echo and the reverb ring after the voice (offline tail).
export const voxMixTail=(s,bpm)=>Math.max(s.space>0?s.decay+.15:0,s.echo>0?60/bpm*s.beats*6:0);
const preset=(name,values)=>[name,values];
// `output` gives back the level: measured with the engine on the nine recorded voices of the demos, brought to
// VOX_MIX_LEVEL first (tests/vox-mix-browser.mjs measures it again).
export const VOX_MIX_PRESETS=[
 preset('Lead rap / trap',{highpass:100,deess:6,comp:.75,character:1,body:-1,mud:3,presence:4,air:2.5,warm:.45,double:.08,echo:.16,beats:.5,space:.12,decay:1.1,output:3.8}),
 preset('Lead drill',{highpass:115,deess:7,comp:.9,character:1,body:-2,mud:4,presence:5,air:1.5,warm:.55,double:0,echo:.1,beats:.25,space:.07,decay:.8,output:4.1}),
 preset('Lead afro',{highpass:95,deess:5,comp:.55,character:0,body:-.5,mud:2.5,presence:2.5,air:4.5,warm:.2,double:.12,echo:.26,beats:.75,space:.26,decay:1.8,output:4}),
 preset('Lead amapiano',{highpass:100,deess:5,comp:.5,character:0,body:0,mud:3,presence:2,air:4,warm:.25,double:.15,echo:.34,beats:.75,space:.36,decay:2.4,output:4.5}),
 preset('Lead R&B',{highpass:80,deess:5,comp:.45,character:1,body:1,mud:2,presence:1.5,air:4,warm:.4,double:.18,echo:.18,beats:1,space:.4,decay:2.6,output:4.0}),
 preset('Lead pop',{highpass:95,deess:6,comp:.65,character:0,body:-.5,mud:2.5,presence:3.5,air:4,warm:.2,double:.12,echo:.18,beats:.5,space:.28,decay:1.6,output:4.3}),
 preset('Lead rumba',{highpass:85,deess:4,comp:.4,character:1,body:1,mud:1.5,presence:1.5,air:2.5,warm:.4,double:.06,echo:.2,beats:.5,space:.34,decay:2,output:3}),
 preset('Lead gospel',{highpass:80,deess:4,comp:.5,character:1,body:.5,mud:2,presence:2.5,air:3,warm:.3,double:.05,echo:.1,beats:.5,space:.45,decay:3,output:3.8}),
 preset('Lead rock',{highpass:105,deess:5,comp:.8,character:1,body:0,mud:2.5,presence:4,air:2,warm:.65,double:.08,echo:.12,beats:.25,space:.18,decay:1.3,output:4.0}),
 preset('Voix intime',{highpass:70,deess:8,comp:.85,character:1,body:1.5,mud:1.5,presence:1,air:5,warm:.3,double:0,echo:0,beats:.5,space:.08,decay:.9,output:2.9}),
 preset('Doubles serrés',{highpass:140,deess:8,comp:.85,character:0,body:-3,mud:4,presence:1,air:2,warm:.2,double:.35,echo:0,beats:.5,space:.12,decay:1,output:6.3}),
 preset('Chœurs larges',{highpass:150,deess:7,comp:.7,character:0,body:-2,mud:3,presence:-.5,air:4,warm:.15,double:.8,echo:.1,beats:.5,space:.5,decay:2.8,output:9.5}),
 preset('Ad-libs loin',{highpass:220,deess:6,comp:.8,character:0,body:-5,mud:4,presence:3,air:-1,warm:.35,double:.4,echo:.6,beats:.75,space:.6,decay:3.2,output:8.6}),
 preset('Voix parlée',{highpass:85,deess:6,comp:.7,character:1,body:1,mud:3,presence:3,air:1.5,warm:.15,double:0,echo:0,beats:.5,space:0,decay:.5,output:2.7})
];
// « Réglage studio » styles → preset index.
export const VOX_MIX_STYLES=Object.freeze({'pop-lead':5,'afro-lead':2,'rnb-lead':4,'rap-lead':0,'drill-lead':1,'rock-lead':8,'gospel-lead':7,backs:11,adlibs:12,speech:13});
// The preset a state comes from, whatever its input and output gains (those follow the take).
export const voxMixPresetIndex=s=>VOX_MIX_PRESETS.findIndex(([,values])=>Object.entries(values).every(([k,v])=>k==='output'||Math.abs((s?.[k]??NaN)-v)<1e-6));
