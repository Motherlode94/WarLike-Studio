// Public demos as complete songs.
// The 16-bar fixtures (intro, verse, second verse or bridge, chorus) stay the source material. This module
// 1. lays them out as a full song form per genre (arrangePublicDemoSong),
// 2. composes what a loop does not have: entries and exits, drum fills, drop-outs before a chorus, answer
//    phrases, bass pick-ups, an octave double in the last chorus, a written ending,
// 3. produces the song with Studio plugins and automation once the buses exist (producePublicDemoSong):
//    transient shaping, saturation, modulation, echo throws, filter moves, a fade.
// Everything is deterministic: the same demo always gives the same song.
import {ensurePlugins,placeInsert} from './plugins.js?v=0.14.0';

const uid=()=>globalThis.crypto?.randomUUID?.().replaceAll('-','')||Math.random().toString(36).slice(2,12);
// [section name, bars, fixture block]. Verses of the vocal demos alternate both written verses (see blockFor).
const VOCAL_FORM=[['INTRO',8,0],['COUPLET A',16,1],['REFRAIN A',8,3],['COUPLET B',16,2],['REFRAIN B',8,3],['PONT',8,0],['REFRAIN FINAL',16,3],['OUTRO',8,0]];
export const SONG_LAYOUTS=Object.freeze({
 'vox-trap':[['INTRO',8,0],['COUPLET A',16,1],['REFRAIN A',8,3],['COUPLET B',16,2],['REFRAIN B',8,3],['BREAK',8,0],['COUPLET FINAL',16,1],['REFRAIN FINAL',12,3],['OUTRO',4,0]],
 afro:VOCAL_FORM,'vox-afro':VOCAL_FORM,
 rnb:[['INTRO',4,0],['COUPLET A',16,1],['REFRAIN A',8,3],['COUPLET B',16,2],['REFRAIN B',8,3],['PONT',8,0],['REFRAIN FINAL',12,3],['OUTRO',4,0]],
 'vox-rnb':[['INTRO',4,0],['COUPLET A',16,1],['REFRAIN A',8,3],['COUPLET B',16,2],['REFRAIN B',8,3],['PONT',8,0],['REFRAIN FINAL',12,3],['OUTRO',4,0]],
 rock:[['INTRO',8,0],['COUPLET A',16,1],['REFRAIN A',8,3],['COUPLET B',16,1],['REFRAIN B',8,3],['PONT',8,2],['REFRAIN FINAL',16,3],['OUTRO',8,0]],
 pop:[['INTRO',4,0],['COUPLET A',16,1],['REFRAIN A',8,3],['COUPLET B',16,1],['REFRAIN B',8,3],['PONT',8,2],['REFRAIN FINAL',16,3],['OUTRO',8,0]],
 rumba:[['INTRO',8,0],['COUPLET A',16,1],['REFRAIN A',8,3],['COUPLET B',16,1],['REFRAIN B',8,3],['SEBENE',16,2],['REFRAIN FINAL',8,3],['OUTRO',8,0]],
 drill:[['INTRO',8,0],['COUPLET A',16,1],['REFRAIN A',8,3],['COUPLET B',16,1],['BREAK',8,2],['REFRAIN B',8,3],['COUPLET C',16,1],['REFRAIN FINAL',16,3],['OUTRO',8,0]],
 'trap-air':[['INTRO',8,0],['COUPLET A',16,1],['REFRAIN A',8,3],['COUPLET B',16,1],['BREAK',8,2],['REFRAIN B',8,3],['COUPLET C',16,1],['REFRAIN FINAL',16,3],['OUTRO',8,0]],
 rage:[['INTRO',8,0],['COUPLET A',16,1],['REFRAIN A',16,3],['COUPLET B',16,1],['BREAK',8,2],['REFRAIN FINAL',16,3],['OUTRO',8,0]],
 funk:[['INTRO',8,0],['COUPLET A',16,1],['REFRAIN A',8,3],['COUPLET B',16,1],['BREAK',8,2],['REFRAIN FINAL',16,3],['OUTRO',8,0]]
});
const ROLL_KINDS=new Set(['trap','vox-trap','trap808','trap-air','drill','rage']);
// Vocal demos have no written bridge: theirs is the intro material with the drums pulled back.
const DERIVED_BRIDGE=new Set(['afro','vox-afro','rnb','vox-rnb','vox-trap','trap']);
export const sectionKind=name=>/INTRO/.test(name)?'intro':/OUTRO/.test(name)?'outro':/REFRAIN/.test(name)?'chorus':/COUPLET/.test(name)?'verse':'bridge';
const isDrums=t=>t.type==='drums',isVoice=t=>t.type==='audio'||t.type==='wlvox',isBus=t=>t.type==='bus';
const allNotes=t=>t.clips.flatMap(c=>c.notes||[]);
const meanPitch=t=>{const n=allNotes(t);return n.length?n.reduce((a,x)=>a+x.midi,0)/n.length:0;};
// A bass line, not a drone: low and busy enough to carry the rhythm.
const isBass=t=>!isDrums(t)&&!isVoice(t)&&!isBus(t)&&(t.type==='bass'||(t.clips.length>0&&allNotes(t).length/t.clips.length>=6&&meanPitch(t)<46));
const isMelodic=t=>!isDrums(t)&&!isVoice(t)&&!isBus(t)&&!isBass(t)&&allNotes(t).length>0;
// A track is chordal when most of its notes start together with another note.
function isChordal(t){const n=allNotes(t);if(n.length<4)return false;const starts=new Map();for(const c of t.clips)for(const x of c.notes||[]){const k=c.id+':'+Math.round(x.step*4);starts.set(k,(starts.get(k)||0)+1);}let together=0;for(const v of starts.values())if(v>1)together+=v;return together/n.length>.5;}
const SCALES={minor:[0,2,3,5,7,8,10],major:[0,2,4,5,7,9,11]};
const scaleOf=p=>SCALES[p.pianoScale==='major'?'major':'minor'].map(x=>(x+(p.pianoKey??9))%12);
const baseName=name=>String(name).replace(/^(INTRO|OUTRO|BREAK|PONT|MONTÉE|SEBENE|COUPLET(?: [A-C]| FINAL)?|REFRAIN(?: [AB]| FINAL)?)\s*[\/·]\s*/,'');

