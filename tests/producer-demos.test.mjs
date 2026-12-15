import test from 'node:test';
import assert from 'node:assert/strict';
import {PRODUCER_DEMOS,producerDemoSections,producerDemoStyle,createProducerDemoSession,producerDemoPart} from '../dist/producer-demos.js';
import {PRODUCER_BANKS,PRODUCER_ROLES} from '../dist/producer-banks.js';
import {producerGroove,producerDrumClip} from '../dist/producer-grooves.js';
import {DRUM_VOICES,effectType} from '../dist/plugins.js';
import {INSTRU_PRESETS,instruValues} from '../dist/instru-presets.js';
import {songSummary} from '../dist/demo-song-composer.js';
import {upgradeProject} from '../dist/project-upgrade.js';
import {DSP_REVISION} from '../dist/filter-q.js';
import {producerVocalChain} from '../dist/producer-vocals.js';

const sum=row=>row.reduce((a,b)=>a+b,0);
const build=code=>{const bank=PRODUCER_BANKS.find(b=>b.code===code),p=createProducerDemoSession(code),sections=producerDemoSections(code);
 const clip=(t,s)=>t.clips.find(c=>c.start===s.start),playing=s=>p.tracks.filter(t=>clip(t,s));
 const of=(role,kit=false)=>p.tracks.filter((t,i)=>bank.patches[i]&&bank.patches[i].role===role&&(bank.patches[i].type==='drums')===kit);
 return {bank,p,sections,clip,playing,kit:p.tracks.find(t=>t.type==='drums'),bass:of('bass')[0],lead:of('melody')[0],pads:of('space'),style:producerDemoStyle(code)};};

test('one demo production per bank, in five song forms and with distinct arrangements',()=>{
 assert.deepEqual(Object.keys(PRODUCER_DEMOS),PRODUCER_BANKS.map(b=>b.code));
 const forms=new Set(),arrangements=new Set();
 for(const bank of PRODUCER_BANKS){
  const d=PRODUCER_DEMOS[bank.code],g=producerGroove(bank.code),sections=producerDemoSections(bank.code),style=producerDemoStyle(bank.code);
  forms.add(style.form);arrangements.add(JSON.stringify([style.form,style.intro,style.verse,style.drop,style.lift,style.ending]));
  assert.equal(d.label,bank.name);assert.equal(d.bpm,g.bpm);assert.equal(d.bars,sections.at(-1).start+sections.at(-1).length);assert.equal(d.seconds,Math.round(d.bars*240/g.bpm));
  assert.ok(d.seconds>=55&&d.seconds<=120,bank.code+' lasts about one to two minutes ('+d.seconds+' s)');assert.ok(d.description.includes(bank.model)&&d.description.includes(g.key));assert.equal(d.form,style.formLabel);
  // contiguous sections of even length, starting with an intro and ending with an outro
  let at=0;for(const s of sections){assert.equal(s.start,at,bank.code+' '+s.name);assert.equal(s.length%2,0);at+=s.length;}
  assert.equal(sections[0].kind,'INTRO');assert.equal(sections.at(-1).kind,'OUTRO');assert.equal(new Set(sections.map(s=>s.name)).size,sections.length);
  const hooks=sections.filter(s=>s.kind==='REFRAIN');assert.ok(hooks.length>=2,bank.code);assert.equal(hooks[0].hook,1);assert.equal(hooks.at(-1).hook,3);for(const h of hooks.slice(1,-1))assert.equal(h.hook,2);
  assert.ok(sections.some(s=>s.kind==='COUPLET'));for(const [i,s] of sections.entries())assert.equal(s.beforeHook,sections[i+1]?.kind==='REFRAIN');
 }
 assert.equal(forms.size,5);assert.ok(arrangements.size>=16,'only '+arrangements.size+' distinct arrangements');
 assert.deepEqual(producerDemoSections('NOIR').map(s=>[s.name,s.start,s.length]),[['INTRO',0,4],['REFRAIN 1',4,8],['COUPLET',12,8],['REFRAIN 2',20,8],['PONT',28,4],['REFRAIN 3',32,8],['OUTRO',40,4]]);
 assert.deepEqual(producerDemoSections('PARIS').map(s=>s.kind),['INTRO','COUPLET','PRE','REFRAIN','COUPLET','PRE','REFRAIN','OUTRO']);
 assert.equal(producerDemoSections('TRAP'),null);assert.equal(producerDemoStyle('toString'),null);
 assert.throws(()=>createProducerDemoSession('TRAP'),/inconnue/);assert.throws(()=>createProducerDemoSession('toString'),/inconnue/);
});

