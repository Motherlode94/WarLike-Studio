// Loop Record in Chromium: the transport cycles over the loop, one capture runs, each pass becomes a take.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {emptyProject} from '../dist/audio.js';
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 // 240 BPM: one bar lasts one second. Loop on bars 3-4 (2 s).
 const project=emptyProject();project.name='Loop Record QA';project.bpm=240;project.loopRange={start:2,end:4};
 project.recording={gainDb:0,autoLevel:false,countInBars:0,loopRecord:true};project.audioSetup={channel:'1',monitor:false,latencyMs:0,keepTakes:false};
 await page.locator('#projectInput').setInputFiles({name:'loop.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:0,assets:[]}))});
 await page.waitForFunction(()=>/Projet importé et sauvegardé|Ouverture impossible/.test(document.querySelector('#toast').textContent));
 assert.equal(await page.locator('#toast').textContent(),'Projet importé et sauvegardé.');await page.locator('#modal').waitFor({state:'hidden'});
 assert.match(await page.locator('#record').getAttribute('class'),/loop-record/,'the record button shows Loop Record is armed');
 await page.evaluate(async()=>{
  const qa=window.loopQA={bars:[]};
  const {AudioEngine}=await import('/audio.js?v=0.15.12'),init=AudioEngine.prototype.init;
  AudioEngine.prototype.init=async function(){qa.engine=this;return init.call(this);};
  navigator.mediaDevices.getUserMedia=async()=>{const ctx=qa.engine.ctx,destination=ctx.createMediaStreamDestination(),o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=330;g.gain.value=.1;o.connect(g);g.connect(destination);o.start();return destination.stream;};
  setInterval(()=>{if(qa.engine?.playing)qa.bars.push(Math.floor(qa.engine.getPosition()/16)+1);},100);
 });
 await page.locator('#record').click();
 await page.waitForFunction(()=>/Enregistrement en boucle : chaque passage/.test(document.querySelector('#toast').textContent),null,{timeout:20000});
 // Two full passes and most of a third, then Stop.
 await page.waitForFunction(()=>window.loopQA.bars.length>=55,null,{timeout:20000});
 const looping=await page.evaluate(()=>({loop:window.loopQA.engine.loop,bars:[...new Set(window.loopQA.bars)].sort()}));
 assert.equal(looping.loop,true,'the transport keeps looping while recording');
 assert.deepEqual(looping.bars,[3,4],'playback never leaves the loop');
 await page.locator('#stop').click();
 await page.waitForFunction(()=>/passages de boucle enregistrés|prise\(s\) PCM|Prise trop courte|échou/.test(document.querySelector('#toast').textContent),null,{timeout:30000});
 const toast=await page.locator('#toast').textContent();
 assert.match(toast,/^3 passages de boucle enregistrés/,'two complete passes and the unfinished third are kept: '+toast);
 const state=await page.evaluate(()=>{const e=window.loopQA.engine,p=e.getProject(),t=p.tracks[0];return {clips:t.clips.map(c=>({name:c.name.split(' · ')[0],start:c.start,length:Math.round(c.length*1000)/1000,offset:c.sourceOffset||0})),playlists:(t.playlists||[]).map(x=>x.clips.map(c=>c.name.split(' · ')[0]+' '+Math.round(c.length*100)/100)),loop:e.loop,position:e.position,assets:[...e.getAssets().values()].map(a=>Math.round(a.buffer.duration*1000)/1000).sort((a,b)=>b-a)};});
 assert.deepEqual(state.clips,[{name:'Prise boucle 2/3',start:2,length:2,offset:0}],'the last complete pass is on the track, exactly on the loop');
 assert.equal(state.playlists.length,3,'every pass has its playlist: '+JSON.stringify(state.playlists));
 assert.deepEqual(state.assets.slice(0,2),[2,2],'complete passes are exactly one loop long');
 assert.ok(state.assets[2]>.75&&state.assets[2]<2,'the unfinished pass keeps what was captured');
 assert.equal(state.position,32,'the cursor returns to the loop start');
 // Alt+L turns the option off.
 await page.locator('#timelineScroll').click({position:{x:600,y:400}});await page.keyboard.press('Alt+l');
 assert.doesNotMatch(await page.locator('#record').getAttribute('class'),/loop-record/);
 assert.deepEqual(errors,[]);
 console.log('PASS loop record: 2 complete passes + 1 partial, last complete pass on the track, 3 playlists '+JSON.stringify(state.playlists));
}finally{await browser.close();}
