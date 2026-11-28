import {dynamicsLatency} from './dynamics-timing.js';
function createDynamicsProcessor(ctx,scope,name,inputs=1){
 // One input: the output follows the input channel count (a mono track stays mono, pan law intact).
 // Two inputs (side-chain key): the output must be declared stereo, or Web Audio defaults it to mono.
 if(!ctx.audioWorklet||typeof AudioWorkletNode==='undefined')throw Error('Le compresseur demande AudioWorklet et une connexion HTTPS.');
 const node=new AudioWorkletNode(ctx,name,{numberOfInputs:inputs,numberOfOutputs:1,...(inputs>1?{outputChannelCount:[2]}:{}),channelCount:2,channelCountMode:'clamped-max',processorOptions:{reportMeter:!(typeof OfflineAudioContext!=='undefined'&&ctx instanceof OfflineAudioContext)}});
 for(const [key,param] of node.parameters)Object.defineProperty(node,key,{value:param});
 let reduction=0,disposed=false;
 Object.defineProperty(node,'reduction',{get:()=>reduction});
 node.latency=dynamicsLatency(ctx.sampleRate);
 node.port.onmessage=event=>{if(Number.isFinite(event.data?.reduction))reduction=event.data.reduction;};
 node.dispose=()=>{if(disposed)return;disposed=true;node.port.onmessage=null;node.port.postMessage({type:'dispose'});node.port.close();node.disconnect();};
 scope?.nodes?.push(node);scope?.cleanups?.push(node.dispose);
 return node;
}

// keyed: adds input 1, the external Key Input (GLUE side-chain). Only used while a key source is assigned,
// so every other compressor keeps the exact single-input behaviour.
export const createCompressor=(ctx,scope=null,{keyed=false}={})=>{const node=createDynamicsProcessor(ctx,scope,'warlike-compressor',keyed?2:1);node.keyed=keyed;return node;};
export const createDeesser=(ctx,scope=null)=>createDynamicsProcessor(ctx,scope,'warlike-deesser');
