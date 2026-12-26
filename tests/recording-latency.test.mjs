import test from 'node:test';
import assert from 'node:assert/strict';
import {estimatedRecordingLatency,recordingPlacement} from '../dist/pcm-capture.js';
test('the automatic compensation adds output and input latency, never more than 500 ms',()=>{
 assert.equal(estimatedRecordingLatency({outputLatency:.04,baseLatency:.01,inputLatency:.01}),50);
 assert.equal(estimatedRecordingLatency({baseLatency:.01}),10);
 assert.equal(estimatedRecordingLatency({}),0);
 assert.equal(estimatedRecordingLatency({outputLatency:3}),500);
});
test('a compensated take is placed earlier by exactly that latency',()=>{
 const late=recordingPlacement(2,10,120,0),placed=recordingPlacement(2,10,120,50);
 assert.ok(Math.abs((late.start-placed.start)*2-.05)<1e-9);
});
