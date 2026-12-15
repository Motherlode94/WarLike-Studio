import test from 'node:test';
import assert from 'node:assert/strict';
import {PRODUCER_BANKS,PRODUCER_FOLDERS,producerFactoryPresets,findProducerBank} from '../dist/producer-banks.js';
import {INSTRUMENTS,EFFECTS} from '../dist/plugins.js';
import {FACTORY_PRESETS,matchPreset} from '../dist/bundle.js';
import {INSTRU_PRESETS,instruValues,instruPhrase} from '../dist/instru-presets.js';
import {filterInstruPresets} from '../dist/instru-bank-ui.js';
import {presetFolder,presetFolderSearch} from '../dist/preset-folders.js';
import {filterPresetChoices} from '../dist/plugin-picker.js';
import {createContentTrack} from '../dist/content.js';

const patches=PRODUCER_BANKS.flatMap(bank=>bank.patches.map(patch=>({bank,patch})));

test('twenty producer-style banks hold 180 patches with unique codes, names, one drum kit and at least eight sounds each',()=>{
 assert.equal(PRODUCER_BANKS.length,20);assert.equal(patches.length,180);
 assert.equal(new Set(PRODUCER_BANKS.map(b=>b.code)).size,20);assert.equal(new Set(PRODUCER_BANKS.map(b=>b.name)).size,20);
 for(const bank of PRODUCER_BANKS){
  assert.match(bank.code,/^[A-Z0-9]+$/);assert.ok(bank.name&&bank.model&&bank.style,bank.code);
  assert.ok(bank.patches.length>=8,bank.code+' is too small');assert.equal(bank.patches.filter(p=>p.type==='drums').length,1,bank.code+' needs exactly one kit');
  assert.ok(bank.patches.some(p=>p.category==='Basses'),bank.code+' has no bass');
  assert.ok(new Set(bank.patches.map(p=>p.type)).size>=6,bank.code+' uses too few engines');
  assert.equal(new Set(bank.patches.map(p=>p.name)).size,bank.patches.length,bank.code+' repeats a name');
  assert.equal(findProducerBank(bank.code),bank);
 }
 assert.equal(findProducerBank('TRAP'),null);assert.equal(findProducerBank('toString'),null);
});

test('every patch is a valid, on-grid setting of a registered instrument',()=>{
 for(const {bank,patch} of patches){
  const def=INSTRUMENTS[patch.type],label=bank.code+' / '+patch.name;assert.ok(def,label);assert.ok(patch.description,label);
  for(const [key,value] of Object.entries(patch.values)){
   const c=def.controls.find(c=>c.key===key);assert.ok(c,label+'.'+key);
   assert.ok(Number.isFinite(value)&&value>=c.min&&value<=c.max,label+'.'+key+' out of range');
   assert.ok(Math.abs((value-c.min)/c.step-Math.round((value-c.min)/c.step))<1e-6,label+'.'+key+' off control grid');
  }
 }
});

test('factory banks gain the patches at the end: earlier indices, names and values are untouched',()=>{
 const added=producerFactoryPresets();
 assert.equal(Object.values(added).reduce((n,list)=>n+list.length,0),180);
 for(const [id,list] of Object.entries(added)){
  const bank=FACTORY_PRESETS[id],start=bank.length-list.length;assert.ok(start>0,id);
  assert.deepEqual(bank.slice(start).map(p=>p.name),list.map(p=>p.name));
  for(const p of bank.slice(0,start))assert.equal(PRODUCER_FOLDERS.has(p.name.split('/')[0].trim()),false,id+' · '+p.name);
  for(const [i,p] of list.entries()){
   const stored=bank[start+i];assert.deepEqual(Object.keys(stored.values),INSTRUMENTS[id].controls.map(c=>c.key));
   for(const [key,value] of Object.entries(p.values))assert.equal(stored.values[key],value);
  }
  assert.equal(new Set(bank.map(p=>p.name)).size,bank.length,id+' has a duplicate preset name');
 }
 for(const id of Object.keys(EFFECTS))assert.equal(added[id],undefined);
 added.bass[0].values.body=0;assert.notEqual(producerFactoryPresets().bass[0].values.body,0);assert.notEqual(FACTORY_PRESETS.bass.at(-added.bass.length).values.body,0);
});

