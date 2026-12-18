import {noteIgnored} from './ignored-errors.js';
import {consoleSettings,consoleLaw} from './console-dsp.js';
// AE.18: the console channel strip in a graph. It stands where the StereoPannerNode stood and keeps its
// shape for the engine: `strip.pan` is the automatable pan AudioParam, `connect` / `disconnect` work.
export function createConsoleStrip(ctx,{pan=0,revision=1,settings=null}={}){
 const node=new AudioWorkletNode(ctx,'warlike-console',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'max',channelInterpretation:'speakers'});
 node.pan=node.parameters.get('pan');node.pan.value=Math.max(-1,Math.min(1,Number(pan)||0));
 node.consoleStrip=true;node.parameters.get('law').value=consoleLaw(revision);syncConsoleStrip(node,settings,ctx.currentTime,true);
 return node;
}
export function syncConsoleStrip(node,settings,now,initial=false){
 if(!node?.consoleStrip)return;const s=consoleSettings(settings);
 // The worklet glides itself (~20 ms); values are set at once.
 for(const [key,value] of [['model',s.model],['drive',s.drive]]){const p=node.parameters.get(key);if(initial)p.value=value;else p.setValueAtTime(value,now);}
}
export function disposeConsoleStrip(node){if(!node?.consoleStrip)return;try{node.disconnect();}catch(ignoredError){noteIgnored(ignoredError,'console-audio · disconnect')}try{node.port.postMessage({type:'dispose'});node.port.close();}catch(ignoredError){noteIgnored(ignoredError,'console-audio · port')}}
