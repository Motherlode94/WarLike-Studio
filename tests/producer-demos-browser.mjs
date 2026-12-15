// Producer demo productions: every one is rendered in full through the real engine, then opened in the application.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {PRODUCER_DEMOS,producerDemoSections,createProducerDemoSession} from '../dist/producer-demos.js';
import {PRODUCER_BANKS} from '../dist/producer-banks.js';
import {emptyProject} from '../dist/audio.js';
const folder='artifacts/producer-demos';await mkdir(folder,{recursive:true});
const browser=await chromium.launch({headless:true});const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready="true"]').waitFor({state:'attached'});
 const report=[],listen=[];
 // Full renders run close to real time: PRODUCER_DEMO_CODES=NOIR,GANG limits a run to some productions,
 // PRODUCER_DEMO_APP=0 skips the application part.
 const listed=(process.env.PRODUCER_DEMO_CODES||'').split(',').filter(Boolean),only=listed.length?listed:null,selected=PRODUCER_BANKS.filter(b=>!only||only.includes(b.code));
 for(const bank of selected){
  // the last refrain is the fullest section: the mix is measured there before its master
  const hook=producerDemoSections(bank.code).filter(s=>s.kind==='REFRAIN').at(-1);
  const project=createProducerDemoSession(bank.code),unmastered={...structuredClone(project),mastering:{bypass:true}};
  const r=await page.evaluate(async({project,unmastered,hook,keep})=>{
   const {AudioEngine}=await import('./audio.js'),{encodeWav}=await import('./wav.js');
   const render=(p,options)=>new AudioEngine(()=>p,()=>new Map()).renderRange({project:p,assets:new Map(),sampleRate:44100,...options});
   const measure=(b,from=0,to=b.length)=>{let peak=0,energy=0;for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=from;i<to;i++){const v=d[i];if(!Number.isFinite(v))throw Error('nonfinite signal');peak=Math.max(peak,Math.abs(v));energy+=v*v;}}return {peak,rms:Math.sqrt(energy/((to-from)*b.numberOfChannels))};};
   const started=performance.now(),full=await render(project,{startBar:0,endBar:project.bars,tail:true}),ms=Math.round(performance.now()-started);
   const pre=await render(unmastered,{startBar:hook.start,endBar:hook.start+hook.length,tail:false});
   const perBar=240/project.bpm*44100,sections=project.sections.map(s=>({name:s.name,...measure(full,Math.floor(s.start*perBar),Math.min(full.length,Math.floor((s.start+s.length)*perBar)))}));
   let data=null;if(keep){const bytes=new Uint8Array(encodeWav(full,{bits:16}));let text='';for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));data=btoa(text);}
   return {seconds:full.length/44100,ms,full:measure(full),pre:measure(pre),sections,data};
  },{project,unmastered,hook:{start:hook.start,length:hook.length},keep:['NOIR','NOLA','PARIS','SLIDE'].includes(bank.code)});
  if(r.data){await writeFile(folder+'/'+bank.code.toLowerCase()+'.wav',Buffer.from(r.data,'base64'));listen.push(bank);}
  delete r.data;report.push({code:bank.code,...r});
 }
 const db=x=>+(20*Math.log10(x)).toFixed(2);
 const rows=report.map(r=>({code:r.code,seconds:+r.seconds.toFixed(1),renderMs:r.ms,preMasterPeakDb:db(r.pre.peak),peakDb:db(r.full.peak),rmsDb:db(r.full.rms),sections:Object.fromEntries(r.sections.map(s=>[s.name,db(s.rms)]))}));
 await writeFile(folder+'/render-report'+(only?'-'+only.join('-').toLowerCase():'')+'.json',JSON.stringify(rows,null,1)+'\n');
 await writeFile(folder+'/listen.html','<!doctype html><meta charset="utf-8"><title>Prods de démonstration</title><h1>Prods de démonstration · rendus complets</h1>'+listen.map(b=>'<p>'+b.name+' <audio controls src="'+b.code.toLowerCase()+'.wav"></audio></p>').join(''));
 for(const r of rows){
  const d=PRODUCER_DEMOS[r.code];
  assert.ok(r.seconds>=d.seconds&&r.seconds<d.seconds+12,r.code+' renders '+r.seconds+' s for a '+d.seconds+' s song');
  assert.ok(r.preMasterPeakDb>=-9&&r.preMasterPeakDb<=-3,r.code+' reaches its master at '+r.preMasterPeakDb+' dBFS (expected −9…−3): adjust TRIM');
  assert.ok(r.peakDb<=-.9,r.code+' peaks at '+r.peakDb+' dBFS, above the −1 dB ceiling');
  for(const [name,level] of Object.entries(r.sections))assert.ok(level>-45,r.code+' '+name+' is silent ('+level+' dB)');
  const form=producerDemoSections(r.code),hooks=form.filter(s=>s.kind==='REFRAIN');
  for(const s of form)if(['INTRO','PONT','PRE','OUTRO'].includes(s.kind))assert.ok(r.sections[hooks.at(-1).name]>r.sections[s.name],r.code+' last refrain is not louder than '+s.name+' '+JSON.stringify(r.sections));
  assert.ok(r.sections[hooks[0].name]>r.sections['OUTRO'],r.code+' first refrain is not louder than the outro');
 }

 // ----- application -----
 if(process.env.PRODUCER_DEMO_APP!=='0'){
 const save=async()=>{await page.locator('#projectMenuBtn').click();const waiting=page.waitForEvent('download');await page.locator('#saveProject').click();return JSON.parse(await readFile(await(await waiting).path(),'utf8'));};
 const toast=()=>page.locator('#toast').textContent();
 const start=emptyProject();start.name='Avant la démo';
 await page.locator('#projectInput').setInputFiles({name:'start.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project:start,masterVolume:-9,assets:[]}))});
 await page.waitForFunction(()=>document.querySelector('#projectName').value==='Avant la démo');await page.locator('#modal').waitFor({state:'hidden'});
 // from the Instru bank panel
 await page.locator('#projectMenuBtn').click();await page.locator('#instruBank').click();await page.locator('.instru-bank-intro').waitFor();
 await page.locator('[data-producer-bank="NOIR"]').click();await page.locator('.instru-producer-start [data-producer-demo="NOIR"]').click();
 await page.waitForFunction(()=>document.querySelector('#projectName').value==='WARLIKE · Prod Noir Atlanta');
 await page.waitForFunction(()=>/Prod Noir Atlanta · 44 mesures/.test(document.querySelector('#toast').textContent));
 assert.match(await toast(),/1:15 · 140 BPM · Sol mineur/);
 let saved=await save(),expected=createProducerDemoSession('NOIR');
 assert.equal(saved.project.bpm,140);assert.equal(saved.project.bars,44);assert.equal(saved.project.tracks.length,expected.tracks.length);
 assert.deepEqual(saved.project.tracks.map(t=>[t.name,t.type,t.clips.length]),expected.tracks.map(t=>[t.name,t.type,t.clips.length]));
 assert.deepEqual(saved.project.sections.map(s=>s.name),producerDemoSections('NOIR').map(s=>s.name));
 assert.deepEqual(saved.project.tracks.map(t=>t.volume),expected.tracks.map(t=>t.volume),'faders are opened as written');
 assert.deepEqual(saved.project.mastering.inserts.filter(Boolean),['vectoreq','circuitbus','vectorlimit']);
 await page.screenshot({path:folder+'/noir-arrangement.png'});
 // it plays
 await page.locator('#play').click();await page.waitForTimeout(2000);await page.locator('#stop').click();assert.deepEqual(errors,[],'playback raised an error');
 // from the demo list of « Mes projets »
 await page.locator('#projectMenuBtn').click();await page.locator('#myProjects').click();
 await page.locator('[data-session-tab="demos"]').click();
 const tiles=page.locator('[data-demo-group="producers"] [data-producer-demo]');assert.equal(await tiles.count(),PRODUCER_BANKS.length);
 assert.match(await page.locator('[data-demo-group="producers"] h3').textContent(),/Prods par banque · 20/);
 assert.match(await tiles.first().textContent(),/Noir Atlanta140 BPM · 1:15 · Sol mineur · dans l’esprit de Metro Boomin/);
 await page.locator('[data-demo-group="producers"]').screenshot({path:folder+'/demo-list.png'});
 await page.locator('[data-demo-group="producers"] [data-producer-demo="NOLA"]').click();
 await page.waitForFunction(()=>document.querySelector('#projectName').value==='WARLIKE · Prod Bounce NOLA');
 saved=await save();assert.equal(saved.project.bpm,96);assert.equal(saved.project.producerBank,'NOLA');
 // the first production is still there as its own project
 await page.locator('#projectMenuBtn').click();await page.locator('#myProjects').click();await page.locator('[data-session-tab="open"]').click();
 const names=await page.locator('.project-home-card strong').allTextContents();assert.ok(names.includes('WARLIKE · Prod Noir Atlanta')&&names.includes('WARLIKE · Prod Bounce NOLA'),names.join(', '));
 }
 assert.deepEqual(errors,[]);
 const pre=rows.map(r=>r.preMasterPeakDb),time=rows.reduce((n,r)=>n+r.renderMs,0);
 console.log('PASS: '+rows.length+' productions rendered in full ('+Math.round(rows.reduce((n,r)=>n+r.seconds,0)/60)+' min of audio in '+Math.round(time/1000)+' s; mixes reach the master between '+Math.min(...pre)+' and '+Math.max(...pre)+' dBFS, outputs under −1 dBFS, every section audible, hooks loudest)'+(process.env.PRODUCER_DEMO_APP!=='0'?'; opened from the bank panel and from the demo list, played, saved as separate projects':''));
}finally{await browser.close();}