test('each production is a complete, valid project built from its bank only',()=>{
 for(const bank of PRODUCER_BANKS){
  const {p,sections}=build(bank.code),g=producerGroove(bank.code),sounds=p.tracks.filter(t=>t.type!=='audio');
  // a current-engine session: opening it must not re-stage its faders as for an old project
  {const opened=structuredClone(p);upgradeProject(opened,new Map());assert.deepEqual(opened.tracks.map(t=>t.volume),p.tracks.map(t=>t.volume),bank.code+' faders move on open');assert.equal(p.dspRevision,DSP_REVISION);}
  assert.equal(p.bpm,g.bpm);assert.equal(p.bars,PRODUCER_DEMOS[bank.code].bars);assert.equal(p.pianoKey,g.root%12);assert.equal(p.producerBank,bank.code);
  assert.deepEqual(p.sections,sections.map(({name,start,length})=>({name,start,length})));
  assert.equal(sounds.length,bank.patches.length);
  // the empty vocal tracks arrive with the bank's vocal chains, VOX TUNE in the song's key
  const voices=p.tracks.filter(t=>t.type==='audio');assert.deepEqual(voices.map(t=>[t.name,t.clips.length]),[['LEAD VOX (vide)',0],['BACKS (vide)',0],['ADLIBS (vide)',0]]);
  for(const [i,role] of ['lead','backs','adlibs'].entries()){
   const t=voices[i],live=t.inserts.filter(Boolean);assert.deepEqual(live.map(effectType),producerVocalChain(bank.code,role).map(s=>s.id));
   const tune=t.effects[live.find(id=>effectType(id)==='voxtune')];assert.equal(tune.enabled,true);assert.equal(tune.key,g.root%12,bank.code+' VOX TUNE key');
  }
  assert.equal(new Set(p.tracks.map(t=>t.id)).size,p.tracks.length);
  for(const [i,patch] of bank.patches.entries()){
   const t=sounds[i],preset=INSTRU_PRESETS.find(x=>x.bank===bank.code&&x.type===patch.type&&x.name===patch.name);
   assert.equal(t.type,patch.type);assert.deepEqual(t.instrument,instruValues(preset.id));
   assert.deepEqual(t.inserts.filter(Boolean).map(effectType),bank.mix[patch.role].map(s=>s.id),bank.code+' · '+patch.name);
   assert.ok(t.clips.length>0,bank.code+' · '+patch.name+' never plays');assert.ok(t.volume<=12&&t.volume>=-24&&Number.isInteger(t.volume*2),bank.code+' · '+patch.name+' fader '+t.volume);assert.ok(Math.abs(t.pan)<=.45);
   if(patch.role==='bass'||patch.type==='drums')assert.equal(t.pan,0,bank.code+' · '+patch.name+' stays centred');
   for(const c of t.clips){
    assert.ok(sections.some(s=>s.start===c.start&&s.length===c.length));assert.equal(c.patternSteps,c.length*16);
    if(patch.type==='drums'){
     assert.deepEqual(Object.keys(c.pattern),Object.keys(DRUM_VOICES));assert.ok(Object.values(c.pattern).some(row=>row.some(Boolean)),'no empty drum clip');
     for(const row of Object.values(c.pattern)){assert.equal(row.length,c.patternSteps);for(const v of row)assert.ok(v>=0&&v<=1);}
     for(const h of c.hits||[])assert.ok(h.step>0&&h.step<c.patternSteps&&h.velocity>0&&h.velocity<=1);
    }else{
     assert.ok(c.notes.length>0);assert.equal(new Set(c.notes.map(n=>n.id)).size,c.notes.length);
     for(const n of c.notes)assert.ok(Number.isInteger(n.midi)&&n.midi>=24&&n.midi<=100&&n.step>=0&&n.len>0&&n.step+n.len<=c.patternSteps&&n.velocity>0&&n.velocity<=1,bank.code+' · '+patch.name+' '+JSON.stringify(n));
    }
   }
  }
  assert.deepEqual(p.mastering.inserts.filter(Boolean),['vectoreq','circuitbus','vectorlimit']);assert.equal(p.mastering.vectorlimit.ceiling,-1);assert.equal(p.mastering.bypass,false);
  const song=songSummary(p);assert.equal(song.sections,sections.length);assert.ok(song.plugins>=8,bank.code+' uses '+song.plugins+' different mix plug-ins');
  const again=createProducerDemoSession(bank.code);assert.notEqual(again.tracks[0].id,p.tracks[0].id);
  again.tracks[0].clips[0].start=99;assert.notEqual(createProducerDemoSession(bank.code).tracks[0].clips[0].start,99);
 }
});