test('each patch sounds different from every other factory patch of its engine and is recognised when loaded',()=>{
 for(const id of Object.keys(producerFactoryPresets())){
  const bank=FACTORY_PRESETS[id],sound=p=>JSON.stringify(Object.entries(p.values).filter(([key])=>key!=='output'));
  const seen=new Map();
  for(const [index,p] of bank.entries()){
   const key=sound(p),produced=PRODUCER_FOLDERS.has(p.name.split('/')[0].trim());
   if(produced)assert.equal(seen.has(key),false,id+' · '+p.name+' repeats '+seen.get(key));
   seen.set(key,p.name);
   if(!produced)continue;
   const track=createContentTrack(id);track.instrument={...p.values};
   assert.equal(matchPreset(track,'instrument'),index,id+' · '+p.name);
  }
 }
});

test('preset browsers file the patches in one folder per bank and find them by producer name',()=>{
 for(const {bank,patch} of patches){
  assert.equal(presetFolder(patch.factoryName),'Producteurs · '+bank.name);
  assert.ok(presetFolderSearch(patch.factoryName).includes(bank.model));
 }
 assert.equal(presetFolder('TRAP / Dark Pad'),'Trap');assert.equal(presetFolderSearch('TRAP / Dark Pad'),'Trap');
 assert.equal(presetFolderSearch('Mon preset'),'Général');
 const banks=Object.fromEntries(Object.keys(INSTRUMENTS).map(id=>[id,(FACTORY_PRESETS[id]||[]).map((p,index)=>({...p,index,source:'factory'}))]));
 const metro=filterPresetChoices(INSTRUMENTS,banks,{query:'metro boomin'});
 assert.equal(metro.length,findProducerBank('NOIR').patches.length);assert.ok(metro.every(e=>e.preset.name.startsWith('NOIR / ')));
 assert.equal(filterPresetChoices(INSTRUMENTS,banks,{query:'southside'}).filter(e=>e.preset.name.startsWith('SIDE / ')).length,findProducerBank('SIDE').patches.length);
 assert.equal(filterPresetChoices(INSTRUMENTS,banks,{query:'general'}).some(e=>e.preset.name==='Clean Sub'),false,'unclassified presets are not matched by their folder label');
});

test('the Instru bank lists every patch with its bank, keeps earlier ids and filters by bank, text and category',()=>{
 const listed=INSTRU_PRESETS.filter(p=>p.bank);assert.equal(listed.length,180);
 for(const type of new Set(INSTRU_PRESETS.map(p=>p.type))){
  const rows=INSTRU_PRESETS.filter(p=>p.type===type),first=rows.findIndex(p=>p.bank);
  if(first>=0)assert.ok(rows.slice(first).every(p=>p.bank),type+': producer sounds must come after the original ones');
  rows.forEach((p,i)=>assert.equal(p.id,type+'-'+(i+1)));
 }
 for(const bank of PRODUCER_BANKS){
  const found=filterInstruPresets('','all',bank.code);
  assert.deepEqual(found.map(p=>p.name).sort(),bank.patches.map(p=>p.name).sort());
  for(const p of found){
   const patch=bank.patches.find(x=>x.name===p.name&&x.type===p.type);assert.ok(patch);
   assert.deepEqual(instruValues(p.id),{...Object.fromEntries(INSTRUMENTS[p.type].controls.map(c=>[c.key,c.default])),...patch.values});
   assert.ok(instruPhrase(p.id).length>0);
  }
 }
 assert.deepEqual(filterInstruPresets('metro boomin').map(p=>p.bank),Array(9).fill('NOIR'));
 assert.equal(filterInstruPresets('808 mafia').length,9);assert.equal(filterInstruPresets('cashmoneyap').length,10);
 assert.ok(filterInstruPresets('808','Basses','GANG').length>=1);
 assert.deepEqual(filterInstruPresets('','Guitares','NOIR'),[]);
 assert.equal(filterInstruPresets('','all','all').length,INSTRU_PRESETS.length);
 assert.equal(filterInstruPresets('','all','UNKNOWN').length,0);
});

// ---------- mix plug-ins ----------
import {PRODUCER_ROLES,PRODUCER_MIX_TEMPLATES,PRODUCER_MASTER_TEMPLATES,PRODUCER_GENRE,producerEffectPresets,producerRole,producerMixId,producerMasterId} from '../dist/producer-banks.js';
import {MIX_TEMPLATES,MASTER_TEMPLATES,TEMPLATE_GENRES,validateTemplate,mixTemplatePreview,masterTemplatePreview,applyMixTemplate,applyMasterTemplate} from '../dist/mix-master-templates.js';
import {MASTER_MODULES} from '../dist/mastering.js';
import {BASE_RACKS,validateRack,matchesTarget} from '../dist/war-rack-core.js';
import {emptyProject} from '../dist/audio.js';
import {ensurePlugins,effectType,INSERT_COUNT} from '../dist/plugins.js';

