// Producer banks: vocal chains. Three chains per bank — lead, backing vocals, ad-libs — made of WarLike
// vocal processors, with VOX TUNE set to the key the bank's phrases and demo production are written in.
// Original settings; no vocal preset or chain of a named producer is reproduced.
import {PRODUCER_BANKS} from './producer-banks.js';
import {producerGroove} from './producer-grooves.js';

// speed/humanize: VOX TUNE retune time (ms) and humanize. air/presence: VOX AIR EQ (dB). drive/circuit: VOX WARM.
// echo: [beats, feedback, mix]. space: [EXO SPACE type (1 hall, 2 chamber, 3 plate), decay s, mix]. double: [detune ct, mix].
// adlib: the ad-lib colour — phone (band-limited), low (octave down), wide, formantUp, formantDown, lofi.
const profiles={
 NOIR:{speed:12,humanize:10,air:2.5,presence:1.5,drive:3,circuit:1,echo:[.75,.32,.16],space:[1,3.2,.2],double:[9,.28],adlib:'low'},
 GANG:{speed:8,humanize:0,air:2,presence:2.5,drive:6,circuit:3,echo:[.5,.25,.12],space:[2,1.8,.12],double:[8,.24],adlib:'phone'},
 SIDE:{speed:15,humanize:10,air:1.5,presence:2,drive:5,circuit:1,echo:[.5,.3,.14],space:[1,2.6,.16],double:[7,.24],adlib:'low'},
 PARIS:{speed:0,humanize:0,air:3.5,presence:1.5,drive:2,circuit:2,echo:[.75,.36,.2],space:[3,2.6,.24],double:[11,.34],adlib:'wide'},
 RIOT:{speed:10,humanize:5,air:2,presence:3,drive:6,circuit:3,echo:[.25,.2,.1],space:[2,1.6,.12],double:[8,.22],adlib:'phone'},
 CHURCH:{speed:20,humanize:20,air:2.5,presence:2,drive:3,circuit:1,echo:[.5,.22,.12],space:[1,2.2,.18],double:[10,.3],adlib:'wide'},
 BUBBLE:{speed:0,humanize:0,air:3,presence:1,drive:2,circuit:2,echo:[.375,.4,.22],space:[3,2.2,.22],double:[14,.36],adlib:'formantUp'},
 WAVE:{speed:5,humanize:5,air:3.5,presence:1,drive:2,circuit:2,echo:[.75,.4,.22],space:[1,3.2,.26],double:[12,.36],adlib:'wide'},
 ICE:{speed:6,humanize:0,air:4,presence:2,drive:2.5,circuit:0,echo:[.375,.3,.16],space:[3,2.8,.22],double:[9,.3],adlib:'formantUp'},
 MEMPHIS:{speed:25,humanize:15,air:1.5,presence:3,drive:7,circuit:3,echo:[.25,.12,.08],space:[2,1.2,.08],double:[6,.2],adlib:'phone'},
 STADIUM:{speed:4,humanize:0,air:3,presence:2,drive:3,circuit:0,echo:[.5,.34,.18],space:[1,3.6,.26],double:[12,.34],adlib:'wide'},
 SPACE:{speed:3,humanize:0,air:2.5,presence:1,drive:4,circuit:1,echo:[.375,.46,.24],space:[1,4.2,.28],double:[16,.38],adlib:'formantDown'},
 SILK:{speed:30,humanize:30,air:3,presence:1,drive:2.5,circuit:2,echo:[.75,.26,.14],space:[3,2.8,.24],double:[10,.32],adlib:'wide'},
 EMO:{speed:2,humanize:0,air:3,presence:2,drive:3.5,circuit:1,echo:[.5,.36,.2],space:[1,3,.26],double:[13,.36],adlib:'lofi'},
 NOLA:{speed:60,humanize:40,air:1.5,presence:2.5,drive:5,circuit:3,echo:[.25,.15,.08],space:[2,1.3,.1],double:[7,.22],adlib:'phone'},
 WEST:{speed:35,humanize:20,air:2.5,presence:2.5,drive:3,circuit:0,echo:[.25,.18,.1],space:[2,1.4,.1],double:[8,.24],adlib:'wide'},
 SLIDE:{speed:14,humanize:5,air:1.5,presence:2,drive:5.5,circuit:1,echo:[.5,.28,.13],space:[1,2.4,.15],double:[7,.22],adlib:'low'},
 COAST:{speed:80,humanize:50,air:2,presence:2.5,drive:4,circuit:2,echo:[.25,.14,.07],space:[3,1.8,.12],double:[6,.2],adlib:'phone'},
 STUTTER:{speed:45,humanize:30,air:2.5,presence:3,drive:4.5,circuit:3,echo:[.125,.3,.12],space:[2,1.5,.1],double:[9,.26],adlib:'formantDown'},
 SPARSE:{speed:70,humanize:45,air:2,presence:2,drive:4,circuit:0,echo:[.25,.1,.05],space:[2,1,.07],double:[5,.18],adlib:'formantUp'}
};
const ADLIB_FX={
 phone:['sculpt',{highpass:420,cutoff:3400,resonance:1.2}],
 low:['voxshift',{semitones:-12,mix:.45,tone:9000}],
 wide:['alterdouble',{delay:18,depth:1.4,rate:.25,width:1,mix:.35}],
 formantUp:['voxformant',{shift:3,brightness:2,mix:.7}],
 formantDown:['voxformant',{shift:-3,brightness:-1,mix:.7}],
 lofi:['forgelofi',{noise:.03,wobble:.25,distort:.15,bits:12,tone:6000,mix:.6}]
};
const ADLIB_LABELS={phone:'bande téléphone',low:'octave grave',wide:'doublage large',formantUp:'formant aigu',formantDown:'formant grave',lofi:'grain lo-fi'};
export const PRODUCER_VOCAL_ROLES=Object.freeze({
 lead:Object.freeze({label:'Voix lead',name:'LEAD VOX',track:'LEAD VOX',summary:'Nettoyage, VOX TUNE, dé-esseur, niveau, chaleur, air, écho et espace.'}),
 backs:Object.freeze({label:'Backs',name:'BACKING VOX',track:'BACKS',summary:'Accord plus serré, compression, doublage large et réverbération plus longue, en retrait du lead.'}),
 adlibs:Object.freeze({label:'Adlibs',name:'ADLIBS',track:'ADLIBS',summary:'Accord immédiat, compression ferme, couleur d’effet, écho plus présent.'})
});
const round=(value,step)=>Math.round(value/step)*step;
const fix=(value,step)=>+round(value,step).toFixed(3);
// VOX TUNE scales: 0 minor, 1 major, 2 chromatic. Modal and harmonic-minor banks use chromatic so no scale note is pulled away.
const tuneScale=scale=>scale==='minor'?0:scale==='major'?1:2;

