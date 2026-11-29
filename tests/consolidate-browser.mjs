import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';import {chromium} from 'playwright';
// Consolidate Clip (Pro Tools Alt+Maj+3): split a clip in two, select both, consolidate → one
// new file clip spanning both; Undo restores the two original clips.
const out='artifacts/consolidate';await mkdir(out,{recursive:true});
const sr=48000,n=sr*2,data=new Int16Array(n);for(const t of [.25,.75,1.25,1.5]){const s=Math.floor(t*sr);for(let i=0;i<.2*sr&&s+i<n;i++)data[s+i]+=Math.round(12000*Math.sin(2*Math.PI*180*i/sr)*Math.exp(-i/(.04*sr)));}
const wav=Buffer.alloc(44+n*2);wav.write('RIFF',0);wav.writeUInt32LE(36+n*2,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(sr,24);wav.writeUInt32LE(sr*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(n*2,40);Buffer.from(data.buffer).copy(wav,44);
await writeFile(out+'/hits.wav',wav);
const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 await page.locator('#audioInput').setInputFiles(out+'/hits.wav');await page.locator('#trackRows .clip').first().waitFor();
 const clips=()=>page.locator('#trackRows .clip');
 // Split in the middle with Tab-to-transient + "Couper au curseur".
 await page.keyboard.press('Tab');await page.keyboard.press('Tab');
 await page.locator('.studio-edit-options summary').click();await page.getByRole('button',{name:/Couper au curseur/}).click();
 await page.waitForFunction(()=>document.querySelectorAll('#trackRows .clip').length===2);
 await page.keyboard.press('Escape');
 // Select both: click first, Ctrl+click second.
 await clips().nth(0).click({position:{x:8,y:40}});await clips().nth(1).click({position:{x:8,y:40},modifiers:['Control']});
 await page.screenshot({path:out+'/before.png'});await page.keyboard.press('Alt+Shift+Digit3');await page.waitForTimeout(1500);console.log('toast',await page.locator('#toast').textContent(),await clips().count(),await page.locator('#trackRows .clip.selected,#trackRows .clip.multi-selected').count());
 await page.waitForFunction(()=>document.querySelectorAll('#trackRows .clip').length===1&&/consolidé/.test(document.querySelector('#trackRows .clip').textContent),null,{timeout:20000});
 await page.screenshot({path:out+'/after.png'});
 const toast=await page.locator('#toast').textContent();assert.match(toast,/2 clip\(s\) → 1 fichier/,toast);
 await page.keyboard.press('Control+z');await page.waitForFunction(()=>document.querySelectorAll('#trackRows .clip').length===2);
 assert.deepEqual(errors,[]);console.log('PASS consolidate: 2 clips → 1 file, undo restores',toast);
}finally{await browser.close();}
