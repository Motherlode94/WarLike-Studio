import test from 'node:test';
import assert from 'node:assert/strict';
import {detectKey,analyseHarmony,NOTE_NAMES} from '../dist/key-detect.js';

// A small band: a bass note on the root, a triad with six harmonics per note, a noise burst on every beat.
function render(chords,{bpm=120,rate=22050,drums=true,octave=4}={}){
 const bar=240/bpm,out=new Float32Array(Math.round(chords.length*bar*rate));let seed=7;const noise=()=>{seed=(seed*16807)%2147483647;return seed/1073741823-1;};
 chords.forEach(([root,quality],index)=>{
  const start=Math.round(index*bar*rate),end=Math.round((index+1)*bar*rate),notes=quality===null?[]:[[root+12*(octave-2),.5],[root+12*octave,.3],[root+12*octave+(quality==='minor'?3:4),.3],[root+12*octave+7,.3]];
  for(const [midi,gain] of notes){const hz=440*2**((midi+12-69)/12);for(let i=start;i<end;i++){const t=(i-start)/rate,env=Math.min(1,t*40)*Math.exp(-t*.6);let v=0;for(let k=1;k<=6;k++)v+=Math.sin(2*Math.PI*hz*k*t)/k;out[i]+=v*gain*env*.25;}}
  if(drums)for(let beat=0;beat<4;beat++){const at=start+Math.round(beat*bar/4*rate);for(let i=0;i<rate*.04&&at+i<out.length;i++)out[at+i]+=noise()*.3*Math.exp(-i/(rate*.01));}
 });
 return {channels:[out],rate};
}
const C=0,D=2,E=4,F=5,G=7,A=9;
const names=list=>list.map(c=>c.name);

