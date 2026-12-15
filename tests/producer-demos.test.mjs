import test from 'node:test';
import assert from 'node:assert/strict';
import {PRODUCER_DEMOS,PRODUCER_DEMO_SECTIONS,PRODUCER_DEMO_BARS,createProducerDemoSession,producerDemoPart} from '../dist/producer-demos.js';
import {PRODUCER_BANKS,PRODUCER_ROLES} from '../dist/producer-banks.js';
import {producerGroove,producerDrumClip} from '../dist/producer-grooves.js';
import {INSTRUMENTS,DRUM_VOICES,effectType} from '../dist/plugins.js';
import {INSTRU_PRESETS,instruValues} from '../dist/instru-presets.js';
import {songSummary} from '../dist/demo-song-composer.js';
import {upgradeProject} from '../dist/project-upgrade.js';
import {DSP_REVISION} from '../dist/filter-q.js';
import {producerVocalChain} from '../dist/producer-vocals.js';

const section=name=>PRODUCER_DEMO_SECTIONS.find(s=>s.name===name);
const playing=(project,s)=>project.tracks.filter(t=>t.clips.some(c=>c.start===s.start));

test('one demo production per bank, with a seven-section form',()=>{
 assert.deepEqual(Object.keys(PRODUCER_DEMOS),PRODUCER_BANKS.map(b=>b.code));
 assert.deepEqual(PRODUCER_DEMO_SECTIONS.map(s=>[s.name,s.start,s.length]),[['INTRO',0,4],['REFRAIN 1',4,8],['COUPLET',12,8],['REFRAIN 2',20,8],['PONT',28,4],['REFRAIN 3',32,8],['OUTRO',40,4]]);
 assert.equal(PRODUCER_DEMO_BARS,44);
 for(const bank of PRODUCER_BANKS){
  const d=PRODUCER_DEMOS[bank.code],g=producerGroove(bank.code);
  assert.equal(d.label,bank.name);assert.equal(d.bpm,g.bpm);assert.equal(d.seconds,Math.round(44*240/g.bpm));assert.ok(d.seconds>=60&&d.seconds<=120,bank.code+' lasts one to two minutes');
  assert.ok(d.description.includes(bank.model)&&d.description.includes(g.key));
 }
 assert.throws(()=>createProducerDemoSession('TRAP'),/inconnue/);assert.throws(()=>createProducerDemoSession('toString'),/inconnue/);
});

test('each production is a complete, valid project built from its bank only',()=>{
 for(const bank of PRODUCER_BANKS){
  const p=createProducerDemoSession(bank.code),g=producerGroove(bank.code),sounds=p.tracks.filter(t=>t.type!=='audio');
  // a current-engine session: opening it must not re-stage its faders as for an old project
  {const opened=structuredClone(p);upgradeProject(opened,new Map());assert.deepEqual(opened.tracks.map(t=>t.volume),p.tracks.map(t=>t.volume),bank.code+' faders move on open');assert.equal(p.dspRevision,DSP_REVISION);}
  assert.equal(p.bpm,g.bpm);assert.equal(p.bars,44);assert.equal(p.pianoKey,g.root%12);assert.equal(p.producerBank,bank.code);assert.equal(p.sections.length,7);
  assert.equal(sounds.length,bank.patches.length);assert.deepEqual(p.tracks.filter(t=>t.type==='audio').map(t=>t.clips.length),[0,0,0]);
  // the empty vocal tracks arrive with the bank's vocal chains, VOX TUNE in the song's key
  const voices=p.tracks.filter(t=>t.type==='audio');assert.deepEqual(voices.map(t=>t.name),['LEAD VOX (vide)','BACKS (vide)','ADLIBS (vide)']);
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
    assert.ok(PRODUCER_DEMO_SECTIONS.some(s=>s.start===c.start&&s.length===c.length));assert.equal(c.patternSteps,c.length*16);
    if(patch.type==='drums'){
     assert.deepEqual(Object.keys(c.pattern),Object.keys(DRUM_VOICES));
     for(const row of Object.values(c.pattern)){assert.equal(row.length,c.patternSteps);for(const v of row)assert.ok(v>=0&&v<=1);}
     for(const h of c.hits||[])assert.ok(h.step>0&&h.step<c.patternSteps&&h.velocity>0&&h.velocity<=1);
    }else{
     assert.ok(c.notes.length>0);assert.equal(new Set(c.notes.map(n=>n.id)).size,c.notes.length);
     for(const n of c.notes)assert.ok(Number.isInteger(n.midi)&&n.midi>=24&&n.midi<=100&&n.step>=0&&n.len>0&&n.step+n.len<=c.patternSteps&&n.velocity>0&&n.velocity<=1,bank.code+' · '+patch.name+' '+JSON.stringify(n));
    }
   }
  }
  assert.deepEqual(p.mastering.inserts.filter(Boolean),['vectoreq','circuitbus','vectorlimit']);assert.equal(p.mastering.vectorlimit.ceiling,-1);assert.equal(p.mastering.bypass,false);
  const song=songSummary(p);assert.equal(song.sections,7);assert.ok(song.plugins>=8,bank.code+' uses '+song.plugins+' different mix plug-ins');
  // independent copies
  const again=createProducerDemoSession(bank.code);assert.notEqual(again.tracks[0].id,p.tracks[0].id);
  again.tracks[0].clips[0].start=99;assert.notEqual(createProducerDemoSession(bank.code).tracks[0].clips[0].start,99);
 }
});

