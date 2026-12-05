import test from 'node:test';import assert from 'node:assert/strict';
import {VocalKernel,humanizeFactor,flexShift,maskClasses,VOCAL_RANGES} from '../dist/vocal-kernel.js';
import {nearestInClasses,targetNote,detectPitch} from '../dist/tune-dsp.js';
import {scaleMask,toggledMask,enabledPitchClasses,autoKeyFromHistogram,AUTOKEY_SECONDS,VOX_TUNE_BANKS} from '../dist/vox-tune-face.js';
import {EFFECTS,formatParam} from '../dist/plugins.js';
const P={key:9,scale:0,speed:35,amount:1,mix:1,humanize:0,flex:0,range:0,notes:0,reference:440};
// Sung tone through the kernel; returns the last telemetry and the settled correction ratio.
function sing(freq,params={},blocks=200){const k=new VocalKernel(48000),p={...P,...params};for(let b=0;b<blocks;b++){const x=Float32Array.from({length:128},(_,i)=>.25*Math.sin(2*Math.PI*freq*(128*b+i)/48000));k.process([x],[new Float32Array(128),new Float32Array(128)],p);}return k;}
const cents=k=>1200*Math.log2(k.ratio);
test('every control has a place in the window and a readable value',()=>{
 assert.deepEqual(VOX_TUNE_BANKS.flatMap(([,k])=>k).sort(),EFFECTS.voxtune.controls.map(c=>c.key).sort());
 const f=key=>formatParam(EFFECTS.voxtune.controls.find(c=>c.key===key),EFFECTS.voxtune.controls.find(c=>c.key===key).default);
 assert.equal(f('range'),'Large');assert.equal(f('notes'),'Gamme');assert.equal(f('reference'),'La 440,0 Hz');assert.equal(f('humanize'),'0');
});
test('Edit Notes: a mask replaces the scale; toggling starts from the scale and never empties it',()=>{
 assert.deepEqual(maskClasses(0b101),[0,2]);assert.equal(nearestInClasses(61.4,[0,7]),60);assert.equal(nearestInClasses(64.6,[0,7]),67);
 const s={key:0,scale:1,notes:0};assert.equal(scaleMask(0,1),0b101010110101);assert.equal(toggledMask(s,4),scaleMask(0,1)&~(1<<4));
 assert.equal(toggledMask({key:0,scale:1,notes:1},0),1,'the last note stays');assert.deepEqual(enabledPitchClasses({notes:0b10000001}),[0,7]);
 // A singer at 445 Hz (La +19 cents) with only Do and Sol enabled goes to the nearest of them, not to La.
 const k=sing(445,{notes:(1<<0)|(1<<7)});assert.equal(((k.targetMidi%12)+12)%12,7);
 // Only Do enabled: La (445 Hz) is 3 semitones from the nearest Do and must get there (no ±2 limit).
 const far=sing(445,{notes:1,speed:0},400);assert.equal(((far.targetMidi%12)+12)%12,0);assert.ok(Math.abs(1200*Math.log2(far.ratio)-100*(far.targetMidi-far.detectedMidi))<5,'full shift: '+1200*Math.log2(far.ratio));
});
test('Diapason: the target grid follows the reference A4',()=>{
 assert.ok(Math.abs(sing(432,{reference:432}).deviation)<3,'432 Hz is in tune with A4 = 432');assert.equal(sing(432,{reference:432}).targetMidi,69);
 assert.ok(Math.abs(sing(432,{reference:440}).deviation+31.8)<3,'432 Hz is 32 cents flat of A4 = 440');
});
test('Vocal range: the detector only searches the chosen register',()=>{
 assert.deepEqual(VOCAL_RANGES[0],[65,1000]);
 assert.ok(sing(110,{range:3}).detectedFrequency>0,'Grave finds 110 Hz');assert.equal(sing(110,{range:1}).detectedFrequency,0,'Soprano ignores 110 Hz');
 const frame=Float32Array.from({length:512},(_,i)=>Math.sin(2*Math.PI*110*i/12000));assert.ok(detectPitch(frame,12000));assert.equal(detectPitch(frame,12000,175,1000),null);
});
test('Flex Tune keeps small expressive deviations, still corrects large ones',()=>{
 assert.equal(flexShift(.3,0),.3);assert.equal(flexShift(.8,100),.8);assert.ok(Math.abs(flexShift(.25,100)-.25*.25)<1e-12);
 const hard=sing(445,{flex:0}),flex=sing(445,{flex:100});
 assert.ok(Math.abs(cents(hard)+19.6)<3,'Flex 0 corrects ~20 cents: '+cents(hard));assert.ok(Math.abs(cents(flex))<Math.abs(cents(hard))/4,'Flex 100 leaves it: '+cents(flex));
});
test('Humanize slows the correction of held notes only',()=>{
 assert.equal(humanizeFactor(0,2),1);assert.equal(humanizeFactor(100,.05),1);assert.equal(humanizeFactor(100,.6),5);assert.equal(humanizeFactor(50,1),3);
});
test('AutoKey: six seconds of sung notes give the key',()=>{
 const h=new Array(12).fill(0);for(const [n,s] of [[9,2],[0,1.2],[4,1.2],[2,.6],[7,.6],[5,.4]])h[n]=s;
 assert.equal(autoKeyFromHistogram(h.map(x=>x/3)),null,'not enough voice yet');assert.ok(AUTOKEY_SECONDS<=h.reduce((a,b)=>a+b,0));
 assert.deepEqual(autoKeyFromHistogram(h),{key:9,scale:0,name:'La mineur'});
 // Same notes, Do held the longest: the relative major.
 const c=new Array(12).fill(0);for(const [n,s] of [[0,2.4],[4,1.2],[7,1.2],[9,.6],[2,.6],[5,.4],[11,.3]])c[n]=s;assert.deepEqual(autoKeyFromHistogram(c),{key:0,scale:1,name:'Do majeur'});
 const a=new Array(12).fill(0);for(const [n,s] of [[9,2.4],[0,1],[4,1.2],[2,.5],[7,.6],[5,.3],[11,.3]])a[n]=s;assert.deepEqual(autoKeyFromHistogram(a),{key:9,scale:0,name:'La mineur'},'La held the longest');
});
test('default settings reproduce the former correction exactly',()=>{
 const a=sing(445),b=sing(445,{humanize:undefined,flex:undefined,range:undefined,notes:undefined,reference:undefined});assert.equal(a.ratio,b.ratio);assert.equal(targetNote(69.3,9,'minor'),69);
});
