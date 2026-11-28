// Fine drum hits (clip.hits) and the reference-based trap / drill hats built on them.
import test from 'node:test';
import assert from 'node:assert/strict';
import {AudioEngine} from '../dist/audio.js';
import {trapHatHits,clearGridUnderHits,createFactoryArrangement} from '../dist/factory-arrangements.js';
import {SESSION_TEMPLATES,createContentTrack} from '../dist/content.js';
import {createBeatDemoSession} from '../dist/beat-demo-sessions.js';

const drumProject=hits=>({version:1,bpm:120,bars:4,swing:0,masterVolume:0,mastering:{bypass:true},tracks:[{id:'d',type:'drums',name:'D',volume:0,pan:0,instrument:{},effects:{},inserts:[],clips:[{id:'c',start:0,length:4,patternSteps:64,pattern:{hat:Array(64).fill(0),clap:Array(64).fill(0)},...(hits?{hits}:{})}]}]});
const schedule=p=>{const e=new AudioEngine(()=>p,()=>new Map()),out=[];e.drum=(_c,_i,voice,time,_l,_ins,velocity)=>out.push({voice,step:+(time/(15/p.bpm)).toFixed(3),velocity});e.synth=()=>{};
 const channels=new Map(p.tracks.map(t=>[t.id,{input:t.id}]));for(let s=0;s<64;s++)e.scheduleStep({},channels,s,s*15/p.bpm);return out;};

test('fine hits play between grid steps, at their exact fraction, after a JSON round-trip',()=>{
 const p=JSON.parse(JSON.stringify(drumProject([{voice:'hat',step:11.5,velocity:.3},{voice:'hat',step:12.167,velocity:.35},{voice:'clap',step:62.5,velocity:.4}])));
 const out=schedule(p);
 assert.deepEqual(out.map(h=>h.step),[11.5,12.167,62.5]);
 assert.equal(out[2].voice,'clap');
});
test('projects without fine hits schedule exactly as before; unknown voices are ignored',()=>{
 const p=drumProject();p.tracks[0].clips[0].pattern.hat[4]=.5;assert.deepEqual(schedule(p).map(h=>h.step),[4]);
 const q=drumProject([{voice:'cowbell',step:3.5,velocity:1}]);assert.equal(schedule(q).length,0);
});
test('trap hats follow the references: mixed resolution, rising rolls, quiet next to the backbeat',()=>{
 const hits=trapHatHits(3),steps=hits.filter(h=>h.voice==='hat').map(h=>h.step%1);
 assert.ok(steps.some(f=>Math.abs(f-.5)<1e-3),'32nd notes');
 assert.ok(steps.some(f=>Math.abs(f-1/3)<1e-2||Math.abs(f-2/3)<1e-2),'triplets');
 assert.ok(hits.every(h=>h.velocity>0&&h.velocity<=.5&&h.step>=0&&h.step<64));
 assert.equal(trapHatHits(0).length,0,'intro stays sparse');
});
test('no hi-hat flams: grid hats under a fine hit are removed, in every trap / drill beat',()=>{
 const pattern={hat:Array(16).fill(.3)};clearGridUnderHits(pattern,[{voice:'hat',step:8,velocity:.3},{voice:'hat',step:12.5,velocity:.3}]);
 assert.equal(pattern.hat[8],0);assert.equal(pattern.hat[12],0);assert.equal(pattern.hat[13],0);assert.equal(pattern.hat[4],.3);
 const noct=createFactoryArrangement(SESSION_TEMPLATES.find(t=>t.id==='nocturne'),createContentTrack);
 const projects=[noct,...['drill','trap808','trap-air'].map(createBeatDemoSession)];
 for(const p of projects)for(let sec=0;sec<4;sec++){
  const all=[];for(const t of p.tracks.filter(t=>t.type==='drums'))for(const c of t.clips){const off=(c.start-sec*4)*16;if(off<0||off>=64)continue;for(let i=0;i<64;i++)if(c.pattern.hat?.[i])all.push(off+i);for(const h of c.hits||[])if(h.voice==='hat')all.push(h.step);}
  all.sort((a,b)=>a-b);for(let i=1;i<all.length;i++){const d=all[i]-all[i-1];assert.ok(d<=.02||d>=.25,p.name+' section '+sec+' flam at '+all[i]);}
 }
});
test('Nocturne 808 glides once per two bars and only after the intro',()=>{
 const p=createFactoryArrangement(SESSION_TEMPLATES.find(t=>t.id==='nocturne'),createContentTrack),bass=p.tracks[1];
 assert.equal(bass.clips[0].notes.filter(n=>n.slide).length,0);
 for(const c of bass.clips.slice(1))assert.ok(c.notes.filter(n=>n.slide).length>=2&&c.notes.every(n=>!n.slide||Math.abs(n.slide)<=12));
});
