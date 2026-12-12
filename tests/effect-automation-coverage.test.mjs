import test from 'node:test';import assert from 'node:assert/strict';
import {bindings,isAutomatableControl,automateParam} from '../dist/automation.js';
import {forgeBindings,FORGE_AUTOMATION} from '../dist/forge-audio.js';
import {EFFECTS} from '../dist/plugins.js';

// PLUG-S.01: every effect offers timeline automation, and each lane it offers drives a real parameter.
// A stand-in node graph: every property is another node, every node is also an AudioParam that records calls.
function fakeNode(path='m'){
  const calls=[];const target=function(){};
  return new Proxy(target,{get(_,k){
    if(k==='calls')return calls;if(k==='path')return path;
    if(k==='setValueAtTime'||k==='linearRampToValueAtTime'||k==='exponentialRampToValueAtTime'||k==='setTargetAtTime'||k==='cancelScheduledValues')return (...a)=>{calls.push([k,...a]);};
    if(k==='get')return name=>fakeNode(path+'.get('+name+')');
    if(k==='filters'||k==='depths')return [0,1,2,3].map(i=>fakeNode(path+'.'+k+'['+i+']'));
    if(k==='sampleRate')return 48000;if(k===Symbol.toPrimitive)return ()=>0;if(typeof k==='symbol')return undefined;
    if(k==='then'||k==='bindings')return undefined;return fakeNode(path+'.'+k);
  }});
}
const NEW=['phase','ring','tilteq','notch','slap',...Object.keys(FORGE_AUTOMATION)];
const trackWith=type=>{const id=type+'__1',e={enabled:true};for(const c of EFFECTS[type].controls)e[c.key]=c.value??c.min;return {track:{volume:0,pan:0,sends:[],inserts:[id],effects:{[id]:e}},id,e};};
// The channel is a stand-in too (bindings reads every built-in insert's nodes), with the plug-in under test in its pack.
const channel=type=>{const base=fakeNode('ch'),own={sendNodes:new Map(),instanceChannels:new Map(),pack:{modules:{[type]:fakeNode(type)}}};return new Proxy({},{get:(_,k)=>k in own?own[k]:base[k]});};

test('the effects that had no automation now offer lanes',()=>{
  for(const type of NEW){assert.ok(EFFECTS[type],type);assert.ok(EFFECTS[type].controls.some(c=>isAutomatableControl(type,c.key)),type);}
  // Every lane offered is a real control of the plug-in.
  for(const [type,keys] of Object.entries(FORGE_AUTOMATION))for(const key of keys.split(' '))assert.ok(EFFECTS[type].controls.some(c=>c.key===key),type+'.'+key);
});

test('each offered lane is bound to at least one AudioParam',()=>{
  for(const type of NEW){
    const {track,id}=trackWith(type),map=bindings(channel(type),track,EFFECTS);
    for(const c of EFFECTS[type].controls){if(!isAutomatableControl(type,c.key))continue;
      const def=map.get(id+':'+c.key);assert.ok(def,`${type}.${c.key} has no binding`);assert.ok(def.targets.length>0,`${type}.${c.key} drives nothing`);}
  }
});

test('FORGE mappings match the knob: dB → gain, darkness on a log scale, Hz capped at Nyquist',()=>{
  const m=fakeNode('crush'),b=forgeBindings('forgecrush',m,{});const [,dark]=b.darkness[0];
  assert.equal(Math.round(dark(0)),18000);assert.equal(Math.round(dark(1)),900);
  const clip=forgeBindings('forgeclip',fakeNode('clip'),{drive:0,ceiling:0});assert.equal(clip.ceiling[1][1](0),4);
  const out=forgeBindings('forgepunch',fakeNode('p'),{}).output[0];assert.ok(Math.abs(out[1](-6)-0.501)<.001);assert.equal(out[2],true);
  const lofi=forgeBindings('forgelofi',fakeNode('l'),{}).tone[0][1];assert.equal(lofi(30000),48000*.45);
});

test('a curve on a FORGE lane schedules the parameter',()=>{
  const type='forgeflange',{track,id}=trackWith(type),map=bindings(channel(type),track,EFFECTS),def=map.get(id+':rate');
  const t=def.targets[0];automateParam(t.param,[{bar:0,value:.2},{bar:2,value:4}],{startBar:0,endBar:4,when:0,secondsPerBar:2,map:t.map});
  assert.deepEqual(t.param.calls.map(c=>c[0]),['cancelScheduledValues','setValueAtTime','linearRampToValueAtTime']);assert.equal(t.param.calls[2][1],4);
});

test('modes and crossovers that are not AudioParams stay out of automation',()=>{
  for(const [type,key] of [['forgetremor','rate'],['forgetremor','shape'],['forgeheat','lowStyle'],['forgeheat','crossover'],['forgelofi','bits'],['forgetune','key'],['forgebands','lowX'],['ring','shape'],['slap','feedback']])
    assert.ok(!isAutomatableControl(type,key),type+'.'+key);
});
