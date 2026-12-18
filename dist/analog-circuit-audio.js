import {noteIgnored} from './ignored-errors.js';
// AE.10 — The analog circuits (analog-circuit-dsp.js) beside a plug-in's own WaveShaper.
//   from ─┬─ classic (gain) ─ WaveShaper ─ [calibration] ─┬─ to
//         └─ circuit (worklet) ─ trim ────────────────────┘
// "Classique" (0, the default) keeps the WaveShaper path exactly as before; another circuit mutes it and
// runs the worklet, whose delay equals the WaveShaper's, so latency and dry alignment do not change.
// The circuit path is always calibrated at the nominal level (AE.04), whatever the session's DSP revision.
import {oversampleFrames} from './oversampling-latency.js';
import {circuitModel,circuitNominalGain} from './analog-circuit-dsp.js';
import {CALIBRATION_LIMIT,CALIBRATION_FLOOR} from './analog-calibration.js';
export const circuitReady=ctx=>!!ctx.audioWorklet&&typeof AudioWorkletNode!=='undefined';
// Call before connecting `from` to the shaper: returns the node to connect to the shaper instead.
export function addCircuit(ctx,node,scope,m,{from,to,mode}){
 m.classic=node('createGain');from.connect(m.classic);
 if(circuitReady(ctx)){try{
  const circuit=new AudioWorkletNode(ctx,'warlike-circuit',{numberOfInputs:1,numberOfOutputs:1,channelCount:2,channelCountMode:'clamped-max',processorOptions:{frames:oversampleFrames(mode)}});
  const dispose=()=>{try{circuit.port.postMessage({type:'dispose'});circuit.port.close();circuit.disconnect();}catch(ignoredError){noteIgnored(ignoredError,'analog-circuit-audio · port')}};
  scope?.nodes?.push(circuit);scope?.cleanups?.push(dispose);
  m.circuit=circuit;m.circuitTrim=node('createGain');from.connect(circuit);circuit.connect(m.circuitTrim);m.circuitTrim.connect(to);
 }catch{m.circuit=null;}}
 return m.classic;
}
export function circuitCalibration(model,driveDb,bias,rate){const g=circuitNominalGain(model,10**(driveDb/20),bias,rate);return Math.max(CALIBRATION_FLOOR,Math.min(CALIBRATION_LIMIT,g>0?1/g:CALIBRATION_LIMIT));}
// set(param,value) is the plug-in's own smoother; the model is a switch.
export function syncCircuit(ctx,m,s,set,now,{driveDb,bias=.5}){
 // The classic path and the worklet switch in the same instant (setValueAtTime on both): a smoothed
 // classic gain against an instant model change gave a level dip or bump for 20 ms (Codex review).
 const model=m.circuit?circuitModel(s.circuit):0;m.circuitState={driveDb,bias};m.classic.gain.setValueAtTime(model?0:1,now);
 if(!m.circuit)return model;
 m.circuit.parameters.get('model').setValueAtTime(model,now);
 // Drive and Bias follow even in Classique, so an automated switch to a circuit finds them in place.
 m.circuit.parameters.get('drive').setValueAtTime(driveDb,now);m.circuit.parameters.get('bias').setValueAtTime(bias,now);
 if(model)set(m.circuitTrim.gain,circuitCalibration(model,driveDb,bias,ctx.sampleRate));
 return model;
}
// Automation of the Circuit control: the worklet model, the classic path and the calibration switch together
// (stepped). Calibration uses the Drive and Bias of the last sync.
export function circuitBindings(ctx,m){
 if(!m.circuit)return [];
 return [[m.circuit.parameters.get('model'),x=>circuitModel(x)],[m.classic.gain,x=>circuitModel(x)?0:1],
  [m.circuitTrim.gain,x=>{const k=circuitModel(x),st=m.circuitState||{driveDb:0,bias:.5};return k?circuitCalibration(k,st.driveDb,st.bias,ctx.sampleRate):1;}]];
}
