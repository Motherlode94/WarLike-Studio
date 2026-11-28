import test from 'node:test';import assert from 'node:assert/strict';
import {butterQ,BUTTERWORTH_Q_DB,DSP_REVISION} from '../dist/filter-q.js';
import {emptyProject} from '../dist/audio.js';
test('Butterworth Q is expressed in dB for Web Audio lowpass/highpass',()=>{assert.ok(Math.abs(BUTTERWORTH_Q_DB+3.0103)<1e-3);});
test('old sessions keep their legacy filter Q, new sessions get the flat response',()=>{assert.equal(butterQ({},.5),.5);assert.equal(butterQ({__dspRevision:1},Math.SQRT1_2),Math.SQRT1_2);assert.equal(butterQ({__dspRevision:2},.5),BUTTERWORTH_Q_DB);assert.equal(emptyProject().dspRevision,DSP_REVISION);});
