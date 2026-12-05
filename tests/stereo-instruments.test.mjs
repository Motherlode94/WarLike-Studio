import test from 'node:test';import assert from 'node:assert/strict';
import {instrumentTrackIsStereo,STEREO_OUTPUT_INSTRUMENTS,STEREO_INSERTS_REVISION} from '../dist/stereo-instruments.js';
import {DSP_REVISION} from '../dist/filter-q.js';
import {emptyProject} from '../dist/audio.js';
import {INSTRUMENTS} from '../dist/plugins.js';
test('new sessions get the stereo-preserving inserts, older ones keep their sound',()=>{
 assert.ok(DSP_REVISION>=STEREO_INSERTS_REVISION);assert.equal(emptyProject().dspRevision,DSP_REVISION);
 const pad={type:'pad',clips:[]};
 assert.equal(instrumentTrackIsStereo(pad,DSP_REVISION),true);
 for(const old of [undefined,1,2])assert.equal(instrumentTrackIsStereo(pad,old),false,'revision '+old);
});
test('stereo instruments are real instrument types; mono ones and per-note pan',()=>{
 for(const type of STEREO_OUTPUT_INSTRUMENTS)assert.ok(INSTRUMENTS[type],type);
 assert.equal(instrumentTrackIsStereo({type:'bass',clips:[{notes:[{midi:40}]}]},3),false);
 assert.equal(instrumentTrackIsStereo({type:'bass',clips:[{notes:[{midi:40,pan:-.5}]}]},3),true,'a panned note is a stereo signal');
 assert.equal(instrumentTrackIsStereo({type:'bass',clips:[{notes:[{midi:40,pan:0}]}]},3),false);
});