function build(code,role){
 const p=profiles[code],g=producerGroove(code),key=g.root%12,scale=tuneScale(g.scale),[beats,feedback,echoMix]=p.echo,[type,decay,spaceMix]=p.space,[detune,doubleMix]=p.double;
 if(role==='lead')return [
  ['voxclean',{highpass:90,range:4.5}],
  ['voxtune',{key,scale,speed:p.speed,amount:p.speed<=6?1:.9,humanize:p.humanize}],
  ['sibil',{frequency:7000,range:5}],
  ['voxlevel',{peakThreshold:-13,levelThreshold:-24,ratio:p.drive>=5?3:2.4}],
  ['voxwarm',{drive:p.drive,circuit:p.circuit,mix:.3}],
  ['voxaireq',{presence:p.presence,air:p.air}],
  ['alterecho',{beats,feedback,tone:5200,duck:.7,mix:echoMix}],
  ['exospace',{type,predelay:30,decay,damping:6500,mix:spaceMix}]];
 if(role==='backs')return [
  ['voxclean',{highpass:120,range:5.5}],
  ['voxtune',{key,scale,speed:Math.round(p.speed/2),amount:1,humanize:p.humanize}],
  ['vectorcomp',{threshold:-22,ratio:2.8,attack:12,release:140,mix:.9,output:6}],
  ['voxdoubler',{voices:doubleMix>.33?4:2,detune,delay:24,width:.85,mix:doubleMix,lowcut:150}],
  ['voxaireq',{presence:-1,air:Math.max(1,p.air-1)}],
  ['exospace',{type,predelay:20,decay:fix(decay+.4,.1),damping:6000,mix:fix(spaceMix+.06,.01),output:fix(Math.min(6,spaceMix*14),.5)}]];
 return [
  ['voxclean',{highpass:140,range:6}],
  ['voxtune',{key,scale,speed:0,amount:1}],
  ['vectorcomp',{threshold:-24,ratio:3.5,attack:8,release:110,output:6}],
  ADLIB_FX[p.adlib],
  ['alterecho',{beats,feedback:fix(feedback+.1,.01),tone:4200,duck:.5,mix:fix(echoMix+.08,.01)}],
  ['exospace',{type,predelay:15,decay,damping:5500,mix:fix(spaceMix*.8,.01),output:fix(Math.min(6,spaceMix*22),.5)}]];
}
const stagesOf=list=>Object.freeze(list.map(([id,values])=>Object.freeze({id,values:Object.freeze({...values})})));
const CHAINS=Object.freeze(Object.fromEntries(PRODUCER_BANKS.map(bank=>{
 if(!profiles[bank.code])throw Error('Producer bank without a vocal profile');
 return [bank.code,Object.freeze(Object.fromEntries(Object.keys(PRODUCER_VOCAL_ROLES).map(role=>[role,stagesOf(build(bank.code,role))])))];
})));
/** Insert chain of one vocal role of a bank (frozen), or null for an unknown bank or role. */
export const producerVocalChain=(code,role)=>Object.hasOwn(CHAINS,code)&&Object.hasOwn(PRODUCER_VOCAL_ROLES,role)?CHAINS[code][role]:null;
export const producerVocalId=(code,role)=>'producer-'+code.toLowerCase()+'-vox-'+role;
/** What the bank's vocal sound is: tuning target and character, for display. */
export function producerVocalInfo(code){
 const p=Object.hasOwn(profiles,code)?profiles[code]:null,g=producerGroove(code);if(!p||!g)return null;
 const scale=tuneScale(g.scale);
 return {key:g.key,tune:scale===2?'chromatique':g.key,speed:p.speed,adlib:ADLIB_LABELS[p.adlib],
  character:p.speed<=6?'accord immédiat, effet assumé':p.speed<=30?'accord rapide':'accord discret'};
}
// Templates in the shape mix-master-templates.js validates and applies; the racks read « lead », « backing » and « adlib » from the names.
export const PRODUCER_VOCAL_TEMPLATES=Object.freeze(PRODUCER_BANKS.flatMap(bank=>Object.entries(PRODUCER_VOCAL_ROLES).map(([role,info])=>{
 const v=producerVocalInfo(bank.code);
 return Object.freeze({id:producerVocalId(bank.code,role),name:bank.code+' / '+info.name,genre:'Producteurs',category:'Voix',
  description:bank.name+' — dans l’esprit de '+bank.model+'. '+info.summary+' VOX TUNE : '+v.tune+', '+v.character+'.',bank:bank.code,role:'vox-'+role,stages:CHAINS[bank.code][role]});
})));
