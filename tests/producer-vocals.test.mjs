import test from 'node:test';
import assert from 'node:assert/strict';
import {PRODUCER_VOCAL_ROLES,PRODUCER_VOCAL_TEMPLATES,producerVocalChain,producerVocalId,producerVocalInfo} from '../dist/producer-vocals.js';
import {PRODUCER_BANKS} from '../dist/producer-banks.js';
import {producerGroove} from '../dist/producer-grooves.js';
import {EFFECTS,INSERT_COUNT,ensurePlugins,effectType} from '../dist/plugins.js';
import {MIX_TEMPLATES,validateTemplate,applyMixTemplate} from '../dist/mix-master-templates.js';
import {BASE_RACKS,validateRack} from '../dist/war-rack-core.js';
import {createContentTrack} from '../dist/content.js';

const roles=Object.keys(PRODUCER_VOCAL_ROLES);
const stage=(chain,id)=>chain.find(s=>s.id===id);

test('each bank has lead, backing and ad-lib chains made of real, on-grid vocal processors',()=>{
 assert.deepEqual(roles,['lead','backs','adlibs']);assert.equal(PRODUCER_VOCAL_TEMPLATES.length,60);
 for(const bank of PRODUCER_BANKS)for(const role of roles){
  const chain=producerVocalChain(bank.code,role),label=bank.code+'.'+role;
  assert.ok(chain.length>=6&&chain.length<=INSERT_COUNT,label);assert.equal(new Set(chain.map(s=>s.id)).size,chain.length,label+' repeats a plug-in');
  assert.equal(chain[0].id,'voxclean',label+' starts by cleaning the take');assert.equal(chain[1].id,'voxtune',label+' tunes before dynamics and colour');
  assert.equal(chain.at(-1).id,'exospace',label+' ends in the space');
  for(const s of chain){const def=EFFECTS[s.id];assert.ok(def,label+'.'+s.id);
   for(const [key,value] of Object.entries(s.values)){const c=def.controls.find(c=>c.key===key);assert.ok(c,label+'.'+s.id+'.'+key);
    assert.ok(Number.isFinite(value)&&value>=c.min&&value<=c.max&&Math.abs((value-c.min)/c.step-Math.round((value-c.min)/c.step))<1e-6,label+'.'+s.id+'.'+key+' = '+value);}}
 }
 assert.equal(producerVocalChain('TRAP','lead'),null);assert.equal(producerVocalChain('NOIR','toString'),null);assert.equal(producerVocalChain('constructor','lead'),null);assert.equal(producerVocalInfo('TRAP'),null);
});

test('VOX TUNE follows the bank: its key, a scale that never pulls a scale note away, and a tighter setting on backs and ad-libs',()=>{
 for(const bank of PRODUCER_BANKS){
  const g=producerGroove(bank.code),lead=stage(producerVocalChain(bank.code,'lead'),'voxtune').values,backs=stage(producerVocalChain(bank.code,'backs'),'voxtune').values,adlibs=stage(producerVocalChain(bank.code,'adlibs'),'voxtune').values;
  for(const tune of [lead,backs,adlibs]){assert.equal(tune.key,g.root%12,bank.code);assert.equal(tune.scale,g.scale==='minor'?0:g.scale==='major'?1:2,bank.code+' '+g.scale);}
  assert.ok(backs.speed<=lead.speed&&adlibs.speed===0,bank.code);assert.ok(lead.amount>=.9);
  const info=producerVocalInfo(bank.code);assert.equal(info.key,g.key);assert.equal(info.tune,['minor','major'].includes(g.scale)?g.key:'chromatique');
 }
 // the direction shows in the numbers: immediate tuning for the melodic banks, discreet for the dry ones
 const speed=code=>stage(producerVocalChain(code,'lead'),'voxtune').values.speed;
 assert.ok(speed('PARIS')<=5&&speed('EMO')<=5&&speed('BUBBLE')<=5);assert.ok(speed('COAST')>=60&&speed('SPARSE')>=60&&speed('NOLA')>=60);
});

test('backs sit behind the lead and ad-libs are the wettest',()=>{
 for(const bank of PRODUCER_BANKS){
  const [lead,backs,adlibs]=roles.map(r=>producerVocalChain(bank.code,r)),v=(chain,id,key)=>stage(chain,id).values[key];
  assert.ok(v(backs,'voxclean','highpass')>v(lead,'voxclean','highpass')&&v(adlibs,'voxclean','highpass')>v(backs,'voxclean','highpass'),bank.code+' low cuts rise from lead to ad-libs');
  assert.ok(v(backs,'voxaireq','presence')<v(lead,'voxaireq','presence'),bank.code+' backs have less presence');
  assert.ok(v(backs,'exospace','mix')>v(lead,'exospace','mix')&&v(backs,'exospace','decay')>v(lead,'exospace','decay'),bank.code+' backs are further back');
  assert.ok(v(adlibs,'alterecho','mix')>v(lead,'alterecho','mix')&&v(adlibs,'alterecho','feedback')>v(lead,'alterecho','feedback'),bank.code+' ad-libs echo more');
  assert.ok(stage(backs,'voxdoubler'),bank.code);assert.equal(adlibs.length,6);
 }
 assert.equal(new Set(PRODUCER_BANKS.map(b=>JSON.stringify(producerVocalChain(b.code,'lead').map(s=>s.values)))).size,20,'no two banks share a lead chain');
});

test('chains are valid Mix templates and racks, and apply to an audio track as one chain',()=>{
 for(const t of PRODUCER_VOCAL_TEMPLATES){
  assert.equal(MIX_TEMPLATES.find(x=>x.id===t.id),t);assert.equal(validateTemplate(t,'mix'),true);assert.equal(t.genre,'Producteurs');assert.equal(t.category,'Voix');
  const role=t.role.replace('vox-','');assert.equal(t.id,producerVocalId(t.bank,role));
  const rack=BASE_RACKS.find(r=>r.id==='mix-'+t.id);assert.ok(rack);assert.equal(validateRack(rack),true);
  assert.equal(rack.source,({lead:'Lead Vocal',backs:'Backing Vocal',adlibs:'Adlibs'})[role],t.id);
  const track=createContentTrack('keys');Object.assign(track,{type:'audio',instrument:{},clips:[]});ensurePlugins(track);track.volume=-7;
  applyMixTemplate(track,t,{mode:'replace'});const live=track.inserts.filter(Boolean);
  assert.deepEqual(live.map(effectType),t.stages.map(s=>s.id));assert.equal(track.volume,-7);
  live.forEach((id,i)=>{assert.equal(track.effects[id].enabled,true);for(const [key,value] of Object.entries(t.stages[i].values))assert.equal(track.effects[id][key],value);});
 }
 assert.equal(new Set(MIX_TEMPLATES.map(t=>t.id)).size,MIX_TEMPLATES.length);
});
