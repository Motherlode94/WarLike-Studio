// Older sessions are upgraded to the current engine when opened, keeping their mix balance.
import test from 'node:test';import assert from 'node:assert/strict';
import {upgradeProject} from '../dist/project-upgrade.js';import {DSP_REVISION} from '../dist/filter-q.js';
import {INSTRUMENT_TRIM_DB} from '../dist/instrument-levels.js';import {voiceLevelGain,normalisationGain,measureBuffer} from '../dist/recording.js';
const RATE=48000;
function take(){const x=new Float32Array(RATE*6);for(let i=0;i<x.length;i++){const t=i/RATE;x[i]=t%2<1.5?.056*Math.sin(2*Math.PI*220*t):0;}x[RATE]=.25;return {numberOfChannels:1,length:x.length,sampleRate:RATE,getChannelData:()=>x};}
test('a session from before AE.04 keeps each instrument at the same level, and runs the current engine',()=>{
 const p={dspRevision:1,tracks:[{id:'a',type:'pad',volume:-22,clips:[]},{id:'b',type:'bass',volume:-12,clips:[]},{id:'c',type:'audio',volume:0,clips:[]}]};
 const r=upgradeProject(p);assert.equal(p.dspRevision,DSP_REVISION);assert.equal(r.faders,2);
 assert.equal(p.tracks[0].volume,Math.round((-22-INSTRUMENT_TRIM_DB.pad)*10)/10);assert.equal(p.tracks[1].volume,Math.round((-12-INSTRUMENT_TRIM_DB.bass)*10)/10);assert.equal(p.tracks[2].volume,0);
 assert.equal(upgradeProject(p),null,'once');
});
test('faders stay in range; a session after AE.04 keeps its faders',()=>{
 const p={dspRevision:1,tracks:[{id:'a',type:'wlvox',volume:-40,clips:[]}]};upgradeProject(p);assert.equal(p.tracks[0].volume,-48);
 const q={dspRevision:9,tracks:[{id:'a',type:'pad',volume:-22,clips:[]}]};upgradeProject(q);assert.equal(q.tracks[0].volume,-22);assert.equal(q.dspRevision,DSP_REVISION);
});
test('recorded takes are re-levelled on their sung loudness, keeping the gain the user added',()=>{
 const buffer=take(),peak=normalisationGain(measureBuffer(buffer)).gainDb,voice=voiceLevelGain(buffer).gainDb;
 const p={dspRevision:9,tracks:[{id:'v',type:'audio',volume:3,clips:[{id:'c',audioId:'t',recorded:true,gainDb:peak+2},{id:'i',audioId:'t',gainDb:1}]}]};
 const r=upgradeProject(p,new Map([['t',{buffer}]]));assert.equal(r.takes,1);
 assert.ok(Math.abs(p.tracks[0].clips[0].gainDb-(voice+2))<.11,'+2 dB the user added are kept');assert.equal(p.tracks[0].clips[1].gainDb,1,'imported clips untouched');assert.equal(p.tracks[0].volume,3);
});
test('volume automation, take playlists and frozen instruments are migrated too (Codex #338)',()=>{
 const buffer=take(),voice=voiceLevelGain(buffer).gainDb,peak=normalisationGain(measureBuffer(buffer)).gainDb;
 const pad={id:'a',type:'pad',volume:-22,clips:[],automation:{mode:'read',curves:{volume:[{bar:0,value:-22},{bar:2,value:-10}]}}};
 const vocal={id:'v',type:'audio',volume:0,clips:[{id:'c',audioId:'t',recorded:true,gainDb:peak}],playlists:[{id:'p1',clips:[{id:'c',audioId:'t',recorded:true,gainDb:peak}]},{id:'p2',clips:[{id:'d',audioId:'t',recorded:true,gainDb:peak+1}]}]};
 const frozen={id:'f',type:'audio',volume:-22,clips:[],frozenTrack:{id:'f',type:'pad',volume:-22,clips:[]}};
 const p={dspRevision:1,tracks:[pad,vocal,frozen]};upgradeProject(p,new Map([['t',{buffer}]]));
 const t=INSTRUMENT_TRIM_DB.pad,r=v=>Math.round(v*10)/10;
 assert.deepEqual(pad.automation.curves.volume.map(x=>x.value),[r(-22-t),r(-10-t)]);
 assert.ok(Math.abs(vocal.playlists[1].clips[0].gainDb-(voice+1))<.11&&Math.abs(vocal.playlists[0].clips[0].gainDb-voice)<.11,'every take playlist');
 assert.equal(frozen.volume,-22,'the frozen audio plays the old render: unchanged');assert.equal(frozen.frozenTrack.volume,r(-22-t),'unfreezing restores a compensated instrument');
});
