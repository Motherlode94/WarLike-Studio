// Opening a session saved by an older Studio: it runs the current engine and its mix is migrated once.
import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({acceptDownloads:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 const {project,trim,DSP}=await page.evaluate(async()=>{const {emptyProject}=await import('/audio.js');const {createContentTrack}=await import('/content.js');const {INSTRUMENT_TRIM_DB}=await import('/instrument-levels.js');const {DSP_REVISION}=await import('/filter-q.js');
  const p=emptyProject();p.name='Ancienne session';delete p.dspRevision;const pad=createContentTrack('pad');pad.id='pad';pad.volume=-22;p.tracks=[pad];return {project:p,trim:INSTRUMENT_TRIM_DB.pad,DSP:DSP_REVISION};});
 await page.locator('#projectInput').setInputFiles({name:'old.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:0,assets:[]}))});
 await page.waitForFunction(()=>document.querySelector('#projectName').value==='Ancienne session');await page.locator('#modal').waitFor({state:'hidden'});
 await page.locator('#projectMenuBtn').click();const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#saveProject').click()]);
 const saved=JSON.parse(await readFile(await download.path(),'utf8'));
 assert.equal(saved.project.dspRevision,DSP,'the session now runs the current engine');
 assert.equal(saved.project.tracks[0].volume,Math.round((-22-trim)*10)/10,'the pad fader compensates its new trim: same level in the mix');
 assert.deepEqual(errors,[]);console.log('PASS: older session upgraded on open (revision '+DSP+', pad fader '+saved.project.tracks[0].volume+' dB)');
}finally{await browser.close();}
