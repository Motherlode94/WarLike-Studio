import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(import.meta.dirname,'../dist'),folder='artifacts/live-session';await mkdir(folder,{recursive:true});
const server=createServer(async(req,res)=>{try{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep))throw Error('path');const bytes=await readFile(file);res.setHeader('content-type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream');res.end(bytes);}catch{res.writeHead(404).end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{}),args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const report={pcm:[],ui:[]};let page;
try{
 page=await browser.newPage({viewport:{width:1366,height:900},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  const input={id:'test-keyboard',state:'connected',onmidimessage:null};
  window.__testMidi={input,inputs:new Map([[input.id,input]]),onstatechange:null};
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>window.__testMidi});
 });
 await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await page.goto(origin);await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 report.pcm=await page.evaluate(async()=>{
  const {AudioEngine,emptyProject}=await import('/audio.js'),{createContentTrack}=await import('/content.js');
  const {prepareStudioContext}=await import('/studio-pack-audio.js'),{placeInsert}=await import('/plugins.js');
  const {masteringSettings,MASTER_MODULES}=await import('/mastering.js'),{placeRackModule}=await import('/master-rack-model.js');
  const results=[],rms=(data,rate,start,end)=>{let sum=0;for(let i=Math.round(rate*start);i<Math.round(rate*end);i++)sum+=data[i]**2;return Math.sqrt(sum/Math.round(rate*(end-start)));};
  for(const rate of [44100,48000])for(const type of ['lead','wlvirtual','hardistrings','exo','flute']){
   const ctx=new OfflineAudioContext(2,rate*2,rate),p=emptyProject(),track=createContentTrack(type);track.instrument.release=.08;p.tracks=[track];
   const e=new AudioEngine(()=>p,()=>new Map());e.ctx=ctx;e.channels.set(track.id,{input:ctx.destination});e.init=async()=>{};
   if(!await e.noteOn('test',type,69,track.id,.7))throw Error('No live voice: '+type);
   const paused=ctx.suspend(.95),render=ctx.startRendering();await paused;e.noteOff('test');await ctx.resume();const buffer=await render;
   const data=buffer.getChannelData(0),held=rms(data,rate,.7,.85),after=rms(data,rate,1.3,1.6);
   if(held<.0001||after>1e-7||e.liveNotes.size)throw Error('Held/release PCM: '+JSON.stringify({type,rate,held,after,notes:e.liveNotes.size}));
   results.push({type,rate,heldRms:held,releasedRms:after});
  }
  for(const rate of [44100,48000,96000]){
   const ctx=new OfflineAudioContext(2,rate*.4,rate),p=emptyProject(),track=createContentTrack('lead'),bus=createContentTrack('pad');
   bus.type='bus';track.output=bus.id;track.volume=bus.volume=0;p.masterVolume=0;p.tracks=[track,bus];
   placeInsert(track,0,'forgetune');placeInsert(bus,0,'voxshift');p.mastering=masteringSettings();placeRackModule(p.mastering,{index:0},'voxshift',MASTER_MODULES);
   await prepareStudioContext(ctx);const e=new AudioEngine(()=>p,()=>new Map());e.ctx=ctx;e.graph=e.buildGraph(ctx);e.channels=e.graph.channels;
   const source=ctx.createBufferSource(),impulse=ctx.createBuffer(1,rate*.4,rate);impulse.getChannelData(0)[Math.round(rate*.1)]=.25;source.buffer=impulse;source.connect(e.directMonitorTarget(track.id));source.start();
   const buffer=await ctx.startRendering(),data=buffer.getChannelData(0);let peak=0,at=-1;for(let i=0;i<data.length;i++)if(Math.abs(data[i])>peak){peak=Math.abs(data[i]);at=i;}
   if(at!==Math.round(rate*.1)||peak<.1)throw Error('Direct return crossed a delay: '+JSON.stringify({rate,at,peak}));
   e.clearDirectMonitoring();results.push({type:'direct-monitor-track-bus-master',rate,impulseFrame:at,addedFrames:at-Math.round(rate*.1),peak});
  }
  return results;
 });
 // Import an editable session and exercise actual Piano Roll / Web MIDI wiring.
 const fixture=await page.evaluate(async()=>{const {emptyProject}=await import('/audio.js'),{createContentTrack,createContentClip}=await import('/content.js');const project=emptyProject(),track=createContentTrack('pad');track.clips=[createContentClip('pad','Played notes')];project.tracks=[track,...project.tracks];return {format:'chayah-studio',project,masterVolume:0,assets:[]};});
 await page.locator('#projectInput').setInputFiles({name:'live.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await page.waitForFunction(()=>document.querySelector('#toast').textContent==='Projet importé et sauvegardé.');
 await page.locator('.reference-window-menu>summary').click();await page.locator('#studioLayoutProfile').selectOption('fl');await page.locator('.reference-window-menu>summary').click();
 await page.evaluate(async()=>{const {AudioEngine}=await import('/audio.js?v=0.15.12');const on=AudioEngine.prototype.noteOn,off=AudioEngine.prototype.noteOff;window.__liveEvents=[];AudioEngine.prototype.noteOn=function(...args){window.__liveEngine=this;window.__liveEvents.push(['on',args[0]]);return on.apply(this,args);};AudioEngine.prototype.noteOff=function(...args){window.__liveEvents.push(['off',args[0]]);return off.apply(this,args);};});
 await page.keyboard.press('F7');await page.locator('.fl-piano').waitFor({state:'visible'});
 await page.locator('.pr-more-tools>summary').click();await page.locator('#prMidi').click();
 const midi=data=>page.evaluate(data=>window.__testMidi.input.onmidimessage({data}),data);
 await midi([0x90,60,100]);await page.waitForFunction(()=>window.__liveEngine?.liveNotes?.size===1);
 await midi([0xb0,64,127]);await midi([0x80,60,0]);assert.equal(await page.evaluate(()=>window.__liveEngine.liveNotes.size),1,'sustain holds actual voice');
 await midi([0xb0,64,0]);await page.waitForFunction(()=>window.__liveEngine.liveNotes.size===0);
 await midi([0x90,62,90]);await page.waitForFunction(()=>window.__liveEngine.liveNotes.size===1);
 await page.evaluate(()=>{window.__testMidi.input.state='disconnected';window.__testMidi.onstatechange({port:window.__testMidi.input});});
 assert.equal(await page.evaluate(()=>window.__liveEngine.liveNotes.size),0,'disconnect releases actual voice');
 await page.locator('[data-pr-key="60"]').focus();await page.keyboard.down('Space');await page.waitForFunction(()=>window.__liveEngine.liveNotes.size===1);assert.equal(await page.evaluate(()=>window.__liveEngine.playing),false);await page.keyboard.up('Space');await page.waitForFunction(()=>window.__liveEngine.liveNotes.size===0);
 report.ui.push('Web MIDI onset / sustain / release / disconnect on the real Piano Roll');
 await page.screenshot({path:folder+'/piano.png'});await page.keyboard.press('F5');
 // The narrowed strip must preserve every launcher and readable light/dark text.
 const layout=async value=>{await page.locator('.reference-window-menu>summary').click();await page.locator('#studioLayoutProfile').selectOption(value);await page.locator('.reference-window-menu>summary').click();};
 for(const profile of ['pt','fl']){
  await layout(profile);await page.locator('[data-view=mixer]').click();
  for(const theme of ['forest','graphite','slate','light']){
   await page.locator('.top-actions [data-studio-theme]').selectOption(theme);
   // Colours fade between themes (CSS transitions): measure the settled colours, not a frame of the fade.
   await page.waitForFunction(()=>document.getAnimations().filter(a=>a instanceof CSSTransition&&a.playState==='running').length===0,null,{timeout:10000});
   const metrics=await page.locator('#mixerView').evaluate(mixer=>{
    const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number),luma=c=>c.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
    const checks=[];for(const selector of ['.channel-top span','.channel-input-slot>span','.pan-control label span','.master-strip-caption','.channel-routing>.pt-io-summary'])for(const el of mixer.querySelectorAll(selector)){if(!el.getBoundingClientRect().width)continue;let bg=el;while(bg&&getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;const a=luma(rgb(getComputedStyle(el).color)),b=luma(rgb(getComputedStyle(bg).backgroundColor));checks.push({selector,contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)});}
    const buttons=[...mixer.querySelectorAll('.vox-rack-row button')].map(b=>({label:b.textContent,width:b.clientWidth,scroll:b.scrollWidth}));return {checks,buttons};
   });
   assert.ok(metrics.checks.length>=3,profile+' visible strip labels');assert.equal(metrics.buttons.length,profile==='pt'?6:3);assert.ok(metrics.checks.every(c=>c.contrast>=4.5),profile+'/'+theme+' '+JSON.stringify(metrics.checks));assert.ok(metrics.buttons.every(b=>b.scroll<=b.width+1),profile+'/'+theme+' '+JSON.stringify(metrics.buttons));
   report.ui.push({profile,theme,...metrics});
   if(theme==='light')await page.screenshot({path:folder+'/'+profile+'-ivory.png'});
  }
 }
 assert.deepEqual(errors,[]);await writeFile(folder+'/report.json',JSON.stringify(report,null,2));console.log('PASS live session:',report.pcm.length,'PCM cases,',report.ui.length,'UI cases');
}catch(error){await writeFile(folder+'/report.json',JSON.stringify({...report,error:String(error.stack)},null,2));if(page)await page.screenshot({path:folder+'/failure.png'}).catch(()=>{});throw error;}
finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
