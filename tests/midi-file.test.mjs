import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeMidi,decodeMidi,midiTrackClip,trackEvents,GM_DRUMS,drumVoiceFor,PPQ} from '../dist/midi-file.js';

const project=()=>({name:'Démo',bpm:138,bars:8,markers:[{bar:4,name:'Refrain'}],patterns:[{id:'p1',bars:1,channels:{lead:{notes:[{midi:72,step:0,len:2,velocity:.8}]}}}],tracks:[
 {id:'drums',name:'Batterie',type:'drums',clips:[{id:'d1',start:0,length:2,pattern:{kick:[1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0],hat:[0,0,.5,0,0,0,.5,0,0,0,.5,0,0,0,.5,0]},hits:[{voice:'hat',step:15.5,velocity:.4}]}]},
 {id:'bass',name:'808',type:'bass',clips:[{id:'b1',start:1,length:1,notes:[{midi:33,step:0,len:4,velocity:1},{midi:36,step:8,len:12,velocity:.6},{midi:40,step:4,len:1,velocity:0},{midi:41,step:6,len:1,muted:true}]}]},
 {id:'lead',name:'Lead',type:'keys',clips:[{id:'l1',start:2,length:2,patternId:'p1'},{id:'l2',start:6,length:1,notes:[{midi:60,step:0,len:1}],muted:true}]},
 {id:'vox',name:'Voix',type:'audio',clips:[{id:'a1',start:0,length:4,audioId:'x'}]},
 {id:'bus',name:'Bus',type:'bus',clips:[]}
]});

