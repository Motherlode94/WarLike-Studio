// Plug-ins that act as soon as they are inserted, track volume back to its start, compact window kept on reopen.
//  - SIBIL and EXO FOCUS start with thresholds a real voice at 0 VU reaches (measured on the demo vocals);
//  - ECHO and AURA, silent send-style effects on every track, start audible when inserted;
//  - double-click on a track fader / volume field, or "Volume initial" in the track menu, returns to the
//    volume the track started with;
//  - a plug-in window reopened keeps its fitted size.
import assert from 'node:assert/strict';import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 // 1. Through the engine, on a real recorded voice levelled like a Studio take.
 const r=await page.evaluate(async()=>{
  const {AudioEngine,emptyProject}=await import('/audio.js');const {prepareStudioContext}=await import('/studio-pack-audio.js');const {placeInsert,EFFECTS}=await import('/plugins.js');
  const {createVocalDemoSession}=await import('/vocal-demo-sessions.js');const {createRecordedVocalDemoMedia}=await import('/recorded-vocal-audio.js');const {voiceLevelGain}=await import('/recording.js');
  const RATE=48000,demo=createVocalDemoSession('vox-rnb'),media=await createRecordedVocalDemoMedia(demo),dec=new OfflineAudioContext(2,RATE,RATE),first=await dec.decodeAudioData(media[0].data.slice(0));
  const src=first.getChannelData(0).slice(RATE,RATE*7),g=10**(voiceLevelGain({numberOfChannels:1,length:src.length,sampleRate:first.sampleRate,getChannelData:()=>src}).gainDb/20),sig=src.map(x=>x*g);
  async function render(id,enabled){const ctx=new OfflineAudioContext(2,sig.length,first.sampleRate);await prepareStudioContext(ctx);const p=emptyProject();p.masterVolume=0;p.mastering={inserts:[]};const tr=p.tracks[0];tr.volume=0;tr.inserts=Array(tr.inserts.length).fill(null);placeInsert(tr,0,id);tr.effects[id].enabled=enabled;
   const e=new AudioEngine(()=>p,()=>new Map()),graph=e.buildGraph(ctx,{captureId:tr.id}),b=ctx.createBuffer(1,sig.length,ctx.sampleRate);b.getChannelData(0).set(sig);const s=ctx.createBufferSource();s.buffer=b;s.connect(graph.channels.get(tr.id).input);s.start(0);const o=await ctx.startRendering();for(const ch of graph.channels.values())e.disposeChannel(ch);return {out:o.getChannelData(0),state:tr.effects[id]};}
  const out={};for(const id of ['sibil','exofocus','echo','aura']){const on=await render(id,true),off=await render(id,false);let d=0,p=0;for(let i=RATE/2;i<on.out.length-RATE/2;i++){d+=(on.out[i]-off.out[i])**2;p+=off.out[i]**2;}out[id]={changeDb:+(10*Math.log10(d/p+1e-30)).toFixed(1),mix:on.state.mix,threshold:on.state.threshold};}
  // A factory preset applied by insertion keeps its exact values.
  const t=emptyProject().tracks[0];const {applyFactoryPreset,matchPreset}=await import('/bundle.js');applyFactoryPreset(t,'echo',0);out.presetKept=matchPreset(t,'echo')===0;
  return out;
 });
 console.log(JSON.stringify(r));
 for(const id of ['sibil','exofocus','echo','aura'])assert.ok(r[id].changeDb>-40,id+' acts as soon as it is inserted ('+r[id].changeDb+' dB)');
 assert.equal(r.sibil.threshold,-32);assert.equal(r.exofocus.threshold,-28);assert.ok(r.echo.mix>0&&r.aura.mix>0);assert.ok(r.presetKept,'presets stay exact');
 // 2. Track volume back to its start; plug-in window size kept on reopen.
 const project=await page.evaluate(async()=>{const {emptyProject}=await import('/audio.js');const {createContentTrack}=await import('/content.js');const p=emptyProject();p.name='Volumes';const pad=createContentTrack('pad');pad.id='pad';pad.volume=-3;p.tracks=[pad];return p;});
 await page.locator('#projectInput').setInputFiles({name:'v.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:0,assets:[]}))});
 await page.waitForFunction(()=>document.querySelector('#projectName').value==='Volumes');await page.locator('#modal').waitFor({state:'hidden'});
 await page.locator('[data-view="mixer"]').click();const fader=page.locator('#mixerView [data-mixer-track="pad"] .mixer-fader input[data-volume]');
 assert.equal(Number(await fader.inputValue()),-3);await fader.dblclick();await page.waitForFunction(()=>Number(document.querySelector('#mixerView [data-mixer-track="pad"] .mixer-fader input[data-volume]').value)===-22);
 assert.match(await page.locator('#toast').textContent(),/volume initial -22\.0 dB/);
 const open=async()=>{await page.locator('#mixerView [data-mixer-track="pad"] [data-plugin-open="instrument"]').first().click();await page.locator('#pluginFloat').waitFor({state:'visible'});await page.waitForTimeout(200);return page.locator('#pluginFloat').boundingBox();};
 const first=await open();await page.locator('#pluginFloat [data-float-close]').click();const again=await open();
 assert.ok(Math.abs(first.width-again.width)<2&&first.width<700,'the fitted size is the one restored ('+first.width+' → '+again.width+')');
 assert.deepEqual(errors,[]);console.log('PASS: SIBIL, EXO FOCUS, ECHO and AURA act when inserted; track volume back to its start; compact window kept on reopen');
}finally{await browser.close();}
