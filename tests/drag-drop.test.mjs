import test from 'node:test';
import assert from 'node:assert/strict';
import {planDrop,clipFitsTrack} from '../dist/drag-drop.js';

const tracks=()=>[
 {id:'d',name:'DRUMS',type:'drums',inserts:[null,null,null],clips:[{id:'dc',name:'Beat',start:0,length:2,pattern:{}}]},
 {id:'k',name:'KEYS',type:'keys',inserts:['glue',null,'echo'],clips:[{id:'kc',name:'Chords',start:0,length:4,notes:[]}]},
 {id:'b',name:'BASS',type:'bass',inserts:['a','b','c'],clips:[]},
 {id:'a',name:'VOX',type:'audio',inserts:[null,null,null],clips:[{id:'ac',name:'Take',start:4,length:2,audioId:'x'}]},
 {id:'u',name:'BUS 1',type:'bus',inserts:[null,null,null],clips:[]},
 {id:'f',name:'FROZEN',type:'keys',frozenTrack:true,inserts:[null,null,null],clips:[]}
];
const names={prism:'PRISM',keys:'KEYS',bass:'BASS',drums:'PULSE'};
const plan=(payload,target,options={})=>planDrop(payload,target,tracks(),{names,...options});

test('effect on a track goes to its first free insert; on a slot it goes to that slot',()=>{
 assert.deepEqual((({ok,action,trackId,index,id})=>({ok,action,trackId,index,id}))(plan({kind:'effect',id:'prism'},{type:'track',trackId:'k'})),{ok:true,action:'placeEffect',trackId:'k',index:1,id:'prism'});
 assert.equal(plan({kind:'effect',id:'prism'},{type:'slot',trackId:'k',index:2}).index,2);
 assert.match(plan({kind:'effect',id:'prism'},{type:'slot',trackId:'k',index:2}).message,/Remplacer/);
 assert.equal(plan({kind:'effect',id:'prism'},{type:'track',trackId:'a'}).ok,true,'audio tracks and buses take effects');
 assert.equal(plan({kind:'effect',id:'prism'},{type:'track',trackId:'u'}).ok,true);
});
test('effect is refused on a full track, the empty area, the Master and a frozen track',()=>{
 assert.match(plan({kind:'effect',id:'prism'},{type:'track',trackId:'b'}).message,/occupés/);
 assert.equal(plan({kind:'effect',id:'prism'},{type:'empty'}).ok,false);
 assert.match(plan({kind:'effect',id:'prism'},{type:'slot',trackId:'master',index:0,master:true}).message,/Master Rack/);
 assert.match(plan({kind:'effect',id:'prism'},{type:'track',trackId:'f'}).message,/gelée/);
});
test('instrument: empty space creates a track, an instrument track changes sound and keeps its notes',()=>{
 assert.equal(plan({kind:'instrument',id:'bass'},{type:'empty'}).action,'newInstrumentTrack');
 const change=plan({kind:'instrument',id:'bass'},{type:'track',trackId:'k'});
 assert.equal(change.action,'changeInstrument');assert.match(change.message,/notes conservées/);
});
test('instrument is refused on audio, bus, the same instrument and across drums / melodic',()=>{
 assert.equal(plan({kind:'instrument',id:'bass'},{type:'track',trackId:'a'}).ok,false);
 assert.equal(plan({kind:'instrument',id:'bass'},{type:'track',trackId:'u'}).ok,false);
 assert.match(plan({kind:'instrument',id:'keys'},{type:'track',trackId:'k'}).message,/déjà/);
 assert.equal(plan({kind:'instrument',id:'bass'},{type:'track',trackId:'d'}).ok,false);
 assert.equal(plan({kind:'instrument',id:'drums'},{type:'track',trackId:'k'}).ok,false);
});
test('clip from the list lands at the drop bar on a compatible track',()=>{
 const p=plan({kind:'clip',trackId:'k',clipId:'kc'},{type:'track',trackId:'b',bar:8});
 assert.deepEqual([p.action,p.trackId,p.bar,p.sourceId,p.clipId],['copyClip','b',8,'k','kc']);
 assert.equal(plan({kind:'clip',trackId:'k',clipId:'kc'},{type:'track',trackId:'k',bar:12}).ok,true,'same track is a copy at another bar');
 assert.equal(plan({kind:'clip',trackId:'a',clipId:'ac'},{type:'track',trackId:'a',bar:0}).ok,true);
 assert.equal(plan({kind:'clip',trackId:'k',clipId:'kc'},{type:'empty',bar:3}).action,'copyClipNewTrack');
 assert.equal(plan({kind:'clip',trackId:'k',clipId:'kc'},{type:'track',trackId:'b',bar:-2}).bar,0);
});
test('clip types never cross: audio, drums and notes stay with their kind',()=>{
 assert.equal(plan({kind:'clip',trackId:'a',clipId:'ac'},{type:'track',trackId:'k',bar:0}).ok,false);
 assert.equal(plan({kind:'clip',trackId:'k',clipId:'kc'},{type:'track',trackId:'a',bar:0}).ok,false);
 assert.equal(plan({kind:'clip',trackId:'k',clipId:'kc'},{type:'track',trackId:'d',bar:0}).ok,false);
 assert.equal(plan({kind:'clip',trackId:'d',clipId:'dc'},{type:'track',trackId:'k',bar:0}).ok,false);
 assert.equal(plan({kind:'clip',trackId:'k',clipId:'kc'},{type:'track',trackId:'u',bar:0}).ok,false);
 assert.equal(plan({kind:'clip',trackId:'k',clipId:'gone'},{type:'track',trackId:'b',bar:0}).ok,false);
 assert.equal(clipFitsTrack('keys',{notes:[]},{type:'bass'}),true);
});
test('insert: same track moves or swaps, Alt copies to an empty slot only',()=>{
 assert.deepEqual((({action,from,to})=>({action,from,to}))(plan({kind:'insert',trackId:'k',index:0},{type:'slot',trackId:'k',index:1})),{action:'moveInsert',from:0,to:1});
 assert.match(plan({kind:'insert',trackId:'k',index:0},{type:'slot',trackId:'k',index:2}).message,/Échanger/);
 assert.equal(plan({kind:'insert',trackId:'k',index:0},{type:'slot',trackId:'k',index:0}).ok,false);
 assert.equal(plan({kind:'insert',trackId:'k',index:0},{type:'slot',trackId:'k',index:1},{copy:true}).action,'copyInsert');
 assert.equal(plan({kind:'insert',trackId:'k',index:0},{type:'slot',trackId:'k',index:2},{copy:true}).ok,false);
 assert.equal(plan({kind:'insert',trackId:'k',index:1},{type:'slot',trackId:'k',index:0}).ok,false,'an empty slot is not a source');
});
test('insert to another track moves by default and copies with Alt',()=>{
 const move=plan({kind:'insert',trackId:'k',index:0},{type:'track',trackId:'a'});
 assert.deepEqual([move.action,move.sourceId,move.from,move.trackId,move.to,move.copy],['sendInsert','k',0,'a',0,false]);
 assert.equal(plan({kind:'insert',trackId:'k',index:0},{type:'slot',trackId:'a',index:2},{copy:true}).copy,true);
 assert.equal(plan({kind:'insert',trackId:'k',index:0},{type:'track',trackId:'b'}).ok,false,'no free insert');
 assert.equal(plan({kind:'insert',trackId:'k',index:0},{type:'empty'}).ok,false);
});
test('nothing happens without a payload or a target',()=>{
 assert.equal(planDrop(null,{type:'empty'},tracks()).ok,false);
 assert.equal(plan({kind:'effect',id:'prism'},null).ok,false);
 assert.equal(plan({kind:'effect',id:'prism'},{type:'track',trackId:'missing'}).ok,false);
});
const fx={kind:'preset',plugin:'effect',id:'prism',source:'factory',name:'Air doux',index:2},sound={kind:'preset',plugin:'instrument',id:'keys',source:'factory',name:'Tines',index:0};
test('effect preset follows the effect rules and carries the preset to the drop',()=>{
 const p=plan(fx,{type:'slot',trackId:'k',index:1});
 assert.deepEqual([p.action,p.index,p.id,p.preset.name],['placeEffect',1,'prism','Air doux']);
 assert.match(p.message,/preset « Air doux »/);
 assert.equal(plan(fx,{type:'track',trackId:'b'}).ok,false,'full track');
 assert.equal(plan(fx,{type:'empty'}).ok,false);
 assert.equal(plan(fx,{type:'slot',trackId:'master',index:0,master:true}).ok,false);
});
test('instrument preset: same instrument loads the sound, another one changes instrument, empty space creates a track',()=>{
 assert.deepEqual((({action,trackId})=>[action,trackId])(plan(sound,{type:'track',trackId:'k'})),['instrumentPreset','k']);
 const change=plan(sound,{type:'track',trackId:'b'});assert.deepEqual([change.action,change.preset.name],['changeInstrument','Tines']);
 assert.equal(plan(sound,{type:'empty'}).action,'newInstrumentTrack');
 assert.equal(plan(sound,{type:'track',trackId:'a'}).ok,false);
 assert.equal(plan(sound,{type:'track',trackId:'d'}).ok,false);
 assert.equal(plan(sound,{type:'track',trackId:'f'}).ok,false,'frozen');
});
