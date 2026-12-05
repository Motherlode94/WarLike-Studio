import test from 'node:test';import assert from 'node:assert/strict';
import {curveSlope,calibrationGain,calibrated,CALIBRATION_REVISION} from '../dist/analog-calibration.js';
import {DSP_REVISION} from '../dist/filter-q.js';
import {voxWarmCurve} from '../dist/vox-warm-model.js';
import {circuitColorCurve} from '../dist/circuit-color-model.js';
const tanhCurve=k=>Float32Array.from({length:4097},(_,i)=>{const x=i/2048-1;return Math.tanh(k*x)/Math.tanh(k);});
test('small-signal slope of a shaper curve and the gain that brings it back to unity',()=>{
 assert.ok(Math.abs(curveSlope(Float32Array.from([-1,0,1]))-1)<1e-9);
 for(const k of [1,2.44,6]){assert.ok(Math.abs(curveSlope(tanhCurve(k))-k/Math.tanh(k))<1e-3,'k='+k);assert.ok(Math.abs(calibrationGain(tanhCurve(k))*k/Math.tanh(k)-1)<1e-3);}
 assert.ok(Math.abs(calibrationGain(tanhCurve(2),2)*2*2/Math.tanh(2)-1)<1e-3,'gain before the shaper counts');
 assert.equal(calibrationGain(null),1);
 // Real model curves: calibrated small-signal gain is unity whatever the drive.
 for(const drive of [0,3,9,18]){for(const curve of [voxWarmCurve(drive,.1),circuitColorCurve(drive,.12)])assert.ok(Math.abs(curveSlope(curve)*calibrationGain(curve)-1)<1e-9);}
});
test('only sessions from DSP revision 5 are calibrated',()=>{
 assert.ok(DSP_REVISION>=CALIBRATION_REVISION);assert.equal(calibrated({__dspRevision:DSP_REVISION}),true);
 for(const old of [undefined,1,2,3,4])assert.equal(calibrated({__dspRevision:old}),false);
});