function sectionsOf(project){
 let occurrence={};
 return (project.sections||[]).map((s,index,list)=>{const kind=sectionKind(s.name),n=occurrence[kind]=(occurrence[kind]||0)+1;return {...s,kind,occurrence:n-1,index,next:list[index+1]?sectionKind(list[index+1].name):null,last:!list.slice(index+1).some(x=>sectionKind(x.name)===kind)};});
}
const sectionAt=(sections,bar)=>sections.find(s=>bar>=s.start-1e-6&&bar<s.start+s.length-1e-6);

// ---------------------------------------------------------------- 1. Song form
// Fixture block played by a 4-bar block of a section. In the vocal demos both written verses alternate inside
// a verse, so a 16-bar verse is two 8-bar phrases instead of one bar group four times; the sung lines follow.
function blockFor(project,section,blockIndex){
 if(section.kind!=='verse'||!project.vocalDemo)return section.source;
 return blockIndex%2?(section.source===1?2:1):section.source;
}
function expand(project,kind){
 const layout=SONG_LAYOUTS[kind];let cursor=0;
 const sections=layout.map(([name,length,source])=>{const s={name,start:cursor,length,source};cursor+=length;return s;});
 project.sections=sections.map(({source,...s})=>s);
 const shaped=sectionsOf(project).map((s,i)=>({...s,source:sections[i].source}));
 const melodic=project.tracks.filter(isMelodic),present=t=>new Set(t.clips.map(c=>Math.floor(c.start/4+1e-6))).size;
 // The layer held back at the start of the first verse: the melodic track the fixture uses least.
 const held=melodic.length>=3?[...melodic].sort((a,b)=>present(a)-present(b)||allNotes(a).length-allNotes(b).length)[0]:null;
 for(const track of project.tracks){
  const originals=track.clips.map(c=>structuredClone(c)),out=[],writtenIn=block=>originals.some(c=>Math.floor(c.start/4+1e-6)===block);
  for(const section of shaped){
   const blocks=Math.ceil(section.length/4);
   for(let b=0;b<blocks;b++){
    const length=Math.min(4,section.length-b*4);let source=blockFor(project,section,b),tease=false;
    // The intro announces the chorus and the outro remembers it: a melodic part that is silent in the written
    // intro plays its chorus phrase there, softer, under the opening filter.
    if(isMelodic(track)&&!writtenIn(source)&&writtenIn(3)&&((section.kind==='intro'&&blocks>1&&b===0)||section.kind==='outro')){source=3;tease=true;}
    if(isVoice(track)&&(section.kind==='intro'||section.kind==='outro'||(section.kind==='bridge'&&DERIVED_BRIDGE.has(kind))))continue;
    if(section.kind==='intro'&&blocks>1&&b===0&&(isDrums(track)||isBass(track)))continue;
    if(section.kind==='outro'&&blocks>1&&b>=1&&(isDrums(track)||isBass(track)))continue;
    if(section.kind==='bridge'&&DERIVED_BRIDGE.has(kind)&&isBass(track)&&b===0)continue;
    if(section.kind==='verse'&&section.occurrence===0&&b<blocks/2&&track===held)continue;
    for(const original of originals){
     if(Math.floor(original.start/4+1e-6)!==source)continue;
     const local=original.start-source*4;if(local>=length)continue;
     const clip={...structuredClone(original),id:uid(),start:section.start+b*4+local,length:Math.min(original.length,length-local),name:section.name+' · '+baseName(original.name)};
     if(clip.notes)clip.notes=clip.notes.filter(n=>n.step<clip.length*16).map(n=>({...n,id:uid(),len:Math.min(n.len,clip.length*16-n.step),...(tease?{velocity:Math.round((n.velocity??.8)*78)/100}:{})}));
     if(clip.audioId){clip.fadeIn=Math.max(.02,clip.fadeIn||0);clip.fadeOut=Math.max(.04,clip.fadeOut||0);if(section.occurrence>0||b>1){clip.derivedRepeat=true;clip.name+=' (reprise de prise existante)';}}
     out.push(clip);
    }
   }
  }
  track.clips=out;
 }
 project.bars=cursor;
}

