import test from 'node:test';import assert from 'node:assert/strict';
import {validateTrackChains,installedTrackChains,applyTrackChain,TRACK_CHAIN_ID,TRACK_CHAIN_SCHEMA} from '../dist/track-chain-extension.js';
import {ensurePlugins} from '../dist/plugins.js';
const preset={id:'voix-claire',name:'Voix claire',effects:[{id:'sculpt',params:{highpass:80,cutoff:16000}},{id:'glue',params:{threshold:-20,ratio:3}},{id:'aura',params:{mix:.12}}]};
const pack={schema:TRACK_CHAIN_SCHEMA,presets:[preset]};
const store=entry=>({getItem:()=>JSON.stringify({[TRACK_CHAIN_ID]:entry})});
test('installed pack validates safe effect and parameter ranges',()=>{assert.equal(validateTrackChains(pack).presets.length,1);assert.throws(()=>validateTrackChains({...pack,presets:[{...preset,effects:[{id:'missing',params:{}}]}]}));assert.throws(()=>validateTrackChains({...pack,presets:[{...preset,effects:[{id:'glue',params:{ratio:999}}]}]}));});
test('only enabled installed chains are accessible',()=>{let entry={enabled:true,schema:TRACK_CHAIN_SCHEMA,data:pack};assert.equal(installedTrackChains(store(entry)).length,1);assert.deepEqual(installedTrackChains(store({...entry,enabled:false})),[]);});
test('chain adds real effects to free inserts and preserves existing inserts',()=>{const track={type:'audio',inserts:['color'],effects:{}};ensurePlugins(track);applyTrackChain(track,preset);assert.deepEqual(track.inserts.slice(0,4),['color','sculpt','glue','aura']);assert.equal(track.effects.glue.threshold,-20);assert.equal(track.effects.aura.mix,.12);assert.equal(track.effects.color.enabled,false);});
test('full rack is rejected without replacing occupied inserts',()=>{const track={type:'audio',effects:{},inserts:['color','sculpt','glue','aura','echo','prism','hush','sibil','ember','orbit',null,null]};ensurePlugins(track);const before=JSON.stringify(track);assert.throws(()=>applyTrackChain(track,preset),/inserts libres/);assert.equal(JSON.stringify(track),before);});
test('a duplicate effect uses a distinct instance and keeps its original settings',()=>{const track={type:'audio',inserts:['glue'],effects:{glue:{enabled:true,threshold:-12}}};ensurePlugins(track);applyTrackChain(track,preset);const duplicate=track.inserts[2];assert.match(duplicate,/^glue__/);assert.equal(track.effects.glue.threshold,-12);assert.equal(track.effects[duplicate].threshold,-20);});
test('several Asset Store chain packs are merged with unique keys, a broken one is skipped',async()=>{
 const {TRACK_CHAIN_PACKS}=await import('../dist/track-chain-extension.js');
 assert.ok(Object.keys(TRACK_CHAIN_PACKS).length>=6);
 const entries={'studio-vocal-chains':{enabled:true,schema:TRACK_CHAIN_SCHEMA,data:pack},'studio-rage-chains':{enabled:true,schema:TRACK_CHAIN_SCHEMA,data:pack},'studio-beat-chains':{enabled:true,schema:TRACK_CHAIN_SCHEMA,data:{schema:TRACK_CHAIN_SCHEMA,presets:[{id:'x',name:'X',effects:[{id:'nope',params:{}}]}]}},'studio-fx-chains':{enabled:false,schema:TRACK_CHAIN_SCHEMA,data:pack}};
 const list=installedTrackChains({getItem:()=>JSON.stringify(entries)});
 assert.deepEqual(list.map(p=>p.key),['studio-vocal-chains:voix-claire','studio-rage-chains:voix-claire']);
 assert.equal(list[1].packName,TRACK_CHAIN_PACKS['studio-rage-chains']);
 const track={type:'audio',inserts:[],effects:{}};ensurePlugins(track);applyTrackChain(track,list[1]);assert.deepEqual(track.inserts.slice(0,3),['sculpt','glue','aura']);
});
test('every pack published in the Asset Store validates against the live effect registry',async()=>{
 const {readFile}=await import('node:fs/promises'),{TRACK_CHAIN_PACKS}=await import('../dist/track-chain-extension.js');
 const store=new URL('../../warlike-asset-stores/extensions/',import.meta.url);
 for(const id of Object.keys(TRACK_CHAIN_PACKS)){let text;try{text=await readFile(new URL(id+'.json',store),'utf8');}catch{continue;}assert.ok(validateTrackChains(JSON.parse(text)).presets.length>=3,id);}
});