test('a major progression is read bar by bar, with its key',()=>{
 const {channels,rate}=render([[C,'major'],[F,'major'],[G,'major'],[C,'major'],[A,'minor'],[F,'major'],[G,'major'],[C,'major']]);
 const r=analyseHarmony(channels,rate,{bpm:120});
 assert.deepEqual(names(r.chords),['Do','Fa','Sol','Do','Lam','Fa','Sol','Do']);
 assert.equal(r.key.name,'Do majeur');assert.equal(r.key.relative.name,'La mineur');
 assert.ok(r.key.confidence>.3,'confidence '+r.key.confidence);
});
test('a minor progression with its major dominant stays in the minor key',()=>{
 const {channels,rate}=render([[A,'minor'],[D,'minor'],[E,'major'],[A,'minor'],[A,'minor'],[F,'major'],[E,'major'],[A,'minor']],{bpm:140});
 const r=analyseHarmony(channels,rate,{bpm:140});
 assert.deepEqual(names(r.chords),['Lam','Rém','Mi','Lam','Lam','Fa','Mi','Lam']);
 assert.equal(r.key.name,'La mineur');
});
test('any key: the same progression transposed gives the transposed answer',()=>{
 for(const shift of [1,3,6,10]){
  const {channels,rate}=render([[A,'minor'],[F,'major'],[C,'major'],[G,'major'],[A,'minor'],[F,'major'],[C,'major'],[G,'major']].map(([root,q])=>[(root+shift)%12,q]),{bpm:90});
  const r=analyseHarmony(channels,rate,{bpm:90});
  assert.deepEqual(r.chords.slice(0,4).map(c=>[c.root,c.quality]),[A,F,C,G].map((root,i)=>[(root+shift)%12,i===0?'minor':'major']),'shift '+shift);
  assert.equal(r.key.root,(A+shift)%12);assert.equal(r.key.scale,'minor','the piece starts on its minor tonic');
 }
});
test('between a key and its relative, the chord the music starts on and returns to decides',()=>{
 // i - VI - III - VII: the notes of La♭ majeur, but the music lives on Fa mineur.
 const {channels,rate}=render([[5,'minor'],[1,'major'],[8,'major'],[3,'major'],[5,'minor'],[1,'major'],[8,'major'],[3,'major']],{bpm:100});
 const r=analyseHarmony(channels,rate,{bpm:100});
 assert.equal(r.key.name,'Fa mineur');assert.equal(r.key.relative.name,'La♭ majeur');
 // The same chords starting on the major tonic stay major.
 const major=render([[8,'major'],[3,'major'],[5,'minor'],[1,'major'],[8,'major'],[3,'major'],[5,'minor'],[8,'major']],{bpm:100});
 assert.equal(analyseHarmony(major.channels,major.rate,{bpm:100}).key.name,'La♭ majeur');
});
test('spelling follows the key: flats in flat keys',()=>{
 const flat=render([[10,'minor'],[6,'major'],[1,'major'],[8,'major'],[10,'minor'],[6,'major'],[1,'major'],[8,'major']],{bpm:90}),r=analyseHarmony(flat.channels,flat.rate,{bpm:90});
 assert.equal(r.key.name,'Si♭ mineur');assert.deepEqual(names(r.chords).slice(0,4),['Si♭m','Sol♭','Ré♭','La♭']);
 const sharp=render([[4,'major'],[9,'major'],[11,'major'],[4,'major']],{bpm:90}),e=analyseHarmony(sharp.channels,sharp.rate,{bpm:90});
 assert.equal(e.key.name,'Mi majeur');assert.deepEqual(names(e.chords),['Mi','La','Si','Mi']);
 const fs=render([[6,'minor'],[2,'major'],[9,'major'],[4,'major']],{bpm:90});assert.deepEqual(names(analyseHarmony(fs.channels,fs.rate,{bpm:90}).chords),['Fa♯m','Ré','La','Mi']);
});
test('drums alone or silence give no chord; the tempo sets the bar grid',()=>{
 const {channels,rate}=render([[C,'major'],[null,null],[G,'major'],[null,null]]);
 const r=analyseHarmony(channels,rate,{bpm:120});
 assert.deepEqual(names(r.chords),['Do',null,'Sol',null]);
 // At half the tempo the same audio is two bars of two seconds... read as two chords.
 const slow=render([[C,'major'],[C,'major'],[G,'major'],[G,'major']]),half=analyseHarmony(slow.channels,slow.rate,{bpm:60});
 assert.deepEqual(names(half.chords),['Do','Sol']);
 assert.equal(analyseHarmony([new Float32Array(1000)],22050,{bpm:120}),null,'too short to analyse');
 assert.equal(detectKey(new Float64Array(12)),null);
});
test('the progression merges repeated bars; an excerpt can start anywhere in the file',()=>{
 const {channels,rate}=render([[F,'major'],[F,'major'],[C,'major'],[C,'major'],[G,'major'],[A,'minor'],[A,'minor'],[A,'minor']]);
 const r=analyseHarmony(channels,rate,{bpm:120});
 assert.deepEqual(r.progression.map(p=>[p.name,p.bar,p.bars]),[['Fa',0,2],['Do',2,2],['Sol',4,1],['Lam',5,3]]);
 const part=analyseHarmony(channels,rate,{bpm:120,from:4,to:12});
 assert.deepEqual(names(part.chords),['Do','Do','Sol','Lam']);
 assert.equal(NOTE_NAMES.length,12);
});
test('the reading says how far it can be trusted',()=>{
 const clear=render([[C,'major'],[F,'major'],[G,'major'],[C,'major']]),r=analyseHarmony(clear.channels,clear.rate,{bpm:120});
 assert.equal(r.sure,true);assert.ok(r.clarity>=.33,'clarity '+r.clarity);
 // Noise with a faint chord under it: there is a guess, flagged as unsure.
 let seed=11;const noisy=render([[C,'major'],[F,'major'],[G,'major'],[C,'major']],{drums:false}).channels[0].map(v=>{seed=(seed*16807)%2147483647;return v*.02+(seed/1073741823-1)*.5;});
 const n=analyseHarmony([noisy],22050,{bpm:120});
 assert.equal(n.sure,false,'noise is not trusted: confidence '+n.key?.confidence+', clarity '+n.clarity);
});
test('44.1 kHz stereo is analysed the same way',()=>{
 const mono=render([[D,'minor'],[G,'minor'],[A,'major'],[D,'minor']],{rate:44100,bpm:100});
 const r=analyseHarmony([mono.channels[0],mono.channels[0]],44100,{bpm:100});
 assert.deepEqual(names(r.chords),['Rém','Solm','La','Rém']);assert.equal(r.key.name,'Ré mineur');
});
