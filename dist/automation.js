import {exoBindings} from './exo-audio.js';
import {forgeBindings,FORGE_AUTOMATION} from './forge-audio.js';
export const pointValue=(points,bar,fallback)=>{if(!points?.length)return fallback;if(bar<=points[0].bar)return points[0].value;for(let i=1;i<points.length;i++)if(bar<=points[i].bar){const a=points[i-1],b=points[i];return a.value+(b.value-a.value)*(bar-a.bar)/(b.bar-a.bar);}return points.at(-1).value;};
export function normaliseCurve(points,min,max,bars){const unique=new Map();for(const p of Array.isArray(points)?points.slice(0,2048):[])if(Number.isFinite(p?.bar)&&Number.isFinite(p?.value))unique.set(Math.max(0,Math.min(bars,p.bar)),Math.max(min,Math.min(max,p.value)));return [...unique].map(([bar,value])=>({bar,value})).sort((a,b)=>a.bar-b.bar);}
export function putPoint(track,key,bar,value,base){track.automation??={mode:'off',curves:{}};track.automation.curves??={};const points=track.automation.curves[key]??[{bar:0,value:base}];const rounded=Math.round(bar*960)/960,index=points.findIndex(p=>Math.abs(p.bar-rounded)<1/960);if(index>=0)points[index]={bar:rounded,value};else points.push({bar:rounded,value});track.automation.curves[key]=points.sort((a,b)=>a.bar-b.bar);}
// Controls whose values are choices, not amounts (a key, a scale, a note set, a circuit): automation holds
// each value until the next point instead of ramping through every value in between.
export const STEPPED_UNITS=new Set(['key','scale','notemask','vrange','compmodel','eqcircuit','levelchar','onoff','voices','satcircuit']);
export function automateParam(param,points,{startBar,endBar,when,secondsPerBar,map=x=>x,exponential=false,stepped=false}){
  param.cancelScheduledValues(when);const held=[...points].reverse().find(p=>p.bar<=startBar)??points[0],initial=map(stepped?held?.value??0:pointValue(points,startBar,0));param.setValueAtTime(initial,when);
  const relevant=points.filter(p=>p.bar>startBar&&p.bar<=endBar);if(points.some(p=>p.bar>endBar))relevant.push({bar:endBar,value:pointValue(points,endBar,0)});
  let previous=initial;for(const p of relevant){const time=when+(p.bar-startBar)*secondsPerBar,value=map(p.value);if(stepped)param.setValueAtTime(value,time);else if(exponential&&value>0&&previous>0)param.exponentialRampToValueAtTime(value,time);else param.linearRampToValueAtTime(value,time);previous=value;}
}
const db=x=>10**(x/20);
export function bindings(ch,track,definitions){
  const map=new Map(),add=(key,label,min,max,value,targets,stepped=false)=>map.set(key,{key,label,min,max,value,stepped,targets:targets.map(t=>Array.isArray(t)?{param:t[0],map:t[1],exponential:!!t[2],stepped}:{param:t,map:x=>x,stepped}).filter(t=>typeof t.param?.setValueAtTime==='function')});
  add('volume','Volume',-48,12,track.volume,[[ch.gain.gain,db,true]]);add('pan','Panoramique',-1,1,track.pan,[ch.pan.pan]);
  for(const send of track.sends||[]){const n=ch.sendNodes?.get(send.id);if(n)add('send:'+send.id,'Envoi '+send.target,-60,12,send.level,[[n.gain.gain,x=>send.enabled?db(x):0,true]]);}
  for(const id of track.inserts||[]){if(!id||!track.effects[id]?.enabled)continue;const type=id.split('__')[0],n=ch.instanceChannels?.get(id)||ch,e=track.effects[id],m=n.pack?.modules?.[type];const targets={
    color:{mix:[[n.colorWet.gain,x=>x],[n.colorDry.gain,x=>1-x]],output:[[n.colorOut.gain,db,true]]},sculpt:{cutoff:[n.filter.frequency],highpass:[n.highpass.frequency]},
    prism:{low:[n.eqLow.gain],mid:[n.eqMid.gain],high:[n.eqHigh.gain],lowFreq:[n.eqLow.frequency],midFreq:[n.eqMid.frequency],highFreq:[n.eqHigh.frequency],q:[n.eqMid.Q]},
    glue:{threshold:[n.compressor?.threshold],ratio:[n.compressor?.ratio],attack:[[n.compressor?.attack,x=>x/1000]],release:[[n.compressor?.release,x=>x/1000]],knee:[n.compressor?.knee],makeup:[[n.makeup.gain,db,true]],mix:[[n.compressWet.gain,x=>x],[n.compressDry.gain,x=>1-x]]},
    echo:{mix:[n.send.gain],feedback:[n.feedback.gain]},aura:{mix:[n.space.gain]},
    ...(m?{[type]:m.bindings?m.bindings:type.startsWith('exo')?exoBindings(type,m,e):type==='hush'?{threshold:[[m.envelope.scale.gain,x=>.5/db(x),true]]}:type==='sibil'?{frequency:[m.band.frequency],threshold:[[m.envelope.scale.gain,x=>1/32/db(x),true]]}:type==='ember'?{tone:[m.tone.frequency],output:[[m.blend.wet.gain,x=>e.mix*db(x),true]],mix:[[m.blend.dry.gain,x=>1-x],[m.blend.wet.gain,x=>x*db(e.output)]]}:type==='orbit'?{rate:[m.lfo.frequency],depth:[[m.depthL.gain,x=>x*.007],[m.depthR.gain,x=>-x*.007]],width:[[m.panL.pan,x=>-x],m.panR.pan],mix:[[m.blend.dry.gain,x=>1-x],m.blend.wet.gain]}:type==='sway'?{rate:[m.lfo.frequency],depth:[[m.amp.gain,x=>1-x/2],[m.depth.gain,x=>x/2]],pan:[m.panDepth.gain],mix:[[m.blend.dry.gain,x=>1-x],m.blend.wet.gain]}:type.startsWith('forge')?forgeBindings(type,m,e):type==='phase'?{rate:[m.lfo.frequency],frequency:m.filters.flatMap((f,i)=>[[f.frequency,x=>x*2**(i-1),true],[m.depths[i].gain,x=>x*2**(i-1)*.7*e.depth]]),depth:m.depths.map((d,i)=>[d.gain,x=>e.frequency*2**(i-1)*.7*x]),resonance:m.filters.map(f=>f.Q),output:[[m.blend.wet.gain,x=>e.mix*db(x),true]],mix:[[m.blend.dry.gain,x=>1-x],[m.blend.wet.gain,x=>x*db(e.output??0)]]}:type==='ring'?{frequency:[m.carrier.frequency],tone:[[m.tone.frequency,x=>x>=19950?m.tone.context.sampleRate/2:x,true]],output:[[m.blend.wet.gain,x=>e.mix*db(x),true]],mix:[[m.blend.dry.gain,x=>1-x],[m.blend.wet.gain,x=>x*db(e.output??0)]]}:type==='tilteq'?{tilt:[[m.low.gain,x=>-x],m.high.gain],pivot:[m.low.frequency,m.high.frequency],output:[[m.trim.gain,db,true]],mix:[[m.blend.dry.gain,x=>1-x],m.blend.wet.gain]}:type==='notch'?{frequency:[m.filter.frequency,[m.sweep.gain,x=>(e.sweepDepth??0)*x*.6]],q:[m.filter.Q],sweep:[m.lfo.frequency],sweepDepth:[[m.sweep.gain,x=>x*e.frequency*.6]],mix:[[m.blend.dry.gain,x=>1-x],m.blend.wet.gain]}:type==='slap'?{time:[[m.delay.delayTime,x=>x/1000]],tone:[m.filter.frequency],lowcut:[[m.lowcut.frequency,x=>x<=20?0:x]],mix:[[m.blend.dry.gain,x=>1-x],m.blend.wet.gain]}:type==='relay'?{feedback:[m.feedbackL.gain,m.feedbackR.gain],tone:[m.toneL.frequency,m.toneR.frequency],mix:[[m.blend.dry.gain,x=>1-x],m.blend.wet.gain]}:{}}:{} )
  }[type]||{};
    for(const [key,t] of Object.entries(targets)){const c=definitions[type]?.controls?.find(c=>c.key===key);if(c&&isAutomatableControl(type,key))add(id+':'+key,definitions[type].name+' · '+c.name,c.min,c.max,e[key],t,STEPPED_UNITS.has(c.unit));}
  }return map;
}

