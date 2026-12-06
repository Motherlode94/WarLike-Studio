import {AlgorithmicReverb,reverbType} from './reverb-dsp.js';
// AE.12 algorithmic reverbs (reverb-dsp.js), wet only, stereo out. Type 0 (Classique) = silence: the
// plug-in's own convolver plays instead. A change of type starts a fresh model (no tail of another type).
class ReverbProcessor extends AudioWorkletProcessor {
 static get parameterDescriptors(){return [
  {name:'decay',defaultValue:1.8,minValue:.1,maxValue:12,automationRate:'k-rate'},
  {name:'type',defaultValue:0,minValue:0,maxValue:4,automationRate:'k-rate'}
 ];}
 constructor(){super();this.alive=true;this.kind=0;this.model=null;this.port.onmessage=e=>{if(e.data?.type==='dispose'){this.alive=false;this.port.close();}};}
 process(inputs,outputs,parameters){
  if(!this.alive)return false;
  const out=outputs[0],kind=reverbType(parameters.type[0]);
  if(kind===0){this.kind=0;this.model=null;for(const ch of out)ch.fill(0);return true;}
  if(kind!==this.kind||!this.model){this.kind=kind;this.model=new AlgorithmicReverb(sampleRate,kind);}
  const input=inputs[0],l=input[0],r=input[1]||input[0],decay=parameters.decay[0],n=out[0].length,ol=out[0],or=out[1]||null;
  for(let i=0;i<n;i++){const [a,b]=this.model.process(l?l[i]:0,r?r[i]:0,decay);ol[i]=a;if(or)or[i]=b;}
  return true;
 }
}
registerProcessor('warlike-reverb',ReverbProcessor);
