import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';import {chromium} from 'playwright';
// FORGE RIDE / FORGE LOW load with full panels; Tab to Transient walks a clip's attacks (Pro Tools).
const out='artifacts/forge-ride-low';await mkdir(out,{recursive:true});
// 2 s mono 48 kHz WAV with drum-like hits at 0.25 / 0.75 / 1.25 / 1.5 s.
const sr=48000,n=sr*2,data=new Int16Array(n);for(const t of [.25,.75,1.25,1.5]){const s=Math.floor(t*sr);for(let i=0;i<.2*sr&&s+i<n;i++)data[s+i]+=Math.round(12000*Math.sin(2*Math.PI*180*i/sr)*Math.exp(-i/(.04*sr)));}
const wav=Buffer.alloc(44+n*2);wav.write('RIFF',0);wav.writeUInt32LE(36+n*2,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(sr,24);wav.writeUInt32LE(sr*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(n*2,40);Buffer.from(data.buffer).copy(wav,44);
await writeFile(out+'/hits.wav',wav);
const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 for(const [id,query,controls] of [['forgeride','FORGE RIDE',6],['forgelow','FORGE LOW',5],['forgeclip','FORGE CLIP',5],['forgeclean','FORGE CLEAN',4],['forgelofi','FORGE LOFI',9],['forgeflange','FORGE FLANGE',7],['forgeinflate','FORGE INFLATE',5],['forgeott','FORGE OTT',9],['forgealter','FORGE ALTER',4],['forgetune','FORGE TUNE',6]]){
  await page.locator('[data-view="mixer"]').click();await page.locator('#mixerView [data-mixer-track]').first().locator('.insert-slot.empty [data-insert-slot]').first().click();
  await page.locator('#pluginSearch').fill(query);await page.locator(`[data-picker-load="${id}"]`).click();await page.locator('#modal').waitFor({state:'hidden'});
  const face=page.locator('#pluginFloat');await face.waitFor();
  const params=await face.locator(`[data-param^="${id}."]`).count();assert.ok(params>=controls,id+' shows its '+controls+' controls (found '+params+')');
  await page.screenshot({path:`${out}/${id}.png`});await page.locator('#pluginFloat [data-float-close]').click();
 }
 // Tab to Transient
 await page.locator('[data-view="arrange"]').click();
 await page.locator('#audioInput').setInputFiles(out+'/hits.wav');
 await page.waitForFunction(()=>document.querySelectorAll('.clip').length>0||document.querySelectorAll('[data-clip]').length>0,null,{timeout:20000});
 const toggle=page.locator('.tab-transient-toggle');await toggle.waitFor({state:'attached'});assert.equal(await toggle.getAttribute('aria-pressed'),'true');
 const read=()=>page.locator('#positionDisplay').textContent();
 await page.locator('body').click({position:{x:2,y:2}}).catch(()=>{});
 await page.evaluate(()=>document.activeElement?.blur?.());
 const start=await read();const seen=[start];
 for(let i=0;i<5;i++){await page.keyboard.press('Tab');await page.waitForTimeout(120);seen.push(await read());}
 await page.keyboard.press('Shift+Tab');await page.waitForTimeout(120);const back=await read();
 await page.screenshot({path:`${out}/tab.png`});
 console.log('positions',JSON.stringify(seen),'back',back);
 assert.ok(new Set(seen).size>=5,'Tab visits successive transients: '+JSON.stringify(seen));
 assert.equal(back,seen[seen.length-2]===seen[seen.length-1]?seen[seen.length-3]:seen[seen.length-2],'Shift+Tab goes back one transient');
 assert.deepEqual(errors,[]);console.log('PASS FORGE RIDE/LOW panels, Tab to Transient');
}finally{await browser.close();}
