import test from 'node:test';import assert from 'node:assert/strict';
import {curveSlope,curveNominalGain,calibrationGain,calibrated,CALIBRATION_REVISION,CALIBRATION_LIMIT,CALIBRATION_FLOOR,NOMINAL_AMPLITUDE} from '../dist/analog-calibration.js';
import {DSP_REVISION} from '../dist/filter-q.js';
import {voxWarmCurve} from '../dist/vox-warm-model.js';
import {circuitColorCurve} from '../dist/circuit-color-model.js';
const tanhCurve=k=>Float32Array.from({length:4097},(_,i)=>{const x=i/2048-1;return Math.tanh(k*x)/Math.tanh(k);});
// EMBER's transfer (pack-audio.js), with its asymmetric Character bias.
const emberCurve=(drive,character)=>{const k=1+drive/24*15,bias=character*.35,offset=Math.tanh(bias*k),norm=Math.max(Math.abs(Math.tanh((1+bias)*k)-offset),Math.abs(Math.tanh((-1+bias)*k)-offset));return Float32Array.from({length:4097},(_,i)=>{const x=i/2048-1;return (Math.tanh((x+bias)*k)-offset)/norm;});};
const db=x=>20*Math.log10(x);
test('nominal gain of a shaper and the calibration that brings it back to unity at -18 dBFS',()=>{
 assert.ok(Math.abs(curveNominalGain(Float32Array.from([-1,0,1]))-1)<1e-9);assert.ok(Math.abs(db(NOMINAL_AMPLITUDE/Math.SQRT2)+18)<1e-9);
 for(const k of [1,2.44,6,13]){const g=curveNominalGain(tanhCurve(k));assert.ok(g<=curveSlope(tanhCurve(k))+1e-6&&g>1,'k='+k);assert.ok(Math.abs(db(g*calibrationGain(tanhCurve(k))))<.01);}
 assert.ok(Math.abs(curveNominalGain(tanhCurve(2),2)-curveNominalGain(Float32Array.from({length:4097},(_,i)=>Math.tanh(2*Math.max(-1,Math.min(1,2*(i/2048-1))))/Math.tanh(2)),1))<.02,'gain before the shaper counts');
 for(const drive of [0,3,9,18])for(const curve of [voxWarmCurve(drive,.1),circuitColorCurve(drive,.12)])assert.ok(Math.abs(db(curveNominalGain(curve)*calibrationGain(curve)))<.01,'drive '+drive);
});
test('calibration never boosts more than 12 dB and is continuous, even for EMBER’s asymmetric curves',()=>{
 for(let drive=0;drive<=24;drive+=3)for(let c=0;c<=1.0001;c+=.05){const g=calibrationGain(emberCurve(drive,c));assert.ok(g>=CALIBRATION_FLOOR-1e-12&&g<=CALIBRATION_LIMIT+1e-12,drive+'/'+c+': '+g);}
 // The case found in review: Character 0.92 → 0.93 at Drive 24 must not jump.
 const a=calibrationGain(emberCurve(24,.92)),b=calibrationGain(emberCurve(24,.93));assert.ok(Math.abs(db(a)-db(b))<1,'step '+db(a).toFixed(2)+' → '+db(b).toFixed(2));
 assert.equal(calibrationGain(null),1);
});
test('only sessions from DSP revision 5 are calibrated',()=>{
 assert.ok(DSP_REVISION>=CALIBRATION_REVISION);assert.equal(calibrated({__dspRevision:DSP_REVISION}),true);
 for(const old of [undefined,1,2,3,4])assert.equal(calibrated({__dspRevision:old}),false);
});
