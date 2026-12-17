import {noteIgnored} from './ignored-errors.js';
// AE.12 — The algorithmic reverb worklet beside a plug-in's own convolver.
//   pre-delay ─┬─ convolver ─ classic (gain) ─────────┬─ tone / output
//              └─ warlike-reverb (worklet) ─ trim ─────┘
// Classique (type 0, the default) keeps the convolver path exactly as before and creates no worklet;
// the worklet is created the first time another type is chosen, and is silent again in Classique.
// The trim matches each type's level to the plug-in's own Classique at the nominal level (measured in
// tests/ae12-reverbs-browser.mjs: the two convolvers do not sit at the same level).
import {reverbType} from './reverb-dsp.js';
export const REVERB_LEVEL_DB={aura:{1:-1,2:-3.5,3:-4.1,4:-1.7},exospace:{1:-.1,2:-.4,3:-.5,4:-.3}};
export const reverbReady=ctx=>!!ctx?.audioWorklet&&typeof AudioWorkletNode!=='undefined';
// Returns {worklet, trim} or null; connect the source to .worklet and .trim to the destination.
export function createReverbStage(ctx){
 if(!reverbReady(ctx))return null;
 try{const worklet=new AudioWorkletNode(ctx,'warlike-reverb',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'clamped-max'}),trim=ctx.createGain();worklet.connect(trim);return {worklet,trim}}catch{return null}
}
export function disposeReverbStage(stage){if(!stage)return;try{stage.worklet.port.postMessage({type:'dispose'});stage.worklet.port.close();stage.worklet.disconnect();stage.trim.disconnect();}catch(ignoredError){noteIgnored(ignoredError,'reverb-audio · port')}}
// Returns the type in force (0 when the worklet is unavailable).
export function syncAlgoReverb(stage,plugin,type,decay,now){
 const t=stage?reverbType(type):0;
 if(stage){
  stage.worklet.parameters.get('type').setValueAtTime(t,now);
  stage.worklet.parameters.get('decay').setValueAtTime(Math.min(12,Math.max(.1,Number(decay)||1.8)),now);
  stage.trim.gain.setValueAtTime(t?10**((REVERB_LEVEL_DB[plugin]?.[t]??0)/20):1,now);
 }
 return t;
}
