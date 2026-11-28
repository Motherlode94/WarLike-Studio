import {createCompressor} from './compressor-audio.js';
import {dynamicsLatency} from './dynamics-timing.js';
import {FORGE_EFFECTS,TREMOR_RATES} from './forge-pack.js';
const db=x=>10**(x/20);

function worklet(ctx,scope,name){
  if(!ctx.audioWorklet||typeof AudioWorkletNode==='undefined')throw Error('FORGE demande AudioWorklet et une connexion HTTPS.');
  const node=new AudioWorkletNode(ctx,name,{numberOfInputs:1,numberOfOutputs:1,channelCount:2,channelCountMode:'clamped-max'});
  let disposed=false;const dispose=()=>{if(disposed)return;disposed=true;try{node.port.postMessage({type:'dispose'});node.port.close();}catch{}try{node.disconnect();}catch{}};
  scope.nodes.push(node);scope.cleanups.push(dispose);return node;
}
// Linkwitz-Riley 4th order: two cascaded Butterworth sections. Web Audio reads lowpass/highpass Q
// in dB, so Butterworth (Q = 0.7071) is 20·log10(0.7071) = −3.01 dB.
const BUTTERWORTH_Q_DB=20*Math.log10(Math.SQRT1_2);
function lr4(scope,type,input){const a=scope.node('createBiquadFilter'),b=scope.node('createBiquadFilter');for(const f of [a,b]){f.type=type;f.Q.value=BUTTERWORTH_Q_DB;}input.connect(a);a.connect(b);return {first:a,second:b,out:b,set(freq,now,initial){for(const f of [a,b])initial?f.frequency.setValueAtTime(freq,now):f.frequency.setTargetAtTime(freq,now,.02);}};}

export function createForgeEffects(ctx,scope,types=null){
  const modules={},node=(k,...a)=>scope.node(k,...a);
  for(const id of Object.keys(FORGE_EFFECTS)){
    if(types&&!types.includes(id))continue;
    const m=modules[id]={input:node('createGain'),output:node('createGain'),dry:node('createGain'),wet:node('createGain'),trim:node('createGain')};
    m.wet.connect(m.trim);m.trim.connect(m.output);m.dry.connect(m.output);
    if(id==='forgepunch'){m.proc=worklet(ctx,scope,'forge-punch');m.input.connect(m.proc);m.proc.connect(m.wet);m.input.connect(m.dry);}
    if(id==='forgecrush'){m.proc=worklet(ctx,scope,'forge-crush');m.dark=node('createBiquadFilter');m.dark.type='lowpass';m.dark.Q.value=.6;m.input.connect(m.proc);m.proc.connect(m.dark);m.dark.connect(m.wet);m.input.connect(m.dry);}
    if(id==='forgetremor'){m.proc=worklet(ctx,scope,'forge-tremor');m.input.connect(m.proc);m.proc.connect(m.wet);m.input.connect(m.dry);m.setOrigin=(origin,now)=>m.proc.parameters.get('origin').setValueAtTime(origin,now);if(Number.isFinite(ctx.__songOrigin))m.proc.parameters.get('origin').value=ctx.__songOrigin;}
    if(id==='forgebands'){
      // Tree: low = LP(lowX); rest = HP(lowX) → mid = LP(highX), high = HP(highX).
      // The low band also passes an all-pass made of LP(highX)+HP(highX) so the three bands sum flat.
      m.dryDelay=node('createDelay',.1);m.dryDelay.delayTime.value=dynamicsLatency(ctx.sampleRate);m.input.connect(m.dryDelay);m.dryDelay.connect(m.dry);
      m.lowLP=lr4(scope,'lowpass',m.input);m.restHP=lr4(scope,'highpass',m.input);
      const apSum=node('createGain');m.apLP=lr4(scope,'lowpass',m.lowLP.out);m.apHP=lr4(scope,'highpass',m.lowLP.out);m.apLP.out.connect(apSum);m.apHP.out.connect(apSum);
      m.midLP=lr4(scope,'lowpass',m.restHP.out);m.highHP=lr4(scope,'highpass',m.restHP.out);
      m.bands={};for(const [band,src] of [['low',apSum],['mid',m.midLP.out],['high',m.highHP.out]]){const comp=createCompressor(ctx,scope),gain=node('createGain');src.connect(comp);comp.connect(gain);gain.connect(m.wet);m.bands[band]={comp,gain};}
    }
  }
  return modules;
}

export function syncForgeEffect(id,m,s,bpm,now=0,initial=false){
  const set=(p,v)=>initial?p.setValueAtTime(v,now):p.setTargetAtTime(v,now,.02);
  const on=s.enabled!==false,mix=on?(s.mix??1):0;
  set(m.wet.gain,mix);set(m.dry.gain,1-mix);set(m.trim.gain,db(s.output??0));
  const p=name=>m.proc?.parameters.get(name);
  if(id==='forgepunch'){set(p('attack'),s.attack);set(p('sustain'),s.sustain);}
  if(id==='forgecrush'){set(p('crush'),s.crush);set(p('crunch'),s.crunch);p('slow').setValueAtTime(s.release>=.5?1:0,now);
    // Darkness 0 → open (18 kHz), 1 → 900 Hz, on a log scale.
    set(m.dark.frequency,Math.min(18000*(900/18000)**s.darkness,m.input.context.sampleRate*.45));}
  if(id==='forgetremor'){for(const k of ['depth','groove','feel','accent','width'])set(p(k),s[k]);p('shape').setValueAtTime(s.shape,now);p('rate').setValueAtTime(TREMOR_RATES[Math.round(s.rate)]?.[0]??.5,now);p('bpm').setValueAtTime(bpm||120,now);}
  if(id==='forgebands'){
    const nyq=m.input.context.sampleRate*.45,lowX=Math.min(s.lowX,s.highX*.8),highX=Math.min(s.highX,nyq);
    m.lowLP.set(lowX,now,initial);m.restHP.set(lowX,now,initial);m.apLP.set(highX,now,initial);m.apHP.set(highX,now,initial);m.midLP.set(highX,now,initial);m.highHP.set(highX,now,initial);
    for(const band of ['low','mid','high']){const {comp,gain}=m.bands[band];set(comp.threshold,s[band+'Threshold']);set(comp.ratio,s[band+'Ratio']);set(comp.attack,s.attack/1000);set(comp.release,s.release/1000);set(comp.knee,6);set(gain.gain,db(s[band+'Gain']));}
  }
}
