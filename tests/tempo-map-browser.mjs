// Tempo and meter changes in Chromium: live scheduling, offline render, counter, ruler and the editing window.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {emptyProject} from '../dist/audio.js';
import {secondsAtStep} from '../dist/tempo-map.js';
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage({viewport:{width:1500,height:950}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 // 240 BPM (1 s per bar), 120 BPM on session bar 3 (2 s), back to 240 on bar 4, in 3/4 from there. A kick every half bar.
 const project=emptyProject();project.name='Tempo QA';project.bpm=240;project.bars=8;project.loopRange=null;
 project.tempoMap=[{bar:2,bpm:120},{bar:3,bpm:240}];project.meterMap=[{bar:3,numerator:3,denominator:4}];
 const kick=Array(16).fill(0);kick[0]=1;kick[8]=1;
 project.tracks=[{id:'drums',name:'Kick',type:'drums',color:'#d9a06f',volume:0,pan:0,mute:false,solo:false,clips:[{id:'k',name:'Kick',start:0,length:8,pattern:{kick}}]}];
 await page.locator('#projectInput').setInputFiles({name:'tempo.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:0,assets:[]}))});
 await page.waitForFunction(()=>/Projet importé et sauvegardé|Ouverture impossible/.test(document.querySelector('#toast').textContent));
 assert.equal(await page.locator('#toast').textContent(),'Projet importé et sauvegardé.');await page.locator('#modal').waitFor({state:'hidden'});
 const expected=steps=>steps.map(step=>secondsAtStep(project,step));

 // Ruler and flags.
 const view=await page.evaluate(()=>({flags:[...document.querySelectorAll('.tempo-flag')].map(n=>n.textContent.trim()),ticks:[...document.querySelectorAll('.pt-ruler-tick span')].map(n=>n.textContent),times:[...document.querySelectorAll('.pt-ruler-tick small')].map(n=>n.textContent),meter:document.body.hasAttribute('data-meter-map')}));
 assert.deepEqual(view.flags,['♩ 120','3/4','♩ 240']);
 assert.deepEqual(view.ticks,['1','2','3','4','5','6','7','8','9','10'],'three 4/4 bars then 3/4 bars: 10 bar lines in the same 8 session bars');
 assert.deepEqual(view.times.slice(0,5),['0:00','0:01','0:02','0:04','0:04'],'bar 3 lasts two seconds, the 3/4 bars 0.75 s');
 assert.equal(view.meter,true);

 // Live playback: every kick is scheduled at the time the tempo map gives.
 await page.evaluate(async()=>{
  const qa=window.tempoQA={hits:[],tempo:[]};
  const {AudioEngine}=await import('/audio.js?v=0.15.12'),init=AudioEngine.prototype.init,drum=AudioEngine.prototype.drum;
  AudioEngine.prototype.init=async function(){qa.engine=this;return init.call(this);};
  AudioEngine.prototype.drum=function(ctx,input,voice,time,live,...rest){if(live&&this===qa.engine)qa.hits.push(time-this.playStartAt);return drum.call(this,ctx,input,voice,time,live,...rest);};
 });
 await page.locator('#play').click();
 await page.waitForFunction(()=>window.tempoQA.engine?.playing&&window.tempoQA.hits.length>=9,null,{timeout:20000});
 const live=await page.evaluate(()=>{const e=window.tempoQA.engine;return {loop:e.loop,hits:window.tempoQA.hits.slice(0,9),position:e.getPosition(),elapsed:e.ctx.currentTime-e.playStartAt,counter:document.getElementById('positionDisplay').textContent,tempo:document.getElementById('tempoNow').textContent,meter:document.querySelector('.signature strong').textContent};});
 const steps=[0,8,16,24,32,40,48,56,64];
 {
  live.hits.forEach((time,i)=>assert.ok(Math.abs(time-expected(steps)[i])<.003,'kick '+i+' at '+time.toFixed(4)+' s, expected '+expected(steps)[i]));
  assert.ok(Math.abs(secondsAtStep(project,live.position)-live.elapsed)<.06,'the playhead reads the same map: '+live.position+' at '+live.elapsed);
 }
 assert.deepEqual(expected(steps),[0,.5,1,1.5,2,3,4,4.5,5]);
 assert.equal(live.tempo,'♩ 240');assert.equal(live.meter,'3 / 4','the transport shows the meter under the playhead');
 await page.locator('#stop').click();

 // Offline render: the kicks land on the same times in the exported audio.
 const onsets=await page.evaluate(async()=>{
  const buffer=await window.tempoQA.engine.renderRange({sampleRate:44100,startBar:0,endBar:5,tail:false,clean:true}),data=buffer.getChannelData(0),rate=buffer.sampleRate,out=[];
  let peak=0;for(const v of data)peak=Math.max(peak,Math.abs(v));
  // The first sample of each hit above a quarter of the peak, with a 250 ms hold.
  for(let i=0,hold=0;i<data.length;i++){if(i>=hold&&Math.abs(data[i])>peak*.25){out.push(i/rate);hold=i+rate*.25;}}
  return {onsets:out,duration:buffer.duration,peak};
 });
 assert.ok(onsets.peak>.01,'the render is not silent');
 const offline=expected([0,8,16,24,32,40,48,56,64,72]);
 assert.ok(Math.abs(onsets.duration-6.01)<.05,'5 session bars last 2 + 2 + 2 s: '+onsets.duration);
 assert.equal(onsets.onsets.length,offline.length,'ten kicks in the render: '+onsets.onsets.map(x=>x.toFixed(3)));
 onsets.onsets.forEach((time,i)=>assert.ok(Math.abs(time-.01-offline[i])<.02,'rendered kick '+i+' at '+time.toFixed(3)+' s, expected '+(offline[i]+.01).toFixed(3)));

 // Editing window: add and remove a change, with undo.
 await page.locator('#setupMenuBtn').click();await page.getByRole('menuitem',{name:'Studio'}).click();await page.getByRole('menuitem',{name:/Tempo et mesure/}).click();
 await page.locator('#tempoBar').fill('8');await page.locator('#tempoBpm').fill('90');await page.locator('#tempoAdd').click();
 await page.waitForFunction(()=>/Tempo 90 BPM à la mesure 8/.test(document.querySelector('#toast').textContent));
 assert.equal(await page.locator('.tempo-map-list tbody tr').count(),5,'start line, three existing changes and the new one');
 assert.equal(await page.evaluate(()=>window.tempoQA.engine.getProject().tempoMap.at(-1).bar),3+4*.75,'musical bar 8 is session bar 6: bars 4 to 7 are 3/4 bars');
 await page.locator('[data-tempo-remove="tempo:2"]').click();await page.waitForTimeout(300);
 assert.equal(await page.evaluate(()=>window.tempoQA.engine.getProject().tempoMap.length),2);
 await page.locator('#closeModal').click();
 await page.locator('#timelineScroll').click({position:{x:700,y:500}});await page.keyboard.press('Control+z');await page.waitForTimeout(300);
 assert.equal(await page.evaluate(()=>window.tempoQA.engine.getProject().tempoMap.length),3,'undo restores the removed change');
 // The start tempo goes through the BPM field and keeps the changes.
 await page.locator('#bpm').fill('200');await page.locator('#bpm').dispatchEvent('change');await page.waitForTimeout(300);
 assert.deepEqual(await page.evaluate(()=>{const p=window.tempoQA.engine.getProject();return [p.bpm,p.tempoMap.length];}),[200,3]);
 assert.deepEqual(errors,[]);
 console.log('PASS tempo map: live kicks '+live.hits.map(x=>x.toFixed(3)).join(' ')+' · render '+onsets.onsets.map(x=>x.toFixed(3)).join(' ')+' · counter '+live.counter+' '+live.meter);
}finally{await browser.close();}
