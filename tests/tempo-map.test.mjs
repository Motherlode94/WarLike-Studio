import test from 'node:test';
import assert from 'node:assert/strict';
import {normaliseTempoMap,normaliseMeterMap,hasTempoMap,hasMeterMap,tempoSegments,tempoAtStep,tempoAt,secondsAtStep,stepAtSeconds,spanSeconds,barsForSeconds,refitAudioClips,meterSegments,musicalPosition,barLines,clickAt,barStart,snapToBarLine} from '../dist/tempo-map.js';
const close=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-9,(m||'')+' '+a+' ≠ '+b);

test('a project without a tempo map keeps the constant-tempo arithmetic',()=>{
 const p={bpm:120};
 assert.equal(hasTempoMap(p),false);assert.equal(tempoAtStep(p,999),120);
 assert.equal(secondsAtStep(p,16),2);assert.equal(stepAtSeconds(p,2),16);assert.equal(spanSeconds(p,16,48),4);
 assert.deepEqual(tempoSegments(p),[{start:0,end:Infinity,bpm:120,seconds:0}]);
});
test('tempo events are cleaned: sorted, on sixteenth steps, in range, last one wins on a position',()=>{
 assert.deepEqual(normaliseTempoMap([{bar:8,bpm:90},{bar:4.03,bpm:1000},{bar:0,bpm:99},{bar:8,bpm:150},{bar:'x',bpm:100},{bar:2,bpm:NaN},null]),[{bar:4,bpm:400},{bar:8,bpm:150}]);
 assert.deepEqual(normaliseTempoMap(undefined),[]);
});
const song={bpm:120,tempoMap:[{bar:4,bpm:60},{bar:6,bpm:240}]};
test('time runs through the tempo changes',()=>{
 // 4 bars at 120 = 8 s, 2 bars at 60 = 8 s, then 1 s per bar at 240.
 assert.equal(secondsAtStep(song,0),0);assert.equal(secondsAtStep(song,64),8);assert.equal(secondsAtStep(song,96),16);assert.equal(secondsAtStep(song,112),17);
 assert.equal(secondsAtStep(song,80),12,'halfway through the slow section');
 assert.deepEqual([tempoAt(song,0),tempoAt(song,3.99),tempoAt(song,4),tempoAt(song,5.9),tempoAt(song,6),tempoAt(song,50)],[120,120,60,60,240,240]);
 assert.deepEqual(tempoSegments(song).map(s=>[s.start,s.end,s.bpm,s.seconds]),[[0,64,120,0],[64,96,60,8],[96,Infinity,240,16]]);
});
test('steps and seconds are inverse of each other everywhere',()=>{
 for(const step of [0,1,31.5,64,64.25,95.75,96,200,1000])close(stepAtSeconds(song,secondsAtStep(song,step)),step,'step '+step);
 for(const seconds of [0,.3,8,11.1,16,16.01,40])close(secondsAtStep(song,stepAtSeconds(song,seconds)),seconds);
 assert.equal(spanSeconds(song,48,112),11,'a span across both changes: 2 s + 8 s + 1 s');
});
test('audio keeps its real duration: its length in bars depends on where it sits',()=>{
 close(barsForSeconds(song,0,4),2,'4 s at 120');
 close(barsForSeconds(song,4,4),1,'4 s at 60');
 close(barsForSeconds(song,6,4),4,'4 s at 240');
 close(barsForSeconds(song,3,6),1+1,'2 s to the change, then 4 s at 60');
 assert.equal(barsForSeconds({bpm:120},7,4),2);
});
test('after a tempo edit audio clips are refitted, note clips are not',()=>{
 const before={bpm:120},after={bpm:120,tempoMap:[{bar:4,bpm:60}],tracks:[{clips:[{id:'a',audioId:'x',start:2,length:4},{id:'b',audioId:'y',start:8,length:2},{id:'n',start:2,length:4,notes:[]}]}]};
 assert.equal(refitAudioClips(before,after),2);
 close(after.tracks[0].clips[0].length,3,'8 s: 2 bars at 120 then 1 bar at 60');
 close(after.tracks[0].clips[1].length,1,'4 s at 60');
 assert.equal(after.tracks[0].clips[2].length,4);
 assert.equal(refitAudioClips(after,after),0,'same map: nothing moves');
});

