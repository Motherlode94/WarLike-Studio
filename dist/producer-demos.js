// Producer banks as complete demo productions: one instrumental per bank, from intro to outro, built only
// from the bank's own sounds, phrases, drum pattern, mix chains and master chain. Nothing is sampled and
// no existing song is reproduced; the producer named by a bank describes a direction, not a source.
import {createContentTrack} from './content.js';
import {DRUM_VOICES} from './plugins.js';
import {DSP_REVISION} from './filter-q.js';
import {INSTRU_PRESETS,applyInstruPreset} from './instru-presets.js';
import {PRODUCER_BANKS,findProducerBank,producerMixId,producerMasterId} from './producer-banks.js';
import {producerGroove,producerPhrase,producerDrumClip} from './producer-grooves.js';
import {PRODUCER_VOCAL_ROLES,producerVocalId} from './producer-vocals.js';
import {MIX_TEMPLATES,MASTER_TEMPLATES,applyMixTemplate,applyMasterTemplate} from './mix-master-templates.js';

const uid=()=>Math.random().toString(36).slice(2,12);
// Song forms, in bars: [name, kind, length]. Every length is even, because phrases are two bars long.
const FORMS={
 classic:[['INTRO','INTRO',4],['REFRAIN 1','REFRAIN',8],['COUPLET','COUPLET',8],['REFRAIN 2','REFRAIN',8],['PONT','PONT',4],['REFRAIN 3','REFRAIN',8],['OUTRO','OUTRO',4]],
 hookFirst:[['INTRO','INTRO',2],['REFRAIN 1','REFRAIN',8],['COUPLET 1','COUPLET',8],['REFRAIN 2','REFRAIN',8],['COUPLET 2','COUPLET',8],['REFRAIN 3','REFRAIN',8],['OUTRO','OUTRO',4]],
 build:[['INTRO','INTRO',8],['COUPLET 1','COUPLET',8],['MONTÉE 1','PRE',4],['REFRAIN 1','REFRAIN',8],['COUPLET 2','COUPLET',8],['MONTÉE 2','PRE',4],['REFRAIN 2','REFRAIN',8],['OUTRO','OUTRO',4]],
 short:[['INTRO','INTRO',4],['COUPLET 1','COUPLET',8],['REFRAIN 1','REFRAIN',8],['COUPLET 2','COUPLET',8],['REFRAIN 2','REFRAIN',8],['OUTRO','OUTRO',2]],
 bridge:[['INTRO','INTRO',4],['REFRAIN 1','REFRAIN',8],['COUPLET','COUPLET',8],['REFRAIN 2','REFRAIN',8],['PONT','PONT',8],['REFRAIN 3','REFRAIN',8],['OUTRO','OUTRO',4]]
};
const FORM_LABELS={classic:'refrain – couplet – refrain – pont – refrain',hookFirst:'refrain d’entrée, deux couplets',build:'longue intro, couplets et montées avant chaque refrain',short:'forme courte couplet – refrain',bridge:'grand pont avant le dernier refrain'};
// How each bank arranges its idea.
// intro: melody (motif and pad, hats for the last two bars) · pad (pad alone, the motif joins halfway) · drums (hats and percussion from bar one, no pad).
// verse: full kit without extras · half (kick, clap and hats on the beats) · nohat (kick, clap, rim and percussion).
// drop: everything stops for two beats before each refrain, instead of a clap roll. lift: sixteenth hats in the second half of the last refrain.
// ending: ring (last note held) · cut (one last hit) · fade (the pad is left alone).
const STYLES={
 NOIR:{form:'classic',intro:'melody',verse:'full',drop:true,lift:false,ending:'ring'},
 GANG:{form:'hookFirst',intro:'drums',verse:'full',drop:true,lift:true,ending:'cut'},
 SIDE:{form:'classic',intro:'pad',verse:'half',drop:true,lift:false,ending:'cut'},
 PARIS:{form:'build',intro:'melody',verse:'full',drop:false,lift:true,ending:'ring'},
 RIOT:{form:'hookFirst',intro:'drums',verse:'full',drop:true,lift:true,ending:'cut'},
 CHURCH:{form:'short',intro:'melody',verse:'full',drop:false,lift:false,ending:'ring'},
 BUBBLE:{form:'short',intro:'melody',verse:'nohat',drop:false,lift:true,ending:'fade'},
 WAVE:{form:'build',intro:'pad',verse:'half',drop:false,lift:false,ending:'fade'},
 ICE:{form:'bridge',intro:'melody',verse:'full',drop:true,lift:true,ending:'ring'},
 MEMPHIS:{form:'hookFirst',intro:'drums',verse:'full',drop:true,lift:false,ending:'cut'},
 STADIUM:{form:'build',intro:'pad',verse:'full',drop:true,lift:true,ending:'ring'},
 SPACE:{form:'bridge',intro:'pad',verse:'half',drop:false,lift:false,ending:'fade'},
 SILK:{form:'build',intro:'melody',verse:'half',drop:false,lift:false,ending:'fade'},
 EMO:{form:'bridge',intro:'melody',verse:'full',drop:true,lift:true,ending:'ring'},
 NOLA:{form:'short',intro:'drums',verse:'full',drop:false,lift:false,ending:'cut'},
 WEST:{form:'hookFirst',intro:'drums',verse:'nohat',drop:false,lift:false,ending:'cut'},
 SLIDE:{form:'classic',intro:'pad',verse:'full',drop:true,lift:true,ending:'cut'},
 COAST:{form:'short',intro:'drums',verse:'full',drop:false,lift:false,ending:'ring'},
 STUTTER:{form:'bridge',intro:'drums',verse:'nohat',drop:true,lift:false,ending:'cut'},
 SPARSE:{form:'short',intro:'drums',verse:'nohat',drop:false,lift:false,ending:'cut'}
};
const sectionsOf=form=>{
 const rows=FORMS[form],hooks=rows.filter(r=>r[1]==='REFRAIN').length;let start=0,hook=0,verse=0;
 return Object.freeze(rows.map(([name,kind,length],i)=>{
  if(kind==='REFRAIN')hook++;if(kind==='COUPLET')verse++;
  // level: 1 for the first refrain, 3 for the last, 2 in between — later refrains add layers
  const section=Object.freeze({name,kind,start,length,hook:kind==='REFRAIN'?(hook===1?1:hook===hooks?3:2):0,verse:kind==='COUPLET'?verse:0,beforeHook:rows[i+1]?.[1]==='REFRAIN'});
  start+=length;return section;
 }));
};
const SECTIONS=Object.freeze(Object.fromEntries(Object.keys(FORMS).map(form=>[form,sectionsOf(form)])));
/** Arrangement choices of a bank's production (frozen), or null. */
export const producerDemoStyle=code=>Object.hasOwn(STYLES,code)?Object.freeze({...STYLES[code],formLabel:FORM_LABELS[STYLES[code].form]}):null;
/** Sections of a bank's production: name, kind, start and length in bars, refrain level and verse number. */
export const producerDemoSections=code=>Object.hasOwn(STYLES,code)?SECTIONS[STYLES[code].form]:null;
const barsOf=code=>{const last=producerDemoSections(code).at(-1);return last.start+last.length;};
// Track trims in dB so each mix reaches its master near −6 dBFS (measured on the last refrain; see
// tests/producer-demos-browser.mjs, which fails if a mix drifts out of the −9…−3 dBFS window).
const TRIM={NOIR:15,GANG:16.5,SIDE:14.5,PARIS:15.5,RIOT:14,CHURCH:15,BUBBLE:16,WAVE:17.5,ICE:14.5,MEMPHIS:14.5,STADIUM:14,SPACE:16,SILK:15.5,EMO:14,NOLA:13.5,WEST:14,SLIDE:17,COAST:15.5,STUTTER:15,SPARSE:17.5};