test('every arrangement builds: the 808 waits for a verse or refrain, later refrains add layers, every section has harmony',()=>{
 for(const bank of PRODUCER_BANKS){
  const {p,sections,clip,playing,kit,bass,lead}=build(bank.code),count=s=>playing(s).length;
  const hooks=sections.filter(s=>s.kind==='REFRAIN'),intro=sections[0],outro=sections.at(-1);
  assert.equal(clip(bass,intro),undefined,bank.code+' intro has no 808');for(const s of sections)if(['PONT','PRE','OUTRO'].includes(s.kind))assert.equal(clip(bass,s),undefined,bank.code+' '+s.name+' has no 808');
  for(const s of sections)if(['REFRAIN','COUPLET'].includes(s.kind))assert.ok(clip(bass,s)&&clip(kit,s),bank.code+' '+s.name);
  for(const s of sections)if(['INTRO','PONT','PRE'].includes(s.kind)&&clip(kit,s))assert.equal(sum(clip(kit,s).pattern.kick),0,bank.code+' '+s.name+' has no kick');
  assert.ok(count(hooks.at(-1))>count(hooks[0]),bank.code+' last refrain adds layers');for(let i=1;i<hooks.length;i++)assert.ok(count(hooks[i])>=count(hooks[i-1]),bank.code+' refrains never thin out');
  assert.ok(count(hooks.at(-1))>=Math.max(...sections.map(count)),bank.code+' last refrain is the fullest');
  assert.ok(count(intro)<count(hooks[0])&&count(outro)<count(hooks[0]),bank.code);
  for(const s of sections){
   const harmony=playing(s).filter(t=>{const patch=bank.patches[p.tracks.indexOf(t)];return patch&&patch.type!=='drums'&&patch.role!=='bass'&&patch.role!=='drums';});
   assert.ok(harmony.length>0,bank.code+' '+s.name+' has no melodic or harmonic part');
  }
  // the motif answers itself in the first refrain: every other two-bar cell ends differently
  const notes=clip(lead,hooks[0]).notes,cell=k=>notes.filter(n=>n.step>=k*32&&n.step<(k+1)*32).map(n=>n.midi);
  assert.deepEqual(cell(0),cell(2));assert.notDeepEqual(cell(0),cell(1));assert.deepEqual(cell(0).slice(0,-1),cell(1).slice(0,-1));
  // refrain drums are the bank's pattern
  const hook=clip(kit,hooks[0]).pattern,base=producerDrumClip(bank.code).pattern;assert.deepEqual(hook.kick.slice(0,32),base.kick);assert.deepEqual(hook.clap.slice(32,56),base.clap.slice(0,24));
 }
});