test('meter events are cleaned; a lone 4/4 at the start means no meter map',()=>{
 assert.deepEqual(normaliseMeterMap([{bar:8,numerator:3,denominator:4},{bar:0,numerator:4,denominator:4},{bar:2,numerator:7,denominator:5},{bar:4,numerator:0,denominator:4}]),[{bar:0,numerator:4,denominator:4},{bar:8,numerator:3,denominator:4}]);
 assert.deepEqual(normaliseMeterMap([{bar:0,numerator:4,denominator:4}]),[]);
 assert.equal(hasMeterMap({}),false);
});
test('without a meter map positions count in 4/4 as before',()=>{
 assert.deepEqual(musicalPosition({},0),{bar:1,beat:1,sixteenth:1,numerator:4,denominator:4});
 assert.deepEqual((({bar,beat,sixteenth})=>[bar,beat,sixteenth])(musicalPosition({},16*4+4*2+3)),[5,3,4]);
 assert.deepEqual(clickAt({},16),{accent:true});assert.deepEqual(clickAt({},20),{accent:false});assert.equal(clickAt({},21),null);
 assert.deepEqual(barLines({},48).map(l=>[l.step,l.number]),[[0,1],[16,2],[32,3]]);
 assert.equal(snapToBarLine({},3.4),3);
});
// 2 bars of 4/4, then 3/4 from session bar 2 (step 32), then 6/8 from step 68 (after three 3/4 bars).
const waltz={meterMap:[{bar:2,numerator:3,denominator:4},{bar:4.25,numerator:6,denominator:8}]};
test('bars are counted through the meter changes',()=>{
 assert.deepEqual(meterSegments(waltz).map(s=>[s.start,s.end,s.barSteps,s.beatSteps,s.firstBar]),[[0,32,16,4,1],[32,68,12,4,3],[68,Infinity,12,2,6]]);
 const at=step=>{const m=musicalPosition(waltz,step);return [m.bar,m.beat,m.sixteenth,m.numerator+'/'+m.denominator];};
 assert.deepEqual(at(0),[1,1,1,'4/4']);assert.deepEqual(at(31),[2,4,4,'4/4']);
 assert.deepEqual(at(32),[3,1,1,'3/4']);assert.deepEqual(at(43),[3,3,4,'3/4']);assert.deepEqual(at(44),[4,1,1,'3/4']);
 assert.deepEqual(at(68),[6,1,1,'6/8']);assert.deepEqual(at(70),[6,2,1,'6/8']);assert.deepEqual(at(79),[6,6,2,'6/8']);assert.deepEqual(at(80),[7,1,1,'6/8']);
});
test('bar lines, bar starts and the metronome follow the meter',()=>{
 assert.deepEqual(barLines(waltz,92).map(l=>[l.step,l.number,l.meterChange]),[[0,1,false],[16,2,false],[32,3,true],[44,4,false],[56,5,false],[68,6,true],[80,7,false]]);
 assert.equal(barStart(waltz,1),0);assert.equal(barStart(waltz,3),2);assert.equal(barStart(waltz,5),3.5);assert.equal(barStart(waltz,6),4.25);assert.equal(barStart(waltz,8),92/16);
 assert.deepEqual(clickAt(waltz,32),{accent:true});assert.deepEqual(clickAt(waltz,36),{accent:false});assert.equal(clickAt(waltz,38),null);
 assert.deepEqual(clickAt(waltz,44),{accent:true},'3/4: the bar restarts after 12 steps');
 assert.deepEqual(clickAt(waltz,70),{accent:false},'6/8 clicks on eighth notes');assert.equal(clickAt(waltz,71),null);
 assert.equal(snapToBarLine(waltz,2.9),2.75);assert.equal(snapToBarLine(waltz,1.4),1);assert.equal(snapToBarLine(waltz,4.6),4.25);assert.equal(snapToBarLine(waltz,4.7),5);
});
test('a meter at the start replaces 4/4 from bar 1',()=>{
 const p={meterMap:[{bar:0,numerator:7,denominator:8}]};
 assert.deepEqual(meterSegments(p).map(s=>[s.start,s.barSteps,s.beatSteps,s.firstBar]),[[0,14,2,1]]);
 assert.equal(musicalPosition(p,14).bar,2);assert.equal(barStart(p,3),28/16);
});
