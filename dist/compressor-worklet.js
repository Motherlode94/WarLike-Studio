import {StereoDeesser} from './deesser-dsp.js';
import {StereoCompressor} from './compressor-dsp.js';
// True for a missing channel or a block of exact zeros.
const silent=x=>{if(!x)return true;for(let i=0;i<x.length;i++)if(x[i]!==0)return false;return true;};
class CompressorProcessor extends AudioWorkletProcessor {
 static get parameterDescriptors(){return [
  {name:'threshold',defaultValue:-20,minValue:-100,maxValue:0,automationRate:'a-rate'},
  {name:'ratio',defaultValue:3,minValue:1,maxValue:40,automationRate:'a-rate'},
  {name:'knee',defaultValue:6,minValue:0,maxValue:48,automationRate:'a-rate'},
  {name:'attack',defaultValue:.02,minValue:.0001,maxValue:1,automationRate:'a-rate'},
  {name:'release',defaultValue:.18,minValue:.005,maxValue:5,automationRate:'a-rate'},
  // 1 = the average gain reduction is given back, so the processor evens the level out without turning it down.
  {name:'autoGain',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},
  // AE.07/AE.08 character: 0 Clean (unchanged), 1 FET, 2 Optical, 3 VCA bus, 4 Vari-Mu (compressor-dsp.js).
  {name:'model',defaultValue:0,minValue:0,maxValue:4,automationRate:'k-rate'}
 ];}
 constructor(options){
  super();this.compressor=new StereoCompressor(sampleRate);this.alive=true;
  this.reportMeter=options?.processorOptions?.reportMeter!==false;this.frames=0;this.minimum=0;this.average=0;this.active=0;
  this.port.onmessage=event=>{if(event.data?.type==='dispose'){this.alive=false;this.port.close();}};
 }
 process(inputs,outputs,parameters){
  if(!this.alive)return false;
  const input=inputs[0],output=outputs[0],left=input[0],right=input[1]||left,c=this.compressor;
  // Second input = Key Input (Pro Tools style external side-chain). Empty when nothing is connected.
  const key=inputs[1],keyL=key?.[0],keyR=key?.[1]||keyL,external=!!keyL?.length;
  const auto=parameters.autoGain?.[0]||0,slow=sampleRate*6,quick=sampleRate*.05,model=parameters.model?.[0]||0;
  // No signal reaching a settled Clean compressor: the output is silence, nothing to compute (the graph
  // keeps every insert of every track running, so this is most of the time for most of them).
  if(!external&&model<.5&&typeof c.idle==='function'&&c.idle()&&silent(left)&&silent(right)){for(const ch of output)ch.fill(0);this.frames+=output[0].length;if(this.reportMeter&&this.frames>=sampleRate/10){this.port.postMessage({reduction:this.minimum});this.frames=0;this.minimum=0;}return true;}
  const t=parameters.threshold,r=parameters.ratio,k=parameters.knee,a=parameters.attack,s=parameters.release,f=parameters.frequency;
  for(let i=0;i<output[0].length;i++){
   if(external)c.key=Math.max(Math.abs(keyL[i]||0),Math.abs(keyR?.[i]||0));
   c.process(left?.[i]||0,right?.[i]||0,t.length===1?t[0]:t[i],r.length===1?r[0]:r[i],k.length===1?k[0]:k[i],a.length===1?a[0]:a[i],s.length===1?s[0]:s[i],f?(f.length===1?f[0]:f[i]):6500,model);
   if(auto>0){
    // Average reduction while there is signal: quick to settle at the start, then a slow six-second follower.
    if(Math.max(Math.abs(left?.[i]||0),Math.abs(right?.[i]||0))>.003){this.active++;this.average+=(c.reduction-this.average)/Math.min(this.active+quick,slow);}
    const makeup=10**(-this.average*auto/20);c.left*=makeup;c.right*=makeup;
   }
   output[0][i]=c.left;if(output[1])output[1][i]=c.right;
   this.minimum=Math.min(this.minimum,c.reduction);
  }
  this.frames+=output[0].length;
  if(this.reportMeter&&this.frames>=sampleRate/10){this.port.postMessage({reduction:this.minimum});this.frames=0;this.minimum=0;}
  return true;
 }
}
registerProcessor('warlike-compressor',CompressorProcessor);

class DeesserProcessor extends CompressorProcessor {
 static get parameterDescriptors(){return [...super.parameterDescriptors,{name:'frequency',defaultValue:6500,minValue:20,maxValue:20000,automationRate:'a-rate'}];}
 constructor(options){super(options);this.compressor=new StereoDeesser(sampleRate);}
}
registerProcessor('warlike-deesser',DeesserProcessor);