const onGrid=(c,value)=>Number.isFinite(value)&&value>=c.min&&value<=c.max&&Math.abs((value-c.min)/c.step-Math.round((value-c.min)/c.step))<1e-6;
const TIME_FX=['aura','exospace','echo','relay','alterecho','slap','voxambience','eliananest','forgeshards'];

test('each bank has four role chains and a master chain made of real, on-grid inserts',()=>{
 assert.deepEqual(Object.keys(PRODUCER_ROLES),['bass','melody','space','drums']);
 assert.equal(PRODUCER_MIX_TEMPLATES.length,80);assert.equal(PRODUCER_MASTER_TEMPLATES.length,20);
 for(const bank of PRODUCER_BANKS){
  for(const role of Object.keys(PRODUCER_ROLES)){
   const stages=bank.mix[role],label=bank.code+'.'+role;
   assert.ok(stages.length>=3&&stages.length<=INSERT_COUNT,label);
   assert.equal(new Set(stages.map(s=>s.id)).size,stages.length,label+' repeats a plug-in');
   for(const s of stages){const def=EFFECTS[s.id];assert.ok(def,label+'.'+s.id);assert.ok(Object.keys(s.values).length>0,label+'.'+s.id+' is all defaults');
    for(const [key,value] of Object.entries(s.values)){const c=def.controls.find(c=>c.key===key);assert.ok(c,label+'.'+s.id+'.'+key);assert.ok(onGrid(c,value),label+'.'+s.id+'.'+key+' = '+value);}}
  }
  assert.equal(bank.mix.bass.some(s=>TIME_FX.includes(s.id)),false,bank.code+': the 808 chain must stay dry');
  assert.ok(bank.mix.space.some(s=>['aura','exospace'].includes(s.id)),bank.code+': pads and strings need a reverb');
  assert.deepEqual(bank.master.map(s=>s.id),['vectoreq','circuitbus','vectorlimit']);
  for(const s of bank.master)for(const [key,value] of Object.entries(s.values)){assert.ok(onGrid(MASTER_MODULES[s.id].controls.find(c=>c.key===key),value),bank.code+'.master.'+s.id+'.'+key);}
  const limit=bank.master[2].values,bus=bank.master[1].values;
  assert.equal(limit.ceiling,-1);assert.ok(limit.drive<=2,bank.code+' master limiter is conservative');assert.ok(bus.ratio<=3&&bus.mix<=.8,bank.code+' master bus is gentle');
  for(const value of Object.values(bank.master[0].values))assert.ok(Math.abs(value)<=1.5,bank.code+' master EQ stays within ±1.5 dB');
 }
 for(const p of patches)assert.equal(p.patch.role,producerRole(p.patch.category));
 assert.equal(producerRole('Basses'),'bass');assert.equal(producerRole('Chœurs'),'space');assert.equal(producerRole('Guitares'),'melody');assert.equal(producerRole('Batteries & percussions'),'drums');
});

test('chains are listed as Mix and Master templates under one genre and apply as one replaceable insert chain',()=>{
 assert.ok(TEMPLATE_GENRES.includes(PRODUCER_GENRE));
 for(const bank of PRODUCER_BANKS){
  for(const role of Object.keys(PRODUCER_ROLES)){
   const t=MIX_TEMPLATES.find(t=>t.id===producerMixId(bank.code,role));assert.ok(t,bank.code+'.'+role);
   assert.equal(t.genre,PRODUCER_GENRE);assert.equal(validateTemplate(t,'mix'),true);assert.ok(mixTemplatePreview(t).startsWith('01 · '));
   assert.ok(t.description.includes(bank.model));
   const track=createContentTrack(role==='drums'?'drums':'lead');ensurePlugins(track);track.volume=-9;track.clips=[{id:'keep',notes:[]}];
   const before=structuredClone(track);applyMixTemplate(track,t,{mode:'replace'});
   const live=track.inserts.filter(Boolean);
   assert.deepEqual(live.map(effectType),bank.mix[role].map(s=>s.id));
   live.forEach((id,i)=>{assert.equal(track.effects[id].enabled,true);for(const [key,value] of Object.entries(bank.mix[role][i].values))assert.equal(track.effects[id][key],value);});
   assert.equal(track.volume,before.volume);assert.deepEqual(track.clips,before.clips);assert.deepEqual(track.instrument,before.instrument);
  }
  const m=MASTER_TEMPLATES.find(t=>t.id===producerMasterId(bank.code));assert.ok(m);assert.equal(validateTemplate(m,'master'),true);assert.ok(masterTemplatePreview(m).includes('VECTOR LIMIT'));
  const project=emptyProject();applyMasterTemplate(project,m);
  assert.deepEqual(project.mastering.inserts.filter(Boolean),['vectoreq','circuitbus','vectorlimit']);assert.equal(project.mastering.vectorlimit.enabled,true);assert.equal(project.mastering.vectorlimit.drive,bank.master[2].values.drive);
 }
 assert.equal(new Set(MIX_TEMPLATES.map(t=>t.id)).size,MIX_TEMPLATES.length);assert.equal(new Set(MASTER_TEMPLATES.map(t=>t.id)).size,MASTER_TEMPLATES.length);
 const search=q=>MIX_TEMPLATES.filter(t=>[t.name,t.genre,t.category,t.description].join(' ').toLocaleLowerCase().includes(q));
 // four instrument chains and three vocal chains per bank
 assert.equal(search('metro boomin').length,7);assert.equal(search('808 mafia').length,7);
});