// ---------------------------------------------------------------- 2. Composition
const row=(clip,voice)=>clip.pattern?.[voice];
const steps=clip=>Math.round(clip.length*16);
function drumFill(clip,kind,strong){
 const n=steps(clip);if(n<64||!clip.pattern)return;
 const hat=row(clip,'hat'),clap=row(clip,'clap'),tom=row(clip,'tom'),kick=row(clip,'kick'),open=row(clip,'open');
 if(ROLL_KINDS.has(kind)){
  // Trap, drill and rage end a phrase on a hi-hat roll that speeds up, then a gap for the downbeat.
  clip.hits=(clip.hits||[]).filter(h=>!(h.voice==='hat'&&h.step>=56));
  if(hat)for(let i=56;i<64;i++)hat[i]=0;
  const roll=strong?[[56,.5],[58,.5],[60,.25],[61,.25],[62,1/6],[62.5,1/6],[63,1/6],[63.5,1/6]]:[[60,.5],[61,.5],[62,.25],[63,.25]];
  let v=.26;for(const [from,gap] of roll)for(let s=from;s<from+(gap>=.5?1:.5)-1e-6&&s<64;s+=gap){clip.hits.push({voice:'hat',step:Math.round(s*1000)/1000,velocity:Math.round(Math.min(.62,v)*100)/100});v+=.03;}
  if(strong&&kick)for(let i=58;i<64;i++)kick[i]=0;
  if(strong&&clap){clap[60]=Math.max(clap[60],.5);clap[62]=Math.max(clap[62],.72);}
 }else{
  // Live-kit styles: toms then snare, getting louder into the next section.
  if(hat)for(let i=strong?56:60;i<64;i++)hat[i]=0;
  if(strong&&tom){tom[56]=.62;tom[57]=.5;tom[58]=.7;tom[59]=.56;}
  if(clap){if(strong){clap[60]=.6;clap[61]=.68;clap[62]=.8;clap[63]=.92;}else{clap[62]=Math.max(clap[62],.5);clap[63]=Math.max(clap[63],.66);}}
  if(strong&&kick){kick[60]=0;kick[62]=0;}
  if(!strong&&open)open[62]=Math.max(open[62],.4);
 }
}
const hatVariation=clip=>{const hat=row(clip,'hat');if(!hat)return;for(let i=0;i<Math.min(64,hat.length);i++){if(hat[i]&&i%4===2)hat[i]=Math.round(hat[i]*82)/100;}for(const i of [15,31,47])if(!hat[i]&&hat.some(Boolean)&&!(clip.hits||[]).some(h=>h.voice==='hat'&&Math.abs(h.step-i)<.75))hat[i]=.16;};
const scaleRows=(clip,factor,voices)=>{for(const [voice,r] of Object.entries(clip.pattern||{}))if(!voices||voices.includes(voice))for(let i=0;i<r.length;i++)if(r[i])r[i]=Math.round(r[i]*factor*100)/100;if(clip.hits)for(const h of clip.hits)h.velocity=Math.round(h.velocity*factor*100)/100;};
function thinBridgeDrums(clip){
 for(const voice of ['clap','open','tom','perc'])if(row(clip,voice))row(clip,voice).fill(0);
 const kick=row(clip,'kick');if(kick)for(let i=0;i<kick.length;i++)if(i%16)kick[i]=0;
 scaleRows(clip,.6,['hat','shaker','rim']);if(clip.hits)clip.hits=clip.hits.filter(h=>h.voice==='hat');
}
function composeDrums(track,sections,kind,main){
 for(const clip of track.clips){
  const s=sectionAt(sections,clip.start);if(!s||!clip.pattern)continue;
  const b=Math.floor((clip.start-s.start)/4+1e-6),blocks=Math.ceil(s.length/4),lastBlock=b===blocks-1;
  if(s.kind==='bridge'&&DERIVED_BRIDGE.has(kind)){thinBridgeDrums(clip);if(main&&lastBlock)drumFill(clip,kind,s.next==='chorus');continue;}
  if(s.kind==='intro'){for(const voice of ['kick','clap','open','tom'])if(row(clip,voice)&&(blocks>1||main))row(clip,voice).fill(0,0,blocks>1?64:32);if(main&&lastBlock)drumFill(clip,kind,false);continue;}
  if(s.kind==='outro'){const kick=row(clip,'kick');if(kick)for(let i=32;i<kick.length;i++)kick[i]=0;scaleRows(clip,.7);continue;}
  if(!main)continue;
  if(s.kind==='chorus'&&b===0&&row(clip,'open'))row(clip,'open')[0]=Math.max(row(clip,'open')[0],.82);
  if(b%2===1)hatVariation(clip);
  if(lastBlock&&s.next)drumFill(clip,kind,s.next==='chorus'||s.kind==='chorus');
  else if(b%2===1&&!lastBlock)drumFill(clip,kind,false);
 }
}
const nearest=(scale,midi,direction)=>{for(let m=midi+direction;Math.abs(m-midi)<=2;m+=direction)if(scale.includes(((m%12)+12)%12))return m;return midi+direction*2;};
function bassPickup(clip,scale,strong){
 const n=steps(clip);if(n<64||!clip.notes?.length)return;
 const first=[...clip.notes].sort((a,b)=>a.step-b.step)[0],root=first.midi;
 clip.notes=clip.notes.filter(x=>x.step<60||x.slide).map(x=>x.step+x.len>60&&!x.slide?{...x,len:Math.max(.5,60-x.step)}:x);
 // A walk up to the root of the next phrase; the strong form adds the octave.
 const below=nearest(scale,root,-1);
 clip.notes.push({id:uid(),step:60,midi:below,len:1.6,velocity:.7},{id:uid(),step:62,midi:strong?root+12:nearest(scale,root,1),len:1.8,velocity:strong?.82:.72});
}
function answerPhrase(clip,chordal,mean){
 const notes=clip.notes;if(!notes?.length||steps(clip)<64)return;
 if(chordal){
  // Second half of the phrase re-voiced: the lowest note of every chord goes up an octave.
  const groups=new Map();for(const n of notes)if(n.step>=32){const k=Math.round(n.step*4);(groups.get(k)||groups.set(k,[]).get(k)).push(n);}
  for(const group of groups.values())if(group.length>1){const low=group.reduce((a,b)=>a.midi<=b.midi?a:b);if(low.midi+12<=96)low.midi+=12;}
 }else{
  // The answer: the last bar an octave higher when the line sits low, otherwise opened up with a held last note.
  const tail=notes.filter(n=>n.step>=48).sort((a,b)=>a.step-b.step);if(!tail.length)return;
  if(mean<72){for(const n of tail)if(n.midi+12<=96)n.midi+=12;}
  else if(tail.length>2){const drop=new Set(tail.filter((_,i)=>i%2===1&&i<tail.length-1));clip.notes=notes.filter(n=>!drop.has(n));const last=tail.at(-1);last.len=Math.max(last.len,Math.min(4,64-last.step));}
 }
}
const scaleVelocity=(clip,factor)=>{for(const n of clip.notes||[])n.velocity=Math.round(Math.max(.05,Math.min(1,(n.velocity??.8)*factor))*1000)/1000;};
// A section left almost empty by the form (an intro before anything enters, a break with the bass and kick out)
// borrows the chorus harmony and theme, softer: it stays a quiet moment, not a hole in the song.
function fillThinSections(project,sections){
 const players=project.tracks.filter(t=>isMelodic(t)||isBass(t)),chorus=sections.find(s=>s.kind==='chorus');if(!chorus||!players.length)return;
 const within=(c,a,b)=>c.start>=a-1e-6&&c.start<b-1e-6,density=s=>players.reduce((n,t)=>n+t.clips.filter(c=>within(c,s.start,s.start+s.length)).reduce((m,c)=>m+(c.notes?.length||0),0),0)/s.length;
 const melodic=project.tracks.filter(isMelodic),lead=[...melodic].filter(t=>!isChordal(t)).sort((a,b)=>meanPitch(b)-meanPitch(a))[0],core=[...melodic].filter(isChordal).sort((a,b)=>allNotes(b).length-allNotes(a).length)[0]||melodic.find(t=>t!==lead),full=density(chorus);
 for(const s of sections){
  if(s.kind==='verse'||s.kind==='chorus'||density(s)>=full*.3)continue;
  for(const track of new Set([core,lead].filter(Boolean))){
   const phrases=track.clips.filter(c=>within(c,chorus.start,chorus.start+chorus.length)&&c.notes?.length).sort((a,b)=>a.start-b.start);if(!phrases.length)continue;
   for(let b=0;b*4<s.length;b++){
    const at=s.start+b*4,length=Math.min(4,s.length-b*4);if(track.clips.some(c=>c.start<at+length-1e-6&&c.start+c.length>at+1e-6))continue;
    const phrase=phrases[b%phrases.length];
    track.clips.push({...structuredClone(phrase),id:uid(),start:at,length:Math.min(phrase.length,length),name:s.name+' · '+baseName(phrase.name)+' (rappel du refrain)',notes:phrase.notes.filter(n=>n.step<length*16).map(n=>({...n,id:uid(),len:Math.min(n.len,length*16-n.step),velocity:Math.round((n.velocity??.8)*74)/100}))});
   }
   track.clips.sort((a,b)=>a.start-b.start);
  }
 }
}
function compose(project,kind){
 const sections=sectionsOf(project),scale=scaleOf(project),root=project.pianoKey??9;
 fillThinSections(project,sections);
 const drums=project.tracks.filter(isDrums);
 drums.forEach((track,i)=>composeDrums(track,sections,kind,i===0));
 const melodic=project.tracks.filter(isMelodic);
 const lead=[...melodic].filter(t=>!isChordal(t)).sort((a,b)=>meanPitch(b)-meanPitch(a))[0]||null;
 const core=[...melodic].filter(isChordal).sort((a,b)=>allNotes(b).length-allNotes(a).length)[0]||melodic[0]||null;
 const energy={intro:.86,verse:.93,chorus:1,bridge:.84,outro:.78};
 for(const track of project.tracks){
  if(isDrums(track)||isVoice(track)||isBus(track))continue;
  const bass=isBass(track),chordal=isChordal(track),mean=meanPitch(track),extra=[];
  for(const clip of track.clips){
   const s=sectionAt(sections,clip.start);if(!s||!clip.notes)continue;
   const b=Math.floor((clip.start-s.start)/4+1e-6),blocks=Math.ceil(s.length/4),lastBlock=b===blocks-1;
   if(bass){if(s.kind!=='outro'&&s.kind!=='intro'&&(lastBlock||b%2===1))bassPickup(clip,scale,lastBlock&&s.next==='chorus');}
   else{
    if(s.kind==='outro'){clip.notes=clip.notes.filter((n,i)=>chordal||i%2===0||n.step<16);if(lastBlock)clip.notes=clip.notes.filter(n=>n.step<48);}
    else if(b%2===1&&s.kind!=='bridge')answerPhrase(clip,chordal,mean);
    // Last chorus: the lead is doubled an octave up, quieter, from the second phrase on.
    if(track===lead&&s.kind==='chorus'&&s.last&&b>=1)extra.push({...clip,id:uid(),name:clip.name+' · octave',notes:clip.notes.filter(n=>n.midi+12<=98).map(n=>({...n,id:uid(),midi:n.midi+12,velocity:Math.round((n.velocity??.8)*55)/100}))});
   }
   scaleVelocity(clip,energy[s.kind]);
   // A written ending: the tonic chord held over the last bar.
   if(track===core&&s.kind==='outro'&&lastBlock&&steps(clip)>=64){const base=root+12*Math.round((Math.max(48,Math.min(64,mean))-root)/12),third=scale.includes((root+3)%12)?3:4;for(const interval of [0,third,7])clip.notes.push({id:uid(),step:48,midi:base+interval,len:15.5,velocity:.5});}
  }
  // The octave double is merged into the clips it doubles: one clip per bar group stays the rule.
  for(const double of extra){const target=track.clips.find(c=>Math.abs(c.start-double.start)<1e-6);if(target)target.notes.push(...double.notes);}
 }
}
// A song needs a bass. A fixture written without one gets a line composed from its own chords: the root of each
// bar under the chord instrument, pushed on the off-beats, with the fifth leading into the next bar.
function ensureBassLine(project){
 if(project.tracks.some(isBass))return;
 const source=project.tracks.filter(t=>isMelodic(t)&&isChordal(t)).sort((a,b)=>meanPitch(a)-meanPitch(b))[0];if(!source)return;
 const scale=scaleOf(project),track={id:uid(),name:'BASSE · LIGNE COMPOSÉE',type:'bass',color:'#8fa7c4',volume:-9,pan:0,mute:false,solo:false,clips:[]};
 ensurePlugins(track);
 for(const original of source.clips){
  const block=Math.floor(original.start/4+1e-6),bars=Math.round(original.length),notes=[];
  for(let bar=0;bar<bars;bar++){
   const inBar=(original.notes||[]).filter(n=>n.step>=bar*16&&n.step<bar*16+16);if(!inBar.length)continue;
   const first=Math.min(...inBar.map(n=>n.step)),low=Math.min(...inBar.filter(n=>n.step<first+1).map(n=>n.midi)),root=36+((low%12)+12)%12-(((low%12)+12)%12>7?12:0),fifth=scale.includes((root+7)%12)?root+7:root,at=bar*16;
   if(block===0)notes.push({id:uid(),step:at,midi:root,len:14,velocity:.62});
   else notes.push({id:uid(),step:at,midi:root,len:3,velocity:.82},{id:uid(),step:at+6,midi:root,len:1.5,velocity:.6},{id:uid(),step:at+8,midi:root,len:3,velocity:.74},{id:uid(),step:at+12,midi:root+12,len:1.5,velocity:.56},{id:uid(),step:at+14,midi:fifth,len:1.6,velocity:.62});
  }
  if(notes.length)track.clips.push({id:uid(),name:baseName(original.name).replace(/^.*?·\s*/,'')+' · BASSE',start:block*4,length:4,patternSteps:64,notes});
 }
 if(!track.clips.length)return;
 // Placed after the last instrument, before voices and audio tracks.
 const at=project.tracks.findIndex(t=>isVoice(t));project.tracks.splice(at<0?project.tracks.length:at,0,track);
}
export function arrangePublicDemoSong(project,kind){
 if(!project||!Array.isArray(project.tracks))throw Error('Démo invalide.');
 if(project.demoSong)return project;
 if(project.bars===16&&SONG_LAYOUTS[kind]){if((project.sections||[]).length!==4)throw Error('Démo de 16 mesures en quatre sections requise.');ensureBassLine(project);expand(project,kind);project.demoRevision=9;}
 else if(!project.fullSong)return project;
 compose(project,kind);
 project.fullSong=true;project.demoSong=1;
 return project;
}

