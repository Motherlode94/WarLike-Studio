import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveMidi} from '../dist/live-midi.js';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){const events=[];return {events,midi:createLiveMidi(Object.fromEntries(['noteOn','noteOff','recordOn','recordOff','onError'].map(type=>[type,(...args)=>events.push([type,...args])]))) };}
test('sustain extends audition and recorded note through pedal release',async()=>{
 const {midi,events}=fixture();midi.message('keys',[0x90,60,100]);await flush();
 const token=events.find(e=>e[0]==='noteOn')[1];
 midi.message('keys',[0xb0,64,127]);midi.message('keys',[0x80,60,0]);
 assert.deepEqual(events.filter(e=>e[0]==='recordOff'),[]);
 assert.equal(events.filter(e=>e[0]==='noteOff').length,0);
 midi.message('keys',[0xb0,64,0]);assert.deepEqual(events.slice(-2),[['recordOff',token],['noteOff',token]]);
});
test('same pitch on different devices/channels remains independent',async()=>{
 const {midi,events}=fixture();for(const [device,status] of [['a',0x90],['b',0x90],['a',0x91]])midi.message(device,[status,60,90]);await flush();
 const tokens=events.filter(e=>e[0]==='noteOn').map(e=>e[1]);assert.equal(new Set(tokens).size,3);
 midi.message('a',[0x90,60,0]);assert.deepEqual(events.at(-1),['noteOff',tokens[0]]);
 midi.allOff('b');assert.deepEqual(events.at(-1),['noteOff',tokens[1]]);
 midi.allOff();assert.deepEqual(events.at(-1),['noteOff',tokens[2]]);
});
test('repeated pitch releases its previous voice; all-notes-off and disconnect clear sustain',async()=>{
 const {midi,events}=fixture();midi.message('a',[0x90,60,90]);await flush();const first=events.find(e=>e[0]==='noteOn')[1];
 midi.message('a',[0xb0,64,127]);midi.message('a',[0x80,60,0]);midi.message('a',[0x90,60,100]);await flush();
 assert.ok(events.some(e=>e[0]==='noteOff'&&e[1]===first));
 midi.message('a',[0xb0,123,0]);const count=events.filter(e=>e[0]==='noteOff').length;
 midi.message('a',[0x90,62,90]);await flush();midi.message('a',[0x80,62,0]);
 assert.equal(events.filter(e=>e[0]==='noteOff').length,count+1);
});
test('release before asynchronous onset does not start a stale voice',async()=>{
 const {midi,events}=fixture();midi.message('a',[0x90,60,90]);midi.allOff();await flush();
 assert.equal(events.filter(e=>e[0]==='noteOn').length,0);
});
