import {EXPANSION_PACK} from './wl-expansion.js';
import {HARDI_PACKS,HARDI_EFFECTS,HARDI_EFFECT_PRESETS} from './hardi-suite.js';
import {HARDI_VOCAL_EFFECTS,HARDI_VOCAL_PRESETS,HARDI_VOCAL_PACK} from './hardi-vocal.js';
import {HERITAGE_PACK,GUITAR_PACK,SYNTH_PACKS} from './wl-instrument-packs.js';
import {STUDIO_PACKS,STUDIO_EFFECTS,STUDIO_PRESETS} from './studio-packs.js';
import {EXO_EFFECTS,EXO_EFFECT_PRESETS} from './exo-pack.js';
import {DIVINITY_BUNDLES} from './divinity-bundles.js';
import {ELIANA_EFFECTS,ELIANA_PRESETS,ELIANA_PACK} from './eliana-pack.js';
import {voxMixTail} from './vox-mix-model.js';
import {FORGE_EFFECTS,FORGE_PRESETS,FORGE_PACK} from './forge-pack.js';
// CHAYAH originals. Functional references are described in docs; no vendor DSP/assets.
export const EFFECT_PACKS={
  heritage:HERITAGE_PACK,
  wlguitars:GUITAR_PACK,
  ...SYNTH_PACKS,
  wlexpansion:EXPANSION_PACK,
  ...HARDI_PACKS,
  'hardi-vocal':HARDI_VOCAL_PACK,
  ...STUDIO_PACKS,
  ...DIVINITY_BUNDLES,
  eliana:ELIANA_PACK,
  forge:FORGE_PACK,
  exo:{name:'EXO',label:'EXO / MIX & INSTRUMENT',color:'#8acdc8',description:'Quatre traitements pour les voix et le mix, avec un synthé à deux couches et sa banque de 32 sons originaux.',modules:['exostrip','exofocus','exoair','exospace'],instruments:['exo','sampler']},
  vocal:{name:'Vocal Essentials',label:'VOCAL / CONTROL',color:'#88b8bf',description:'Sibilantes et passages calmes : deux outils pour préparer une voix avant le mix.',modules:['hush','sibil']},
  motion:{name:'Motion & Color',label:'CREATIVE / EFFECTS',color:'#cd9a7d',description:'Du grain, de la largeur et du mouvement pour les voix, instruments et batteries.',modules:['ember','orbit','sway','relay','tilteq','notch','slap','phase','ring']}
};
export const PACK_EFFECTS={
  phase:{name:'PHASE',subtitle:'FOUR STAGE PHASER',pack:'motion',color:'#b7a6df',defaultEnabled:false,description:'Quatre filtres all-pass balayés par un LFO créent des creux mobiles au mélange avec le signal sec. Vitesse libre en Hz, sans synchronisation au transport.',controls:[{key:'rate',name:'Rate',min:.05,max:5,step:.05,default:.3,unit:'Hz'},{key:'frequency',name:'Center',min:100,max:2000,step:10,default:600,unit:'Hz'},{key:'depth',name:'Depth',min:0,max:1,step:.01,default:.6,unit:'%'},{key:'mix',name:'Mix',min:0,max:1,step:.01,default:.5,unit:'%'},{key:'resonance',name:'Resonance',min:0.2,max:4,step:0.05,default:0.7,unit:'Q'},{key:'output',name:'Output',min:-12,max:6,step:0.25,default:0,unit:'dB'}]},
  ring:{name:'RING',subtitle:'RING MODULATOR',pack:'motion',color:'#dfb278',defaultEnabled:false,description:'Multiplie le signal par une sinusoïde pour des timbres métalliques et des bandes latérales. Carrier règle la fréquence porteuse ; Mix conserve le son original.',controls:[{key:'frequency',name:'Carrier',min:20,max:1200,step:1,default:80,unit:'Hz'},{key:'mix',name:'Mix',min:0,max:1,step:.01,default:.25,unit:'%'},{key:'output',name:'FX Output',min:-18,max:6,step:.5,default:0,unit:'dB'},{key:'tone',name:'Tone',min:1000,max:20000,step:50,default:20000,unit:'Hz'},{key:'shape',name:'Shape',min:0,max:2,step:1,default:0,unit:'shape'}]},

  hush:{name:'HUSH',subtitle:'SOFT GATE',pack:'vocal',color:'#88b8bf',defaultEnabled:false,description:'Atténue les passages sous le seuil avec une transition douce. Response règle la vitesse de l’enveloppe ; Range fixe l’atténuation maximale.',controls:[
    {key:'threshold',name:'Threshold',min:-70,max:-15,step:1,default:-45,unit:'dB'},
    {key:'range',name:'Range',min:0,max:60,step:1,default:30,unit:'dB'},
    {key:'response',name:'Response',min:5,max:100,step:1,default:18,unit:'ms'},{key:'keyFilter',name:'Key filter',min:20,max:2000,step:5,default:20,unit:'Hz'}]},
  sibil:{name:'SIBIL',subtitle:'DYNAMIC DE-ESSER',pack:'vocal',color:'#88b8bf',defaultEnabled:false,description:'Atténuation dynamique d’une bande aiguë : Frequency cible les sifflantes, Threshold déclenche le traitement, Range limite la réduction.',controls:[
    {key:'frequency',name:'Frequency',min:3000,max:10000,step:100,default:6500,unit:'Hz'},
    {key:'threshold',name:'Threshold',min:-48,max:-6,step:1,default:-32,unit:'dB'},
    {key:'range',name:'Range',min:0,max:18,step:.5,default:8,unit:'dB'},
    {key:'mix',name:'Mix',min:0,max:1,step:.01,default:1,unit:'%'}]},
  ember:{name:'EMBER',subtitle:'CHARACTER SATURATOR',pack:'motion',color:'#cd9a7d',defaultEnabled:false,description:'Saturation asymétrique originale. Character fait varier la forme, Tone adoucit l’aigu, Mix et Output dosent le grain et le niveau.',controls:[
    {key:'drive',name:'Drive',min:0,max:24,step:.5,default:6,unit:'dB'},
    {key:'character',name:'Character',min:0,max:1,step:.01,default:.2,unit:'%'},
    {key:'tone',name:'Tone',min:800,max:18000,step:100,default:10000,unit:'Hz'},
    {key:'mix',name:'Mix',min:0,max:1,step:.01,default:.5,unit:'%'},
    {key:'output',name:'Output',min:-18,max:6,step:.5,default:-2,unit:'dB'}]},
  orbit:{name:'ORBIT',subtitle:'STEREO CHORUS',pack:'motion',color:'#b9a4d1',defaultEnabled:false,description:'Deux retards courts modulés en sens opposés créent un chorus stéréo. Width déploie les côtés ; Rate reste exprimé en Hz.',controls:[
    {key:'rate',name:'Rate',min:.05,max:4,step:.05,default:.35,unit:'Hz'},
    {key:'depth',name:'Depth',min:0,max:1,step:.01,default:.35,unit:'%'},
    {key:'width',name:'Width',min:0,max:1,step:.01,default:1,unit:'%'},
    {key:'mix',name:'Mix',min:0,max:1,step:.01,default:.3,unit:'%'},{key:'feedback',name:'Feedback',min:0,max:0.6,step:0.01,default:0,unit:'%'},{key:'delay',name:'Delay',min:5,max:30,step:0.5,default:16,unit:'ms'}]},
  sway:{name:'SWAY',subtitle:'TREMOLO / AUTOPAN',pack:'motion',color:'#a3b98c',defaultEnabled:false,description:'Mouvement de volume et de panoramique commandé par un LFO. Depth règle le tremolo et Pan depth son déplacement stéréo.',controls:[
    {key:'rate',name:'Rate',min:.1,max:12,step:.1,default:2,unit:'Hz'},
    {key:'depth',name:'Depth',min:0,max:1,step:.01,default:.5,unit:'%'},
    {key:'pan',name:'Pan depth',min:0,max:1,step:.01,default:.6,unit:'%'},
    {key:'mix',name:'Mix',min:0,max:1,step:.01,default:1,unit:'%'},{key:'shape',name:'Shape',min:0,max:2,step:1,default:0,unit:'shape'},{key:'output',name:'Output',min:-12,max:6,step:0.25,default:0,unit:'dB'}]},
  tilteq:{name:'TILT EQ',subtitle:'SPECTRAL BALANCE',pack:'motion',color:'#c6bc9a',defaultEnabled:false,description:'Balance les graves et aigus en sens opposés autour d’une fréquence pivot. Le gain global reste contrôlable.',controls:[
    {key:'tilt',name:'Tilt',min:-12,max:12,step:.5,default:0,unit:'dB'},
    {key:'pivot',name:'Pivot',min:250,max:3000,step:25,default:1000,unit:'Hz'},
    {key:'mix',name:'Mix',min:0,max:1,step:.01,default:1,unit:'%'},{key:'output',name:'Output',min:-12,max:12,step:.5,default:0,unit:'dB'}]},
  notch:{name:'NOTCH',subtitle:'RESONANCE REMOVER',pack:'motion',color:'#99b0c5',defaultEnabled:false,description:'Coupe une résonance précise avec un filtre notch à fréquence et largeur réglables.',controls:[
    {key:'frequency',name:'Frequency',min:40,max:12000,step:10,default:1200,unit:'Hz'},
    {key:'q',name:'Width (Q)',min:.25,max:24,step:.25,default:6,unit:'Q'},
    {key:'mix',name:'Mix',min:0,max:1,step:.01,default:1,unit:'%'},{key:'sweep',name:'Sweep rate',min:0.05,max:8,step:0.05,default:1,unit:'Hz'},{key:'sweepDepth',name:'Sweep depth',min:0,max:1,step:0.01,default:0,unit:'%'}]},
  slap:{name:'SLAP',subtitle:'SHORT DELAY',pack:'motion',color:'#a7c8b4',defaultEnabled:false,description:'Écho court pour doubler les voix, guitares et percussions sans samples externes.',controls:[
    {key:'time',name:'Time',min:30,max:240,step:1,default:95,unit:'ms'},
    {key:'feedback',name:'Feedback',min:0,max:.6,step:.01,default:.12,unit:'%'},
    {key:'tone',name:'Tone',min:800,max:14000,step:100,default:6500,unit:'Hz'},
    {key:'mix',name:'Mix',min:0,max:.65,step:.01,default:.18,unit:'%'},{key:'lowcut',name:'Low cut',min:20,max:1000,step:5,default:20,unit:'Hz'}]},
  relay:{name:'RELAY',subtitle:'DUAL TEMPO ECHO',pack:'motion',color:'#d2b47f',defaultEnabled:false,description:'Deux retards croisés gauche/droite, avec répétitions filtrées. Time est un multiple de la noire ; le côté droit dure 1,5 fois le gauche.',controls:[
    {key:'beats',name:'Time',min:.125,max:2,step:.125,default:.5,unit:'beat'},
    {key:'feedback',name:'Feedback',min:0,max:.7,step:.01,default:.35,unit:'%'},
    {key:'tone',name:'Tone',min:800,max:16000,step:100,default:6000,unit:'Hz'},
    {key:'mix',name:'Mix',min:0,max:1,step:.01,default:.25,unit:'%'}]}
};
Object.assign(PACK_EFFECTS,EXO_EFFECTS,STUDIO_EFFECTS,HARDI_EFFECTS,HARDI_VOCAL_EFFECTS,ELIANA_EFFECTS,FORGE_EFFECTS);
export const PACK_PRESETS={
  phase:[['Slow Keys',{rate:.15,frequency:500,depth:.5,mix:.5}],['Wide Sweep',{rate:.4,frequency:800,depth:1,mix:.5}],['Gentle Guitar',{rate:.2,frequency:400,depth:.35,mix:.35}],['Fast Motion',{rate:2,frequency:1000,depth:.7,mix:.5}],['Fixed Color',{rate:.05,frequency:1200,depth:0,mix:.5}],['Velvet R&B Keys',{rate:.1,frequency:300,depth:.25,mix:.3}],['Afro Guitar Dance',{rate:1.35,frequency:720,depth:.55,mix:.4}],['Slow Cinematic Pad',{rate:.05,frequency:1100,depth:.9,mix:.5}],['Drum Swirl',{rate:3.5,frequency:1600,depth:.8,mix:.45}],['Soft Vocal Halo',{rate:.25,frequency:1400,depth:.2,mix:.15}]],
  ring:[['Robot Voice',{frequency:70,mix:.45,output:0}],['Metal Bells',{frequency:440,mix:.65,output:-3}],['Bass Texture',{frequency:30,mix:.2,output:0}],['Alien Percussion',{frequency:310,mix:.7,output:-2}],['Radio Edge',{frequency:900,mix:.3,output:-3}],['Subtle Vocal Grain',{frequency:45,mix:.1,output:-2}],['Trap 808 Chrome',{frequency:55,mix:.18,output:-3}],['Broken Music Box',{frequency:660,mix:.55,output:-4}],['Industrial Snare',{frequency:180,mix:.85,output:-5}],['Sci-Fi Transmission',{frequency:1150,mix:1,output:-6}]],
  ...STUDIO_PRESETS,
  hush:[['Room Soft',{threshold:-50,range:18,response:25}],['Rap Gaps',{threshold:-42,range:36,response:12}],['Breath Keep',{threshold:-58,range:12,response:35}],['Tight Drums',{threshold:-35,range:48,response:6}],['Gentle Space',{threshold:-46,range:24,response:60}]],
  sibil:[['Soft Ess',{frequency:6500,threshold:-24,range:6}],['Rap Bright',{frequency:7000,threshold:-28,range:9}],['Low Sibilance',{frequency:4500,threshold:-26,range:7}],['Air Guard',{frequency:8500,threshold:-22,range:5}],['Strong Ess',{frequency:6000,threshold:-32,range:12}]],
  ember:[['Warm Console',{drive:4,character:.15,tone:14000,mix:.35,output:-2}],['Sand Drive',{drive:15,character:.5,tone:8500,mix:.65,output:-5}],['Dark Tape',{drive:8,character:.3,tone:4200,mix:.55,output:-3}],['Drum Heat',{drive:20,character:.65,tone:12000,mix:.45,output:-5}],['Fragile Tube',{drive:6,character:.8,tone:10000,mix:.4,output:-3}]],
  orbit:[['Vocal Width',{rate:.25,depth:.25,width:1,mix:.25}],['Slow Cloud',{rate:.1,depth:.65,width:1,mix:.4}],['Glass Chorus',{rate:1.2,depth:.35,width:.8,mix:.35}],['Tape Swim',{rate:.7,depth:.85,width:.6,mix:.55}],['Narrow Double',{rate:.35,depth:.15,width:.35,mix:.2}]],
  sway:[['Slow Pan',{rate:.4,depth:0,pan:.8,mix:1}],['Pulse Two',{rate:2,depth:.65,pan:0,mix:1}],['Orbit Rhythm',{rate:1.2,depth:.35,pan:.7,mix:.8}],['Chop Eight',{rate:8,depth:1,pan:.2,mix:1}],['Gentle Motion',{rate:.6,depth:.2,pan:.35,mix:.6}]],
  tilteq:[['Vocal Air',{tilt:3,pivot:1300,mix:1}],['Warm Mix',{tilt:-2.5,pivot:900,mix:1}],['Dark Pad',{tilt:-5,pivot:700,mix:.8}],['Bright Guitar',{tilt:4,pivot:1200,mix:.9}],['Mix Clarity',{tilt:1.5,pivot:1700,mix:.65}]],
  notch:[['Hum Guard',{frequency:50,q:15,mix:1}],['Boxy Voice',{frequency:450,q:5,mix:.9}],['Nasal Cut',{frequency:1100,q:8,mix:1}],['Ring Control',{frequency:3200,q:12,mix:1}],['Harsh Sibilance',{frequency:7200,q:10,mix:.7}]],
  slap:[['Rap Double',{time:85,feedback:.1,tone:7000,mix:.19}],['Rock Vocal',{time:120,feedback:.16,tone:4900,mix:.23}],['Wide Guitar',{time:160,feedback:.23,tone:8500,mix:.28}],['Subtle Room',{time:52,feedback:.05,tone:6000,mix:.1}],['Old School Throw',{time:185,feedback:.32,tone:3800,mix:.32}]],
  relay:[['Vocal Throw',{beats:.75,feedback:.35,tone:6000,mix:.22}],['Dub Room',{beats:1,feedback:.62,tone:2800,mix:.4}],['Wide Slap',{beats:.125,feedback:.08,tone:11000,mix:.25}],['Floating Dots',{beats:.5,feedback:.5,tone:8500,mix:.3}],['Dark Trails',{beats:1.5,feedback:.55,tone:1800,mix:.35}]]
};

