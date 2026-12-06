import {RelayDelay,RELAY_MAX_SECONDS} from './relay-dsp.js';
// AE.03 RELAY ping-pong (relay-dsp.js): deterministic replacement for the native feedback cycle. Wet only.
class RelayProcessor extends AudioWorkletProcessor {
 static get parameterDescriptors(){return [
  {name:'timeL',defaultValue:.375,minValue:.003,maxValue:RELAY_MAX_SECONDS,automationRate:'a-rate'},
  {name:'timeR',defaultValue:.5625,minValue:.003,maxValue:RELAY_MAX_SECONDS,automationRate:'a-rate'},
  {name:'feedback',defaultValue:0,minValue:0,maxValue:.98,automationRate:'k-rate'},
  {name:'tone',defaultValue:8000,minValue:10,maxValue:24000,automationRate:'k-rate'},
  {name:'q',defaultValue:-3.0103,minValue:-40,maxValue:40,automationRate:'k-rate'}
 ];}
 constructor(){super();this.alive=true;this.relay=new RelayDelay(sampleRate);this.port.onmessage=e=>{if(e.data?.type==='dispose'){this.alive=false;this.port.close();}};}
 process(inputs,outputs,p){
  if(!this.alive)return false;
  const input=inputs[0]||[],out=outputs[0];
  this.relay.process(input[0]||null,input.length>1?input[1]:null,out[0],out[1],p.timeL,p.timeR,p.feedback[0],p.tone[0],p.q[0]);
  return true;
 }
}
registerProcessor('warlike-relay',RelayProcessor);
