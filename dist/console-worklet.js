import {ConsoleStrip,CONSOLE_MODELS,CONSOLE_DRIVE_MAX} from './console-dsp.js';
// AE.18 channel strip of the WAR Analog Console (console-dsp.js): pan (a-rate, automatable) then color.
// A mono input is panned at equal power; a stereo input by balance (or the legacy Web Audio law).
class ConsoleProcessor extends AudioWorkletProcessor {
 static get parameterDescriptors(){return [
  {name:'pan',defaultValue:0,minValue:-1,maxValue:1,automationRate:'a-rate'},
  {name:'law',defaultValue:1,minValue:0,maxValue:1,automationRate:'k-rate'},
  {name:'model',defaultValue:0,minValue:0,maxValue:CONSOLE_MODELS.length-1,automationRate:'k-rate'},
  {name:'drive',defaultValue:0,minValue:0,maxValue:CONSOLE_DRIVE_MAX,automationRate:'k-rate'}
 ];}
 constructor(){super();this.alive=true;this.strip=new ConsoleStrip(sampleRate);this.port.onmessage=e=>{if(e.data?.type==='dispose'){this.alive=false;this.port.close();}};}
 process(inputs,outputs,parameters){
  if(!this.alive)return false;
  const input=inputs[0]||[],out=outputs[0];
  // Nothing connected is playing on this track: let the browser stop calling it until sound comes back. An empty
  // track otherwise costs as much as a full one.
  if(!input.length){for(const ch of out)ch.fill(0);return false;}
  this.strip.process(input[0],input.length>1?input[1]:null,out[0],out[1],parameters.pan,Math.round(parameters.law[0]),parameters.model[0],parameters.drive[0]);
  return true;
 }
}
registerProcessor('warlike-console',ConsoleProcessor);
