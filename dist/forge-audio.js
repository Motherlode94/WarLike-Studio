import {noteIgnored} from './ignored-errors.js';
import {createCompressor} from './compressor-audio.js';
import {dynamicsLatency} from './dynamics-timing.js';
import {dryAlignment} from './oversampling-latency.js';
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

// FORGE CLIP: identity below the knee, quadratic knee of half-width w around full scale, flat
// above (w = 0 is a hard clip). Evaluated over ±CLIP_SPAN so +24 dB of drive stays in range.
const CLIP_SPAN=4;
export const LOFI_LATENCY=.006;
export const ALTER_FRAMES=2048;
export const TUNE_FRAMES=2048;
export function clipTransfer(u,w){const a=Math.abs(u),sg=Math.sign(u);if(w<=1e-4)return sg*Math.min(1,a);if(a<=1-w)return u;if(a>=1+w)return sg;const d=a-(1-w);return sg*(a-d*d/(4*w));}
function clipCurve(w){const c=new Float32Array(4097);for(let i=0;i<c.length;i++){const x=i/(c.length-1)*2-1;c[i]=clipTransfer(x*CLIP_SPAN,w)/CLIP_SPAN;}return c;}
// FORGE INFLATE: f(u) = (1−e)·u + e·h(u), h a monotonic curve with h(±1) = ±1 that raises
// mid-level samples; Curve blends sin (0) toward tanh (harder, +) or a cubic (softer, −).
const INFLATE_SPAN=2;
export function inflateTransfer(u,effect,curve,clip){const a=Math.abs(u),sg=Math.sign(u);if(a>1)return clip?sg:u;const t=Math.max(-1,Math.min(1,curve/50)),s=Math.sin(Math.PI*u/2),h=t>=0?(1-t)*s+t*Math.tanh(3*u)/Math.tanh(3):(1+t)*s-t*(1.5*u-.5*u*u*u);return (1-effect)*u+effect*h;}
function inflateCurve(e,c,clip){const out=new Float32Array(4097);for(let i=0;i<out.length;i++){const x=i/(out.length-1)*2-1;out[i]=inflateTransfer(x*INFLATE_SPAN,e,c,clip)/INFLATE_SPAN;}return out;}

const STEREO_OUT=new Set(['forge-tremor','forge-flange']);
function worklet(ctx,scope,name){
  if(!ctx.audioWorklet||typeof AudioWorkletNode==='undefined')throw Error('FORGE demande AudioWorklet et une connexion HTTPS.');
  // TREMOR et FLANGE sortent toujours en stéréo : Width / Spread décalent la modulation droite, y compris sur une piste mono.
  const node=new AudioWorkletNode(ctx,name,{numberOfInputs:1,numberOfOutputs:1,channelCount:2,channelCountMode:'clamped-max',...(STEREO_OUT.has(name)?{outputChannelCount:[2]}:{})});
  let disposed=false;const dispose=()=>{if(disposed)return;disposed=true;try{node.port.postMessage({type:'dispose'});node.port.close();}catch(ignoredError){noteIgnored(ignoredError,'forge-audio · port')}try{node.disconnect();}catch(ignoredError){noteIgnored(ignoredError,'forge-audio · disconnect')}};
  scope.nodes.push(node);scope.cleanups.push(dispose);return node;
}
// Linkwitz-Riley 4th order: two cascaded Butterworth sections. Web Audio reads lowpass/highpass Q
// in dB, so Butterworth (Q = 0.7071) is 20·log10(0.7071) = −3.01 dB.
const BUTTERWORTH_Q_DB=20*Math.log10(Math.SQRT1_2);
function lr4(scope,type,input){const a=scope.node('createBiquadFilter'),b=scope.node('createBiquadFilter');for(const f of [a,b]){f.type=type;f.Q.value=BUTTERWORTH_Q_DB;}input.connect(a);a.connect(b);return {first:a,second:b,out:b,set(freq,now,initial){for(const f of [a,b])initial?f.frequency.setValueAtTime(freq,now):f.frequency.setTargetAtTime(freq,now,.02);}};}

