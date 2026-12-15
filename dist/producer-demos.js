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
// Song form, in bars. `hook` numbers the refrains so later ones can add layers.
const FORM=[['INTRO',4,0],['REFRAIN 1',8,1],['COUPLET',8,0],['REFRAIN 2',8,2],['PONT',4,0],['REFRAIN 3',8,3],['OUTRO',4,0]];
export const PRODUCER_DEMO_SECTIONS=Object.freeze(FORM.reduce((list,[name,length,hook])=>{const start=list.length?list.at(-1).start+list.at(-1).length:0;return [...list,Object.freeze({name,start,length,hook,kind:name.split(' ')[0]})];},[]));
export const PRODUCER_DEMO_BARS=PRODUCER_DEMO_SECTIONS.at(-1).start+PRODUCER_DEMO_SECTIONS.at(-1).length;
// Track trims in dB so each mix reaches its master near −6 dBFS (measured on the last refrain; see
// tests/producer-demos-browser.mjs, which fails if a mix drifts out of the −9…−3 dBFS window).
const TRIM={NOIR:15,GANG:16.5,SIDE:14.5,PARIS:15.5,RIOT:14,CHURCH:15,BUBBLE:16,WAVE:17.5,ICE:14.5,MEMPHIS:14.5,STADIUM:14,SPACE:16,SILK:15.5,EMO:14,NOLA:13.5,WEST:14,SLIDE:17,COAST:15.5,STUTTER:15,SPARSE:17.5};

export const PRODUCER_DEMOS=Object.freeze(Object.fromEntries(PRODUCER_BANKS.map(bank=>{
 const groove=producerGroove(bank.code),seconds=Math.round(PRODUCER_DEMO_BARS*240/groove.bpm);
 return [bank.code,Object.freeze({label:bank.name,name:'WARLIKE · Prod '+bank.name,bpm:groove.bpm,key:groove.key,bars:PRODUCER_DEMO_BARS,seconds,
  description:groove.key+' · dans l’esprit de '+bank.model+' · '+bank.patches.length+' pistes mixées'})];
})));

/**
 * Which part a sound plays in a section, or null when it rests. `rank` is the sound's position among the
 * bank's sounds of its role; `solo` says the bank has no other melodic sound to carry the verse.
 */
