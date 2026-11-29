import test from 'node:test';
import assert from 'node:assert/strict';
import {VOCAL_DEMOS,createVocalDemoSession} from '../dist/vocal-demo-sessions.js';
import {NEW_GENRE_DEMOS,createGenreDemoSession} from '../dist/genre-demo-sessions.js';
import {BEAT_DEMOS,createBeatDemoSession} from '../dist/beat-demo-sessions.js';
import {completePublicDemoVocals} from '../dist/public-demo-completion.js';
import {extendPublicDemoArrangement} from '../dist/public-demo-arrangements.js';
import {masterPublicDemo} from '../dist/demo-mastering.js';
import {routeVocalFX} from '../dist/demo-vocal-fx.js';
import {routeVocalSubgroups} from '../dist/demo-vocal-buses.js';
import {routePublicDemoGroups} from '../dist/demo-group-buses.js';
import {mixPublicDemoInstruments} from '../dist/demo-instrument-mix.js';
import {balancePublicDemo,stagePublicDemoMix} from '../dist/demo-gain-staging.js';
import {setDemoPlaybackLevel} from '../dist/demo-playback-level.js';
import {arrangePublicDemoSong,producePublicDemoSong,songSummary,sectionKind,SONG_LAYOUTS} from '../dist/demo-song-composer.js';
import {EFFECTS} from '../dist/plugins.js';

const KINDS=['trap','afro','rnb',...Object.keys(NEW_GENRE_DEMOS),...Object.keys(BEAT_DEMOS),...Object.keys(VOCAL_DEMOS)];
const fixture=kind=>BEAT_DEMOS[kind]?createBeatDemoSession(kind):VOCAL_DEMOS[kind]?createVocalDemoSession(kind):NEW_GENRE_DEMOS[kind]?createGenreDemoSession(kind):createVocalDemoSession('vox-'+kind);
// The same steps, in the same order, as launchPublicDemo in app.js.
function song(kind,prepare){
 const demo=fixture(kind);demo.publicDemo=true;prepare?.(demo);
 if(kind==='trap'||kind==='trap808')extendPublicDemoArrangement(demo,kind);
 arrangePublicDemoSong(demo,kind);completePublicDemoVocals(demo);balancePublicDemo(demo);mixPublicDemoInstruments(demo);routePublicDemoGroups(demo);routeVocalSubgroups(demo);routeVocalFX(demo);
 producePublicDemoSong(demo,kind);masterPublicDemo(demo,kind);setDemoPlaybackLevel(demo,kind,'public');stagePublicDemoMix(demo,kind);return demo;
}
const content=c=>JSON.stringify([c.notes?.map(n=>[n.midi,n.step,n.len]),c.pattern,c.hits,c.audioId]);
const songs=Object.fromEntries(KINDS.map(kind=>[kind,song(kind)]));

