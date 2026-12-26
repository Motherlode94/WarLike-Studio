import test from 'node:test';import assert from 'node:assert/strict';
import {VOX_MIX_CONTROLS,VOX_MIX_PRESETS,VOX_MIX_BANKS,VOX_MIX_PARTS,VOX_MIX_STYLES,voxMixParts,voxMixPresetIndex} from '../dist/vox-mix-model.js';
import {EFFECTS} from '../dist/plugins.js';import {STUDIO_STYLES,studioSetting} from '../dist/plugin-studio-setting.js';import {effectLatency} from '../dist/dynamics-timing.js';
const defaults=Object.fromEntries(VOX_MIX_CONTROLS.map(c=>[c.key,c.default]));
test('every control is on the face and every preset names every tone control',()=>{
 assert.deepEqual(VOX_MIX_BANKS.flatMap(([,k])=>k).sort(),VOX_MIX_CONTROLS.map(c=>c.key).sort());
 assert.equal(new Set(VOX_MIX_PRESETS.map(p=>p[0])).size,14);
 for(const [name,values] of VOX_MIX_PRESETS)for(const c of VOX_MIX_CONTROLS)if(c.key!=='input')assert.ok(values[c.key]>=c.min&&values[c.key]<=c.max,name+' '+c.key);
});
test('the derived stages stay inside the range of the processors they drive',()=>{
 for(const edge of ['min','max'])for(const [id,state] of Object.entries(voxMixParts(Object.fromEntries(VOX_MIX_CONTROLS.map(c=>[c.key,c[edge]])))))for(const [key,value] of Object.entries(state)){const c=EFFECTS[id].controls.find(c=>c.key===key);assert.ok(c,id+'.'+key);assert.ok(value>=c.min-1e-9&&value<=c.max+1e-9,id+'.'+key+'='+value);}
 assert.deepEqual(Object.keys(voxMixParts(defaults)),[...VOX_MIX_PARTS]);
});
test('measured setting: the take is brought to -18 LUFS, a style loads its preset, « keep » does not',()=>{
 for(const style of STUDIO_STYLES)assert.ok(VOX_MIX_PRESETS[VOX_MIX_STYLES[style.id]],style.id);
 const rap=studioSetting('voxmix',{loudness:-30,peak:-18},'rap-lead').values;assert.equal(rap.input,12);assert.equal(rap.comp,.75);assert.equal(rap.output,0);
 assert.deepEqual(Object.keys(studioSetting('voxmix',{loudness:-10,peak:0},'keep').values).sort(),['input','output']);
});
test('a preset is recognised after its gains followed the take, and the delay is declared',()=>{
 assert.equal(voxMixPresetIndex({...defaults,...VOX_MIX_PRESETS[4][1],input:7,output:-2}),4);assert.equal(voxMixPresetIndex({...defaults,...VOX_MIX_PRESETS[4][1],air:0}),-1);
 assert.ok(effectLatency('voxmix',48000,10)>=effectLatency('voxlevel',48000,10));
});
