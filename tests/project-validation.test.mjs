import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {emptyProject} from '../dist/audio.js';
import {validateProject} from '../dist/project-validation.js';

const valid=()=>emptyProject();

test('a fresh project passes validation unchanged in its essentials',()=>{
 const project=valid(),before=JSON.parse(JSON.stringify(project));
 validateProject(project);
 assert.equal(project.name,before.name);assert.equal(project.bpm,before.bpm);assert.equal(project.bars,before.bars);
 assert.deepEqual(project.tracks.map(track=>[track.id,track.type,track.color]),before.tracks.map(track=>[track.id,track.type,track.color]));
});

test('files that are not a Studio project are refused',()=>{
 for(const broken of [null,{},{...valid(),version:2},{...valid(),tracks:[]},{...valid(),tracks:Array.from({length:65},()=>valid().tracks[0])}])
  assert.throws(()=>validateProject(broken),/Projet Warlike Studio non reconnu/);
 for(const change of [{bpm:20},{bpm:400},{bpm:'120'},{bars:0},{bars:1.5},{name:42}])
  assert.throws(()=>validateProject({...valid(),...change}),/Paramètres du projet invalides/,JSON.stringify(change));
});

test('values written into the page as markup are made safe before any rendering',()=>{
 // Track ids and colours are interpolated into HTML attributes without escaping.
 for(const id of ['a"><img src=x onerror=alert(1)>','a b','','x-1']){
  const project=valid();project.tracks[0].id=id;
  assert.throws(()=>validateProject(project),/invalide/,'id '+JSON.stringify(id));
 }
 for(const color of ['red;background:url(//evil)','"><script>','#12345','#gggggg',undefined,7]){
  const project=valid();project.tracks[0].color=color;validateProject(project);
  assert.equal(project.tracks[0].color,'#94b7aa','colour '+JSON.stringify(color));
 }
 const project=valid();project.tracks[0].color='#A1b2C3';project.tracks[0].name='n'.repeat(500);validateProject(project);
 assert.equal(project.tracks[0].color,'#A1b2C3');assert.equal(project.tracks[0].name.length,60);
});

test('out-of-range mix values are clamped, duplicate tracks and unknown types are refused',()=>{
 const project=valid();Object.assign(project.tracks[0],{volume:99,pan:-7});project.swing=500;validateProject(project);
 assert.equal(project.tracks[0].volume,12);assert.equal(project.tracks[0].pan,-1);assert.equal(project.swing,75);
 const twice=valid();twice.tracks.push(JSON.parse(JSON.stringify(twice.tracks[0])));assert.throws(()=>validateProject(twice),/Piste invalide/);
 const unknown=valid();unknown.tracks[0].type='shell';assert.throws(()=>validateProject(unknown),/Piste invalide/);
 const flooded=valid();flooded.tracks[0].clips=Array.from({length:513},()=>({}));assert.throws(()=>validateProject(flooded),/Piste invalide/);
});

test('app.js delegates to the module instead of carrying its own copy',async()=>{
 const app=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');
 assert.match(app,/import \{validateProject as validateProjectData\} from '\.\/project-validation\.js';/);
 assert.match(app,/^function validateProject\(p\)\{return validateProjectData\(p,assets\);\}$/m);
 assert.doesNotMatch(app,/Projet Warlike Studio non reconnu/);
});
