import {butterQ} from './filter-q.js';
import {dryAlignment,measureOversamplingLatency} from './oversampling-latency.js';
import {circuitEqFilters} from './circuit-eq-model.js';
import {calibrationStage,calibrationGain} from './analog-calibration.js';
import {createVoiceShift} from './voice-shift-audio.js';
import {createCompressor} from './compressor-audio.js';
import {createVectorLimiter,syncVectorLimiter} from './vector-limit-audio.js';
import {alterFilterRate} from './alter-filter-model.js';
import {alterEchoSeconds,alterEchoCurve} from './alter-echo-model.js';
import {alterDoubleVoice} from './alter-double-model.js';
import {doublerVoice,doublerVoices,DOUBLER_VOICES_REVISION} from './vox-doubler-model.js';
import {voxWarmCurve} from './vox-warm-model.js';
import {micColorGains} from './vox-mic-model.js';
import {voxCleanCurve,voxGateCurve} from './vox-clean-model.js';
import {circuitColorCurve} from './circuit-color-model.js';
import {addCircuit,syncCircuit,circuitBindings} from './analog-circuit-audio.js';
import {STUDIO_EFFECTS} from './studio-packs.js';
import {createVoxBC,syncVoxBC} from './vox-bc-audio.js';
import {createExoEffects,syncExoEffect} from './exo-audio.js';
import {VOX_MIX_PARTS,VOX_MIX_LAWS,voxMixParts} from './vox-mix-model.js';
const db=x=>10**(x/20),curve=fn=>Float32Array.from({length:4097},(_,i)=>fn(i/2048-1)),prepared=new WeakMap();
export async function prepareStudioContext(ctx){await measureOversamplingLatency();if(!ctx.audioWorklet)return;if(!prepared.has(ctx)){const task=Promise.all([
 ctx.audioWorklet.addModule(new URL('./vocal-worklet.js',import.meta.url)),
 ctx.audioWorklet.addModule(new URL('./voice-shift-worklet.js',import.meta.url)),
 ctx.audioWorklet.addModule(new URL('./vector-limit-worklet.js',import.meta.url)),
 ctx.audioWorklet.addModule(new URL('./compressor-worklet.js',import.meta.url)),
 ctx.audioWorklet.addModule(new URL('./forge-worklet.js',import.meta.url)),
 ctx.audioWorklet.addModule(new URL('./analog-circuit-worklet.js',import.meta.url)),
 ctx.audioWorklet.addModule(new URL('./reverb-worklet.js',import.meta.url)),
 ctx.audioWorklet.addModule(new URL('./console-worklet.js',import.meta.url)),
 ctx.audioWorklet.addModule(new URL('./relay-worklet.js',import.meta.url))
 ]).catch(error=>{prepared.delete(ctx);throw error;});prepared.set(ctx,task);}await prepared.get(ctx);}
