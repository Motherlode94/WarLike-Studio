import {noteIgnored} from './ignored-errors.js';
import {RELAY_REVISION} from './relay-dsp.js';
import {SWAY_BALANCE_REVISION} from './instrument-levels.js';
import {butterQ} from './filter-q.js';
import {dryAlignment,emberOversample} from './oversampling-latency.js';
import {calibrationStage,calibrationGain} from './analog-calibration.js';
import {createStudioEffects,syncStudioEffect} from './studio-pack-audio.js';
import {createHardiEffects,syncHardiEffect} from './hardi-audio.js';
import {createHardiVocalEffects,syncHardiVocalEffect} from './hardi-vocal-audio.js';
import {createElianaEffects,syncElianaEffect} from './eliana-audio.js';
import {createForgeEffects,syncForgeEffect} from './forge-audio.js';
import {HARDI_VOCAL_EFFECTS} from './hardi-vocal.js';
import {STUDIO_EFFECTS} from './studio-packs.js';
import {createExoEffects,syncExoEffect} from './exo-audio.js';
import {gateControl,deessControl,gain,relayTimes} from './packs.js';
const curve=fn=>Float32Array.from({length:4097},(_,i)=>fn(i/2048-1));
const rectifierCurve=curve(Math.abs);
function makeScope(ctx){const nodes=[],oscillators=[],cleanups=[];return {nodes,oscillators,cleanups,node(kind,...args){const n=ctx[kind](...args);nodes.push(n);return n;},dispose(){for(const cleanup of cleanups)cleanup();for(const n of oscillators)try{n.stop();}catch(ignoredError){noteIgnored(ignoredError,'pack-audio · stop')}for(const n of nodes){try{if(n.curve instanceof Float32Array)n.curve=null;}catch(ignoredError){noteIgnored(ignoredError,'pack-audio · cleanup')}try{if(typeof n.normalize==='boolean'&&'buffer' in n)n.buffer=null;}catch(ignoredError){noteIgnored(ignoredError,'pack-audio · cleanup')}try{n.disconnect();}catch(ignoredError){noteIgnored(ignoredError,'pack-audio · disconnect')}}}};}
function module(ctx,scope){return {input:scope.node('createGain'),output:scope.node('createGain')};}
function envelope(ctx,scope,input){const rectifier=scope.node('createWaveShaper'),smooth=scope.node('createBiquadFilter'),scale=scope.node('createGain'),control=scope.node('createWaveShaper');rectifier.curve=rectifierCurve;smooth.type='lowpass';smooth.Q.value=.5;smooth.frequency.value=25;input.connect(rectifier);rectifier.connect(smooth);smooth.connect(scale);scale.connect(control);return {smooth,scale,control};}
function blend(scope,input,wetSource,output){const dry=scope.node('createGain'),wet=scope.node('createGain');input.connect(dry);wetSource.connect(wet);dry.connect(output);wet.connect(output);return {dry,wet};}
// AE.04: SWAY's auto-pan. StereoPannerNode adds one channel into the other on a stereo signal (+6 dB at the
// extremes, audit finding 3). From DSP revision 8 SWAY pans by balance through the console strip (AE.18),
// whose pan AudioParam takes the LFO like the panner did. Older sessions keep the StereoPannerNode.
// AE.03: RELAY as one processor from DSP revision 9 (relay-dsp.js): the native feedback cycle rendered
// differently from one render to the next. Older sessions keep the native circuit.
function relayWorklet(ctx,scope){
  if((ctx.__dspRevision||1)<RELAY_REVISION||!ctx.audioWorklet)return null;
  try{const n=new AudioWorkletNode(ctx,'warlike-relay',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'max',channelInterpretation:'speakers'});
   scope.nodes.push(n);scope.cleanups.push(()=>{try{n.port.postMessage({type:'dispose'});n.port.close();}catch(ignoredError){noteIgnored(ignoredError,'pack-audio · port')}});return n;}catch{return null;}
}
function swayPanner(ctx,scope){
  if((ctx.__dspRevision||1)>=SWAY_BALANCE_REVISION&&ctx.audioWorklet)try{
    const n=new AudioWorkletNode(ctx,'warlike-console',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'max',channelInterpretation:'speakers'});
    n.parameters.get('law').value=1;n.pan=n.parameters.get('pan');scope.nodes.push(n);scope.cleanups.push(()=>{try{n.port.postMessage({type:'dispose'});n.port.close();}catch(ignoredError){noteIgnored(ignoredError,'pack-audio · port')}});return n;
  }catch(ignoredError){noteIgnored(ignoredError,'pack-audio · port')}
  return scope.node('createStereoPanner');
}
export function createPackProcessors(ctx,cleanInput,creativeInput,{detached=false,types=null}={}){
  const scope=makeScope(ctx),modules={};let last=cleanInput;
  for(const id of ['hush','sibil'].filter(id=>!types||types.includes(id))){const m=modules[id]=module(ctx,scope);if(!detached)last.connect(m.input);last=m.output;
    if(id==='hush'){m.key=scope.node('createBiquadFilter');m.key.type='highpass';m.key.frequency.value=0;m.key.Q.value=butterQ(ctx,Math.SQRT1_2);m.input.connect(m.key);m.envelope=envelope(ctx,scope,m.key);m.controlled=scope.node('createGain');m.controlled.gain.value=0;m.input.connect(m.controlled);m.envelope.control.connect(m.controlled.gain);m.controlled.connect(m.output);}
    else{m.band=scope.node('createBiquadFilter');m.band.type='bandpass';m.band.Q.value=.7;m.band.frequency.value=6500;m.input.connect(m.band);m.envelope=envelope(ctx,scope,m.band);m.correction=scope.node('createGain');m.correction.gain.value=0;m.band.connect(m.correction);m.envelope.control.connect(m.correction.gain);m.input.connect(m.output);m.correction.connect(m.output);}
    m.monitor=scope.node('createAnalyser');m.monitor.fftSize=32;m.envelope.control.connect(m.monitor);
  }
  const cleanOutput=last;last=creativeInput;
  for(const id of ['ember','orbit','sway','relay','tilteq','notch','slap','phase','ring'].filter(id=>!types||types.includes(id))){const m=modules[id]=module(ctx,scope);if(!detached)last.connect(m.input);last=m.output;
    if(id==='ember'){const mode=emberOversample(ctx.__dspRevision);m.shaper=scope.node('createWaveShaper');m.shaper.oversample=mode;m.dc=scope.node('createBiquadFilter');m.dc.type='highpass';m.dc.frequency.value=20;m.dc.Q.value=butterQ(ctx,.5);m.tone=scope.node('createBiquadFilter');m.tone.type='lowpass';m.tone.Q.value=butterQ(ctx,.5);m.input.connect(m.shaper);m.cal=calibrationStage(ctx,k=>scope.node(k),m.shaper,m.dc);m.dc.connect(m.tone);{const align=dryAlignment(ctx,mode);let dry=m.input;if(align){m.dryDelay=scope.node('createDelay',.05);m.dryDelay.delayTime.value=align;m.input.connect(m.dryDelay);dry=m.dryDelay;}m.blend=blend(scope,dry,m.tone,m.output);}}
    if(id==='orbit'){m.left=scope.node('createDelay');m.right=scope.node('createDelay');m.fb=[scope.node('createGain'),scope.node('createGain')];for(const g of m.fb)g.gain.value=0;m.left.connect(m.fb[0]);m.fb[0].connect(m.left);m.right.connect(m.fb[1]);m.fb[1].connect(m.right);m.panL=scope.node('createStereoPanner');m.panR=scope.node('createStereoPanner');m.sum=scope.node('createGain');m.sum.gain.value=.5;m.lfo=scope.node('createOscillator');m.depthL=scope.node('createGain');m.depthR=scope.node('createGain');m.input.connect(m.left);m.input.connect(m.right);m.left.connect(m.panL);m.right.connect(m.panR);m.panL.connect(m.sum);m.panR.connect(m.sum);m.lfo.connect(m.depthL);m.lfo.connect(m.depthR);m.depthL.connect(m.left.delayTime);m.depthR.connect(m.right.delayTime);m.blend=blend(scope,m.input,m.sum,m.output);scope.oscillators.push(m.lfo);m.lfo.start(0);}
    if(id==='sway'){m.amp=scope.node('createGain');m.pan=swayPanner(ctx,scope);m.lfo=scope.node('createOscillator');m.depth=scope.node('createGain');m.panDepth=scope.node('createGain');m.input.connect(m.amp);m.amp.connect(m.pan);m.lfo.connect(m.depth);m.depth.connect(m.amp.gain);m.lfo.connect(m.panDepth);m.panDepth.connect(m.pan.pan);m.blend=blend(scope,m.input,m.pan,m.output);scope.oscillators.push(m.lfo);m.lfo.start(0);}
    if(id==='phase'){m.lfo=scope.node('createOscillator');m.filters=[];m.depths=[];let source=m.input;for(let i=0;i<4;i++){const filter=scope.node('createBiquadFilter'),depth=scope.node('createGain');filter.type='allpass';filter.Q.value=.7;source.connect(filter);source=filter;m.lfo.connect(depth);depth.connect(filter.frequency);m.filters.push(filter);m.depths.push(depth);}m.blend=blend(scope,m.input,source,m.output);scope.oscillators.push(m.lfo);m.lfo.start(0);}
    if(id==='ring'){m.carrier=scope.node('createOscillator');m.amp=scope.node('createGain');m.amp.gain.value=0;m.input.connect(m.amp);m.carrier.connect(m.amp.gain);m.tone=scope.node('createBiquadFilter');m.tone.type='lowpass';m.tone.Q.value=butterQ(ctx,Math.SQRT1_2);m.tone.frequency.value=ctx.sampleRate/2;m.amp.connect(m.tone);m.blend=blend(scope,m.input,m.tone,m.output);scope.oscillators.push(m.carrier);m.carrier.start(0);}
    if(id==='tilteq'){m.low=scope.node('createBiquadFilter');m.low.type='lowshelf';m.high=scope.node('createBiquadFilter');m.high.type='highshelf';m.low.frequency.value=1000;m.high.frequency.value=1000;m.input.connect(m.low);m.low.connect(m.high);m.trim=scope.node('createGain');m.high.connect(m.trim);m.blend=blend(scope,m.input,m.trim,m.output);}
    if(id==='notch'){m.filter=scope.node('createBiquadFilter');m.filter.type='notch';m.input.connect(m.filter);m.lfo=scope.node('createOscillator');m.sweep=scope.node('createGain');m.sweep.gain.value=0;m.lfo.connect(m.sweep);m.sweep.connect(m.filter.frequency);scope.oscillators.push(m.lfo);m.lfo.start(0);m.blend=blend(scope,m.input,m.filter,m.output);}
    if(id==='slap'){m.delay=scope.node('createDelay',.5);m.filter=scope.node('createBiquadFilter');m.filter.type='lowpass';m.feedback=scope.node('createGain');m.input.connect(m.delay);m.delay.connect(m.filter);m.lowcut=scope.node('createBiquadFilter');m.lowcut.type='highpass';m.lowcut.frequency.value=0;m.lowcut.Q.value=butterQ(ctx,Math.SQRT1_2);m.filter.connect(m.lowcut);m.lowcut.connect(m.feedback);m.feedbackConnected=false;m.blend=blend(scope,m.input,m.lowcut,m.output);}
    if(id==='relay'&&(m.worklet=relayWorklet(ctx,scope))){const w=m.worklet;m.input.connect(w);m.blend=blend(scope,m.input,w,m.output);m.params={timeL:w.parameters.get('timeL'),timeR:w.parameters.get('timeR'),feedback:w.parameters.get('feedback'),tone:w.parameters.get('tone')};w.parameters.get('q').value=butterQ(ctx,.5);m.bindings={feedback:[m.params.feedback],tone:[m.params.tone],mix:[[m.blend.dry.gain,x=>1-x],m.blend.wet.gain]};}
    else if(id==='relay'){m.left=scope.node('createDelay',6);m.right=scope.node('createDelay',6);m.panL=scope.node('createStereoPanner');m.panR=scope.node('createStereoPanner');m.panL.pan.value=-1;m.panR.pan.value=1;m.feedbackL=scope.node('createGain');m.feedbackR=scope.node('createGain');m.toneL=scope.node('createBiquadFilter');m.toneR=scope.node('createBiquadFilter');m.toneL.type=m.toneR.type='lowpass';m.toneL.Q.value=m.toneR.Q.value=butterQ(ctx,.5);m.sum=scope.node('createGain');m.sum.gain.value=.7;m.input.connect(m.left);m.left.connect(m.panL);m.panL.connect(m.sum);m.left.connect(m.feedbackL);m.feedbackL.connect(m.toneR);m.toneR.connect(m.right);m.right.connect(m.panR);m.panR.connect(m.sum);m.right.connect(m.feedbackR);m.feedbackR.connect(m.toneL);m.toneL.connect(m.left);m.blend=blend(scope,m.input,m.sum,m.output);}
  }
  Object.assign(modules,createExoEffects(ctx,scope,types),createStudioEffects(ctx,scope,types),createHardiEffects(ctx,scope,types),createHardiVocalEffects(ctx,scope,types),createElianaEffects(ctx,scope,types),createForgeEffects(ctx,scope,types));
  return {modules,cleanOutput,creativeOutput:last,dispose:()=>scope.dispose()};
}
export function syncPackProcessors(rack,effects,bpm,now=0,initial=false,session=null){
  const set=(p,v)=>initial?p.setValueAtTime(v,now):p.setTargetAtTime(v,now,.02);
  for(const [id,m] of Object.entries(rack.modules)){const state=effects[id],on=state.enabled,signature=JSON.stringify([state,rack.inputChannelsByType?.[id]||rack.inputChannels,id.startsWith('forgetune')?session:null]);if(signature===m.signature&&m.bpm===bpm)continue;m.signature=signature;m.bpm=bpm;
    if(id.startsWith('eliana')){syncElianaEffect(id,m,state,now,initial);continue;}
    if(id.startsWith('forge')){syncForgeEffect(id,m,state,bpm,now,initial,session);continue;}
    if(Object.hasOwn(HARDI_VOCAL_EFFECTS,id)){syncHardiVocalEffect(id,m,state,now,initial);continue;}
    if(id.startsWith('hardi')){syncHardiEffect(id,m,state,now,initial);continue;}
    if(STUDIO_EFFECTS[id]){syncStudioEffect(m.input.context,id,m,state,bpm,now,initial,rack.inputChannelsByType?.[id]||rack.inputChannels||1);continue;}
    if(id.startsWith('exo')){syncExoEffect(m.input.context,id,m,state,now,initial,rack.inputChannelsByType?.[id]||rack.inputChannels||1);continue;}
    if(id==='hush'||id==='sibil'){
      const threshold=gain(state.threshold);set(m.envelope.scale.gain,(id==='hush'?.5:1/32)/threshold);
      m.envelope.control.curve=curve(x=>id==='hush'?(on?gateControl(x,state.range):1):(on?deessControl(x,state.range,state.mix):0));
      if(id==='hush'){set(m.envelope.smooth.frequency,1/(2*Math.PI*state.response/1000));set(m.key.frequency,(state.keyFilter??20)<=20?0:state.keyFilter);}else set(m.band.frequency,state.frequency);
    }
    if(m.blend){const mix=on?state.mix:0;set(m.blend.dry.gain,1-mix);set(m.blend.wet.gain,mix*(['ember','ring','phase','sway'].includes(id)?gain(state.output??0):1));}
    if(id==='ember'){const k=1+state.drive/24*15,bias=state.character*.35,offset=Math.tanh(bias*k),norm=Math.max(Math.abs(Math.tanh((1+bias)*k)-offset),Math.abs(Math.tanh((-1+bias)*k)-offset));m.shaper.curve=curve(x=>(Math.tanh((x+bias)*k)-offset)/norm);if(m.cal)set(m.cal.gain,calibrationGain(m.shaper.curve));set(m.tone.frequency,state.tone);}
    if(id==='orbit'){const base=(state.delay??16)/1000,fb=on?(state.feedback??0):0;set(m.lfo.frequency,on?state.rate:0);set(m.left.delayTime,base);set(m.right.delayTime,base+.005);for(const g of m.fb)set(g.gain,fb);set(m.depthL.gain,state.depth*.007);set(m.depthR.gain,-state.depth*.007);set(m.panL.pan,-state.width);set(m.panR.pan,state.width);}
    if(id==='sway'){const wave=['sine','triangle','square'][Math.round(state.shape??0)]||'sine';if(m.lfo.type!==wave)m.lfo.type=wave;set(m.lfo.frequency,on?state.rate:0);set(m.amp.gain,1-state.depth/2);set(m.depth.gain,state.depth/2);set(m.panDepth.gain,state.pan);}
    if(id==='phase'){set(m.lfo.frequency,on?state.rate:0);for(let i=0;i<4;i++){const center=state.frequency*2**(i-1);set(m.filters[i].frequency,center);set(m.depths[i].gain,center*.7*state.depth);set(m.filters[i].Q,state.resonance??.7);}}
    if(id==='ring'){const wave=['sine','triangle','square'][Math.round(state.shape??0)]||'sine';if(m.carrier.type!==wave)m.carrier.type=wave;set(m.carrier.frequency,on?state.frequency:0);set(m.tone.frequency,(state.tone??20000)>=19950?(m.input.context?.sampleRate||48000)/2:state.tone);}
    if(id==='tilteq'){set(m.low.frequency,state.pivot);set(m.high.frequency,state.pivot);set(m.low.gain,-state.tilt);set(m.high.gain,state.tilt);set(m.trim.gain,gain(state.output??0));}
    if(id==='notch'){set(m.filter.frequency,state.frequency);set(m.filter.Q,state.q);set(m.lfo.frequency,state.sweep??1);set(m.sweep.gain,on?(state.sweepDepth??0)*state.frequency*.6:0);}
    if(id==='slap'){set(m.delay.delayTime,state.time/1000);const feedback=on?state.feedback:0;set(m.feedback.gain,feedback);if(feedback>0&&!m.feedbackConnected){m.feedback.connect(m.delay);m.feedbackConnected=true;}else if(feedback===0&&m.feedbackConnected){m.feedback.disconnect();m.feedbackConnected=false;}set(m.filter.frequency,state.tone);set(m.lowcut.frequency,(state.lowcut??20)<=20?0:state.lowcut);}
    if(id==='relay'&&m.worklet){const times=relayTimes(bpm,state.beats);set(m.params.timeL,times[0]);set(m.params.timeR,times[1]);set(m.params.feedback,on?state.feedback:0);set(m.params.tone,state.tone);}
    else if(id==='relay'){const times=relayTimes(bpm,state.beats);set(m.left.delayTime,times[0]);set(m.right.delayTime,times[1]);set(m.feedbackL.gain,on?state.feedback:0);set(m.feedbackR.gain,on?state.feedback:0);set(m.toneL.frequency,state.tone);set(m.toneR.frequency,state.tone);}
  }
}