test('track events unroll loops the way the engine plays them and skip muted material',()=>{
 const p=project();
 const drums=trackEvents(p,p.tracks[0]);
 assert.equal(drums.filter(e=>e.midi===GM_DRUMS.kick).length,4,'a 16-step pattern loops over a 2-bar clip');
 assert.deepEqual(drums.filter(e=>e.midi===GM_DRUMS.kick).map(e=>e.step),[0,8,16,24]);
 assert.deepEqual(drums.filter(e=>e.step%1).map(e=>e.step),[15.5,31.5],'fine hits keep their position between steps');
 const bass=trackEvents(p,p.tracks[1]);
 assert.deepEqual(bass.map(e=>[e.midi,e.step,e.len]),[[33,16,4],[36,24,8]],'zero-velocity and muted notes are left out; a note is cut at the clip end');
 const lead=trackEvents(p,p.tracks[2]);
 assert.deepEqual(lead.map(e=>e.step),[32,48],'a shared pattern is resolved for its track and looped; the muted clip is silent');
});
test('export writes a format 1 file with tempo, names, markers and drums on channel 10',()=>{
 const {bytes,tracks}=encodeMidi(project());
 assert.equal(tracks,3,'audio tracks and buses are not exported');
 assert.equal(String.fromCharCode(...bytes.slice(0,4)),'MThd');
 assert.deepEqual([...bytes.slice(8,14)],[0,1,0,4,PPQ>>8,PPQ&255],'format 1, conductor + 3 tracks, 480 PPQ');
 const midi=decodeMidi(bytes);
 assert.equal(midi.bpm,138);assert.deepEqual([midi.numerator,midi.denominator],[4,4]);
 assert.deepEqual(midi.markers,[{bar:4,name:'Refrain'}]);
 assert.deepEqual(midi.tracks.map(t=>[t.name,t.channel,t.drums]),[['Batterie',9,true],['808',0,false],['Lead',1,false]]);
});
test('a round trip keeps pitch, position, length and velocity',()=>{
 const p=project(),midi=decodeMidi(encodeMidi(p).bytes);
 assert.deepEqual(midi.tracks[1].notes,[{midi:33,step:16,len:4,velocity:1},{midi:36,step:24,len:8,velocity:.6}]);
 assert.deepEqual(midi.tracks[0].notes.map(n=>[n.midi,n.step]),trackEvents(p,p.tracks[0]).map(n=>[n.midi,n.step]));
});
test('imported notes become a clip that starts on its first bar',()=>{
 const midi=decodeMidi(encodeMidi(project()).bytes);
 const bass=midiTrackClip(midi.tracks[1],{id:'new'});
 assert.deepEqual([bass.id,bass.name,bass.start,bass.length,bass.patternSteps],['new','808',1,1,16]);
 assert.deepEqual(bass.notes,[{midi:33,step:0,len:4,velocity:1},{midi:36,step:8,len:8,velocity:.6}]);
 assert.equal(midiTrackClip(midi.tracks[1],{id:'x',startBar:8}).start,9,'the drop bar offsets the clip');
 assert.equal(midiTrackClip({notes:[]},{id:'x'}),null);
});
test('imported drums land on the step grid, off-grid hits stay fine hits',()=>{
 const midi=decodeMidi(encodeMidi(project()).bytes),clip=midiTrackClip(midi.tracks[0],{id:'d'});
 assert.deepEqual([clip.start,clip.length,clip.patternSteps],[0,2,32]);
 assert.deepEqual(clip.pattern.kick.map((v,i)=>v?i:-1).filter(i=>i>=0),[0,8,16,24]);
 assert.equal(clip.pattern.hat[2],.5);
 assert.deepEqual(clip.hits,[{voice:'hat',step:15.5,velocity:.4},{voice:'hat',step:31.5,velocity:.4}]);
 assert.equal(Object.keys(clip.pattern).length,8,'every Studio drum voice has a row');
 assert.equal(drumVoiceFor(38),'clap');assert.equal(drumVoiceFor(49),'open');assert.equal(drumVoiceFor(99),'perc');
});
test('format 0 with running status and note-on velocity 0 is read',()=>{
 // 96 PPQ, one track: tempo 120, C4 on ch1 for a quarter, D4 via running status, a kick on ch10.
 const body=[0,0xff,0x51,3,0x07,0xa1,0x20, 0,0x90,60,100, 96,60,0, 0,62,80, 48,62,0, 0,0x99,36,127, 24,0x89,36,0, 0,0xff,0x2f,0];
 const file=new Uint8Array([0x4d,0x54,0x68,0x64,0,0,0,6,0,0,0,1,0,96,0x4d,0x54,0x72,0x6b,0,0,0,body.length,...body]);
 const midi=decodeMidi(file);
 assert.equal(midi.bpm,120);assert.equal(midi.format,0);
 assert.deepEqual(midi.tracks.map(t=>[t.channel,t.drums,t.notes.length]),[[0,false,2],[9,true,1]],'format 0 is split by channel');
 assert.deepEqual(midi.tracks[0].notes,[{midi:60,step:0,len:4,velocity:1},{midi:62,step:4,len:2,velocity:.8}]);
});
test('files that are not usable MIDI are refused with a clear message',()=>{
 assert.throws(()=>decodeMidi(new Uint8Array([1,2,3])),/pas un fichier MIDI/);
 assert.throws(()=>decodeMidi(new TextEncoder().encode('RIFF....WAVEfmt data')),/pas un fichier MIDI/);
 assert.throws(()=>decodeMidi(new Uint8Array([0x4d,0x54,0x68,0x64,0,0,0,6,0,2,0,1,0,96])),/Format MIDI 2/);
 assert.throws(()=>decodeMidi(new Uint8Array([0x4d,0x54,0x68,0x64,0,0,0,6,0,1,0,1,0xe7,0x28])),/SMPTE/);
 assert.throws(()=>decodeMidi(new Uint8Array([0x4d,0x54,0x68,0x64,0,0,0,6,0,1,0,1,0,96,0x4d,0x54,0x72,0x6b,0,0,0,50,0,0x90])),/tronqué/);
});
test('tempo and meter changes travel in the conductor track',()=>{
 const p={...project(),tempoMap:[{bar:4,bpm:90},{bar:6,bpm:150}],meterMap:[{bar:0,numerator:3,denominator:4},{bar:6,numerator:6,denominator:8}]};
 const midi=decodeMidi(encodeMidi(p).bytes);
 assert.equal(midi.bpm,138);assert.deepEqual([midi.numerator,midi.denominator],[3,4],'the starting meter replaces 4/4');
 assert.deepEqual(midi.tempos,[{bar:4,bpm:90},{bar:6,bpm:150}]);
 assert.deepEqual(midi.meters,[{bar:6,numerator:6,denominator:8}]);
 assert.deepEqual(decodeMidi(encodeMidi(project()).bytes).tempos,[],'a constant-tempo session writes one tempo');
});