// VOX MIX: the stages of a vocal mix in series. Every node belongs to the caller's scope, like any other module.
function createVoxMix(ctx,scope){
 const input=scope.node('createGain'),output=scope.node('createGain'),trim=scope.node('createGain'),level=scope.node('createGain');
 const parts={...createStudioEffects(ctx,scope,VOX_MIX_PARTS),...createExoEffects(ctx,scope,['exospace'])};
 input.connect(trim);let last=trim;for(const id of VOX_MIX_PARTS){last.connect(parts[id].input);last=parts[id].output;}
 last.connect(level);level.connect(output);
 const L=VOX_MIX_LAWS,{voxclean:clean,voxlevel:dyn,circuiteq:eq,voxwarm:warm,voxdoubler:dbl,alterecho:echo}=parts,mapped=(targets,law)=>targets.map(t=>{const [param,fn=x=>x]=Array.isArray(t)?t:[t];return [param,x=>fn(law(x))];});
 const bindings={input:[[trim.gain,db,true]],output:[[level.gain,db,true]],highpass:clean.bindings.highpass,
  presence:eq.bindings.presence,air:eq.bindings.air,body:eq.bindings.low,mud:mapped(eq.bindings.body||[],x=>-x),
  double:mapped(dbl.bindings.mix,L.doubleMix),echo:mapped(echo.bindings.mix,L.echoMix)};
 return {input,output,trim,level,parts,bindings};
}
export function createStudioEffects(ctx,scope,types=null){const modules={},node=(kind,...args)=>scope.node(kind,...args),join=(a,b)=>a.connect(b),
 // Dry path beside an oversampled shaper: delayed like the shaped path since DSP revision 4 (no comb filter).
 alignDry=(m,mode)=>{const align=dryAlignment(ctx,mode);if(!align){join(m.input,m.dry);return;}m.dryDelay=node('createDelay',.05);m.dryDelay.delayTime.value=align;join(m.input,m.dryDelay);join(m.dryDelay,m.dry);};
 for(const id of Object.keys(STUDIO_EFFECTS)){if(types&&!types.includes(id))continue;if(id==='voxaireq'||id==='voxambience'){modules[id]=createVoxBC(ctx,scope,id);continue;}if(id==='voxmix'){modules[id]=createVoxMix(ctx,scope);continue;}const m=modules[id]={input:node('createGain'),output:node('createGain'),bindings:{}};
  if(id==='circuiteq'||id==='vectoreq'){m.bands=[];let last=m.input;const keys=id==='circuiteq'?['low','body','presence','air']:Array.from({length:6},(_,i)=>'g'+i);keys.forEach((key,i)=>{const band=node('createBiquadFilter');band.type=id==='circuiteq'&&i===0?'lowshelf':id==='circuiteq'&&i===3?'highshelf':'peaking';join(last,band);last=band;m.bands.push(band);m.bindings[key]=[band.gain];m.bindings[id==='circuiteq'?['lowFreq','bodyFreq','presenceFreq','airFreq'][i]:'f'+i]=[band.frequency];if(id==='vectoreq')m.bindings['q'+i]=[band.Q];});if(id==='circuiteq'){m.shapes=[0,1].map(()=>{const band=node('createBiquadFilter');band.type='peaking';band.gain.value=0;join(last,band);last=band;return band;});
   // Automation of a band also moves its shape filter, following the circuit chosen (circuit-eq-model.js).
   const shape=(key,index,field)=>[m.shapes[index][field],x=>circuitEqFilters({...m.lastState,[key]:x},ctx.sampleRate/2)[4+index][field==='gain'?'gain':'frequency']];
   m.bindings.low.push(shape('low',0,'gain'));m.bindings.lowFreq.push(shape('lowFreq',0,'frequency'));m.bindings.air.push(shape('air',1,'gain'));m.bindings.airFreq.push(shape('airFreq',1,'frequency'));}m.level=node('createGain');join(last,m.level);join(m.level,m.output);m.bindings.output=[[m.level.gain,db,true]];}
  if(['circuitbus','vectorcomp','voxlevel'].includes(id)){m.comp=createCompressor(ctx,scope);m.second=id==='voxlevel'?createCompressor(ctx,scope):null;m.dryDelay=node('createDelay',.1);m.dry=node('createGain');m.wet=node('createGain');m.level=node('createGain');join(m.input,m.comp);if(m.second){join(m.comp,m.second);join(m.second,m.wet);}else join(m.comp,m.wet);join(m.input,m.dryDelay);join(m.dryDelay,m.dry);join(m.dry,m.level);join(m.wet,m.level);join(m.level,m.output);m.dryDelay.delayTime.value=m.comp.latency*(m.second?2:1);for(const key of ['threshold','ratio','knee'])m.bindings[key]=[m.comp[key]];for(const key of ['attack','release'])m.bindings[key]=[[m.comp[key],x=>x/1000]];m.bindings.output=[[m.level.gain,db,true]];m.bindings.mix=[[m.dry.gain,x=>1-x],m.wet.gain];if(m.second){m.bindings.ratio=[m.second.ratio];m.bindings.release=[[m.second.release,x=>x/1000]];}}
  if(id==='circuitcolor'){m.shaper=node('createWaveShaper');m.shaper.oversample='2x';m.dc=node('createBiquadFilter');m.dc.type='highpass';m.dc.frequency.value=20;m.tone=node('createBiquadFilter');m.tone.type='lowpass';m.tone.Q.value=butterQ(ctx,.5);m.dry=node('createGain');m.wet=node('createGain');m.level=node('createGain');join(addCircuit(ctx,node,scope,m,{from:m.input,to:m.dc,mode:'2x'}),m.shaper);m.cal=calibrationStage(ctx,node,m.shaper,m.dc);join(m.dc,m.tone);join(m.tone,m.wet);alignDry(m,'2x');join(m.dry,m.level);join(m.wet,m.level);join(m.level,m.output);m.bindings={tone:[m.tone.frequency],mix:[[m.dry.gain,x=>1-x],m.wet.gain],output:[[m.level.gain,db,true]]};}
  if(id==='alterdouble'){m.hp=node('createBiquadFilter');m.hp.type='highpass';m.hp.Q.value=butterQ(ctx,.5);join(m.input,m.hp);m.dry=node('createGain');m.wet=node('createGain');join(m.input,m.dry);join(m.dry,m.output);join(m.wet,m.output);m.voices=[];for(const sign of [-1,1]){const delay=node('createDelay',.1),lfo=node('createOscillator'),depth=node('createGain'),pan=node('createStereoPanner');join(m.hp,delay);join(delay,pan);join(pan,m.wet);join(lfo,depth);depth.connect(delay.delayTime);lfo.start(0);scope.oscillators.push(lfo);m.voices.push({delay,lfo,depth,pan,sign});}m.bindings.focus=[m.hp.frequency];m.bindings.mix=[[m.dry.gain,x=>1-x], [m.wet.gain,x=>x*.5]];}
  if(id==='alterecho'){m.delay=node('createDelay',6);m.feedback=node('createGain');m.tone=node('createBiquadFilter');m.tone.type='lowpass';m.duck=node('createGain');m.duck.gain.value=0;m.wet=node('createGain');m.rect=node('createWaveShaper');m.rect.curve=curve(Math.abs);m.smooth=node('createBiquadFilter');m.smooth.type='lowpass';m.smooth.frequency.value=12;m.control=node('createWaveShaper');join(m.input,m.output);join(m.input,m.delay);join(m.delay,m.feedback);join(m.feedback,m.tone);join(m.tone,m.delay);join(m.delay,m.duck);join(m.duck,m.wet);join(m.wet,m.output);join(m.input,m.rect);join(m.rect,m.smooth);join(m.smooth,m.control);m.control.connect(m.duck.gain);m.monitor=node('createAnalyser');m.monitor.fftSize=256;m.control.connect(m.monitor);m.bindings={feedback:[m.feedback.gain],tone:[m.tone.frequency],mix:[m.wet.gain]};}
  if(id==='alterfilter'){m.filter=node('createBiquadFilter');m.filter.type='lowpass';m.lfo=node('createOscillator');m.depth=node('createGain');m.dry=node('createGain');m.wet=node('createGain');join(m.input,m.filter);join(m.filter,m.wet);join(m.input,m.dry);join(m.wet,m.output);join(m.dry,m.output);join(m.lfo,m.depth);m.depth.connect(m.filter.detune);m.lfo.start(0);scope.oscillators.push(m.lfo);m.bindings={cutoff:[m.filter.frequency],q:[m.filter.Q],depth:[m.depth.gain],mix:[[m.dry.gain,x=>1-x],m.wet.gain]};}
  if(id==='vectorlimit'){const limiter=createVectorLimiter(ctx,scope);join(m.input,limiter.input);join(limiter.output,m.output);Object.assign(m,{drive:limiter.drive,scaleOut:limiter.output,limiter,bindings:limiter.bindings});Object.defineProperty(m,'reduction',{get:()=>limiter.reduction});}
  if(id==='voxtune'){if(!ctx.audioWorklet||typeof AudioWorkletNode==='undefined')throw Error('VOX TUNE demande AudioWorklet et une connexion HTTPS.');m.pitch=new AudioWorkletNode(ctx,'warlike-vocal-pitch',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit'});scope.nodes.push(m.pitch);join(m.input,m.pitch);join(m.pitch,m.output);m.bindings=Object.fromEntries([...m.pitch.parameters].map(([key,value])=>[key,[value]]));}
  if(id==='voxshift'){
   m.pitch=createVoiceShift(ctx,scope);m.tone=node('createBiquadFilter');m.tone.type='lowpass';m.tone.Q.value=butterQ(ctx,Math.SQRT1_2);m.tone.frequency.value=ctx.sampleRate/2;m.level=node('createGain');join(m.input,m.pitch);join(m.pitch,m.tone);join(m.tone,m.level);join(m.level,m.output);
   m.bindings={...Object.fromEntries([...m.pitch.parameters].map(([key,value])=>[key,[value]])),output:[[m.level.gain,db,true]]};
  }
  if(id==='voxformant'){
   m.dry=node('createGain');m.wet=node('createGain');m.low=node('createBiquadFilter');m.mid=node('createBiquadFilter');m.high=node('createBiquadFilter');
   m.low.type='peaking';m.low.Q.value=1.2;m.mid.type='peaking';m.mid.Q.value=1.4;m.high.type='highshelf';
   m.level=node('createGain');join(m.level,m.output);join(m.input,m.dry);join(m.dry,m.level);
   join(m.input,m.low);join(m.low,m.mid);join(m.mid,m.high);join(m.high,m.wet);join(m.wet,m.level);
  }
  if(id==='voxmicmodel'){
    m.low=node('createBiquadFilter');m.low.type='lowshelf';m.low.frequency.value=180;
    m.presence=node('createBiquadFilter');m.presence.type='peaking';m.presence.frequency.value=3200;m.presence.Q.value=.85;
    m.air=node('createBiquadFilter');m.air.type='highshelf';m.air.frequency.value=9500;
    m.dry=node('createGain');m.wet=node('createGain');
    join(m.input,m.dry);join(m.dry,m.output);
    join(m.input,m.low);join(m.low,m.presence);join(m.presence,m.air);join(m.air,m.wet);join(m.wet,m.output);
  }
  if(id==='voxwarm'){
    m.shaper=node('createWaveShaper');m.shaper.oversample='4x';
    m.dc=node('createBiquadFilter');m.dc.type='highpass';m.dc.frequency.value=24;
    m.tone=node('createBiquadFilter');m.tone.type='lowpass';m.tone.Q.value=butterQ(ctx,.5);
    m.dry=node('createGain');m.wet=node('createGain');m.level=node('createGain');
    join(addCircuit(ctx,node,scope,m,{from:m.input,to:m.dc,mode:'4x'}),m.shaper);m.cal=calibrationStage(ctx,node,m.shaper,m.dc);join(m.dc,m.tone);join(m.tone,m.wet);
    alignDry(m,'4x');join(m.dry,m.output);join(m.wet,m.level);join(m.level,m.output);
  }
  if(id==='voxdoubler'){
    m.dry=node('createGain');m.wet=node('createGain');
    join(m.input,m.dry);join(m.dry,m.output);join(m.wet,m.output);
    // Revision 6: four voice lines through a low cut and a tone filter (vox-doubler-model.js); before, two lines.
    m.revision=ctx.__dspRevision||1;const fourVoices=m.revision>=DOUBLER_VOICES_REVISION;let bus=m.wet;
    if(fourVoices){m.lowcut=node('createBiquadFilter');m.lowcut.type='highpass';m.lowcut.Q.value=butterQ(ctx,Math.SQRT1_2);m.tone=node('createBiquadFilter');m.tone.type='lowpass';m.tone.Q.value=butterQ(ctx,Math.SQRT1_2);join(m.lowcut,m.tone);join(m.tone,m.wet);bus=m.lowcut;}
    m.voices=[];for(const sign of fourVoices?[-1,1,-1,1]:[-1,1]){
      const delay=node('createDelay',.15),lfo=node('createOscillator'),depth=node('createGain'),pan=node('createStereoPanner'),level=node('createGain');
      join(m.input,delay);join(delay,pan);join(pan,level);join(level,bus);
      join(lfo,depth);depth.connect(delay.delayTime);lfo.start(0);scope.oscillators.push(lfo);
      m.voices.push({delay,lfo,depth,pan,level,sign});
    }
  }
  if(id==='voxclean'){m.hp=node('createBiquadFilter');m.hp.type='highpass';m.hp.Q.value=butterQ(ctx,.5);m.band=node('createBiquadFilter');m.band.type='bandpass';m.band.Q.value=.8;m.rect=node('createWaveShaper');m.rect.curve=curve(Math.abs);m.smooth=node('createBiquadFilter');m.smooth.type='lowpass';m.smooth.frequency.value=30;m.scale=node('createGain');m.control=node('createWaveShaper');m.correction=node('createGain');m.correction.gain.value=0;m.air=node('createBiquadFilter');m.air.type='highshelf';m.air.frequency.value=10000;m.level=node('createGain');m.pass=node('createGain');m.corrPass=node('createGain');m.listen=node('createGain');m.listen.gain.value=0;
   // Noise expander between phrases: |x| smoothed, compared to the threshold through a curve that drives
   // a gain (same detector principle as the de-esser). Off (curve of zeros) by default.
   m.gate=node('createGain');m.gRect=node('createWaveShaper');m.gRect.curve=curve(Math.abs);m.gSmooth=node('createBiquadFilter');m.gSmooth.type='lowpass';m.gSmooth.frequency.value=20;m.gScale=node('createGain');m.gControl=node('createWaveShaper');m.gControl.curve=voxGateCurve(12);
   // Off = detector held at full scale (no reduction): an AudioParam, so the threshold can be automated in and out of Off.
   m.gOff=node('createConstantSource');m.gOff.offset.value=1;m.gOff.start(0);scope.oscillators.push(m.gOff);
   join(m.input,m.hp);join(m.hp,m.band);join(m.hp,m.pass);join(m.pass,m.air);join(m.band,m.correction);join(m.correction,m.corrPass);join(m.corrPass,m.air);join(m.correction,m.listen);join(m.listen,m.level);join(m.band,m.rect);join(m.rect,m.smooth);join(m.smooth,m.scale);join(m.scale,m.control);m.control.connect(m.correction.gain);
   join(m.hp,m.gRect);join(m.gRect,m.gSmooth);join(m.gSmooth,m.gScale);join(m.gScale,m.gControl);join(m.gOff,m.gControl);m.gControl.connect(m.gate.gain);join(m.air,m.gate);join(m.gate,m.level);join(m.level,m.output);m.bindings={highpass:[m.hp.frequency],frequency:[m.band.frequency],air:[m.air.gain],threshold:[[m.scale.gain,x=>1/32/db(x),true]],output:[[m.level.gain,db,true]],gate:[[m.gScale.gain,x=>x<=-90?0:1/32/db(x)],[m.gOff.offset,x=>x<=-90?1:0]],listen:[[m.pass.gain,x=>Math.round(x)?0:1],[m.corrPass.gain,x=>Math.round(x)?0:1],[m.listen.gain,x=>Math.round(x)?-1:0]]};}
  if(id==='voxformant')m.bindings={shift:[[m.low.frequency,x=>Math.min(ctx.sampleRate*.42,550*2**(x/12)),true],[m.mid.frequency,x=>Math.min(ctx.sampleRate*.42,1550*2**(x/12)),true],[m.high.frequency,x=>Math.min(ctx.sampleRate*.42,4200*2**(x/12)),true],[m.low.gain,x=>x*.75],[m.mid.gain,x=>x*1.15]],brightness:[m.high.gain],mix:[[m.dry.gain,x=>1-x],m.wet.gain],output:[[m.level.gain,db,true]]};
  if(id==='voxmicmodel')m.bindings={proximity:[[m.low.gain,x=>x+(m.profileOffset?.[0]||0)]],presence:[[m.presence.gain,x=>x+(m.profileOffset?.[1]||0)]],air:[[m.air.gain,x=>x+(m.profileOffset?.[2]||0)]],mix:[[m.dry.gain,x=>1-x],m.wet.gain]};
  if(id==='voxwarm')m.bindings={tone:[m.tone.frequency],mix:[[m.dry.gain,x=>1-x],m.wet.gain],output:[[m.level.gain,db,true]]};
  if(id==='voxdoubler')m.bindings=m.lowcut?{voices:[...m.voices.map((v,i)=>[v.level.gain,x=>doublerVoices({...m.lastState,voices:x})[i].level]),...m.voices.map((v,i)=>[v.pan.pan,x=>doublerVoices({...m.lastState,voices:x})[i].pan])],width:m.voices.map((v,i)=>[v.pan.pan,x=>doublerVoices({...m.lastState,width:x})[i].pan]),detune:m.voices.map((v,i)=>[v.depth.gain,x=>doublerVoices({...m.lastState,detune:x})[i].depth]),lowcut:[m.lowcut.frequency],tone:[m.tone.frequency],mix:[[m.dry.gain,x=>1-x],m.wet.gain]}:{voices:m.voices.map(v=>[v.level.gain,x=>Math.min(1,x/2)/2]),width:m.voices.map(v=>[v.pan.pan,x=>x*v.sign]),mix:[[m.dry.gain,x=>1-x],m.wet.gain]};
  if(id==='alterdouble'){m.bindings.rate=m.voices.map(v=>[v.lfo.frequency,x=>x*(v.sign>0?1.17:1)]);m.bindings.width=m.voices.map(v=>[v.pan.pan,x=>x*v.sign]);}
  if(id==='voxlevel'){delete m.bindings.threshold;m.bindings.peakThreshold=[m.comp.threshold];m.bindings.levelThreshold=[m.second.threshold];m.bindings.peakAttack=[[m.comp.attack,x=>x/1000]];m.bindings.character=[[m.comp.model,x=>Math.round(x)?1:0],[m.second.model,x=>Math.round(x)?2:0]];}

  if(m.circuit)m.bindings.circuit=circuitBindings(ctx,m);
 }
 return modules;
}
export function syncStudioEffect(ctx,id,m,s,bpm,now,initial,inputChannels=1){const set=(p,v)=>initial?p.setValueAtTime(v,now):p.setTargetAtTime(v,now,.02);m.output.channelCountMode='explicit';m.output.channelCount=inputChannels;
 if(id==='voxaireq'||id==='voxambience'){syncVoxBC(ctx,id,m,s,now,initial);return;}
 if(id==='voxmix'){set(m.trim.gain,db(s.input));set(m.level.gain,db(s.output));
  // The doubler and the reverb open a mono voice in stereo: from there the channel stays stereo.
  m.output.channelCount=2;const states=voxMixParts(s);let channels=inputChannels;
  for(const part of VOX_MIX_PARTS){if(['voxdoubler','alterecho','exospace'].includes(part))channels=2;const state={enabled:true,...states[part]};if(part==='exospace')syncExoEffect(ctx,part,m.parts[part],state,now,initial,channels);else syncStudioEffect(ctx,part,m.parts[part],state,bpm,now,initial,channels);}
  return;}
 if(id==='circuiteq'){m.lastState={...s};circuitEqFilters(s,ctx.sampleRate/2).forEach((f,i)=>{const band=i<4?m.bands[i]:m.shapes[i-4];set(band.frequency,f.frequency);set(band.gain,f.gain);set(band.Q,f.Q);});set(m.level.gain,db(s.output));}
  else if(id==='vectoreq'){m.bands.forEach((band,i)=>{const g=id==='circuiteq'?['low','body','presence','air'][i]:'g'+i,f=id==='circuiteq'?['lowFreq','bodyFreq','presenceFreq','airFreq'][i]:'f'+i;set(band.frequency,Math.min(ctx.sampleRate*.45,s[f]));set(band.gain,s[g]);set(band.Q,id==='circuiteq'?.5+Math.abs(s[g])/5:s['q'+i]);});set(m.level.gain,db(s.output));}
 if(['circuitbus','vectorcomp','voxlevel'].includes(id)){set(m.comp.threshold,id==='voxlevel'?s.peakThreshold:s.threshold);set(m.comp.ratio,id==='voxlevel'?6:s.ratio);set(m.comp.attack,id==='voxlevel'?(Number.isFinite(s.peakAttack)?s.peakAttack:2)/1000:s.attack/1000);set(m.comp.release,id==='voxlevel'?.08:s.release/1000);set(m.comp.knee,id==='voxlevel'?3:s.knee);if(id==='vectorcomp'||id==='circuitbus')m.comp.model.setValueAtTime(Math.round(s.character??0),now);
  // VOX LEVEL Classique: FET peak stage into an optical phrase stage (AE.07 characters).
  if(id==='voxlevel'){const classic=Math.round(s.character??0)===1;set(m.comp.model,classic?1:0);set(m.second.model,classic?2:0);}if(m.second){/* The leveler gives back its average reduction (autoGain:false keeps the bare transfer curve, used by the DSP tests). */for(const stage of [m.comp,m.second])if(stage.autoGain)stage.autoGain.value=s.autoGain===false?0:1;set(m.second.threshold,s.levelThreshold);set(m.second.ratio,s.ratio);set(m.second.attack,.025);set(m.second.release,s.release/1000);set(m.second.knee,12);}set(m.dry.gain,1-s.mix);set(m.wet.gain,s.mix);set(m.level.gain,db(s.output));}
 if(id==='circuitcolor'){syncCircuit(ctx,m,s,set,now,{driveDb:s.drive,bias:s.bias});m.shaper.curve=circuitColorCurve(s.drive,s.bias);if(m.cal)set(m.cal.gain,calibrationGain(m.shaper.curve));set(m.tone.frequency,s.tone);set(m.dry.gain,1-s.mix);set(m.wet.gain,s.mix);set(m.level.gain,db(s.output));}
 if(id==='alterdouble'){set(m.hp.frequency,s.focus);set(m.dry.gain,1-s.mix);set(m.wet.gain,s.mix*.5);for(const v of m.voices){const p=alterDoubleVoice(s,v.sign);set(v.delay.delayTime,p.delay);set(v.lfo.frequency,p.rate);set(v.depth.gain,p.depth);set(v.pan.pan,p.pan);}}
 if(id==='alterecho'){set(m.delay.delayTime,alterEchoSeconds(s.beats,bpm));set(m.feedback.gain,s.feedback);set(m.tone.frequency,s.tone);set(m.wet.gain,s.mix);m.control.curve=alterEchoCurve(s.duck);}
 if(id==='alterfilter'){set(m.filter.frequency,s.cutoff);set(m.filter.Q,s.q);set(m.lfo.frequency,alterFilterRate(bpm,s.beats));set(m.depth.gain,s.depth);set(m.dry.gain,1-s.mix);set(m.wet.gain,s.mix);}
 if(id==='vectorlimit')syncVectorLimiter(m.limiter,s,now,initial);
 if(id==='voxtune')for(const [key,fallback] of [['key',9],['scale',0],['speed',35],['amount',1],['mix',1],['humanize',0],['flex',0],['range',0],['notes',0],['reference',440]])set(m.pitch.parameters.get(key),Number.isFinite(s[key])?s[key]:fallback);
 if(id==='voxshift'){for(const key of ['semitones','mix'])set(m.pitch.parameters.get(key),s[key]);set(m.tone.frequency,(s.tone??20000)>=19950?ctx.sampleRate/2:s.tone);set(m.level.gain,db(s.output??0));}
 if(id==='voxformant'){
   const ratio=2**(s.shift/12);
   set(m.low.frequency,Math.min(ctx.sampleRate*.42,550*ratio));set(m.low.gain,s.shift*.75);
   set(m.mid.frequency,Math.min(ctx.sampleRate*.42,1550*ratio));set(m.mid.gain,s.shift*1.15);
   set(m.high.frequency,Math.min(ctx.sampleRate*.42,4200*ratio));set(m.high.gain,s.brightness);
   set(m.dry.gain,1-s.mix);set(m.wet.gain,s.mix);set(m.level.gain,db(s.output??0));
 }
 if(id==='voxmicmodel'){
   const [low,presence,air]=micColorGains(s);m.profileOffset=[low-s.proximity,presence-s.presence,air-s.air];
   set(m.low.frequency,Math.min(180,ctx.sampleRate*.45));set(m.presence.frequency,Math.min(3200,ctx.sampleRate*.45));set(m.air.frequency,Math.min(9500,ctx.sampleRate*.45));
   set(m.low.gain,low);set(m.presence.gain,presence);set(m.air.gain,air);
   set(m.dry.gain,s.enabled===false?1:1-s.mix);set(m.wet.gain,s.enabled===false?0:s.mix);
 }
 if(id==='voxwarm'){
   syncCircuit(ctx,m,s,set,now,{driveDb:s.drive,bias:((s.bias??0)+1)/2});m.shaper.curve=voxWarmCurve(s.drive,s.bias);if(m.cal)set(m.cal.gain,calibrationGain(m.shaper.curve));
   set(m.tone.frequency,Math.min(s.tone,ctx.sampleRate*.45));set(m.dry.gain,s.enabled===false?1:1-s.mix);set(m.wet.gain,s.enabled===false?0:s.mix);set(m.level.gain,db(s.output));
 }
 if(id==='voxdoubler'){
   set(m.dry.gain,s.enabled===false?1:1-s.mix);set(m.wet.gain,s.enabled===false?0:s.mix);
   if(m.lowcut){m.lastState={...s};set(m.lowcut.frequency,Math.max(10,s.lowcut??20));set(m.tone.frequency,Math.min(ctx.sampleRate*.45,s.tone??20000));const layout=doublerVoices(s);m.voices.forEach((voice,i)=>{const v=layout[i];set(voice.delay.delayTime,v.base);set(voice.lfo.frequency,v.rate);set(voice.depth.gain,v.depth);set(voice.pan.pan,v.pan);set(voice.level.gain,v.level);});}
   else for(const voice of m.voices){const v=doublerVoice(s,voice.sign);set(voice.delay.delayTime,v.base);set(voice.lfo.frequency,v.rate);set(voice.depth.gain,v.depth);set(voice.pan.pan,v.pan);set(voice.level.gain,v.level);}
 }
 if(id==='voxclean'){set(m.hp.frequency,s.highpass);set(m.band.frequency,s.frequency);set(m.scale.gain,1/32/db(s.threshold));m.control.curve=voxCleanCurve(s.range);set(m.air.gain,s.air);set(m.level.gain,db(s.output));
   // Listen: only what the de-esser removes (Pro Tools / FabFilter style monitoring).
   const listen=Math.round(s.listen??0)===1;set(m.pass.gain,listen?0:1);set(m.corrPass.gain,listen?0:1);set(m.listen.gain,listen?-1:0);
   const gate=Number.isFinite(s.gate)?s.gate:-90,key=gate+'|'+(s.gateRange??12);if(m.gateKey!==key){m.gateKey=key;m.gControl.curve=voxGateCurve(s.gateRange??12);}set(m.gScale.gain,gate<=-90?0:1/32/db(gate));set(m.gOff.offset,gate<=-90?1:0);}
}
