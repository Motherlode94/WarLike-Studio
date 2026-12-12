import test from 'node:test';import assert from 'node:assert/strict';
import {instrumentParamsAt,isAutomatableInstrumentControl,INSTRUMENT_KEY} from '../dist/automation.js';
import {automationParameters} from '../dist/studio-workflow.js';
import {INSTRUMENTS,ensurePlugins} from '../dist/plugins.js';

// PLUG-S.02: instrument controls get automation lanes, read when each note starts.
const trackOf=type=>{const tr={id:'t1',type,name:type,volume:0,pan:0,clips:[],inserts:[],effects:{}};ensurePlugins(tr);return tr;};

test('every instrument offers lanes for its amounts, not for its choices',()=>{
  let offered=0;
  for(const [type,def] of Object.entries(INSTRUMENTS)){
    const lanes=automationParameters(trackOf(type)).filter(r=>r.key.startsWith(INSTRUMENT_KEY));offered+=lanes.length;
    if((def.controls||[]).some(isAutomatableInstrumentControl))assert.ok(lanes.length>0,type+' has no lane');
    for(const lane of lanes){const c=def.controls.find(c=>INSTRUMENT_KEY+c.key===lane.key);assert.ok(c,lane.key);assert.ok(!['index','mode','wave','step','oct','kit'].includes(c.unit),type+' '+lane.key);}
  }
  assert.ok(offered>300,'only '+offered+' instrument lanes');
});

test('a note takes the curve value at its start; outside Read the knob wins',()=>{
  const tr=trackOf('lead'),key=INSTRUMENT_KEY+'cutoff',base=tr.instrument.cutoff;
  tr.automation={mode:'read',curves:{[key]:[{bar:0,value:200},{bar:2,value:4200}]}};
  assert.equal(instrumentParamsAt(tr,0).cutoff,200);assert.equal(instrumentParamsAt(tr,1).cutoff,2200);assert.equal(instrumentParamsAt(tr,3).cutoff,4200);
  assert.equal(tr.instrument.cutoff,base,'the stored setting is not overwritten');
  tr.automation.mode='off';assert.equal(instrumentParamsAt(tr,1),tr.instrument);
  tr.automation.mode='touch';assert.equal(instrumentParamsAt(tr,1,new Set(['t1|'+key])).cutoff,base,'a held control plays the hand, not the curve');
  tr.automation={mode:'read',curves:{}};assert.equal(instrumentParamsAt(tr,1),tr.instrument,'no curve: same object, no copy');
});

test('the engine passes the note-start parameters to every voice path',async()=>{
  const fs=await import('node:fs'),src=fs.readFileSync(new URL('../dist/audio.js',import.meta.url),'utf8');
  assert.equal((src.match(/instrumentParamsAt\(tr,/g)||[]).length,4);
  assert.doesNotMatch(src,/this\.drum\(ctx,input,(h\.)?voice,[^;]*,live,tr\.instrument,/);
  const wf=fs.readFileSync(new URL('../dist/studio-workflow.js',import.meta.url),'utf8');assert.doesNotMatch(wf,/target==='instrument'\)return null/);
});
