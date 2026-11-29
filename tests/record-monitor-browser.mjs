// Recording monitor in Chromium: while a take runs, the input meter, the spectrum and the growing waveform are
// visible, and the mic return can be switched from the transport and from the panel.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {emptyProject} from '../dist/audio.js';
const out='artifacts/record-monitor';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 const project=emptyProject();project.name='Monitor QA';project.bpm=120;
 project.recording={gainDb:0,autoLevel:false,countInBars:0};project.audioSetup={channel:'1',monitor:false,latencyMs:0,keepTakes:false};
 await page.locator('#projectInput').setInputFiles({name:'monitor.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:0,assets:[]}))});
 await page.waitForFunction(()=>/Projet importé et sauvegardé|Ouverture impossible/.test(document.querySelector('#toast').textContent));
 assert.equal(await page.locator('#toast').textContent(),'Projet importé et sauvegardé.');await page.locator('#modal').waitFor({state:'hidden'});
 await page.evaluate(async()=>{
  const qa=window.monitorQA={};
  const {AudioEngine}=await import('/audio.js?v=0.15.12'),init=AudioEngine.prototype.init;
  AudioEngine.prototype.init=async function(){qa.engine=this;return init.call(this);};
  // A 1 kHz tone at -12 dBFS stands in for the microphone.
  navigator.mediaDevices.getUserMedia=async()=>{const ctx=qa.engine.ctx,destination=ctx.createMediaStreamDestination(),o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=1000;g.gain.value=.25;o.connect(g);g.connect(destination);o.start();return destination.stream;};
 });
 // Before the take: the switch is next to the record button and nothing is shown yet.
 const toggle=page.locator('#micMonitorToggle');await toggle.waitFor();assert.equal(await toggle.getAttribute('aria-pressed'),'false');
 assert.equal(await page.locator('#recordMonitor').isVisible(),false);
 await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'true');assert.match(await page.locator('#toast').innerText(),/prochaine prise.*casque/);
 await page.locator('#record').click();
 const hud=page.locator('#recordMonitor');await hud.waitFor({state:'visible',timeout:20000});
 await page.waitForFunction(()=>window.monitorQA.engine?.playing&&/^0:0[1-9]/.test(document.querySelector('[data-rm-time]').textContent),null,{timeout:20000});
 const seen=await page.evaluate(()=>{
  const pixels=c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;return n;};
  const spectrum=document.querySelector('[data-rm-spectrum]'),ctx=spectrum.getContext('2d'),w=spectrum.width,h=spectrum.height;
  // Tallest column of the spectrum: where is it?
  let best=0,at=0;for(let x=0;x<w;x+=2){let n=0;const col=ctx.getImageData(x,0,1,h).data;for(let i=3;i<col.length;i+=4)if(col[i])n++;if(n>best){best=n;at=x/w;}}
  const live=document.querySelector('.recording-live-clip'),lane=live?.closest('[data-lane]');
  return {db:document.querySelector('[data-rm-db]').textContent,state:document.querySelector('[data-rm-state]').textContent,rms:parseFloat(document.querySelector('[data-rm-rms]').style.width),
   spectrum:pixels(spectrum),tallestAt:at,wave:pixels(document.querySelector('[data-rm-wave]')),track:document.querySelector('[data-rm-track]').textContent,
   live:live?{width:live.getBoundingClientRect().width,pixels:pixels(live.querySelector('canvas')),lane:lane?.dataset.lane}:null,
   monitor:document.querySelector('[data-rm-monitor]').getAttribute('aria-pressed')};});
 await page.screenshot({path:out+'/recording.png'});
 const db=Number(seen.db.replace('−','-').replace(',','.').replace(' dB',''));
 assert.ok(Math.abs(db+12)<1.5,'the meter reads the input level: '+seen.db);assert.equal(seen.state,'bon niveau');assert.ok(seen.rms>60,'RMS bar is drawn: '+seen.rms);
 assert.ok(seen.spectrum>300,'the spectrum is drawn');assert.ok(Math.abs(seen.tallestAt-Math.log(1000/40)/Math.log(16000/40))<.06,'its peak sits at 1 kHz: '+seen.tallestAt);
 assert.ok(seen.wave>20,'the waveform strip is drawn');assert.ok(seen.track.length>0);
 assert.ok(seen.live&&seen.live.width>3&&seen.live.pixels>5,'the take grows on its track: '+JSON.stringify(seen.live));
 assert.equal(seen.monitor,'true','the take started with the return chosen before it');
 // The return is switched and levelled during the take, from the panel.
 const gains=()=>page.evaluate(()=>{const p=window.monitorQA.engine.getProject();return {monitor:p.audioSetup.monitor,level:p.audioSetup.monitorLevelDb};});
 await page.locator('[data-rm-monitor]').click();assert.equal((await gains()).monitor,false);assert.equal(await toggle.getAttribute('aria-pressed'),'false');
 await page.locator('[data-rm-monitor]').click();assert.equal((await gains()).monitor,true);
 await page.locator('[data-rm-level]').fill('-9');assert.equal((await gains()).level,-9);assert.equal(await page.locator('[data-rm-level-db]').textContent(),'−9 dB');
 const width1=seen.live.width;await page.waitForTimeout(1200);
 assert.ok(await page.locator('.recording-live-clip').evaluate(n=>n.getBoundingClientRect().width)>width1,'and keeps growing');
 await page.locator('#stop').click();
 await hud.waitFor({state:'hidden',timeout:30000});assert.equal(await page.locator('.recording-live-clip').count(),0,'the live drawing gives way to the real clip');
 await page.waitForFunction(()=>document.querySelectorAll('[data-clip]').length>0,null,{timeout:30000});
 assert.deepEqual(errors,[]);
 console.log('record monitor browser test passed');
}finally{await browser.close();}
