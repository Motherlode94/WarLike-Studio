import {AnalogCircuit,CIRCUIT_FIR_FRAMES} from './analog-circuit-dsp.js';
// AE.10 analog circuits (analog-circuit-dsp.js). The total delay is padded to `frames` (the delay of the
// WaveShaper it stands in for), so choosing a circuit never changes a plug-in's latency or its dry alignment.
class AnalogCircuitProcessor extends AudioWorkletProcessor {
 static get parameterDescriptors(){return [
  {name:'drive',defaultValue:0,minValue:-24,maxValue:48,automationRate:'k-rate'},
  {name:'bias',defaultValue:.5,minValue:0,maxValue:1,automationRate:'k-rate'},
  // 0 = Classique (the plug-in's own WaveShaper runs; this node outputs silence), 1 Lampe, 2 Bande, 3 Transformateur.
  {name:'model',defaultValue:0,minValue:0,maxValue:3,automationRate:'k-rate'}
 ];}
 constructor(options){
  super();this.alive=true;this.model=0;this.channels=[new AnalogCircuit(sampleRate),new AnalogCircuit(sampleRate)];
  const pad=Math.max(0,Math.round((options?.processorOptions?.frames??CIRCUIT_FIR_FRAMES)-CIRCUIT_FIR_FRAMES));
  this.pad=pad;this.lines=[new Float32Array(Math.max(1,pad)),new Float32Array(Math.max(1,pad))];this.index=0;
  this.port.onmessage=event=>{if(event.data?.type==='dispose'){this.alive=false;this.port.close();}};
 }
 process(inputs,outputs,parameters){
  if(!this.alive)return false;
  const input=inputs[0],output=outputs[0],model=Math.round(parameters.model[0]),drive=10**(parameters.drive[0]/20),bias=parameters.bias[0];
  if(model<1||model>3){for(const ch of output)ch.fill(0);this.model=0;return true;}
  // Coming back from Classique: start from a clean state, so nothing from before the switch is replayed.
  if(!this.model){this.channels=[new AnalogCircuit(sampleRate),new AnalogCircuit(sampleRate)];for(const line of this.lines)line.fill(0);this.index=0;}
  this.model=model;
  const n=output[0].length,pad=this.pad;let index=this.index;
  for(let c=0;c<output.length;c++){
   const src=input[c]||input[0],circuit=this.channels[Math.min(c,1)],line=this.lines[Math.min(c,1)],out=output[c];index=this.index;
   for(let i=0;i<n;i++){const y=circuit.process(src?src[i]:0,drive,bias,model);if(pad){out[i]=line[index];line[index]=y;index=index+1===pad?0:index+1;}else out[i]=y;}
  }
  this.index=index;return true;
 }
}
registerProcessor('warlike-circuit',AnalogCircuitProcessor);