export const PRODUCER_DEMOS=Object.freeze(Object.fromEntries(PRODUCER_BANKS.map(bank=>{
 if(!STYLES[bank.code])throw Error('Producer bank without a demo arrangement');
 const groove=producerGroove(bank.code),bars=barsOf(bank.code),seconds=Math.round(bars*240/groove.bpm);
 return [bank.code,Object.freeze({label:bank.name,name:'WARLIKE · Prod '+bank.name,bpm:groove.bpm,key:groove.key,bars,seconds,form:FORM_LABELS[STYLES[bank.code].form],
  description:groove.key+' · dans l’esprit de '+bank.model+' · '+bank.patches.length+' pistes mixées'})];
})));

/**
 * Which part a sound plays in a section, or null when it rests. `rank` is the sound's position among the
 * bank's sounds of its role; `solo` says the bank has no other melodic sound to carry the verse.
 */
export function producerDemoPart(role,rank,section,solo=false){
 const {kind,hook,verse}=section;
 if(role==='bass'){
  if(rank===0)return ['REFRAIN','COUPLET'].includes(kind)?0:null;
  return kind==='REFRAIN'&&hook>=2?1:null;
 }
 if(role==='melody'){
  if(rank===0)return ['INTRO','REFRAIN','OUTRO'].includes(kind)?0:kind==='PRE'||kind==='COUPLET'&&(solo||verse>=2)?2:null;
  if(rank===1)return kind==='COUPLET'||kind==='REFRAIN'&&hook>=2?1:null;
  if(rank===2)return kind==='PONT'||kind==='REFRAIN'&&hook===3?2:null;
  if(rank===3)return kind==='REFRAIN'&&hook!==2?3:null;
  return kind==='COUPLET'?1:null;
 }
 if(role==='space'){
  if(rank===0)return ['INTRO','REFRAIN','PONT','OUTRO','PRE'].includes(kind)?0:null;
  if(rank===1)return kind==='PONT'||kind==='REFRAIN'&&hook>=2?1:null;
  if(rank===2)return kind==='COUPLET'?2:null;
  return kind==='REFRAIN'&&hook!==2?3:null;
 }
 // pitched percussion
 return kind==='COUPLET'||kind==='REFRAIN'&&hook===3?rank:null;
}
const dropsBefore=(section,style)=>style.drop&&section.beforeHook&&section.kind!=='PRE'&&section.kind!=='INTRO';
// Notes of one section: the two-bar phrase repeated, with a different ending every other time, then the section's own
// ending — a pickup, a two-beat stop before a refrain, or the song's last bar. `fromCell` delays the entry.
function sectionNotes(code,role,variant,section,style,fromCell=0){
 const groove=producerGroove(code),cells=section.length/2,out=[],stop=dropsBefore(section,style);
 for(let cell=fromCell;cell<cells;cell++){
  let notes=producerPhrase(code,role,variant).map(n=>({...n}));const last=cell===cells-1;
  if(role==='melody'&&variant===0&&cell%2===1&&notes.length>1){
   // answer phrase: the last note resolves to the tonic (or its fifth when the phrase already ends there)
   const end=notes.at(-1),tonic=groove.root+36;end.midi=end.midi===tonic?tonic+7:tonic;
  }
  if(last&&stop){
   // two beats of silence before the refrain
   notes=notes.filter(n=>n.step<24);for(const n of notes)if(n.step+n.len>24)n.len=24-n.step;
  }else if(role==='bass'&&variant===0&&last&&section.kind!=='OUTRO'){
   // turnaround: an octave pickup into the next section
   for(const n of notes)if(n.step+n.len>30)n.len=Math.max(1,30-n.step);
   notes=notes.filter(n=>n.step<30);notes.push({midi:groove.root+12,step:30,len:2,velocity:.7});
  }
  if(section.kind==='OUTRO'&&last&&role!=='drums'){
   if(style.ending==='cut'){
    // one last hit on the downbeat
    notes=notes.filter(n=>n.step===0).map(n=>({...n,len:2,velocity:Math.min(1,n.velocity+.1)}));
   }else if(style.ending==='fade'&&role!=='space'){
    // the pad is left alone: other parts stop after the first bar, or before the last two bars when the outro is longer
    notes=cells>1?[]:notes.filter(n=>n.step<16);
   }else if(style.ending!=='fade'){
    // keep the first bar and let its last note ring
    const kept=notes.filter(n=>n.step<16);if(kept.length){const end=kept.at(-1);end.len=Math.max(end.len,Math.min(8,32-end.step));notes=kept;}
   }
  }
  for(const n of notes)out.push({id:uid(),midi:n.midi,step:cell*32+n.step,len:n.len,velocity:n.velocity});
 }
 return out;
}
// Drum clip of one section: the bank's two-bar pattern repeated, reduced by section and by the bank's style, then the
// section's ending. Returns null when the kit rests for the whole section.
function sectionDrums(code,section,style){
 const steps=section.length*16,cells=section.length/2,base=producerDrumClip(code),all=Object.keys(DRUM_VOICES);
 const pattern=Object.fromEntries(all.map(v=>[v,Array(steps).fill(0)])),hits=[],{kind}=section;
 const voices=kind==='REFRAIN'?all:kind==='PONT'?['hat','clap']:kind==='PRE'?['hat']
  :kind==='COUPLET'?(style.verse==='nohat'?['kick','clap','rim','perc']:style.verse==='half'?['kick','clap','hat']:['kick','clap','hat','rim'])
  :kind==='INTRO'?(style.intro==='drums'?['hat','rim','perc','shaker']:style.intro==='melody'?['hat']:[]):[];
 const thinHats=kind==='COUPLET'&&style.verse==='half';
 for(let cell=0;cell<cells;cell++){
  // a melodic intro only brings the hats in for its last two bars
  if(kind==='INTRO'&&style.intro==='melody'&&cell<cells-1)continue;
  for(const voice of voices)for(let i=0;i<32;i++){
   // half-time feel: hats on the beats only
   if(voice==='hat'&&thinHats&&i%4)continue;
   pattern[voice][cell*32+i]=base.pattern[voice][i];
  }
  if(!thinHats)for(const h of base.hits||[])if(voices.includes(h.voice))hits.push({...h,step:h.step+cell*32,group:h.group+cell*32});
 }
 const clearFrom=from=>{for(const voice of all)for(let i=from;i<steps;i++)pattern[voice][i]=0;for(let i=hits.length-1;i>=0;i--)if(hits[i].step>=from)hits.splice(i,1);};
 if(kind==='REFRAIN'&&section.hook===3&&style.lift){
  // lift: sixteenth hats through the second half of the last refrain
  for(let i=steps/2;i<steps;i++)if(!pattern.hat[i])pattern.hat[i]=.35;
 }
 if(kind==='PRE'){
  // rise: claps on the beats, then eighths, then sixteenths in the last bar
  for(let i=0;i<steps;i++){const bar=Math.floor(i/16),lastBar=bar===section.length-1,every=lastBar?1:bar>=section.length-2?2:4;if(i%every===0)pattern.clap[i]=+(.35+.55*i/steps).toFixed(2);}
 }else if(dropsBefore(section,style)){
  clearFrom(steps-8);
 }else if(voices.length){
  // fill: a rising clap roll over the last four steps, the kick and hats make room
  const end=steps-4;clearFrom(end);
  for(let i=0;i<4;i++)pattern.clap[end+i]=[.4,.55,.7,.9][i];
  if(kind!=='INTRO')pattern.open[end-2]=.7;
 }
 if(kind==='OUTRO'&&style.ending==='cut'){const at=(cells-1)*32;pattern.kick[at]=.95;pattern.clap[at]=.8;}
 if(!all.some(voice=>pattern[voice].some(Boolean)))return null;
 const clip={pattern};if(hits.length)clip.hits=hits;return clip;
}

