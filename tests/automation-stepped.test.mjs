import test from 'node:test';import assert from 'node:assert/strict';
import {automateParam,STEPPED_UNITS} from '../dist/automation.js';
import {EFFECTS} from '../dist/plugins.js';
// Records the AudioParam calls.
const recorder=()=>{const calls=[];return {calls,cancelScheduledValues:t=>calls.push(['cancel',t]),setValueAtTime:(v,t)=>calls.push(['set',v,t]),linearRampToValueAtTime:(v,t)=>calls.push(['ramp',v,t]),exponentialRampToValueAtTime:(v,t)=>calls.push(['exp',v,t])};};
test('choices (notes, key, scale…) are automated in steps, amounts still ramp',()=>{
 const points=[{bar:0,value:1},{bar:2,value:4095}],opts={startBar:0,endBar:4,when:0,secondsPerBar:2};
 const stepped=recorder();automateParam(stepped,points,{...opts,stepped:true});assert.deepEqual(stepped.calls.filter(c=>c[0]==='ramp'),[]);assert.deepEqual(stepped.calls.filter(c=>c[0]==='set').map(c=>c[1]),[1,4095]);
 const ramp=recorder();automateParam(ramp,points,opts);assert.ok(ramp.calls.some(c=>c[0]==='ramp'&&c[1]===4095));
 // Starting between two points, a stepped control starts on the held value, not an interpolated one.
 const mid=recorder();automateParam(mid,points,{...opts,startBar:1,stepped:true});assert.equal(mid.calls.find(c=>c[0]==='set')[1],1);
 for(const key of ['notes','key','scale','range'])assert.ok(STEPPED_UNITS.has(EFFECTS.voxtune.controls.find(c=>c.key===key).unit),key);
 for(const key of ['speed','humanize','flex','reference'])assert.ok(!STEPPED_UNITS.has(EFFECTS.voxtune.controls.find(c=>c.key===key).unit),key);
});
test('effect bindings carry the stepped flag of their control and the engine passes it on',async()=>{
 const fs=await import('node:fs'),read=f=>fs.readFileSync(new URL('../dist/'+f,import.meta.url),'utf8');
 assert.match(read('automation.js'),/add\(id\+':'\+key,[^;]*STEPPED_UNITS\.has\(c\.unit\)\)/);assert.match(read('audio.js'),/stepped:target\.stepped/);
});
