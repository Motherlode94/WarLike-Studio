import test from 'node:test';
import assert from 'node:assert/strict';
import {buildVocalStudio,sendLevelFor,STUDIO_RETURNS} from '../dist/vocal-studio.js';
import {emptyProject} from '../dist/audio.js';
import {MIX_TEMPLATES,applyMixTemplate} from '../dist/mix-master-templates.js';
import {placeInsert,ensurePlugins,effectType} from '../dist/plugins.js';

const session=()=>{const p=emptyProject(),base=p.tracks.find(t=>t.type==='audio')||p.tracks[0];const a={...structuredClone(base),id:'a',name:'LEAD',type:'audio',output:'master',sends:[]},b={...structuredClone(base),id:'b',name:'DOUBLE',type:'audio',output:'master',sends:[]};ensurePlugins(a);ensurePlugins(b);p.tracks=[a,b];return p;};
test('the studio preset wires a bus, four returns and their sends, once',()=>{
 const p=session(),lead=p.tracks[0];applyMixTemplate(lead,MIX_TEMPLATES.find(t=>t.id==='real-studio-lead'),{mode:'replace'});
 const types=lead.inserts.filter(Boolean).map(effectType);
 assert.deepEqual(types,['vectoreq','voxclean','vectorcomp','circuitbus','sibil','voxaireq','circuitcolor','tilteq'],'two compressors in series, no reverb in the chain');
 const made=buildVocalStudio(p,'a'),bus=p.tracks.find(t=>t.id===made.bus);
 assert.equal(lead.output,bus.id);assert.equal(bus.output,'master');assert.equal(made.returns.length,STUDIO_RETURNS.length);
 for(const ret of made.returns){const t=p.tracks.find(x=>x.id===ret.id);assert.equal(t.type,'bus');assert.equal(t.output,'master','returns bypass the vocal bus');assert.ok(t.inserts.some(Boolean));assert.ok(bus.sends.some(s=>s.target===ret.id&&s.enabled));}
 const count=p.tracks.length;const again=buildVocalStudio(p,'b');
 assert.equal(p.tracks.length,count,'a second vocal joins the same room');assert.deepEqual(again.created,[]);assert.equal(p.tracks[1].output,bus.id);assert.equal(bus.sends.length,STUDIO_RETURNS.length);
});
test('existing bus is reused, double feeds and inserted reverbs are removed',()=>{
 const p=session(),lead=p.tracks[0],bus={id:'vb',name:'BUS LEAD VOX',type:'bus',volume:0,pan:0,clips:[],output:'master',sends:[]};ensurePlugins(bus);p.tracks.push(bus);
 lead.output='vb';lead.sends=[{id:'s',target:'vb',level:-12,enabled:true}];placeInsert(lead,0,'exospace');placeInsert(lead,1,'vectorcomp');
 const made=buildVocalStudio(p,'a');
 assert.equal(made.bus,'vb');assert.deepEqual(lead.sends,[]);assert.deepEqual(made.removed,['exospace']);assert.deepEqual(lead.inserts.filter(Boolean).map(effectType),['vectorcomp']);
 assert.equal(buildVocalStudio(p,'vb'),null,'a bus is not a vocal track');
});
test('send calibration',()=>{
 assert.equal(sendLevelFor(-14,-20,-30,-15),-19,'the return is 10 dB under the voice and should be 15 under: 5 dB less send');
 assert.equal(sendLevelFor(-14,-20,-60,-15),0,'bounded');assert.equal(sendLevelFor(-14,NaN,-30,-15),-14);
});