test('the arrangement builds: drums drop for intro and bridge, the bass waits for the first hook, the last hook is the fullest',()=>{
 for(const bank of PRODUCER_BANKS){
  const p=createProducerDemoSession(bank.code),count=name=>playing(p,section(name)).length;
  const kit=p.tracks.find(t=>t.type==='drums'),bass=p.tracks.find((t,i)=>bank.patches[i]?.role==='bass');
  const clip=(t,name)=>t.clips.find(c=>c.start===section(name).start);
  assert.equal(clip(kit,'OUTRO'),undefined);assert.equal(clip(bass,'INTRO'),undefined);assert.equal(clip(bass,'PONT'),undefined);assert.ok(clip(bass,'REFRAIN 1')&&clip(bass,'COUPLET'));
  const sum=row=>row.reduce((a,b)=>a+b,0);
  assert.equal(sum(clip(kit,'INTRO').pattern.kick),0,bank.code+' intro has no kick');assert.equal(sum(clip(kit,'PONT').pattern.kick),0,bank.code+' bridge has no kick');
  assert.equal(sum(clip(kit,'INTRO').pattern.hat.slice(0,32)),0,'hats enter for the last two bars of the intro');assert.ok(sum(clip(kit,'INTRO').pattern.hat.slice(32))>0);
  const hook=clip(kit,'REFRAIN 1').pattern,base=producerDrumClip(bank.code).pattern;
  assert.deepEqual(hook.kick.slice(0,32),base.kick);assert.deepEqual(hook.kick.slice(32,64),base.kick);
  assert.deepEqual(hook.clap.slice(-4),[.4,.55,.7,.9],bank.code+' ends its hook on a clap roll');assert.deepEqual(hook.kick.slice(-4),[0,0,0,0]);
  assert.ok(count('REFRAIN 3')>=count('REFRAIN 2')&&count('REFRAIN 3')>count('REFRAIN 1'),bank.code+' hooks '+count('REFRAIN 1')+'/'+count('REFRAIN 2')+'/'+count('REFRAIN 3'));
  assert.ok(count('REFRAIN 3')===Math.max(...PRODUCER_DEMO_SECTIONS.map(s=>count(s.name))),bank.code+' last hook is the fullest');
  assert.ok(count('INTRO')<count('REFRAIN 1')&&count('OUTRO')<count('INTRO')+1&&count('PONT')<count('REFRAIN 2'));
  for(const s of PRODUCER_DEMO_SECTIONS){
   const melodic=playing(p,s).filter(t=>{const patch=bank.patches[p.tracks.indexOf(t)];return patch&&patch.type!=='drums'&&patch.role!=='bass'&&patch.role!=='drums';});
   assert.ok(melodic.length>0,bank.code+' '+s.name+' has no melodic or harmonic part');
  }
  // the motif answers itself: every other two-bar cell ends differently
  const lead=p.tracks.find((t,i)=>bank.patches[i]?.role==='melody'&&bank.patches[i].type!=='drums'),notes=clip(lead,'REFRAIN 1').notes;
  const cell=k=>notes.filter(n=>n.step>=k*32&&n.step<(k+1)*32).map(n=>n.midi);
  assert.deepEqual(cell(0),cell(2));assert.notDeepEqual(cell(0),cell(1));assert.deepEqual(cell(0).slice(0,-1),cell(1).slice(0,-1));
  // the bass turns around into the next section
  const low=clip(bass,'REFRAIN 1').notes.at(-1);assert.equal(low.step,126);assert.equal(low.midi,producerGroove(bank.code).root+12);
 }
});

test('part assignment by role and rank',()=>{
 const s=name=>section(name);
 assert.equal(producerDemoPart('bass',0,s('COUPLET')),0);assert.equal(producerDemoPart('bass',1,s('REFRAIN 1')),null);assert.equal(producerDemoPart('bass',1,s('REFRAIN 2')),1);
 assert.equal(producerDemoPart('melody',0,s('COUPLET')),null);assert.equal(producerDemoPart('melody',0,s('COUPLET'),true),2,'a bank with one melodic sound keeps a sparse line in the verse');
 assert.equal(producerDemoPart('melody',1,s('COUPLET')),1);assert.equal(producerDemoPart('melody',2,s('PONT')),2);assert.equal(producerDemoPart('melody',3,s('REFRAIN 2')),null);
 assert.equal(producerDemoPart('space',0,s('PONT')),0);assert.equal(producerDemoPart('space',2,s('COUPLET')),2);assert.equal(producerDemoPart('drums',1,s('REFRAIN 3')),1);assert.equal(producerDemoPart('drums',0,s('INTRO')),null);
 for(const role of Object.keys(PRODUCER_ROLES))for(let rank=0;rank<6;rank++)assert.ok(PRODUCER_DEMO_SECTIONS.some(x=>producerDemoPart(role,rank,x)!==null),role+' '+rank+' never plays');
});