Object.assign(PACK_PRESETS,EXO_EFFECT_PRESETS,ELIANA_PRESETS,FORGE_PRESETS,Object.fromEntries(Object.entries({...HARDI_EFFECT_PRESETS,...HARDI_VOCAL_PRESETS}).map(([id,p])=>[id,p.map(row=>Array.isArray(row)?row:[row.name,row.values])])));
export const packPresetBank=()=>Object.fromEntries(Object.entries(PACK_PRESETS).map(([id,list])=>[id,list.map(([name,values])=>({name,values:{...values}}))]));
export const gain=db=>10**(db/20);
export function gateControl(x,range){const floor=gain(-range),v=Math.max(0,Math.min(1,(Math.abs(x)-.2)/.3));return floor+(1-floor)*v*v*(3-2*v);}
export function deessControl(x,range,mix=1){const relative=Math.abs(x)*32,attenuation=relative<=1?1:Math.max(gain(-range),relative**(-5/6));return (attenuation-1)*mix;}
export function relayTimes(bpm,beats){return [60/bpm*beats,60/bpm*beats*1.5];}
// impulseSeconds(e) gives how long an imported impulse response rings (AE.13), or 0 when there is none.
export function packTail(project,impulseSeconds=()=>0){let tail=4.5;for(const track of [...project.tracks,{effects:project.mastering||{}}])for(const [id,e] of Object.entries(track.effects||{})){if(!e.enabled||e.mix<=0)continue;const type=id.split('__')[0];if(type==='voxmix'){tail=Math.max(tail,Math.min(20,voxMixTail(e,project.bpm)));continue;}if(type==='relay'||type==='alterecho'){const times=type==='relay'?relayTimes(project.bpm,e.beats):[60/project.bpm*e.beats],repeats=e.feedback>0?Math.ceil(Math.log(.001)/Math.log(e.feedback)):1;tail=Math.max(tail,Math.min(20,Math.max(...times)*repeats));}if(type==='slap'){const repeats=e.feedback>0?Math.ceil(Math.log(.001)/Math.log(e.feedback)):1;tail=Math.max(tail,Math.min(15,e.time/1000*repeats+.1));}if(type==='exospace'){tail=Math.max(tail,e.decay+e.predelay/1000+.1);if(Math.round(e.type??0)===5&&typeof e.irAssetId==='string')tail=Math.max(tail,Math.min(12,(Number(impulseSeconds(e))||0)+e.predelay/1000+.1));}}return tail;}
