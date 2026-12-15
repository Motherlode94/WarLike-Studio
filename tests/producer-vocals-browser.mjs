// Producer banks: every vocal chain processes a voice-like signal through the real engine, then the
// bank panel's vocal rows are exercised in the application.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {emptyProject} from '../dist/audio.js';
import {createContentTrack} from '../dist/content.js';
import {effectType} from '../dist/plugins.js';
import {PRODUCER_BANKS} from '../dist/producer-banks.js';
import {producerGroove} from '../dist/producer-grooves.js';
import {PRODUCER_VOCAL_ROLES,producerVocalChain,producerVocalId} from '../dist/producer-vocals.js';
import {MIX_TEMPLATES,applyMixTemplate} from '../dist/mix-master-templates.js';
const folder='artifacts/producer-vocals';await mkdir(folder,{recursive:true});
const voiceTrack=(id,name)=>{const t=createContentTrack('keys');Object.assign(t,{id,name,type:'audio',volume:-6,instrument:{},clips:[{id:id+'clip',name:'Voix QA',start:0,length:2,audioId:'voice'}]});t.inserts=t.inserts.map(()=>null);for(const e of Object.values(t.effects))e.enabled=false;return t;};
const jobs=[];
for(const bank of PRODUCER_BANKS)for(const role of Object.keys(PRODUCER_VOCAL_ROLES)){
 const session=track=>{const p=emptyProject();p.name='Vocal QA';p.bpm=producerGroove(bank.code).bpm;p.bars=2;p.tracks=[track];p.mastering={bypass:true};return p;};
 const dry=voiceTrack('v','Voix'),wet=structuredClone(dry);applyMixTemplate(wet,MIX_TEMPLATES.find(t=>t.id===producerVocalId(bank.code,role)),{mode:'replace'});
 jobs.push({id:bank.code+'.'+role,dry:session(dry),wet:session(wet)});
}
const browser=await chromium.launch({headless:true});const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready="true"]').waitFor({state:'attached'});
 const report=[];
 for(let i=0;i<jobs.length;i+=6){
  report.push(...await page.evaluate(async batch=>{
   const {AudioEngine}=await import('./audio.js');
   // A sung phrase stand-in: four held notes a little off pitch, with vibrato, a vowel-like spectrum, breaths between
   // notes and a burst of sibilance at each onset. Deterministic.
   const rate=44100,length=rate*5,buffer=new AudioBuffer({length,numberOfChannels:1,sampleRate:rate}),data=buffer.getChannelData(0);
   let seed=7,phase=0;const noise=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2147483648-1;};
   const notes=[196*1.02,233*0.985,262*1.015,220*0.99];
   for(let n=0;n<length;n++){
    const t=n/rate,slot=Math.floor(t/1.2)%4,local=t%1.2,f=notes[slot]*(1+.006*Math.sin(2*Math.PI*5.5*t));phase+=2*Math.PI*f/rate;
    const env=local<.04?local/.04:local>.95?Math.max(0,(1.2-local)/.25-.0):1,gate=local>1.1?0:env;
    let v=0;for(let h=1;h<=14;h++){const hz=f*h,formant=Math.exp(-((hz-700)**2)/(2*260**2))+.7*Math.exp(-((hz-1200)**2)/(2*320**2))+.35*Math.exp(-((hz-2800)**2)/(2*500**2));v+=Math.sin(phase*h)*(formant+.05)/h**.5;}
    const sibilance=local<.07?noise()*.25*(1-local/.07):0;
    data[n]=(v*.16*gate+sibilance)*.9;
   }
   const assets=new Map([['voice',{id:'voice',name:'Voix QA',buffer}]]);
   const measure=b=>{let peak=0,energy=0;for(let c=0;c<b.numberOfChannels;c++)for(const v of b.getChannelData(c)){if(!Number.isFinite(v))throw Error('nonfinite signal');peak=Math.max(peak,Math.abs(v));energy+=v*v;}return {peak,rms:Math.sqrt(energy/(b.length*b.numberOfChannels))};};
   const render=p=>new AudioEngine(()=>p,()=>assets).renderRange({project:p,assets,sampleRate:44100,startBar:0,endBar:2,tail:true});
   const out=[];
   for(const job of batch){const dry=await render(job.dry),wet=await render(job.wet);
    let diff=0;const n=Math.min(dry.length,wet.length),a=dry.getChannelData(0),b=wet.getChannelData(0);for(let k=0;k<n;k++)diff+=(a[k]-b[k])**2;
    out.push({id:job.id,source:measure(buffer),dry:measure(dry),wet:measure(wet),difference:Math.sqrt(diff/n),tail:wet.length-dry.length});}
   return out;
  },jobs.slice(i,i+6)));
 }
 const db=x=>+(20*Math.log10(x)).toFixed(2);
 for(const r of report){r.gainDb=+(db(r.wet.rms)-db(r.dry.rms)).toFixed(2);r.wetPeakDb=db(r.wet.peak);r.dryPeakDb=db(r.dry.peak);}
 await writeFile(folder+'/render-report.json',JSON.stringify(report.map(({id,gainDb,dryPeakDb,wetPeakDb})=>({id,gainDb,dryPeakDb,wetPeakDb})),null,1)+'\n');
 for(const r of report){
  assert.ok(r.source.rms>.02&&r.source.peak<.95,'test voice is silent or clipped');assert.ok(r.dry.rms>1e-3,r.id+' dry voice is silent');
  assert.ok(r.wet.rms>1e-3,r.id+' chain is silent');assert.ok(r.difference>r.dry.rms*.05,r.id+' chain does not change the voice');
  assert.ok(r.gainDb>-8&&r.gainDb<8,r.id+' changes level by '+r.gainDb+' dB');assert.ok(r.wet.peak<1,r.id+' clips at '+r.wetPeakDb+' dBFS');
 }
 const gains=report.map(r=>r.gainDb);

 // ----- application -----
 const project=emptyProject(),lead=createContentTrack('lead');lead.id='synth';lead.name='Synthé';const voice=voiceTrack('voice1','Ma voix');voice.clips=[];project.tracks=[lead,voice];project.name='Vocal QA';
 await page.locator('#projectInput').setInputFiles({name:'vocal.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:-9,assets:[]}))});
 await page.waitForFunction(()=>document.querySelector('#projectName').value==='Vocal QA');await page.locator('#modal').waitFor({state:'hidden'});
 const open=async()=>{await page.locator('#projectMenuBtn').click();await page.locator('#instruBank').click();await page.locator('.instru-bank-intro').waitFor();await page.locator('[data-producer-bank="PARIS"]').click();};
 const save=async()=>{await page.locator('#projectMenuBtn').click();const waiting=page.waitForEvent('download');await page.locator('#saveProject').click();return JSON.parse(await readFile(await(await waiting).path(),'utf8'));};
 const chain=track=>track.inserts.filter(Boolean).map(id=>effectType(id));
 // an instrument track is selected: vocal rows are present but unavailable, instrument rows work
 await open();
 assert.deepEqual(await page.locator('.instru-producer-mix li b').allTextContents(),['808 & basses','Mélodies','Nappes & cordes','Batterie','Voix lead','Backs','Adlibs','Master']);
 for(const role of ['lead','backs','adlibs']){const b=page.locator('[data-producer-mix="vox-'+role+'"]');assert.equal(await b.isDisabled(),true);assert.match(await b.getAttribute('title'),/piste audio/);}
 assert.equal(await page.locator('[data-producer-mix="melody"]').isDisabled(),false);
 assert.equal(await page.locator('.instru-producer-mix li').nth(4).locator('span').textContent(),'VOX CLEAN → VOX TUNE → SIBIL → VOX LEVEL → VOX WARM → VOX AIR EQ → ALTER ECHO → EXO SPACE');
 // the same session with the audio track first, so it is the selected track: apply the lead chain
 project.tracks=[voice,lead];project.name='Vocal QA 2';
 await page.locator('#projectInput').setInputFiles({name:'vocal2.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:-9,assets:[]}))});
 await page.waitForFunction(()=>document.querySelector('#projectName').value==='Vocal QA 2');await page.locator('#modal').waitFor({state:'hidden'});
 await open();const row=page.locator('[data-producer-mix="vox-lead"]');assert.equal(await row.isDisabled(),false);assert.match(await row.getAttribute('title'),/Ma voix · VOX TUNE : La mineur/);
 await page.screenshot({path:folder+'/paris-vocal-rows.png',fullPage:true});
 await row.click();await page.waitForFunction(()=>/PARIS \/ LEAD VOX appliqué à Ma voix/.test(document.querySelector('#toast').textContent));
 let saved=await save(),track=saved.project.tracks.find(t=>t.id==='voice1');
 assert.deepEqual(chain(track),producerVocalChain('PARIS','lead').map(s=>s.id));
 const tune=track.effects[track.inserts.find(id=>id&&effectType(id)==='voxtune')];assert.equal(tune.key,9);assert.equal(tune.scale,0);assert.equal(tune.speed,0);assert.equal(tune.enabled,true);
 assert.deepEqual(chain(saved.project.tracks.find(t=>t.id==='synth')),chain(lead),'the other track is untouched');
 await page.locator('#undo').click();saved=await save();assert.deepEqual(saved.project.tracks.find(t=>t.id==='voice1').inserts,voice.inserts,'one undo removes the chain');
 assert.deepEqual(errors,[]);
 console.log('PASS: '+report.length+' vocal chains rendered on a voice-like signal (level change '+Math.min(...gains)+' to '+Math.max(...gains)+' dB, no clipping); vocal rows need an audio track, lead chain applied with VOX TUNE in the bank key, undo');
}finally{await browser.close();}