export function producerDemoPart(role,rank,section,solo=false){
 const {kind,hook}=section;
 if(role==='bass'){
  if(rank===0)return ['REFRAIN','COUPLET'].includes(kind)?0:null;
  return kind==='REFRAIN'&&hook>=2?1:null;
 }
 if(role==='melody'){
  if(rank===0)return ['INTRO','REFRAIN','OUTRO'].includes(kind)?0:kind==='COUPLET'&&solo?2:null;
  if(rank===1)return kind==='COUPLET'||kind==='REFRAIN'&&hook>=2?1:null;
  if(rank===2)return kind==='PONT'||kind==='REFRAIN'&&hook===3?2:null;
  if(rank===3)return kind==='REFRAIN'&&hook!==2?3:null;
  return kind==='COUPLET'?1:null;
 }
 if(role==='space'){
  if(rank===0)return ['INTRO','REFRAIN','PONT','OUTRO'].includes(kind)?0:null;
  if(rank===1)return kind==='PONT'||kind==='REFRAIN'&&hook>=2?1:null;
  if(rank===2)return kind==='COUPLET'?2:null;
  return kind==='REFRAIN'&&hook!==2?3:null;
 }
 // pitched percussion
 return kind==='COUPLET'||kind==='REFRAIN'&&hook===3?rank:null;
}
// Notes of one section: the two-bar phrase repeated, with a different ending every other time and a pickup at the end.
function sectionNotes(code,role,variant,section){
 const groove=producerGroove(code),cells=section.length/2,out=[];
 for(let cell=0;cell<cells;cell++){
  const notes=producerPhrase(code,role,variant).map(n=>({...n}));
  if(role==='melody'&&variant===0&&cell%2===1&&notes.length>1){
   // answer phrase: the last note resolves to the tonic (or its fifth when the phrase already ends there)
   const last=notes.at(-1),tonic=groove.root+36;last.midi=last.midi===tonic?tonic+7:tonic;
  }
  if(role==='bass'&&variant===0&&cell===cells-1&&section.kind!=='OUTRO'){
   // turnaround: an octave pickup into the next section
   for(const n of notes)if(n.step+n.len>30)n.len=Math.max(1,30-n.step);
   const kept=notes.filter(n=>n.step<30);kept.push({midi:groove.root+12,step:30,len:2,velocity:.7});notes.length=0;notes.push(...kept);
  }
  if(section.kind==='OUTRO'&&cell===cells-1&&role!=='drums'){
   // ending: keep the first bar and let its last note ring
   const kept=notes.filter(n=>n.step<16);if(kept.length){const last=kept.at(-1);last.len=Math.max(last.len,Math.min(8,32-last.step));notes.length=0;notes.push(...kept);}
  }
  for(const n of notes)out.push({id:uid(),midi:n.midi,step:cell*32+n.step,len:n.len,velocity:n.velocity});
 }
 return out;
}
// Drum clip of one section: the bank's two-bar pattern repeated, thinned or reduced by section, with a fill at the end.
function sectionDrums(code,section){
 const steps=section.length*16,cells=section.length/2,base=producerDrumClip(code);
 const pattern=Object.fromEntries(Object.keys(DRUM_VOICES).map(v=>[v,Array(steps).fill(0)])),hits=[];
 const {kind}=section,voices=kind==='PONT'?['hat','clap']:kind==='COUPLET'?['kick','clap','hat','rim']:kind==='INTRO'?['hat']:Object.keys(DRUM_VOICES);
 for(let cell=0;cell<cells;cell++){
  // the intro only brings the hats in for its last two bars
  if(kind==='INTRO'&&cell<cells-1)continue;
  for(const voice of voices)for(let i=0;i<32;i++)pattern[voice][cell*32+i]=base.pattern[voice][i];
  for(const h of base.hits||[])if(voices.includes(h.voice))hits.push({...h,step:h.step+cell*32,group:h.group+cell*32});
 }
 if(kind!=='PONT'&&kind!=='OUTRO'){
  // fill: a rising clap roll over the last four steps, the kick and hats make room
  const end=steps-4;
  for(let i=0;i<4;i++){pattern.clap[end+i]=[.4,.55,.7,.9][i];pattern.kick[end+i]=0;pattern.hat[end+i]=0;}
  for(let i=hits.length-1;i>=0;i--)if(hits[i].step>=end)hits.splice(i,1);
  if(kind!=='INTRO')pattern.open[end-2]=.7;
 }
 const clip={pattern};if(hits.length)clip.hits=hits;return clip;
}

/** A complete, independent project for one bank. Every call returns fresh objects. */
export function createProducerDemoSession(code){
 const bank=findProducerBank(code);if(!bank)throw Error('Prod de démonstration inconnue.');
 const groove=producerGroove(code),info=PRODUCER_DEMOS[code],seen=new Map();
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
  for(const section of PRODUCER_DEMO_SECTIONS){
   const clip={id:uid(),name:section.name+' · '+patch.name,start:section.start,length:section.length,patternSteps:section.length*16};
   if(kit){if(section.kind==='OUTRO')continue;Object.assign(clip,sectionDrums(code,section));}
   else{
    const part=producerDemoPart(patch.role,rank,section,melodic<2);if(part===null)continue;
    clip.notes=sectionNotes(code,patch.role,part,section);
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
  bpm:groove.bpm,bars:PRODUCER_DEMO_BARS,swing:0,pianoKey:groove.root%12,pianoScale:groove.scale==='major'?'major':'minor',keyName:groove.key,masterVolume:-9,
  recording:{gainDb:0,autoLevel:true},sections:PRODUCER_DEMO_SECTIONS.map(({name,start,length})=>({name,start,length})),tracks};
 applyMasterTemplate(project,MASTER_TEMPLATES.find(t=>t.id===producerMasterId(code)));
 return project;
}