/** A complete, independent project for one bank. Every call returns fresh objects. */
export function createProducerDemoSession(code){
 const bank=findProducerBank(code);if(!bank)throw Error('Prod de démonstration inconnue.');
 const groove=producerGroove(code),info=PRODUCER_DEMOS[code],seen=new Map(),style=STYLES[code],sections=producerDemoSections(code);
 const melodic=bank.patches.filter(p=>p.role==='melody'&&p.type!=='drums').length;
 const tracks=bank.patches.map(patch=>{
  const preset=INSTRU_PRESETS.find(p=>p.bank===code&&p.type===patch.type&&p.name===patch.name);
  const track=createContentTrack(patch.type);applyInstruPreset(track,preset.id);
  const kit=patch.type==='drums',rank=kit?0:seen.get(patch.role)||0;if(!kit)seen.set(patch.role,rank+1);
  track.name=patch.name.toUpperCase();
  // song balance: the kit sits a little under the 808, melodies and pads come forward so intro, bridge and outro carry
  const balance=kit?-3:patch.role==='melody'||patch.role==='space'?5:patch.role==='drums'?2:0;
  track.volume=(['Nappes & textures','Chœurs'].includes(patch.category)?-18:patch.category==='Basses'?-10:-12)-(rank?3:0)+balance+TRIM[code];
  track.initialVolume=track.volume;
  // doubles of a role sit off-centre, the first sound of each role and everything low stays in the middle
  track.pan=patch.role==='bass'||kit||rank===0?0:(rank%2?-1:1)*Math.min(.45,.2+.1*rank);
  applyMixTemplate(track,MIX_TEMPLATES.find(t=>t.id===producerMixId(code,patch.role)),{mode:'replace'});
  track.clips=[];
  for(const section of sections){
   const clip={id:uid(),name:section.name+' · '+patch.name,start:section.start,length:section.length,patternSteps:section.length*16};
   if(kit){const drums=sectionDrums(code,section,style);if(!drums)continue;Object.assign(clip,drums);}
   else{
    const part=producerDemoPart(patch.role,rank,section,melodic<2);if(part===null)continue;
    let fromCell=0;
    if(section.kind==='INTRO'){
     // a drum intro has no pad; in a pad intro the motif waits for the second half
     if(style.intro==='drums'&&patch.role==='space')continue;
     if(style.intro==='pad'&&patch.role==='melody')fromCell=Math.floor(section.length/4);
    }
    clip.notes=sectionNotes(code,patch.role,part,section,style,fromCell);if(!clip.notes.length)continue;
   }
   track.clips.push(clip);
  }
  return track;
 });
 // Three empty vocal tracks, ready to record: each already carries the bank's vocal chain, VOX TUNE in the song's key.
 for(const [role,volume,pan] of [['lead',-5,0],['backs',-10,0],['adlibs',-13,.25]]){
  const t=createContentTrack('keys');Object.assign(t,{name:PRODUCER_VOCAL_ROLES[role].track+' (vide)',type:'audio',volume,pan,instrument:{},clips:[]});
  applyMixTemplate(t,MIX_TEMPLATES.find(x=>x.id===producerVocalId(code,role)),{mode:'replace'});tracks.push(t);
 }
 // Written for the current engine: the DSP revision keeps Studio from re-staging the faders as it does for old sessions.
 const project={version:1,dspRevision:DSP_REVISION,demo:true,demoRevision:1,demoGenre:'producer-'+code.toLowerCase(),producerBank:code,name:info.name,description:bank.style,
  bpm:groove.bpm,bars:info.bars,swing:0,pianoKey:groove.root%12,pianoScale:groove.scale==='major'?'major':'minor',keyName:groove.key,masterVolume:-9,
  recording:{gainDb:0,autoLevel:true},sections:sections.map(({name,start,length})=>({name,start,length})),tracks};
 applyMasterTemplate(project,MASTER_TEMPLATES.find(t=>t.id===producerMasterId(code)));
 return project;
}