export function createForgeEffects(ctx,scope,types=null){
  const modules={},node=(k,...a)=>scope.node(k,...a);
  // Dry path beside an oversampled shaper: delayed like the shaped path since DSP revision 4 (no comb filter).
  const alignForgeDry=(m,mode)=>{const align=dryAlignment(ctx,mode);if(!align){m.input.connect(m.dry);return;}m.dryDelay=node('createDelay',.05);m.dryDelay.delayTime.value=align;m.input.connect(m.dryDelay);m.dryDelay.connect(m.dry);};
  for(const id of Object.keys(FORGE_EFFECTS)){
    if(types&&!types.includes(id))continue;
    const m=modules[id]={input:node('createGain'),output:node('createGain'),dry:node('createGain'),wet:node('createGain'),trim:node('createGain')};
    m.wet.connect(m.trim);m.trim.connect(m.output);m.dry.connect(m.output);
    if(id==='forgekey')m.input.connect(m.wet);
    if(id==='forgepunch'){m.proc=worklet(ctx,scope,'forge-punch');m.input.connect(m.proc);m.proc.connect(m.wet);m.input.connect(m.dry);}
    if(id==='forgecrush'){m.proc=worklet(ctx,scope,'forge-crush');m.dark=node('createBiquadFilter');m.dark.type='lowpass';m.dark.Q.value=.6;m.input.connect(m.proc);m.proc.connect(m.dark);m.dark.connect(m.wet);m.input.connect(m.dry);}
    if(id==='forgetremor'){m.proc=worklet(ctx,scope,'forge-tremor');m.input.connect(m.proc);m.proc.connect(m.wet);m.input.connect(m.dry);m.setOrigin=(origin,now)=>m.proc.parameters.get('origin').setValueAtTime(origin,now);if(Number.isFinite(ctx.__songOrigin))m.proc.parameters.get('origin').value=ctx.__songOrigin;}
    if(id==='forgeclip'){m.pre=node('createGain');m.shaper=node('createWaveShaper');m.shaper.oversample='4x';m.post=node('createGain');m.input.connect(m.pre);m.pre.connect(m.shaper);m.shaper.connect(m.post);m.post.connect(m.wet);alignForgeDry(m,'4x');m.shape=-1;}
    if(id==='forgeinflate'){m.pre=node('createGain');m.shaper=node('createWaveShaper');m.shaper.oversample='4x';m.post=node('createGain');m.post.gain.value=INFLATE_SPAN;m.input.connect(m.pre);m.pre.connect(m.shaper);m.shaper.connect(m.post);m.post.connect(m.wet);alignForgeDry(m,'4x');m.key='';}
    if(id==='forgeclean'){m.proc=worklet(ctx,scope,'forge-clean');m.input.connect(m.proc);m.proc.connect(m.wet);m.input.connect(m.dry);}
    if(id==='forgelofi'){m.proc=worklet(ctx,scope,'forge-lofi');m.tone=node('createBiquadFilter');m.tone.type='lowpass';m.tone.Q.value=BUTTERWORTH_Q_DB;m.input.connect(m.proc);m.proc.connect(m.tone);m.tone.connect(m.wet);
      // The wobble line sits 6 ms behind the input: delay the dry path too so Mix never combs.
      m.dryDelay=node('createDelay',.05);m.dryDelay.delayTime.value=LOFI_LATENCY;m.input.connect(m.dryDelay);m.dryDelay.connect(m.dry);}
    if(id==='forgeflange'){m.proc=worklet(ctx,scope,'forge-flange');m.input.connect(m.proc);m.proc.connect(m.wet);m.input.connect(m.dry);}
    if(id==='forgeott'){
      // OTT crossovers 88 Hz / 2.5 kHz, same LR4 tree + all-pass as FORGE BANDS so the bands sum flat.
      m.in=node('createGain');m.input.connect(m.in);m.input.connect(m.dry);
      m.lowLP=lr4(scope,'lowpass',m.in);m.restHP=lr4(scope,'highpass',m.in);
      const apSum=node('createGain');m.apLP=lr4(scope,'lowpass',m.lowLP.out);m.apHP=lr4(scope,'highpass',m.lowLP.out);m.apLP.out.connect(apSum);m.apHP.out.connect(apSum);
      m.midLP=lr4(scope,'lowpass',m.restHP.out);m.highHP=lr4(scope,'highpass',m.restHP.out);
      m.bands={};for(const [band,src,a,r] of [['low',apSum,8,180],['mid',m.midLP.out,3,90],['high',m.highHP.out,1,50]]){const proc=worklet(ctx,scope,'forge-ott-band'),gain=node('createGain');proc.parameters.get('attackMs').value=a;proc.parameters.get('releaseMs').value=r;src.connect(proc);proc.connect(gain);gain.connect(m.wet);m.bands[band]={proc,gain};}
    }
    if(id==='forgealter'){m.proc=worklet(ctx,scope,'forge-alter');m.input.connect(m.proc);m.proc.connect(m.wet);
      // Dry path aligned with the 2048-frame STFT so Mix blends without comb filtering.
      m.dryDelay=node('createDelay',.1);m.dryDelay.delayTime.value=ALTER_FRAMES/ctx.sampleRate;m.input.connect(m.dryDelay);m.dryDelay.connect(m.dry);}
    if(id==='forgetune'){m.proc=worklet(ctx,scope,'forge-tune');m.input.connect(m.proc);m.proc.connect(m.wet);
      m.dryDelay=node('createDelay',.1);m.dryDelay.delayTime.value=TUNE_FRAMES/ctx.sampleRate;m.input.connect(m.dryDelay);m.dryDelay.connect(m.dry);}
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
      m.sum.connect(m.dc);m.dc.connect(m.presence);m.presence.connect(m.wet);alignForgeDry(m,'4x');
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

// Key 12 / Scale 3 = follow the session key (Tonalité in the transport bar).
export function tuneKeyScale(s,session){const key=Math.round(s.key)>=12?Number(session?.key??9):Math.round(s.key),scale=Math.round(s.scale)>=3?({major:1,chromatic:2}[session?.scale]??0):Math.round(s.scale);return {key:((key%12)+12)%12,scale};}
export function syncForgeEffect(id,m,s,bpm,now=0,initial=false,session=null){
  const set=(p,v)=>initial?p.setValueAtTime(v,now):p.setTargetAtTime(v,now,.02);
  // AUTOKEY is a reader: unity wire whether it is on or bypassed.
  const on=s.enabled!==false,mix=id==='forgekey'?1:on?(s.mix??1):0;
  set(m.wet.gain,mix);set(m.dry.gain,1-mix);set(m.trim.gain,db(s.output??0));
  const p=name=>m.proc?.parameters.get(name);
  if(id==='forgepunch'){set(p('attack'),s.attack);set(p('sustain'),s.sustain);}
  if(id==='forgecrush'){set(p('crush'),s.crush);set(p('crunch'),s.crunch);p('slow').setValueAtTime(s.release>=.5?1:0,now);
    // Darkness 0 → open (18 kHz), 1 → 900 Hz, on a log scale.
    set(m.dark.frequency,Math.min(18000*(900/18000)**s.darkness,m.input.context.sampleRate*.45));}
  if(id==='forgetremor'){for(const k of ['depth','groove','feel','accent','width'])set(p(k),s[k]);p('shape').setValueAtTime(s.shape,now);p('rate').setValueAtTime(TREMOR_RATES[Math.round(s.rate)]?.[0]??.5,now);p('bpm').setValueAtTime(bpm||120,now);}
  if(id==='forgeclip'){const w=Math.round(s.shape*100)/100,ceil=db(s.ceiling);if(m.shape!==w){m.shaper.curve=clipCurve(w*.5);m.shape=w;}set(m.pre.gain,db(s.drive)/ceil/CLIP_SPAN);set(m.post.gain,CLIP_SPAN*ceil);}
  if(id==='forgeinflate'){const key=[s.effect,s.curve,s.clip>=.5].join();if(m.key!==key){m.shaper.curve=inflateCurve(s.effect,s.curve,s.clip>=.5);m.key=key;}set(m.pre.gain,db(s.input)/INFLATE_SPAN);}
  if(id==='forgeclean'){for(const k of ['reduction','sensitivity','smooth'])set(p(k),s[k]);p('learn').setValueAtTime(s.learn>=.5?1:0,now);}
  if(id==='forgelofi'){for(const k of ['noise','crackle','wobble','distort'])set(p(k),s[k]);p('bits').setValueAtTime(s.bits,now);p('downsample').setValueAtTime(s.downsample,now);set(m.tone.frequency,Math.min(s.tone,m.input.context.sampleRate*.45));}
  if(id==='forgeflange'){for(const k of ['rate','depth','delay','feedback','spread'])set(p(k),s[k]);}
  if(id==='forgeott'){
    const nyq=m.input.context.sampleRate*.45;m.lowLP.set(88,now,initial);m.restHP.set(88,now,initial);for(const f of [m.apLP,m.apHP,m.midLP,m.highHP])f.set(Math.min(2500,nyq),now,initial);
    set(m.in.gain,db(s.input));for(const band of ['low','mid','high']){const b=m.bands[band];for(const k of ['time','upward','downward'])set(b.proc.parameters.get(k),s[k]);set(b.gain.gain,db(s[band+'Gain']));}
    // Depth is the parallel amount, like OTT; In gain drives both paths.
    const mix=on?s.depth:0;set(m.wet.gain,mix);set(m.dry.gain,(1-mix)*(on?db(s.input):1));
  }
  if(id==='forgealter'){set(p('pitch'),s.pitch);set(p('formant'),s.formant);}
  if(id==='forgetune'){const ks=tuneKeyScale(s,session);p('key').setValueAtTime(ks.key,now);p('scale').setValueAtTime(ks.scale,now);set(p('speed'),s.speed);set(p('amount'),s.amount);}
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

// Timeline automation (PLUG-S.01): the AudioParams each FORGE control drives, with the same mapping as
// syncForgeEffect so a curve and the knob give the same sound. Controls that swap a curve or a mode
// (Style, Shape, Rate division, Bits, Key…) and the crossover filters, which are not AudioParams, are left out.
export function forgeBindings(id,m,s){
  const p=name=>m.proc?.parameters?.get(name),sr=m.input?.context?.sampleRate||48000,params=(...keys)=>Object.fromEntries(keys.map(k=>[k,[p(k)]]));
  const mix={mix:[[m.wet.gain,x=>x],[m.dry.gain,x=>1-x]]},output={output:[[m.trim.gain,db,true]]},both={...mix,...output};
  switch(id){
    case 'forgepunch':return {...params('attack','sustain'),...both};
    case 'forgecrush':return {...params('crush','crunch'),darkness:[[m.dark.frequency,x=>Math.min(18000*(900/18000)**x,sr*.45),true]],...both};
    case 'forgetremor':return {...params('depth','groove','feel','accent','width'),...output};
    case 'forgeclip':return {drive:[[m.pre.gain,x=>db(x)/db(s.ceiling)/CLIP_SPAN,true]],ceiling:[[m.pre.gain,x=>db(s.drive)/db(x)/CLIP_SPAN,true],[m.post.gain,x=>CLIP_SPAN*db(x),true]],...both};
    case 'forgeinflate':return {input:[[m.pre.gain,x=>db(x)/INFLATE_SPAN,true]],...output};
    case 'forgeclean':return {...params('reduction','sensitivity','smooth'),...output};
    case 'forgelofi':return {...params('noise','crackle','wobble','distort'),tone:[[m.tone.frequency,x=>Math.min(x,sr*.45),true]],...both};
    case 'forgeflange':return {...params('rate','depth','delay','feedback','spread'),...both};
    case 'forgeott':return {...Object.fromEntries(['time','upward','downward'].map(k=>[k,['low','mid','high'].map(b=>m.bands[b].proc.parameters.get(k))])),
      ...Object.fromEntries(['low','mid','high'].map(b=>[b+'Gain',[[m.bands[b].gain.gain,db,true]]])),
      depth:[[m.wet.gain,x=>x],[m.dry.gain,x=>(1-x)*db(s.input)]],input:[[m.in.gain,db,true],[m.dry.gain,x=>(1-s.depth)*db(x)]],...output};
    case 'forgealter':return {...params('pitch','formant'),...both};
    case 'forgetune':return {...params('speed','amount'),...both};
    case 'forgeride':return {...params('target','rangeUp','rangeDown','sensitivity','speed'),...output};
    case 'forgelow':return {character:[p('character')],original:[[m.original.gain,db,true]],harmonics:[[m.harm.gain,db,true]],...output};
    case 'forgeshards':return {...params('pitch','splice','delay','recycle'),...both};
    case 'forgeheat':return {presence:[m.presence.gain],...Object.fromEntries(['low','high'].flatMap(b=>{const band=m.bands[b];return [
      [b+'Drive',[[band.pre.gain,x=>db(x)/HEAT_SPAN,true],[band.post.gain,x=>HEAT_SPAN/db(x),true]]],[b+'Level',[[band.level.gain,db,true]]]];})),...both};
    case 'forgebands':return {...Object.fromEntries(['low','mid','high'].flatMap(b=>{const {comp,gain}=m.bands[b];return [[b+'Threshold',[comp.threshold]],[b+'Ratio',[comp.ratio]],[b+'Gain',[[gain.gain,db,true]]]];})),
      attack:['low','mid','high'].map(b=>[m.bands[b].comp.attack,x=>x/1000]),release:['low','mid','high'].map(b=>[m.bands[b].comp.release,x=>x/1000]),...both};
  }
  return {};
}
// Which FORGE controls forgeBindings drives (the list the automation lane offers).
export const FORGE_AUTOMATION={
  forgepunch:'attack sustain mix output',forgecrush:'crush crunch darkness mix output',forgetremor:'depth groove feel accent width output',
  forgeclip:'drive ceiling mix output',forgeinflate:'input output',forgeclean:'reduction sensitivity smooth output',
  forgelofi:'noise crackle wobble distort tone mix output',forgeflange:'rate depth delay feedback spread mix output',
  forgeott:'depth time upward downward lowGain midGain highGain input output',forgealter:'pitch formant mix output',forgetune:'speed amount mix output',
  forgeride:'target rangeUp rangeDown sensitivity speed output',forgelow:'character original harmonics output',forgeshards:'pitch splice delay recycle mix output',
  forgeheat:'presence lowDrive lowLevel highDrive highLevel mix output',
  forgebands:'lowThreshold lowRatio lowGain midThreshold midRatio midGain highThreshold highRatio highGain attack release mix output'
};
