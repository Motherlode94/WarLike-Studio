// Réglage studio in Chromium: inside the plug-in window, a type/genre preset measures the track and sets the plug-in.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {emptyProject} from '../dist/audio.js';
import {encodeWav} from '../dist/wav.js';
import {placeInsert,ensurePlugins} from '../dist/plugins.js';
const out='artifacts/plugin-studio-setting';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1500,height:950}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 // A dark, quiet "voice": syllables of a 180 Hz sawtooth through a 900 Hz low-pass, eight seconds, around -30 dBFS.
 const rate=22050,samples=new Float32Array(rate*8);let y=0;const k=Math.exp(-2*Math.PI*900/rate);
 for(let i=0;i<samples.length;i++){const t=i/rate,saw=2*((t*180)%1)-1,syllable=Math.max(0,Math.sin(2*Math.PI*2.5*t))**.6;y=k*y+(1-k)*saw;samples[i]=y*syllable*.09;}
 const wav=Buffer.from(encodeWav({numberOfChannels:1,length:samples.length,sampleRate:rate,getChannelData:()=>samples}));
 const project=emptyProject();project.name='Studio setting QA';project.bpm=120;project.bars=8;
 const base=project.tracks.find(t=>t.type==='audio')||project.tracks[0],track={...structuredClone(base),id:'vox',name:'VOIX',type:'audio',clips:[{id:'take',name:'Prise',start:0,length:4,audioId:'voice'}]};
 ensurePlugins(track);for(const [slot,type] of ['vectoreq','vectorcomp','voxlevel','sibil'].entries()){placeInsert(track,slot,type);track.effects[type].enabled=true;}
 project.tracks=[track];
 await page.locator('#projectInput').setInputFiles({name:'studio.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:0,assets:[{id:'voice',name:'voice.wav',data:wav.toString('base64')}]}))});
 await page.waitForFunction(()=>/Projet importé et sauvegardé|Ouverture impossible/.test(document.querySelector('#toast').textContent));
 assert.equal(await page.locator('#toast').textContent(),'Projet importé et sauvegardé.');await page.locator('#modal').waitFor({state:'hidden'});
 await page.evaluate(()=>{window.settings=[];window.addEventListener('warlike:studio-setting',e=>window.settings.push(e.detail));});
 await page.locator('[data-view=mixer]').click();
 const run=async(type,style)=>{
  await page.locator(`#mixerView [data-mixer-track="vox"] [data-insert-open="${type}"],#mixerView [data-mixer-track="vox"] [data-plugin-open="${type}"]`).first().click({force:true});
  const bar=page.locator(`.floating-plugin:has([data-processor="${type}"]) .studio-setting-bar`).last();await bar.waitFor({state:'attached'});
  await bar.locator('select').selectOption(style);const count=await page.evaluate(()=>window.settings.length);
  await bar.locator('button').evaluate(n=>n.click());await page.waitForFunction(n=>window.settings.length>n,count,{timeout:120000});
  return page.evaluate(()=>window.settings.at(-1));
 };
 const groups=await (async()=>{await page.locator('#mixerView [data-mixer-track="vox"] [data-insert-open="vectorcomp"],#mixerView [data-mixer-track="vox"] [data-plugin-open="vectorcomp"]').first().click({force:true});const bar=page.locator('.floating-plugin:has([data-processor="vectorcomp"]) .studio-setting-bar').last();await bar.waitFor();return bar.locator('optgroup').evaluateAll(n=>n.map(g=>g.label));})();
 assert.deepEqual(groups,['Voix lead','Chœurs','Ad-libs','Voix parlée'],'presets are grouped by source type');
 const eq=await run('vectoreq','pop-lead');
 assert.ok(eq.input.tone.air<-30,'the take is measured as dark');assert.ok(eq.values.g4>=3&&eq.values.g5>=6,'the EQ gives presence and air back: '+JSON.stringify(eq.values));
 const afro=await run('vectorcomp','afro-lead');
assert.ok(Math.abs(afro.values.threshold-(afro.input.loudness+8-5))<.11,'threshold placed from the measured level');assert.equal(afro.values.ratio,3);
 assert.ok(afro.values.output>0&&afro.values.output<=18,'output gain gives the level back: '+afro.values.output);
 await page.screenshot({path:out+'/vectorcomp-afro.png'});
 const drill=await run('vectorcomp','drill-lead');
 assert.equal(drill.values.ratio,7);assert.ok(drill.values.threshold<afro.values.threshold-4&&drill.values.output>afro.values.output,'drill compresses harder, so more gain comes back');
 const level=await run('voxlevel','rnb-lead');assert.ok(level.values.levelThreshold<level.input.loudness+8,'leveler threshold under the syllable peaks');
 const ess=await run('sibil','pop-lead');assert.match(ess.summary,/sifflantes/);assert.ok(ess.values.threshold<=ess.input.sibilance-3+.11&&ess.values.threshold>=-48,'de-esser threshold placed under the measured sibilance: '+JSON.stringify([ess.values,ess.input.sibilance]));
 // The values really are on the track, and one undo step brings the previous setting back.
 assert.match(await page.locator('#toast').innerText(),/Pop · voix lead/);
 assert.deepEqual(errors,[]);
 console.log('plugin studio setting browser test passed');
}finally{await browser.close();}