test('all fourteen public demos are covered',()=>{
 assert.equal(KINDS.length,14);
 for(const kind of KINDS)assert.ok(kind==='trap'||kind==='trap808'||SONG_LAYOUTS[kind],kind+' has a song form');
});
for(const kind of KINDS)test(kind+' is a complete song, not a 16-bar loop',()=>{
 const p=songs[kind],s=songSummary(p);
 assert.ok(p.bars>=76,'bars '+p.bars);assert.ok(s.seconds>=130,'duration '+s.seconds);assert.equal(p.fullSong,true);
 assert.ok(p.sections.length>=7);assert.equal(sectionKind(p.sections[0].name),'intro');assert.equal(sectionKind(p.sections.at(-1).name),'outro');
 let cursor=0;for(const x of p.sections){assert.equal(x.start,cursor,'sections follow each other');cursor+=x.length;}assert.equal(cursor,p.bars);
 const kinds=p.sections.map(x=>sectionKind(x.name));
 assert.ok(kinds.filter(k=>k==='verse').length>=2&&kinds.filter(k=>k==='chorus').length>=2&&kinds.includes('bridge'),'verses, choruses and a bridge or break');
 for(const t of p.tracks)for(const c of t.clips){
  assert.ok(c.start>=0&&c.start+c.length<=p.bars+1e-7,'clip inside the song');
  for(const n of c.notes||[])assert.ok(n.step>=0&&n.step<c.length*16+1e-6&&n.len>0&&n.midi>=0&&n.midi<=127&&n.velocity>0&&n.velocity<=1,'valid note in '+c.name);
  for(const r of Object.values(c.pattern||{}))assert.ok(r.every(v=>v>=0&&v<=1),'drum velocities stay in range');
  for(const h of c.hits||[])assert.ok(h.step>=0&&h.step<64&&h.velocity>0&&h.velocity<=1);
 }
});
for(const kind of KINDS)test(kind+' is composed: fills, variations, entries and an ending',()=>{
 const p=songs[kind],drums=p.tracks.find(t=>t.type==='drums');
 assert.ok(new Set(drums.clips.map(content)).size>=6,'the drum part has at least six different four-bar groups');
 for(const t of p.tracks.filter(t=>t.type!=='audio'&&t.type!=='bus'&&t.type!=='drums'&&t.clips.length>=8))assert.ok(new Set(t.clips.map(content)).size>=2,t.name+' is not one bar group repeated');
 // A fill leads into every chorus.
 for(const [i,s] of p.sections.entries()){
  if(sectionKind(s.name)!=='chorus'||i===0)continue;
  const before=drums.clips.filter(c=>c.start<s.start-1e-6).sort((a,b)=>b.start-a.start);
  if(before.length>1&&before[0].start+before[0].length>s.start-1e-6)assert.notEqual(content(before[0]),content(before[1]),'the bars before '+s.name+' are not a plain repeat');
 }
 // Nobody sings over the intro or the ending; the band thins out at both ends.
 const first=p.sections[0],last=p.sections.at(-1),inside=(c,s)=>c.start<s.start+s.length-1e-6&&c.start+c.length>s.start+1e-6;
 for(const t of p.tracks.filter(t=>t.type==='audio'||t.type==='wlvox'))assert.equal(t.clips.some(c=>inside(c,first)||inside(c,last)),false,t.name+' is silent in the intro and outro');
 const events=c=>(c.notes?.length||0)+Object.values(c.pattern||{}).reduce((n,r)=>n+r.filter(Boolean).length,0)+(c.hits?.length||0),density=s=>p.tracks.reduce((n,t)=>n+t.clips.filter(c=>inside(c,s)).reduce((m,c)=>m+events(c),0),0)/s.length,chorus=p.sections.find(s=>sectionKind(s.name)==='chorus');
 assert.ok(density(first)<density(chorus)*.8&&density(last)<density(chorus)*.8,'intro and outro are sparser than a chorus: '+[density(first),density(chorus),density(last)].map(Math.round));
 assert.ok(density(first)>density(chorus)*.12,'the intro is not empty: '+Math.round(density(first))+' events per bar against '+Math.round(density(chorus)));
 if(last.length>=8&&kind!=='trap'&&kind!=='trap808')assert.equal(drums.clips.some(c=>c.start>=last.start+4-1e-6),false,'the drums leave before the last bars');
});
for(const kind of KINDS)test(kind+' uses Studio plugins and automation',()=>{
 const p=songs[kind],s=songSummary(p);
 assert.ok(s.plugins>=10,'distinct plugins: '+s.plugins);assert.ok(s.automation>=6,'automation curves: '+s.automation);
 const used=new Set(p.tracks.flatMap(t=>(t.inserts||[]).filter(id=>id&&t.effects[id]?.enabled).map(id=>id.split('__')[0])));
 for(const id of used)assert.ok(EFFECTS[id],id+' is a Studio plugin');
 assert.ok(['forgepunch','harditape'].some(id=>used.has(id)),'drum bus colour');
 assert.ok(['forgeheat','forgelow'].some(id=>used.has(id)),'bass colour');
 for(const t of p.tracks){
  if(!Object.keys(t.automation?.curves||{}).length)continue;assert.equal(t.automation.mode,'read');
  for(const [key,points] of Object.entries(t.automation.curves)){
   assert.ok(points.length>=2,key);
   const [id,param]=key.split(':'),control=param?EFFECTS[id.split('__')[0]].controls.find(c=>c.key===param):{min:-48,max:12};
   assert.ok(control,key+' targets a real control');if(param)assert.ok(t.inserts.includes(id)&&t.effects[id].enabled,key+' belongs to an active insert');
   let bar=-1;for(const q of points){assert.ok(q.bar>bar&&q.bar<=p.bars+1e-6,'points in order inside the song');bar=q.bar;assert.ok(q.value>=control.min-1e-9&&q.value<=control.max+1e-9,key+' = '+q.value);}
  }
 }
 // The song ends in silence on every group bus.
 for(const bus of p.tracks.filter(t=>t.type==='bus'&&t.id.startsWith('demobus')))assert.equal(bus.automation.curves.volume.at(-1).value,-48,bus.name+' fades out');
});
test('a demo written without a bass gets a bass line that follows its chords',()=>{
 const p=songs.pop,bass=p.tracks.find(t=>t.type==='bass'),piano=p.tracks.find(t=>t.type==='piano');
 assert.ok(bass&&bass.clips.length>=16,'pop has a bass part across the song');
 assert.equal(fixture('pop').tracks.some(t=>t.type==='bass'),false,'the fixture itself has none');
 const verse=p.sections.find(s=>s.name==='COUPLET A'),clip=bass.clips.find(c=>c.start===verse.start),chords=piano.clips.find(c=>c.start===verse.start);
 for(let bar=0;bar<4;bar++){const root=clip.notes.find(n=>n.step===bar*16),first=Math.min(...chords.notes.filter(n=>n.step>=bar*16&&n.step<bar*16+16).map(n=>n.step)),low=Math.min(...chords.notes.filter(n=>n.step>=first&&n.step<first+1).map(n=>n.midi));assert.equal(root.midi%12,low%12,'bar '+(bar+1)+': the bass plays the root of the chord');assert.ok(root.midi>=28&&root.midi<48);}
 assert.equal(bass.output,'demobusbass','it is routed to the bass bus');
 assert.equal(songs.rock.tracks.filter(t=>/COMPOSÉE/.test(t.name)).length,0,'demos that have a bass keep their own');
});
test('the same demo always gives the same song; the 16-bar fixtures are untouched',()=>{
 for(const kind of ['vox-afro','drill','rock']){
  const a=songs[kind],b=song(kind);
  assert.deepEqual(a.tracks.map(t=>t.clips.map(content)),b.tracks.map(t=>t.clips.map(content)));
  assert.deepEqual(a.tracks.map(t=>t.automation?.curves||null),b.tracks.map(t=>t.automation?.curves||null));
  assert.equal(fixture(kind).bars,16);
 }
 const p=song('pop'),clips=JSON.stringify(p.tracks.map(t=>t.clips.map(content)));
 arrangePublicDemoSong(p,'pop');producePublicDemoSong(p,'pop');
 assert.equal(JSON.stringify(p.tracks.map(t=>t.clips.map(content))),clips,'composing twice changes nothing');
});
test('recorded vocals are only re-used, never invented, and both written verses alternate',()=>{
 const p=song('vox-afro',demo=>{const audio=demo.tracks.filter(t=>t.type==='audio');
  audio[0].clips=[{id:'1',audioId:'a',start:4,length:4,name:'COUPLET A',gainDb:0},{id:'2',audioId:'b',start:8,length:4,name:'COUPLET B',gainDb:0},{id:'3',audioId:'c',start:12,length:4,name:'REFRAIN',gainDb:0}];
  audio[1].clips=[{id:'4',audioId:'c',start:12.025,length:3.975,gainDb:-5,name:'DOUBLURE'}];});
 const lead=p.tracks.find(t=>t.type==='audio'),at=bar=>lead.clips.find(c=>Math.abs(c.start-bar)<1e-6)?.audioId;
 assert.deepEqual(new Set(p.tracks.filter(t=>t.type==='audio').flatMap(t=>t.clips.map(c=>c.audioId))),new Set(['a','b','c']));
 const verse=p.sections.find(s=>s.name==='COUPLET A'),second=p.sections.find(s=>s.name==='COUPLET B'),chorus=p.sections.find(s=>s.name==='REFRAIN A');
 assert.deepEqual([0,4,8,12].map(o=>at(verse.start+o)),['a','b','a','b']);
 assert.deepEqual([0,4,8,12].map(o=>at(second.start+o)),['b','a','b','a']);
 assert.deepEqual([0,4].map(o=>at(chorus.start+o)),['c','c']);
 assert.ok(lead.clips.filter(c=>c.derivedRepeat).every(c=>/reprise de prise existante/.test(c.name)),'repeats are labelled as repeats');
 assert.ok(lead.clips.every(c=>c.gainDb===0&&c.fadeIn>=.02&&c.fadeOut>=.04));
});