const AUTOMATION_CONTROLS={color:['mix','output'],sculpt:['cutoff','highpass'],prism:['low','mid','high','lowFreq','midFreq','highFreq','q'],glue:['threshold','ratio','attack','release','makeup','knee','mix'],echo:['mix','feedback'],aura:['mix'],hush:['threshold'],sibil:['threshold','frequency'],ember:['mix','tone','output'],orbit:['rate','depth','width','mix'],sway:['rate','depth','pan','mix'],relay:['feedback','tone','mix']};
Object.assign(AUTOMATION_CONTROLS,{
 phase:'rate frequency depth resonance mix output'.split(' '),
 ring:'frequency tone mix output'.split(' '),
 tilteq:'tilt pivot mix output'.split(' '),
 notch:'frequency q sweep sweepDepth mix'.split(' '),
 slap:'time tone lowcut mix'.split(' '),
 ...Object.fromEntries(Object.entries(FORGE_AUTOMATION).map(([k,v])=>[k,v.split(' ')])),
 voxshift:'semitones mix'.split(' '),
 voxformant:'shift brightness mix'.split(' '),
 voxaireq:'highpass presenceFreq presence airFreq air mix output'.split(' '),
 voxambience:'slap feedback tone slapLevel room mix'.split(' '),
 voxmicmodel:'proximity presence air mix'.split(' '),
 voxwarm:'tone mix output circuit'.split(' '),
 voxdoubler:'voices width mix detune lowcut tone'.split(' '),
 circuiteq:'lowFreq low bodyFreq body presenceFreq presence airFreq air output'.split(' '),
 circuitbus:'threshold ratio attack release knee mix output'.split(' '),
 circuitcolor:'tone mix output circuit'.split(' '),
 alterdouble:'rate focus width mix'.split(' '),
 alterecho:'feedback tone mix'.split(' '),
 alterfilter:'cutoff q depth mix'.split(' '),
 vectoreq:'f0 g0 q0 f1 g1 q1 f2 g2 q2 f3 g3 q3 f4 g4 q4 f5 g5 q5 output'.split(' '),
 vectorcomp:'threshold ratio attack release knee mix output'.split(' '),
 vectorlimit:'drive ceiling release'.split(' '),
 voxtune:'key scale speed amount mix humanize flex range notes reference'.split(' '),
 voxmix:'input highpass body mud presence air double echo output'.split(' '),
 voxlevel:'peakThreshold levelThreshold ratio release mix output peakAttack character'.split(' '),
 voxclean:'highpass frequency threshold air output gate listen'.split(' '),
 exostrip:'highpass body presence air threshold ratio attack release mix output'.split(' '),
 exofocus:'frequency q threshold output'.split(' '),
 exoair:'frequency mix output'.split(' '),
 exospace:'predelay damping mix output'.split(' '),
 hardibus:'threshold ratio attack release mix output'.split(' '),
 hardivocalcomp:'threshold ratio attack release mix output'.split(' '),
 hardideess:'frequency threshold ratio mix'.split(' '),
 elianaembrace:'threshold ratio attack release mix output'.split(' '),
 elianaguard:'threshold ratio attack release mix ceiling'.split(' '),
 harditilt:'tilt pivot mix output'.split(' '),
 hardistage:'width mix output'.split(' '),
 harditape:'tone mix output circuit'.split(' '),
 hardivoice:'highpass body presence air mix'.split(' '),
 hardidoubler:'delay width tone mix'.split(' '),
 elianaveil:'lowcut warmth air mix'.split(' '),
 eliananest:'size feedback tone mix'.split(' ')
});
export const isAutomatableControl=(type,key)=>!!AUTOMATION_CONTROLS[type]?.includes(key);

// PLUG-S.02: instrument automation. Instrument voices are built per note, so a lane is read when
// each note (or drum hit) starts: the note plays with the curve value at its start, like the
// note-on sampling of hardware synths. Choices (wave, mode, kit, arp settings…) stay manual.
export const INSTRUMENT_KEY='instrument:';
const INSTRUMENT_CHOICE_UNITS=new Set(['index','mode','wave','step','oct','kit']);
export const isAutomatableInstrumentControl=c=>Number.isFinite(c?.min)&&Number.isFinite(c?.max)&&!INSTRUMENT_CHOICE_UNITS.has(c.unit);
export function instrumentParamsAt(track,bar,held=null){
  const params=track.instrument,curves=track.automation?.curves,mode=track.automation?.mode;
  if(!params||!curves||!mode||mode==='off'||!Number.isFinite(bar))return params;
  let out=params;
  for(const [key,points] of Object.entries(curves)){
    if(!key.startsWith(INSTRUMENT_KEY)||!points?.length||held?.has(track.id+'|'+key))continue;
    const name=key.slice(INSTRUMENT_KEY.length);if(!(name in params))continue;
    if(out===params)out={...params};out[name]=pointValue(points,bar,params[name]);
  }
  return out;
}