test('style choices are audible in the notes: intros, verses, drops, lifts, rises and endings',()=>{
 for(const bank of PRODUCER_BANKS){
  const {sections,clip,kit,bass,lead,pads,style}=build(bank.code),intro=sections[0],outro=sections.at(-1),hooks=sections.filter(s=>s.kind==='REFRAIN'),verse=sections.find(s=>s.kind==='COUPLET'),base=producerDrumClip(bank.code).pattern;
  // intro
  if(style.intro==='drums'){assert.ok(sum(clip(kit,intro).pattern.hat.slice(0,16))>0,bank.code+' drums open the song');for(const pad of pads)assert.equal(clip(pad,intro),undefined,bank.code+' drum intro has no pad');assert.ok(clip(lead,intro));}
  if(style.intro==='pad'){assert.equal(clip(kit,intro),undefined,bank.code+' pad intro has no kit');assert.ok(clip(pads[0],intro));assert.ok(clip(lead,intro).notes[0].step>=intro.length*4,bank.code+' motif joins halfway');}
  if(style.intro==='melody'){const hat=clip(kit,intro).pattern.hat,steps=intro.length*16;assert.equal(sum(hat.slice(0,steps-32)),0,bank.code+' hats wait');assert.ok(sum(hat.slice(steps-32))>0);assert.equal(clip(lead,intro).notes[0].step,0);}
  // verse
  const v=clip(kit,verse).pattern;
  if(style.verse==='nohat'){assert.equal(sum(v.hat),0);assert.deepEqual(v.rim.slice(0,32),base.rim);}
  if(style.verse==='half'){assert.ok(v.hat.every((x,i)=>!x||i%4===0),bank.code+' verse hats on the beats');assert.ok(sum(v.hat)>0);assert.equal(clip(kit,verse).hits,undefined);}
  if(style.verse==='full')assert.deepEqual(v.hat.slice(0,32),base.hat);
  assert.equal(sum(v.open.slice(0,-8))+sum(v.shaker),0,bank.code+' verse has no open hat or shaker');
  // ending of each section that leads into a refrain
  for(const s of sections.filter(s=>s.beforeHook)){
   const steps=s.length*16,k=clip(kit,s);
   if(s.kind==='PRE'){const c=k.pattern.clap;assert.equal(sum(k.pattern.kick),0);assert.ok(c.slice(-16).every(Boolean),bank.code+' rise ends in sixteenth claps');assert.ok(c.slice(0,16).filter(Boolean).length===4&&c.at(-1)>c[0]);continue;}
   if(style.drop&&s.kind!=='INTRO'){
    for(const row of Object.values(k.pattern))assert.equal(sum(row.slice(-8)),0,bank.code+' '+s.name+' stops before the refrain');
    for(const t of [bass,lead,...pads]){const c=clip(t,s);if(c)for(const n of c.notes)assert.ok(n.step+n.len<=steps-8,bank.code+' '+s.name+' note rings into the stop');}
   }else if(k)assert.deepEqual(k.pattern.clap.slice(-4),[.4,.55,.7,.9],bank.code+' '+s.name+' ends on a clap roll');
  }
  // a refrain that leads to a verse keeps its roll, and the 808 its pickup, when nothing stops
  const first=hooks[0];if(!(style.drop&&first.beforeHook)){assert.deepEqual(clip(kit,first).pattern.clap.slice(-4),[.4,.55,.7,.9]);const low=clip(bass,first).notes.at(-1);assert.equal(low.step,first.length*16-2);assert.equal(low.midi,producerGroove(bank.code).root+12);}
  // lift
  const last=clip(kit,hooks.at(-1)).pattern.hat,half=last.length/2,filled=last.slice(half,-8).filter(Boolean).length;
  if(style.lift)assert.equal(filled,half-8,bank.code+' sixteenth hats in the last refrain');else assert.ok(filled<half-8||base.hat.every(Boolean),bank.code+' no lift');
  // ending
  const tail=(outro.length/2-1)*32,end=t=>clip(t,outro)?.notes.filter(n=>n.step>=tail)||[];
  if(style.ending==='cut'){assert.ok(clip(kit,outro).pattern.kick[tail]>0&&clip(kit,outro).pattern.clap[tail]>0,bank.code+' last hit');for(const n of end(lead)){assert.equal(n.step,tail);assert.equal(n.len,2);}}
  if(style.ending==='ring'){assert.equal(clip(kit,outro),undefined);assert.ok(end(lead).every(n=>n.step<tail+16)&&end(lead).length>0);}
  if(style.ending==='fade'){assert.equal(clip(kit,outro),undefined);assert.ok(end(pads[0]).length>0,bank.code+' pad carries the end');assert.ok(end(lead).every(n=>n.step<tail+16));if(outro.length>2)assert.equal(end(lead).length,0);}
 }
});

test('part assignment by role, rank and section',()=>{
 const s=(code,name)=>producerDemoSections(code).find(x=>x.name===name);
 assert.equal(producerDemoPart('bass',0,s('NOIR','COUPLET')),0);assert.equal(producerDemoPart('bass',1,s('NOIR','REFRAIN 1')),null);assert.equal(producerDemoPart('bass',1,s('NOIR','REFRAIN 2')),1);
 assert.equal(producerDemoPart('melody',0,s('NOIR','COUPLET')),null);assert.equal(producerDemoPart('melody',0,s('NOIR','COUPLET'),true),2,'a bank with one melodic sound keeps a sparse line in the verse');
 assert.equal(producerDemoPart('melody',0,s('GANG','COUPLET 1')),null);assert.equal(producerDemoPart('melody',0,s('GANG','COUPLET 2')),2,'the second verse brings the sparse line back');
 assert.equal(producerDemoPart('melody',0,s('PARIS','MONTÉE 1')),2);assert.equal(producerDemoPart('space',0,s('PARIS','MONTÉE 1')),0);assert.equal(producerDemoPart('bass',0,s('PARIS','MONTÉE 1')),null);
 assert.equal(producerDemoPart('melody',1,s('NOIR','COUPLET')),1);assert.equal(producerDemoPart('melody',2,s('NOIR','PONT')),2);assert.equal(producerDemoPart('melody',3,s('NOIR','REFRAIN 2')),null);
 // with two refrains the second one is already the full one
 assert.equal(producerDemoPart('melody',2,s('CHURCH','REFRAIN 2')),2);assert.equal(producerDemoPart('melody',3,s('CHURCH','REFRAIN 2')),3);
 assert.equal(producerDemoPart('space',0,s('NOIR','PONT')),0);assert.equal(producerDemoPart('space',2,s('NOIR','COUPLET')),2);assert.equal(producerDemoPart('drums',1,s('NOIR','REFRAIN 3')),1);assert.equal(producerDemoPart('drums',0,s('NOIR','INTRO')),null);
 for(const bank of PRODUCER_BANKS)for(const role of Object.keys(PRODUCER_ROLES))for(let rank=0;rank<6;rank++)assert.ok(producerDemoSections(bank.code).some(x=>producerDemoPart(role,rank,x)!==null),bank.code+' '+role+' '+rank+' never plays');
});
