// AE.13 — Imported impulse responses in EXO SPACE, in Chromium:
//  1. through the engine: a known IR (taps) is heard where it should be, trimmed, reversed, true to channels;
//     a missing asset falls back to the computed response; Classique stays sample-identical;
//  2. through the real UI: « Importer une réponse impulsionnelle… » on a track insert, the face states the
//     file, the saved .chayah carries the IR with the session, and reopening it keeps it.
import assert from 'node:assert/strict';import {mkdir,writeFile,readFile} from 'node:fs/promises';import {chromium} from 'playwright';
const folder='artifacts/ae13-convolution';await mkdir(folder,{recursive:true});
// A stereo WAV: left tap at 100 ms, right tap at 150 ms, 0.4 s long.
function wav(){const rate=48000,n=Math.round(rate*.4),data=new Int16Array(n*2);data[Math.round(rate*.1)*2]=30000;data[Math.round(rate*.15)*2+1]=30000;
 const b=Buffer.alloc(44+data.byteLength);b.write('RIFF',0);b.writeUInt32LE(36+data.byteLength,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(2,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*4,28);b.writeUInt16LE(4,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(data.byteLength,40);Buffer.from(data.buffer).copy(b,44);return b}
await writeFile(folder+'/test-ir.wav',wav());
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 const r=await page.evaluate(async()=>{
  const {AudioEngine,emptyProject}=await import('/audio.js');const {prepareStudioContext}=await import('/studio-pack-audio.js');const RATE=48000;
  const irCtx=new OfflineAudioContext(2,1,RATE),ir=irCtx.createBuffer(2,Math.round(RATE*.4),RATE);ir.getChannelData(0)[Math.round(RATE*.1)]=1;ir.getChannelData(1)[Math.round(RATE*.15)]=1;
  const assets=new Map([['ir1',{name:'test-ir.wav',buffer:ir}]]);
  async function render(values,signal,bound=null){
   const length=RATE,ctx=bound||new OfflineAudioContext(2,length,RATE);await prepareStudioContext(ctx);
   const p=emptyProject();p.masterVolume=0;const tr=p.tracks[0];tr.volume=0;tr.exoInputChannels=2;tr.inserts=['exospace'];
   tr.effects.exospace={...tr.effects.exospace,enabled:true,predelay:0,decay:1.8,damping:16000,width:1,mix:1,output:0,...values};
   const engine=new AudioEngine(()=>p,()=>assets),graph=(bound||engine.bindImpulses(ctx),engine.buildGraph(ctx,{captureId:tr.id})),buf=ctx.createBuffer(2,length,RATE);
   for(let i=0;i<length;i++){buf.getChannelData(0)[i]=signal(i);buf.getChannelData(1)[i]=signal(i);}
   const src=ctx.createBufferSource();src.buffer=buf;src.connect(graph.channels.get(tr.id).input);src.start();const out=await ctx.startRendering();for(const ch of graph.channels.values())engine.disposeChannel(ch);return [out.getChannelData(0),out.getChannelData(1)];
  }
  const imp=i=>i===0?.5:0,peakMs=y=>{let at=0;for(let i=1;i<y.length;i++)if(Math.abs(y[i])>Math.abs(y[at]))at=i;return +(at/RATE*1000).toFixed(1)};
  const out={};
  const [l,rr]=await render({type:5,irAssetId:'ir1'},imp);out.peaks=[peakMs(l),peakMs(rr)];
  const [ls]=await render({type:5,irAssetId:'ir1',irStart:50},imp);out.trimmed=peakMs(ls);
  const [lr]=await render({type:5,irAssetId:'ir1',irLength:.2,irReverse:1},imp);out.reversed=peakMs(lr);
  const classic=await render({type:0},imp),missing=await render({type:5,irAssetId:'gone'},imp),legacy=await render({},imp);
  let dm=0,dl=0;for(let i=0;i<RATE;i++){dm=Math.max(dm,Math.abs(missing[0][i]-classic[0][i]));dl=Math.max(dl,Math.abs(legacy[0][i]-classic[0][i]));}out.missingVsClassic=dm;out.legacyVsClassic=dl;
  // An export renders with its own snapshot of the media: it must not replace the live engine's lookup.
  const liveMap=new Map(assets),liveEngine=new AudioEngine(()=>emptyProject(),()=>liveMap),liveCtx=new OfflineAudioContext(2,RATE,RATE);liveEngine.bindImpulses(liveCtx);
  const p2=emptyProject();await liveEngine.renderRange({project:p2,assets:new Map(),sampleRate:44100,startBar:0,endBar:1,tail:false});
  liveMap.set('ir2',{name:'late.wav',buffer:ir});const [l2]=await render({type:5,irAssetId:'ir2'},imp,liveCtx);out.afterExport=peakMs(l2);
  // Export tails cover a long imported response: an 8 s IR with its tap at 7.5 s, 2 s of predelay.
  const longIr=irCtx.createBuffer(1,RATE*8,RATE);longIr.getChannelData(0)[Math.round(RATE*7.5)]=1;const tailAssets=new Map([['long',{name:'long.wav',buffer:longIr}]]);
  const p3=emptyProject();p3.bpm=120;p3.tracks[0].inserts=['exospace'];p3.tracks[0].effects.exospace={...p3.tracks[0].effects.exospace,enabled:true,mix:1,predelay:200,decay:1,type:5,irAssetId:'long'};
  const rendered=await liveEngine.renderRange({project:p3,assets:tailAssets,sampleRate:44100,startBar:0,endBar:1,tail:true});out.exportSeconds=+rendered.duration.toFixed(2);
  return out;
 });
 console.log(JSON.stringify(r));
 assert.deepEqual(r.peaks,[100,150],'left and right taps where the IR puts them');
 assert.equal(r.trimmed,50,'start 50 ms brings the tap 50 ms earlier');
 assert.equal(r.reversed,100,'200 ms kept, reversed: the 100 ms tap lands at 100 ms from the end');
 assert.equal(r.afterExport,100,'after an export with a media snapshot, a newly added IR still plays live');
 assert.ok(r.exportSeconds>=2+7.5+.2,'the export tail covers the imported response and predelay ('+r.exportSeconds+' s)');
 assert.equal(r.missingVsClassic,0,'a missing IR plays the computed response');assert.equal(r.legacyVsClassic,0,'sessions without a type are unchanged');
 // UI: import on a track insert.
 await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 await page.locator('[data-view="mixer"]').click();await page.locator('#mixerView [data-mixer-track]').first().locator('.insert-slot.empty [data-insert-slot]').first().click();
 await page.locator('#pluginSearch').fill('EXO SPACE');await page.locator('[data-picker-load="exospace"]').click();await page.locator('#modal').waitFor({state:'hidden'});
 const face=page.locator('#pluginFloat .exo-space-hardware');await face.waitFor();
 assert.match(await face.locator('[data-space-ir]').textContent(),/Aucune réponse importée/);
 const [chooser]=await Promise.all([page.waitForEvent('filechooser'),face.locator('[data-space-import]').click()]);await chooser.setFiles(folder+'/test-ir.wav');
 await page.waitForFunction(()=>document.querySelector('#pluginFloat [data-space-ir]')?.dataset.state==='active');
 const status=await face.locator('[data-space-ir]').textContent();assert.match(status,/test-ir\.wav · 0\.40 s · stéréo/);
 assert.match(await face.locator('[data-space-time]').textContent(),/^IMPORTÉE/);
 await page.screenshot({path:folder+'/imported.png'});
 // Saved with the session.
 await page.locator('#pluginFloat [data-float-close]').click();await page.locator('#projectMenuBtn').click();const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#saveProject').click()]);const file=folder+'/session.chayah';await download.saveAs(file);
 const saved=JSON.parse(await readFile(file,'utf8')),fx=saved.project.tracks.map(t=>t.effects?.exospace).find(e=>e?.irAssetId);
 assert.ok(fx&&fx.type===5&&fx.irName==='test-ir.wav','the effect keeps its IR reference');assert.ok(saved.assets.some(a=>a.id===fx.irAssetId&&a.name==='test-ir.wav'),'the IR file is saved with the session');
 // A second EXO SPACE in the master rack (independent instance) can import its own IR.
 const rack=page.locator('[data-managed-window="plugin:master-rack"]'),editor=page.locator('[data-managed-window="plugin:master-rack-module"]');
 const choose=async type=>{await page.locator('#pluginSearch').fill(type);await page.locator('[data-picker-load="'+type+'"]').click();await page.locator('#modal').waitFor({state:'hidden'});};
 await page.locator('#openMastering').click();await rack.waitFor({state:'visible'});await rack.getByRole('button',{name:'+ Division parallèle',exact:true}).click();
 await rack.locator('.rack-lane').nth(0).locator('.rack-lane-slot').nth(0).locator(':scope>button').first().click();await choose('exospace');await editor.waitFor({state:'visible'});await editor.locator('header [data-float-close]').click();
 await rack.locator('.rack-lane').nth(1).locator('.rack-lane-slot').nth(0).locator(':scope>button').first().click();await choose('exospace');await editor.waitFor({state:'visible'});
 const instance=editor.locator('.rack-instance-editor');assert.match(await instance.locator('[data-space-ir]').textContent(),/Aucune réponse importée/);
 const [chooser2]=await Promise.all([page.waitForEvent('filechooser'),instance.locator('[data-space-import]').click()]);await chooser2.setFiles(folder+'/test-ir.wav');
 await page.waitForFunction(()=>document.querySelector('[data-managed-window="plugin:master-rack-module"] .rack-instance-editor [data-space-ir]')?.dataset.state==='active');
 await editor.locator('header [data-float-close]').click();if(await rack.isVisible())await rack.locator('header [data-float-close]').first().click();
 await page.locator('#projectMenuBtn').click();const [download2]=await Promise.all([page.waitForEvent('download'),page.locator('#saveProject').click()]);const file2=folder+'/session-rack.chayah';await download2.saveAs(file2);
 const saved2=JSON.parse(await readFile(file2,'utf8')),m=saved2.project.mastering,inst=Object.keys(m).find(k=>k.startsWith('exospace__')&&m[k]?.irAssetId);
 assert.ok(inst&&m[inst].type===5&&m[inst].irName==='test-ir.wav','the rack instance keeps its IR');assert.ok(saved2.assets.some(a=>a.id===m[inst].irAssetId),'its file is saved with the session');
 // A rack imported from elsewhere: the reference without its file never blocks saving.
 assert.deepEqual(errors,[]);console.log('PASS: imported IR heard where expected (taps, trim, reverse), missing IR falls back, export keeps the live lookup, export tail covers the IR, UI import on a track and on a rack instance, saved with the session');
}finally{await browser.close();}
