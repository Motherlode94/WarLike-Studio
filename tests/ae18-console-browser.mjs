// AE.18 — WAR Analog Console, in Chromium:
//  1. through the engine: the pan law of stereo tracks (balance from revision 7, Web Audio law kept for
//     older sessions), mono tracks unchanged, centre unchanged, pan automation still drives the strip,
//     a console color in an older session keeps its law and colors the sound;
//  2. through the real UI: the console on the master strip of the mixer, saved with the session.
import assert from 'node:assert/strict';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {chromium} from 'playwright';
const folder='artifacts/ae18-console';await mkdir(folder,{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 const r=await page.evaluate(async()=>{
  const {AudioEngine,emptyProject}=await import('/audio.js');const {prepareStudioContext}=await import('/studio-pack-audio.js');const RATE=48000;
  async function render({revision,pan,stereo,console:settings=null,automate=null}){
   const length=RATE/2,ctx=new OfflineAudioContext(2,length,RATE);await prepareStudioContext(ctx);
   const p=emptyProject();p.dspRevision=revision;if(settings)p.console=settings;p.masterVolume=0;const tr=p.tracks[0];tr.volume=0;tr.pan=pan;tr.inserts=[];
   const engine=new AudioEngine(()=>p,()=>new Map()),graph=engine.buildGraph(ctx,{captureId:tr.id}),ch=graph.channels.get(tr.id);
   const buf=ctx.createBuffer(stereo?2:1,length,RATE);for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<length;i++)d[i]=.125*Math.sin(2*Math.PI*1000*i/RATE);}
   if(automate){ch.pan.pan.setValueAtTime(automate[0],0);ch.pan.pan.setValueAtTime(automate[1],.25);}
   const src=ctx.createBufferSource();src.buffer=buf;src.connect(ch.input);src.start();
   const kind=ch.pan.consoleStrip?'console':ch.pan.constructor.name;const out=await ctx.startRendering();for(const c of graph.channels.values())engine.disposeChannel(c);
   const rms=(y,a=RATE/10,b=RATE/5)=>{let s=0;for(let i=a;i<b;i++)s+=y[i]*y[i];return Math.sqrt(s/(b-a));},db=x=>+(20*Math.log10(x/(.125/Math.SQRT2)+1e-12)).toFixed(2);
   const l=out.getChannelData(0),rr=out.getChannelData(1);
   // Second harmonic level vs fundamental (color).
   const tone=(y,f)=>{let re=0,im=0;for(let i=RATE/10;i<RATE/5;i++){re+=y[i]*Math.cos(2*Math.PI*f*i/RATE);im+=y[i]*Math.sin(2*Math.PI*f*i/RATE);}return Math.hypot(re,im);};
   return {kind,left:db(rms(l)),right:db(rms(rr)),lateLeft:db(rms(l,RATE*.35,RATE*.45)),lateRight:db(rms(rr,RATE*.35,RATE*.45)),h2:+(20*Math.log10(tone(l,2000)/tone(l,1000)+1e-12)).toFixed(1),l:Array.from(l.subarray(RATE/10,RATE/10+256)),r:Array.from(rr.subarray(RATE/10,RATE/10+256))};
  }
  const out={};
  out.legacyStereoRight=await render({revision:6,pan:1,stereo:true});
  out.newStereoRight=await render({revision:7,pan:1,stereo:true});
  out.newStereoHalf=await render({revision:7,pan:-.5,stereo:true});
  const oldCentre=await render({revision:6,pan:0,stereo:true}),newCentre=await render({revision:7,pan:0,stereo:true});
  const oldMono=await render({revision:6,pan:.4,stereo:false}),newMono=await render({revision:7,pan:.4,stereo:false});
  const diff=(a,b)=>Math.max(...a.l.map((v,i)=>Math.abs(v-b.l[i])),...a.r.map((v,i)=>Math.abs(v-b.r[i])));
  out.centreDiff=diff(oldCentre,newCentre);out.monoDiff=diff(oldMono,newMono);out.kinds=[oldCentre.kind,newCentre.kind];
  out.automated=await render({revision:7,pan:0,stereo:true,automate:[0,1]});
  out.legacyColored=await render({revision:6,pan:1,stereo:true,console:{model:1,drive:0}});
  out.newColored=await render({revision:7,pan:0,stereo:true,console:{model:1,drive:12}});
  // Choosing a color while an older session plays: only the pan stage is swapped, the playing source goes on.
  {const length=RATE/2,ctx=new OfflineAudioContext(2,length,RATE);await prepareStudioContext(ctx);
   const p=emptyProject();p.dspRevision=6;p.masterVolume=0;const tr=p.tracks[0];tr.volume=0;tr.pan=.5;tr.inserts=[];
   const engine=new AudioEngine(()=>p,()=>new Map()),graph=engine.buildGraph(ctx,{captureId:tr.id}),ch=graph.channels.get(tr.id);engine.ctx=ctx;engine.master=graph.master;
   const buf=ctx.createBuffer(1,length,RATE),d=buf.getChannelData(0);for(let i=0;i<length;i++)d[i]=.125*Math.sin(2*Math.PI*1000*i/RATE);
   const src=ctx.createBufferSource();src.buffer=buf;src.connect(ch.input);src.start();const input=ch.input,before=ch.pan.constructor.name;
   ctx.suspend(.25).then(()=>{p.console={model:1,drive:0};engine.swapPanStage(ch,tr);ctx.resume();});
   const o=await ctx.startRendering(),y=o.getChannelData(1),rms=(a,b)=>{let s=0;for(let i=a;i<b;i++)s+=y[i]*y[i];return Math.sqrt(s/(b-a));};
   out.swap={before,after:ch.pan.consoleStrip?'console':ch.pan.constructor.name,sameInput:ch.input===input,beforeDb:+(20*Math.log10(rms(RATE*.1,RATE*.2))).toFixed(2),afterDb:+(20*Math.log10(rms(RATE*.35,RATE*.45))).toFixed(2)};
   for(const c of graph.channels.values())engine.disposeChannel(c);}
  for(const v of Object.values(out))if(v&&typeof v==='object'){delete v.l;delete v.r;}
  out.plainH2=newCentre.h2;
  return out;
 });
 console.log(JSON.stringify(r));
 await writeFile(folder+'/measurements.json',JSON.stringify(r,null,1));
 assert.equal(r.legacyStereoRight.kind,'StereoPannerNode','sessions before revision 7 keep the Web Audio panner');
 assert.ok(Math.abs(r.legacyStereoRight.right-6.02)<.05,'old law: +6 dB on the right ('+r.legacyStereoRight.right+')');
 assert.equal(r.newStereoRight.kind,'console');assert.ok(Math.abs(r.newStereoRight.right)<.02&&r.newStereoRight.left<-100,'balance: right at unity, left silent');
 assert.ok(Math.abs(r.newStereoHalf.left)<.02&&Math.abs(r.newStereoHalf.right+3.01)<.03,'half left: right side −3 dB');
 assert.deepEqual(r.kinds,['StereoPannerNode','console']);assert.ok(r.centreDiff<1e-6,'centre unchanged ('+r.centreDiff+')');assert.ok(r.monoDiff<1e-6,'mono tracks unchanged ('+r.monoDiff+')');
 assert.ok(Math.abs(r.automated.left)<.02&&r.automated.lateLeft<-100&&Math.abs(r.automated.lateRight)<.02,'pan automation drives the strip');
 assert.equal(r.legacyColored.kind,'console');assert.ok(Math.abs(r.legacyColored.right-6.02)<.05,'a color in an older session keeps its pan law');
 assert.ok(r.newColored.h2>-60&&r.plainH2<-120,'Britannique at +12 dB drive adds second harmonic ('+r.newColored.h2+' dB)');assert.ok(Math.abs(r.newColored.left)<.15,'level kept ('+r.newColored.left+' dB)');
 assert.deepEqual([r.swap.before,r.swap.after,r.swap.sameInput],['StereoPannerNode','console',true],'only the pan stage is swapped');assert.ok(Math.abs(r.swap.afterDb-r.swap.beforeDb)<.05,'the playing source goes on at the same level ('+r.swap.beforeDb+' → '+r.swap.afterDb+' dB)');
 // UI: the console on the master strip, saved with the session; a new session uses the balance law.
 await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 await page.locator('[data-view="mixer"]').click();await page.locator('#mixerView .mixer-master [data-console-open]').click();const strip=page.locator('#mixerView .mixer-master [data-console]');await strip.waitFor();
 assert.match(await strip.getAttribute('title'),/balance/);assert.equal(await strip.locator('[data-console-drive]').isDisabled(),true,'drive waits for a model');
 await strip.locator('[data-console-model]').selectOption('2');await page.waitForFunction(()=>!document.querySelector('#mixerView .mixer-master [data-console-drive]').disabled);
 await strip.locator('[data-console-drive]').evaluate(input=>{input.value='6';input.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.match(await strip.locator('[data-console-drive-value]').textContent(),/\+6\.0 dB/);
 assert.match(await page.locator('#mixerView .mixer-master [data-console-name]').textContent(),/Américaine/);
 await page.screenshot({path:folder+'/mixer.png'});
 // The panel stays above the fader: its controls are not covered.
 const box=await strip.locator('[data-console-model]').boundingBox(),hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-console]')!==null,{x:box.x+box.width/2,y:box.y+box.height/2});assert.ok(hit,'console panel is on top');
 await page.mouse.click(700,500);await strip.waitFor({state:'hidden'});
 await page.locator('#projectMenuBtn').click();const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#saveProject').click()]);const file=folder+'/session.chayah';await download.saveAs(file);
 const saved=JSON.parse(await readFile(file,'utf8'));assert.deepEqual(saved.project.console,{model:2,drive:6});assert.equal(saved.project.dspRevision,7);
 assert.deepEqual(errors,[]);console.log('PASS: balance law from revision 7, older sessions unchanged, mono and centre unchanged, pan automation, console color, mixer UI saved with the session');
}finally{await browser.close();}