test('WAR racks offer the chains with the right source: 808 for bass, drums for kits, never for buses or vocals',()=>{
 const lead=createContentTrack('lead'),drums=createContentTrack('drums');
 for(const t of PRODUCER_MIX_TEMPLATES){
  const rack=BASE_RACKS.find(r=>r.id==='mix-'+t.id);assert.ok(rack,t.id);assert.equal(validateRack(rack),true);
  assert.equal(rack.source,({bass:'808',drums:'Drums'})[t.role]||'Other',t.id);
  assert.equal(matchesTarget(rack,t.role==='drums'?drums:lead),true,t.id);assert.equal(matchesTarget(rack,{type:'bus'}),false);assert.equal(matchesTarget(rack,null),false);
 }
 for(const t of PRODUCER_MASTER_TEMPLATES){const rack=BASE_RACKS.find(r=>r.id==='master-'+t.id);assert.ok(rack);assert.equal(validateRack(rack),true);assert.equal(matchesTarget(rack,null),true);}
});

test('every stage is also a factory preset of its own plug-in, appended, uniquely recognisable and filed in the bank folder',()=>{
 const added=producerEffectPresets();
 assert.equal(Object.values(added).reduce((n,list)=>n+list.length,0),PRODUCER_MIX_TEMPLATES.reduce((n,t)=>n+t.stages.length,0)+20*3);
 assert.equal(Object.values(added).reduce((n,list)=>n+list.length,0),301);
 for(const [id,list] of Object.entries(added)){
  const def=EFFECTS[id],bank=FACTORY_PRESETS[id],start=bank.length-list.length;assert.ok(def&&start>0,id);
  assert.deepEqual(bank.slice(start).map(p=>p.name),list.map(p=>p.name));
  for(const p of bank.slice(0,start))assert.equal(PRODUCER_FOLDERS.has(p.name.split('/')[0].trim()),false,id+' · '+p.name);
  assert.equal(new Set(bank.map(p=>p.name)).size,bank.length,id+' has a duplicate preset name');
  const seen=new Map();
  for(const [index,p] of bank.entries()){
   const key=JSON.stringify(p.values);
   if(index>=start){
    assert.equal(seen.has(key),false,id+' · '+p.name+' repeats '+seen.get(key));
    assert.deepEqual(Object.keys(p.values),def.controls.map(c=>c.key));
    const code=p.name.split(' / ')[0];assert.equal(presetFolder(p.name),'Producteurs · '+findProducerBank(code).name);
    const track=createContentTrack('lead');ensurePlugins(track);track.effects[id]={...track.effects[id],...p.values};
    assert.equal(matchPreset(track,id),index,id+' · '+p.name);
   }
   seen.set(key,p.name);
  }
 }
 const fx=Object.fromEntries(Object.keys(EFFECTS).map(id=>[id,(FACTORY_PRESETS[id]||[]).map((p,index)=>({...p,index,source:'factory'}))]));
 const found=filterPresetChoices(EFFECTS,fx,{query:'metro boomin'});
 assert.equal(found.length,15);assert.ok(found.every(e=>e.preset.name.startsWith('NOIR / ')));
 assert.deepEqual([...new Set(found.filter(e=>e.id==='circuiteq').map(e=>e.preset.name))].sort(),['NOIR / 808','NOIR / Drums']);
});

test('Instru bank sounds carry the role that selects their chain',()=>{
 for(const p of INSTRU_PRESETS.filter(p=>p.bank)){
  assert.ok(PRODUCER_ROLES[p.role],p.id);
  assert.ok(MIX_TEMPLATES.some(t=>t.id===producerMixId(p.bank,p.role)),p.id);
 }
 for(const p of INSTRU_PRESETS.filter(p=>!p.bank))assert.equal(p.role,undefined);
});

