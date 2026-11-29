import {createCompressor} from './compressor-audio.js';
import {dynamicsLatency} from './dynamics-timing.js';
import {FORGE_EFFECTS,TREMOR_RATES} from './forge-pack.js';
// FORGE HEAT transfer curves, unit slope at zero (clean when quiet). Input arrives scaled
// by 1/8 so the curve spans ±8 before the shaper's ±1 clamp.
const HEAT_SPAN=8;
const HEAT_CURVES=[
  u=>(Math.tanh(u+.35)-Math.tanh(.35))/(1-Math.tanh(.35)**2), // Tube: biased (asymmetric, even harmonics), monotonic
  u=>Math.tanh(u),                                         // Tape: soft, odd harmonics
  u=>u/Math.pow(1+Math.abs(u)**3,1/3),                     // Transistor: harder knee
  u=>Math.sign(u)*(1-Math.exp(-2.2*Math.abs(u)))/2.2        // Fuzz: early, square-ish
].map(f=>{const c=new Float32Array(4097);for(let i=0;i<c.length;i++){const x=(i/(c.length-1))*2-1;c[i]=f(x*HEAT_SPAN)/HEAT_SPAN;}return c;});
const db=x=>10**(x/20);

function worklet(ctx,scope,name){
  if(!ctx.audioWorklet||typeof AudioWorkletNode==='undefined')throw Error('FORGE demande AudioWorklet et une connexion HTTPS.');
  // TREMOR sort toujours en stéréo : Width décale la modulation droite, y compris sur une piste mono.
  const node=new AudioWorkletNode(ctx,name,{numberOfInputs:1,numberOfOutputs:1,channelCount:2,channelCountMode:'clamped-max',...(name==='forge-tremor'?{outputChannelCount:[2]}:{})});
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
    if(id==='forgeride'){m.proc=worklet(ctx,scope,'forge-ride');m.input.connect(m.proc);m.proc.connect(m.wet);m.input.connect(m.dry);m.ride=0;m.proc.port.onmessage=e=>{if(e.data?.type==='ride')m.ride=e.data.db;};}
    if(id==='forgelow'){
      // Bass below Frequency → original level + harmonics generator; above → untouched. LR4 split sums flat.
      m.lp=lr4(scope,'lowpass',m.input);m.hp=lr4(scope,'highpass',m.input);m.sum=node('createGain');m.hp.out.connect(m.sum);
      m.original=node('createGain');m.lp.out.connect(m.original);m.original.connect(m.sum);
      m.proc=worklet(ctx,scope,'forge-low');m.lp.out.connect(m.proc);
      // Keep harmonics only: high-pass above the fundamental (also removes the T2/T4 offset), low-pass the top.
      m.hHP=lr4(scope,'highpass',m.proc);m.hLP=lr4(scope,'lowpass',m.hHP.out);m.harm=node('createGain');m.hLP.out.connect(m.harm);m.harm.connect(m.sum);
      m.sum.connect(m.wet);m.input.connect(m.dry);
    }
    if(id==='forgeshards'){m.proc=worklet(ctx,scope,'forge-shards');m.input.connect(m.proc);m.proc.connect(m.wet);m.input.connect(m.dry);}
    if(id==='forgeheat'){
      m.lp=lr4(scope,'lowpass',m.input);m.hp=lr4(scope,'highpass',m.input);m.sum=node('createGain');m.dc=node('createBiquadFilter');m.dc.type='highpass';m.dc.frequency.value=12;m.dc.Q.value=BUTTERWORTH_Q_DB;
      m.presence=node('createBiquadFilter');m.presence.type='highshelf';m.presence.frequency.value=4500;
      m.bands={};for(const [band,src] of [['low',m.lp.out],['high',m.hp.out]]){const pre=node('createGain'),shaper=node('createWaveShaper'),post=node('createGain'),level=node('createGain');shaper.oversample='4x';src.connect(pre);pre.connect(shaper);shaper.connect(post);post.connect(level);level.connect(m.sum);m.bands[band]={pre,shaper,post,level,style:-1};}
      m.sum.connect(m.dc);m.dc.connect(m.presence);m.presence.connect(m.wet);m.input.connect(m.dry);
    }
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
  if(id==='forgeride'){for(const k of ['target','rangeUp','rangeDown','sensitivity','speed'])set(p(k),s[k]);}
  if(id==='forgelow'){const nyq=m.input.context.sampleRate*.45,f=Math.min(s.frequency,nyq);m.lp.set(f,now,initial);m.hp.set(f,now,initial);m.hHP.set(f,now,initial);m.hLP.set(Math.min(f*7,nyq),now,initial);set(p('character'),s.character);p('frequency').setValueAtTime(f,now);set(m.original.gain,db(s.original));set(m.harm.gain,on?db(s.harmonics):0);}
  if(id==='forgeshards'){set(p('pitch'),s.pitch);set(p('splice'),s.splice);set(p('delay'),s.delay);set(p('recycle'),on?s.recycle:0);p('reverse').setValueAtTime(s.reverse>=.5?1:0,now);}
  if(id==='forgeheat'){
    const x=Math.min(s.crossover,m.input.context.sampleRate*.4);m.lp.set(x,now,initial);m.hp.set(x,now,initial);set(m.presence.gain,s.presence);
    for(const band of ['low','high']){const b=m.bands[band],style=Math.round(s[band+'Style']),drive=db(s[band+'Drive']);if(b.style!==style){b.shaper.curve=HEAT_CURVES[style]||HEAT_CURVES[0];b.style=style;}set(b.pre.gain,drive/HEAT_SPAN);set(b.post.gain,HEAT_SPAN/drive);set(b.level.gain,db(s[band+'Level']));}
  }
  if(id==='forgebands'){
    const nyq=m.input.context.sampleRate*.45,lowX=Math.min(s.lowX,s.highX*.8),highX=Math.min(s.highX,nyq);
    m.lowLP.set(lowX,now,initial);m.restHP.set(lowX,now,initial);m.apLP.set(highX,now,initial);m.apHP.set(highX,now,initial);m.midLP.set(highX,now,initial);m.highHP.set(highX,now,initial);
    for(const band of ['low','mid','high']){const {comp,gain}=m.bands[band];set(comp.threshold,s[band+'Threshold']);set(comp.ratio,s[band+'Ratio']);set(comp.attack,s.attack/1000);set(comp.release,s.release/1000);set(comp.knee,6);set(gain.gain,db(s[band+'Gain']));}
  }
}
