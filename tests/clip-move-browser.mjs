// Moving audio clips in Chromium: a clip changes track without changing time, Slip catches clip edges, Nudge has fine steps.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {emptyProject} from '../dist/audio.js';
import {encodeWav} from '../dist/wav.js';
const out='artifacts/clip-move';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1500,height:950}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 const rate=22050,samples=new Float32Array(rate*2);for(let i=0;i<samples.length;i++)samples[i]=Math.sin(i/rate*2*Math.PI*220)*.3;
 const wav=Buffer.from(encodeWav({numberOfChannels:1,length:samples.length,sampleRate:rate,getChannelData:()=>samples}));
 const project=emptyProject();project.name='Move QA';project.bpm=120;project.bars=16;
 const audio=project.tracks.find(t=>t.type==='audio')||project.tracks[0];
 const a={...structuredClone(audio),id:'voxa',name:'VOX A',type:'audio',clips:[{id:'take',name:'Prise',start:4.37,length:1,audioId:'tone'}]};
 const b={...structuredClone(audio),id:'voxb',name:'VOX B',type:'audio',clips:[{id:'other',name:'Autre',start:8,length:1,audioId:'tone'}]};
 project.tracks=[a,b];
 await page.locator('#projectInput').setInputFiles({name:'move.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:0,assets:[{id:'tone',name:'tone.wav',data:wav.toString('base64')}]}))});
 await page.waitForFunction(()=>/Projet importé et sauvegardé|Ouverture impossible/.test(document.querySelector('#toast').textContent));
 assert.equal(await page.locator('#toast').textContent(),'Projet importé et sauvegardé.');await page.locator('#modal').waitFor({state:'hidden'});
 const state=()=>page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('[data-clip]')].map(n=>[n.dataset.clip,{lane:n.closest('[data-lane]').dataset.lane,bar:parseFloat(n.style.left)/100*Number(getComputedStyle(document.documentElement).getPropertyValue('--bars'))}])));
 const centre=async id=>{const r=await page.locator('[data-clip="'+id+'"]').boundingBox();return {x:r.x+r.width/2,y:r.y+r.height/2,r};};
 const lane=async id=>{const r=await page.locator('[data-lane="'+id+'"]').boundingBox();return r.y+r.height/2;};
 for(const mode of ['slip','grid']){
  await page.locator('[data-edit-mode="'+mode+'"]').first().click();
  const before=(await state()).take,from=before.lane,to=from==='voxa'?'voxb':'voxa',p=await centre('take'),y=await lane(to);
  // A realistic hand: the pointer drifts 17 px sideways while going to the other track.
  await page.mouse.move(p.x,p.y);await page.mouse.down();
  await page.mouse.move(p.x+6,p.y+(y-p.y)/3,{steps:3});await page.mouse.move(p.x+13,p.y+(y-p.y)*2/3,{steps:3});await page.mouse.move(p.x+17,y,{steps:3});
  const readout=await page.locator('[data-clip="take"]').getAttribute('data-move-readout');
  assert.match(readout,/temps verrouillé/,mode+': the clip says its time is held');assert.match(readout,new RegExp('→ VOX '+(to==='voxb'?'B':'A')));
  if(mode==='slip')await page.screenshot({path:out+'/track-change.png'});
  await page.mouse.up();
  const after=(await state()).take;
  assert.equal(after.lane,to,mode+': the clip lands on the track aimed at');
  assert.ok(Math.abs(after.bar-before.bar)<1e-6,mode+': the clip keeps its time position ('+before.bar+' → '+after.bar+')');
 }
 // A deliberate diagonal move still moves in time.
 await page.locator('[data-edit-mode="slip"]').first().click();
 {const before=(await state()).take,p=await centre('take'),y=await lane(before.lane==='voxa'?'voxb':'voxa');
  await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(p.x+120,y,{steps:6});await page.mouse.up();
  const after=(await state()).take;assert.notEqual(after.lane,before.lane);assert.ok(after.bar-before.bar>.5,'a real horizontal move is honoured');}
 // Shift holds time even over a long sideways travel.
 {const before=(await state()).take,p=await centre('take'),y=await lane(before.lane==='voxa'?'voxb':'voxa');
  await page.mouse.move(p.x,p.y);await page.mouse.down();await page.keyboard.down('Shift');await page.mouse.move(p.x+150,y,{steps:6});await page.mouse.up();await page.keyboard.up('Shift');
  const after=(await state()).take;assert.notEqual(after.lane,before.lane);assert.ok(Math.abs(after.bar-before.bar)<1e-6,'Shift keeps the time position');}
 // Slip magnet: dropped a few pixels from the end of the neighbouring clip, the take butts against it exactly.
 {let s=await state();if(s.take.lane!==s.other.lane){const p=await centre('take'),y=await lane(s.other.lane);await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(p.x+3,y,{steps:4});await page.mouse.up();s=await state();}
  assert.equal(s.take.lane,s.other.lane);
  const p=await centre('take'),o=await centre('other'),target=o.r.x+o.r.width+5;
  await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(p.x+(target-p.r.x),p.y,{steps:8});
  assert.match(await page.locator('[data-clip="take"]').getAttribute('data-move-readout'),/aimanté/);
  await page.mouse.up();s=await state();
  assert.ok(Math.abs(s.take.bar-9)<1e-6,'the take starts exactly where the other clip ends ('+s.take.bar+')');}
 // Nudge: 10 ms in Slip, 1 ms with Alt, 100 ms with Shift (120 BPM: one bar = 2 s).
 {await page.locator('[data-clip="take"]').click({position:{x:20,y:30}});
  const step=async(key,expected)=>{const before=(await state()).take.bar;await page.keyboard.press(key);const moved=((await state()).take.bar-before)*2;assert.ok(Math.abs(moved-expected)<2e-4,key+' moves '+moved+' s, expected '+expected);};
  await step('ArrowRight',.01);await step('Alt+ArrowRight',.001);await step('Shift+ArrowLeft',-.1);}
 // Scrolled under the track header, a clip and its fade handles never show through it.
 {for(let i=0;i<6;i++)await page.keyboard.press('Control+]');
  const covered=await page.evaluate(()=>{const sc=document.getElementById('timelineScroll'),clip=document.querySelector('[data-clip="other"]'),head=clip.closest('.track-row').querySelector('.track-head');
   sc.scrollLeft+=clip.getBoundingClientRect().left-head.getBoundingClientRect().left-40;
   const h=head.getBoundingClientRect(),points=[...clip.querySelectorAll('.clip-fade-handle'),clip].map(n=>n.getBoundingClientRect()).filter(r=>r.left>=h.left&&r.left+4<h.right).map(r=>({x:r.left+4,y:r.top+4})).filter(p=>p.y>h.top&&p.y<h.bottom);
   return {scrolled:sc.scrollLeft>0,points:points.length,through:points.filter(p=>!head.contains(document.elementFromPoint(p.x,p.y))).length};});
  assert.ok(covered.scrolled&&covered.points>0,'a clip sits under the track header');assert.equal(covered.through,0,'nothing of the clip shows through the header');
  await page.screenshot({path:out+'/under-header.png'});}
 assert.deepEqual(errors,[]);
 console.log('clip move browser test passed');
}finally{await browser.close();}