// ---------------------------------------------------------------- 3. Production
const baseType=id=>String(id).split('__')[0];
function insert(track,type,params={}){
 ensurePlugins(track);
 const existing=track.inserts.find(id=>id&&baseType(id)===type&&track.effects[id]?.enabled);if(existing)return existing;
 const index=track.inserts.indexOf(null);if(index<0)return null;
 const id=placeInsert(track,index,type);Object.assign(track.effects[id],params,{enabled:true});return id;
}
function curve(track,key,points){
 if(!key)return;
 track.automation??={mode:'read',curves:{}};track.automation.mode='read';track.automation.curves??={};
 const unique=new Map();for(const [bar,value] of points)unique.set(Math.round(bar*960)/960,value);
 track.automation.curves[key]=[...unique].sort((a,b)=>a[0]-b[0]).map(([bar,value])=>({bar,value}));
}
// Creative chains by style. Every choice is level-safe: time, modulation and filter effects, or parallel mixes.
const STYLE=Object.freeze({
 trapFamily:{bass:['forgeheat',{crossover:220,lowDrive:6,highDrive:4,mix:.3,output:-1}],keys:['forgetremor',{depth:.3,rate:5,shape:0,width:.7}],lead:['forgeshards',{pitch:12,splice:260,recycle:.2,mix:.12}],drums:['forgepunch',{attack:3,sustain:-2,output:-1}]},
 rage:{bass:['forgeheat',{crossover:260,lowDrive:9,highDrive:6,mix:.35,output:-1.5}],keys:['forgeflange',{rate:.18,depth:.6,feedback:.35,mix:.28}],lead:['forgecrush',{crush:.3,crunch:.25,darkness:.15,mix:.22,output:-6}],drums:['forgepunch',{attack:4,sustain:-3,output:-1}]},
 funk:{bass:['forgeheat',{crossover:200,lowDrive:7,highDrive:3,mix:.3,output:-1}],keys:['forgecrush',{crush:.25,crunch:.2,darkness:.1,mix:.18,output:-6}],lead:['relay',{beats:.75,feedback:.3,mix:.14}],drums:['forgepunch',{attack:4,sustain:-2,output:-1}]},
 afro:{bass:['forgelow',{frequency:80,harmonics:-10,character:.3}],keys:['sway',{rate:1.8,depth:.28,pan:.55,mix:1}],lead:['relay',{beats:.75,feedback:.32,mix:.16}],drums:['forgepunch',{attack:2.5,sustain:-1,output:-.5}]},
 rnb:{bass:['forgelow',{frequency:75,harmonics:-9,character:.4}],keys:['orbit',{rate:.3,depth:.4,width:1,mix:.28}],lead:['forgelofi',{noise:.08,crackle:.05,wobble:.35,distort:.08,tone:9000,mix:.35}],drums:['harditape',{drive:3,tone:9000,mix:.3,output:-1}]},
 rock:{bass:['forgeheat',{crossover:300,lowDrive:5,highDrive:5,mix:.3,output:-1}],keys:['orbit',{rate:.45,depth:.3,width:1,mix:.22}],lead:['slap',{time:110,feedback:.14,mix:.16}],drums:['forgepunch',{attack:4,sustain:1,output:-1.5}]},
 pop:{bass:['forgelow',{frequency:85,harmonics:-10,character:.3}],keys:['orbit',{rate:.35,depth:.3,width:1,mix:.2}],lead:['forgeshards',{pitch:12,splice:300,recycle:.15,mix:.1}],drums:['forgepunch',{attack:3,sustain:-1,output:-1}]},
 rumba:{bass:['forgelow',{frequency:80,harmonics:-11,character:.25}],keys:['sway',{rate:2.2,depth:.22,pan:.5,mix:1}],lead:['slap',{time:95,feedback:.12,mix:.15}],drums:['forgepunch',{attack:2,sustain:-1,output:-.5}]}
});
const styleFor=kind=>STYLE[kind==='rage'?'rage':kind==='funk'?'funk':/afro/.test(kind)?'afro':/rnb/.test(kind)?'rnb':kind==='rock'?'rock':kind==='pop'?'pop':kind==='rumba'?'rumba':'trapFamily'];
// Sung parts written as one bar group get a second line: the answer enters later and breathes before the next phrase,
// and from the second verse on the voice leaves the first bar to the band.
function varyVoices(project,sections){
 for(const track of project.tracks){
  if(track.type!=='wlvox')continue;
  for(const clip of track.clips){
   const s=sectionAt(sections,clip.start);if(!s||!clip.notes?.length||steps(clip)<64)continue;
   const b=Math.floor((clip.start-s.start)/4+1e-6);
   if(b%2===1){
    for(const n of clip.notes)if((n.step>=16&&n.step<32)||(n.step>=48&&n.step<62)){n.step+=2;n.len=Math.max(.5,Math.min(n.len,64-n.step));}
    const ordered=[...clip.notes].sort((a,c)=>a.step-c.step);if(ordered.length>3)clip.notes=clip.notes.filter(n=>n!==ordered.at(-1));
   }else if(s.kind==='verse'&&s.occurrence>=1){const kept=clip.notes.filter(n=>n.step>=16);if(kept.length>=2)clip.notes=kept;}
  }
 }
}
export function producePublicDemoSong(project,kind){
 if(!project?.demoSong||project.demoProduction===1)return project;
 varyVoices(project,sectionsOf(project));
 const sections=sectionsOf(project),end=project.bars,style=styleFor(kind);
 const bus=id=>project.tracks.find(t=>t.id===id),drumBus=bus('demobusdrums'),musicBus=bus('demobusmusic'),bassBus=bus('demobusbass');
 const melodic=project.tracks.filter(isMelodic),bass=project.tracks.find(isBass);
 const lead=[...melodic].filter(t=>!isChordal(t)).sort((a,b)=>meanPitch(b)-meanPitch(a))[0]||null;
 const keys=[...melodic].filter(t=>isChordal(t)&&t!==lead).sort((a,b)=>allNotes(b).length-allNotes(a).length)[0]||melodic.find(t=>t!==lead)||null;
 const pad=[...melodic].filter(t=>t!==lead&&t!==keys).sort((a,b)=>{const len=t=>{const n=allNotes(t);return n.reduce((s,x)=>s+x.len,0)/n.length;};return len(b)-len(a);})[0]||null;
 // Colour: one signature plugin per role.
 if(drumBus)insert(drumBus,...style.drums);
 if(bass)insert(bass,...style.bass);
 if(keys)insert(keys,...style.keys);
 if(lead)insert(lead,...style.lead);
 // Movement written as automation, the way it would be drawn by hand.
 if(musicBus){
  const id=insert(musicBus,'sculpt',{highpass:20,cutoff:18000,resonance:.7}),points=[[0,18000]];
  for(const s of sections){
   const a=s.start,b=s.start+s.length;
   // Moves you can hear without emptying a thin section: the filter never closes below the body of the instruments.
   if(s.kind==='intro')points.push([a,1500],[a+s.length*.6,7000],[b-.02,18000]);
   else if(s.kind==='bridge')points.push([a,18000],[a+.5,2600],[b-2,3200],[b-.05,18000]);
   else if(s.kind==='outro')points.push([a,18000],[b-2,2400],[b,900]);
   else points.push([a,18000]);
  }
  curve(musicBus,id&&id+':cutoff',points);
 }
 if(drumBus){
  // Before each chorus the low end of the drums is filtered away for a bar, then lands on the downbeat.
  const id=insert(drumBus,'sculpt',{highpass:20,cutoff:18000,resonance:.5}),points=[[0,20]];
  for(const s of sections)if(s.next==='chorus'&&s.kind!=='chorus'){const b=s.start+s.length;points.push([b-1,20],[b-.03,380],[b,20]);}
  if(points.length>1)curve(drumBus,id&&id+':highpass',points);
 }
 if(lead){
  // Echo throws: the delay opens on the last bar of a phrase and closes on the next downbeat.
  const id=insert(lead,'echo',{mix:0,feedback:.38,division:.75,tone:6500}),base=id?lead.effects[id].mix||0:0,open=Math.min(.6,base+.3),points=[[0,base]];
  for(const s of sections){if(s.kind!=='verse'&&s.kind!=='chorus')continue;for(let bar=s.start+8;bar<=s.start+s.length;bar+=8){if(bar>end)break;points.push([bar-1,base],[bar-.5,open],[bar-.02,open],[Math.min(end,bar+.25),base]);}}
  if(points.length>1)curve(lead,id&&id+':mix',points);
 }
 if(pad||keys){
  // The bridge opens the reverb on the sustained part.
  const target=pad||keys,id=insert(target,'aura',{mix:.08,decay:2.6,preDelay:18,tone:9000}),base=target.effects[id]?.mix??.08,points=[[0,base]];
  for(const s of sections)if(s.kind==='bridge'||s.kind==='outro'){const a=s.start,b=s.start+s.length;points.push([a,base],[a+1,Math.min(.5,base+.26)],[b-1,Math.min(.5,base+.26)],[b,s.kind==='outro'?Math.min(.55,base+.32):base]);}
  if(points.length>1)curve(target,id&&id+':mix',points);
 }
 // A fader ride, as on a console: where the kick and the bass are out, the music bus comes up so the quiet
 // sections stay present; it is back at its level when the rhythm section returns.
 const rides=[];
 if(musicBus){
  const drums=project.tracks.find(isDrums),basses=project.tracks.filter(isBass),level=musicBus.volume||0;
  const playing=(t,a,b,test)=>!!t&&t.clips.some(c=>c.start<b-1e-6&&c.start+c.length>a+1e-6&&test(c));
  let current=0;
  for(const s of sections)for(let a=s.start;a<s.start+s.length;a+=4){
   const b=Math.min(a+4,s.start+s.length),kick=playing(drums,a,b,c=>(c.pattern?.kick||[]).some(Boolean)),low=basses.some(t=>playing(t,a,b,c=>c.notes?.length>0));
   const lift=s.kind==='verse'||s.kind==='chorus'?0:!kick&&!low?10:!low?5:0;
   if(lift!==current){rides.push([Math.max(0,a-.02),level+current],[a+.25,level+lift]);current=lift;}
  }
  if(rides.length&&rides[0][0]>0)rides.unshift([0,level]);
 }
 // The ending fades on the group buses over the last two bars.
 for(const group of [drumBus,bassBus,musicBus,bus('demobusvocals')]){
  if(!group)continue;const level=group.volume||0,held=group===musicBus&&rides.length?rides.at(-1)[1]:level;
  curve(group,'volume',[...(group===musicBus&&rides.length?rides.filter(([bar])=>bar<end-2):[[0,level]]),[end-2,held],[end-.5,held-14],[end,-48]]);
 }
 project.demoProduction=1;
 return project;
}
// What the session shows for itself: used by tests and by the opening message.
export function songSummary(project){
 const fx=new Set(project.tracks.flatMap(t=>(t.inserts||[]).filter(id=>id&&t.effects?.[id]?.enabled).map(baseType)));
 return {bars:project.bars,seconds:project.bars*240/project.bpm,sections:(project.sections||[]).length,plugins:fx.size,automation:project.tracks.reduce((n,t)=>n+Object.keys(t.automation?.curves||{}).length,0)};
}
