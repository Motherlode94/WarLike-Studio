// Écoute à niveau égal : la compensation suit la baisse de niveau d'un compresseur, ne touche pas le projet et disparaît à la désactivation.
import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import path from 'node:path';
import {emptyProject} from '../dist/audio.js';import {createContentTrack} from '../dist/content.js';import {placeInsert} from '../dist/plugins.js';
const {chromium}=createRequire(import.meta.url)('playwright'),root=path.resolve(import.meta.dirname,'../dist');
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+(p==='/'?'/index.html':p));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}const bytes=await readFile(file);res.setHeader('content-type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream');res.end(bytes);}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required'],...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{})});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin);await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 const project=emptyProject();project.name='Level match QA';const t=createContentTrack('lead');t.id='lm0';t.name='Lead';t.clips=[{id:'lmclip',name:'Tenue',start:0,length:4,patternSteps:64,notes:[0,16,32,48].map((step,i)=>({id:'n'+i,midi:57+(i%2)*7,step,len:16,velocity:.9}))}];placeInsert(t,0,'circuitbus');Object.assign(t.effects.circuitbus,{enabled:true,threshold:-40,ratio:10});project.tracks=[t];
 await page.locator('#projectInput').setInputFiles({name:'lm.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:0,assets:[]}))});
 await page.waitForFunction(()=>document.getElementById('projectName').value==='Level match QA');await page.locator('#modal').waitFor({state:'hidden'});
 await page.locator('[data-view=mixer]').click();await page.locator('#mixerView [data-mixer-track="lm0"] [data-insert-open="circuitbus"],#mixerView [data-mixer-track="lm0"] [data-plugin-open="circuitbus"]').first().click({force:true});
 const button=page.locator('.floating-plugin [data-plugin-level-match]').last();await button.waitFor();assert.equal(await button.getAttribute('aria-pressed'),'false');
 await page.locator('#play').click();await page.waitForTimeout(600);
 await button.click();assert.equal(await button.getAttribute('aria-pressed'),'true');
 await page.waitForFunction(()=>{const b=[...document.querySelectorAll('[data-plugin-level-match]')].pop();const m=b.textContent.match(/([+-]\d+\.\d) dB/);return m&&Number(m[1])>3},null,{timeout:15000});
 const label=await button.textContent();
 await button.click();assert.equal(await button.getAttribute('aria-pressed'),'false');assert.equal((await button.textContent()).trim(),'= Niveau');
 await page.locator('#play').click();
 assert.deepEqual(errors,[]);console.log('PASS niveau égal :',label.trim());
}finally{await browser.close();server.close();}