// ---------- grooves ----------
import {producerGroove,producerPhrase,producerDrumClip,PRODUCER_GROOVE_CODES} from '../dist/producer-grooves.js';
import {DRUM_VOICES} from '../dist/plugins.js';

test('every bank has its own tempo, key, phrases and drum pattern',()=>{
 assert.deepEqual([...PRODUCER_GROOVE_CODES].sort(),PRODUCER_BANKS.map(b=>b.code).sort());
 const signatures=new Set();
 for(const bank of PRODUCER_BANKS){
  const g=producerGroove(bank.code);assert.ok(g.bpm>=80&&g.bpm<=170,bank.code);assert.ok(g.root>=28&&g.root<=40,bank.code+' 808 tonic stays in the sub range');assert.match(g.key,/^\S+ \S+/);
  for(const role of Object.keys(PRODUCER_ROLES))for(let variant=0;variant<4;variant++){
   const notes=producerPhrase(bank.code,role,variant);assert.ok(notes.length>0,bank.code+'.'+role+'.'+variant);
   for(const n of notes)assert.ok(Number.isInteger(n.midi)&&n.midi>=24&&n.midi<=100&&n.step>=0&&n.len>0&&n.step+n.len<=32&&n.velocity>0&&n.velocity<=1,bank.code+'.'+role+'.'+variant+' '+JSON.stringify(n));
  }
  const bass=producerPhrase(bank.code,'bass',0),lead=producerPhrase(bank.code,'melody',0);
  assert.ok(bass.every(n=>n.midi<=52),bank.code+' bass stays low');assert.ok(lead.every(n=>n.midi>=55),bank.code+' motif stays above the bass');
  assert.equal(bass[0].step,0);assert.equal(bass[0].midi,g.root,bank.code+' opens on its tonic');
  // parts of one role are complementary, not copies
  assert.notDeepEqual(producerPhrase(bank.code,'melody',1),lead);assert.notDeepEqual(producerPhrase(bank.code,'bass',1),bass);
  assert.ok(producerPhrase(bank.code,'bass',1).length<bass.length,bank.code+' second bass is sparser');
  const clip=producerDrumClip(bank.code);assert.deepEqual(Object.keys(clip.pattern),Object.keys(DRUM_VOICES));
  for(const row of Object.values(clip.pattern)){assert.equal(row.length,32);for(const v of row)assert.ok(v>=0&&v<=1);}
  assert.ok(clip.pattern.kick[0]>0,bank.code+' kick on the downbeat');assert.ok(clip.pattern.clap.some(Boolean)&&clip.pattern.hat.some(Boolean),bank.code);
  for(const h of clip.hits||[])assert.ok(clip.pattern[h.voice]&&h.step>0&&h.step<32&&h.velocity>0&&h.velocity<=1&&Number.isInteger(h.group),bank.code+' roll hit');
  clip.pattern.kick[0]=0;assert.ok(producerDrumClip(bank.code).pattern.kick[0]>0,'drum clips are fresh copies');
  signatures.add(JSON.stringify([producerDrumClip(bank.code).pattern,lead.map(n=>[n.step,n.midi-g.root])]));
 }
 assert.equal(signatures.size,20,'no two banks share drums and motif');
 assert.equal(producerGroove('TRAP'),null);assert.deepEqual(producerPhrase('TRAP','bass'),[]);assert.equal(producerDrumClip('TRAP'),null);
});

test('producer sounds audition with their bank phrase; sounds of one role get different parts; other sounds keep theirs',()=>{
 for(const bank of PRODUCER_BANKS){
  // rank follows the bank's own order: its first bass is the main 808, its first melodic sound carries the motif
  const sounds=bank.patches.filter(p=>p.type!=='drums').map(p=>INSTRU_PRESETS.find(x=>x.bank===bank.code&&x.type===p.type&&x.name===p.name));
  for(const role of Object.keys(PRODUCER_ROLES)){
   const same=sounds.filter(p=>p.role===role);
   same.forEach((p,rank)=>assert.deepEqual(instruPhrase(p.id),producerPhrase(bank.code,role,rank),p.id));
   if(same.length>1)assert.notDeepEqual(instruPhrase(same[0].id),instruPhrase(same[1].id),bank.code+'.'+role);
  }
 }
 assert.equal(instruPhrase('harp-1').length,6);assert.equal(instruPhrase('flute-1')[0].midi,60);
});
