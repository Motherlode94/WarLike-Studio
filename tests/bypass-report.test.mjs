import test from 'node:test';import assert from 'node:assert/strict';
import {bypassedInserts,enableBypassedInserts,bypassSummary} from '../dist/bypass-report.js';
import {ensurePlugins,placeInsert} from '../dist/plugins.js';

// PLUG-S.03: a session whose inserts are all in bypass (reported: "the plug-ins do nothing").
function session(){
 const voice=(id,out)=>{const t={id,name:id.toUpperCase(),type:'audio',volume:0,pan:0,clips:[],output:out};ensurePlugins(t);for(const [i,fx] of ['voxclean','voxtune','vectoreq','vectorcomp','sibil'].entries())placeInsert(t,i,fx);for(const fx of t.inserts.filter(Boolean))t.effects[fx].enabled=false;return t;};
 const bus={id:'busv1',name:'BUS',type:'bus',volume:0,pan:0,clips:[]};ensurePlugins(bus);placeInsert(bus,0,'vectorcomp');bus.effects.vectorcomp.enabled=false;
 const live={id:'live',name:'LIVE',type:'audio',volume:0,pan:0,clips:[]};ensurePlugins(live);placeInsert(live,0,'glue');
 return {tracks:[voice('v1lead','busv1'),voice('v1double','busv1'),bus,live],mastering:{inserts:['balance','press','peak',null],bypass:true,balance:{enabled:false},press:{enabled:false},peak:{enabled:true}}};
}

test('lists every insert left in bypass, track by track, and the master bypass',()=>{
 const r=bypassedInserts(session());
 assert.equal(r.count,11);assert.deepEqual(r.tracks.map(t=>t.id),['v1lead','v1double','busv1']);
 assert.equal(r.master.bypass,true);assert.deepEqual(r.master.inserts,['balance','press']);
 assert.equal(bypassSummary(r),'11 plugins en bypass sur 3 pistes · chaîne master en bypass (2 modules)');
 // Effects stored but not in a slot are not reported (they are not on the track).
 const p=session();p.tracks[3].effects.prism.enabled=false;assert.equal(bypassedInserts(p).count,11);
});

test('switching them on enables only the inserted plug-ins and lifts the master bypass',()=>{
 const p=session(),n=enableBypassedInserts(p);
 assert.equal(n,13);assert.equal(bypassedInserts(p).count,0);assert.equal(p.mastering.bypass,false);
 for(const t of p.tracks)for(const id of t.inserts.filter(Boolean))assert.equal(t.effects[id].enabled,true,t.id+' '+id);
 assert.equal(p.tracks[0].effects.glue.enabled,false,'a plug-in that is not inserted stays off');
});

test('a session with nothing in bypass reports nothing',()=>{
 const p=session();enableBypassedInserts(p);const r=bypassedInserts(p);assert.equal(r.count,0);assert.equal(r.master.bypass,false);assert.equal(bypassSummary(r),'');
});
