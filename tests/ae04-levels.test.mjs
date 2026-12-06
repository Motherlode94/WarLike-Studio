// AE.04 — instrument output trims (instrument-levels.js), revision 8.
import test from 'node:test';import assert from 'node:assert/strict';
import {INSTRUMENT_TRIM_DB,instrumentTrimDb,instrumentTrimGain,computeTrimDb,LEVELS_REVISION,SWAY_BALANCE_REVISION,TARGET_NOTE_DB,CHORD_CEILING_DB,TRIM_LIMIT_DB} from '../dist/instrument-levels.js';
import {INSTRUMENTS} from '../dist/plugins.js';import {DSP_REVISION} from '../dist/filter-q.js';
test('revision 8 is current; older sessions get no trim',()=>{
 assert.equal(DSP_REVISION,8);assert.equal(LEVELS_REVISION,8);assert.equal(SWAY_BALANCE_REVISION,8);
 assert.equal(instrumentTrimDb('bass',7),0);assert.equal(instrumentTrimGain('bass',undefined),1);
 assert.equal(instrumentTrimDb('bass',8),INSTRUMENT_TRIM_DB.bass);assert.ok(Math.abs(instrumentTrimGain('bass',8)-10**(INSTRUMENT_TRIM_DB.bass/20))<1e-12);
 for(const t of ['drums','sampler','audio','bus'])assert.equal(instrumentTrimDb(t,8),0,t+' is left as it is');
});
test('every instrument has a bounded trim',()=>{
 for(const t of Object.keys(INSTRUMENTS).filter(t=>t!=='sampler'&&t!=='drums')){assert.ok(Number.isFinite(INSTRUMENT_TRIM_DB[t]),t);assert.ok(Math.abs(INSTRUMENT_TRIM_DB[t])<=TRIM_LIMIT_DB,t);}
});
test('the rule: target note level, unless the chord would lose its headroom',()=>{
 assert.equal(computeTrimDb(-30,-20),TARGET_NOTE_DB+30,'quiet instrument raised to the target');
 assert.equal(computeTrimDb(-10,8.2),CHORD_CEILING_DB-8.2,'loud polyphony limited by the chord');
 assert.equal(computeTrimDb(-60,-50),TRIM_LIMIT_DB);assert.equal(computeTrimDb(NaN,0),0);assert.equal(computeTrimDb(-20,NaN),TARGET_NOTE_DB+20);
});
