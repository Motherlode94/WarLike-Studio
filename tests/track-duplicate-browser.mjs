// Duplicating a track from its context menu and with Alt+Shift+D through the Duplicate dialog: the copy lands
// under the source, keeps what was ticked with fresh ids, is selected, and Undo removes it. The dialog
// remembers its choices and can make several copies at once.
import assert from 'node:assert/strict';import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'load'});
 await page.locator('[data-session-tab="create"]').click();
 await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 const p=await page.evaluate(async()=>{const {createFactorySession}=await import('/content.js');return createFactorySession('nocturne');});
 await page.locator('#projectInput').setInputFiles({name:'dup.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project:p,masterVolume:-9,assets:[]}))});
 await page.waitForFunction(()=>document.getElementById('toast').textContent.includes('Projet importé et sauvegardé.'));
 const heads=page.locator('#trackRows [data-select-track]'),before=await heads.count(),clips=await page.locator('#trackRows [data-clip]').count();
 const source=p.tracks[0];
 const confirm=async()=>{await page.locator('#duplicateTrackForm').waitFor({state:'visible'});await page.keyboard.press('Enter');await page.locator('#modal').waitFor({state:'hidden'});};
 await heads.first().click({button:'right'});await page.locator('[data-context-action="track-duplicate"]').click();await confirm();
 await page.waitForFunction(n=>document.querySelectorAll('#trackRows [data-select-track]').length===n,before+1);
 const names=await page.locator('#trackRows [data-track]').evaluateAll(rows=>rows.map(r=>r.dataset.track));
 assert.equal(names[0],source.id,'source stays first');assert.notEqual(names[1],source.id,'copy has its own id');
 assert.equal(await page.locator(`#trackRows [data-track="${names[1]}"] [data-clip]`).count(),await page.locator(`#trackRows [data-track="${source.id}"] [data-clip]`).count(),'copy keeps every clip');
 assert.ok(await page.locator('#toast').textContent().then(t=>t.includes('copie')));
 // Keyboard shortcut duplicates the selected track (the copy).
 await page.keyboard.press('Alt+Shift+D');await confirm();
 await page.waitForFunction(n=>document.querySelectorAll('#trackRows [data-select-track]').length===n,before+2);
 assert.ok(await page.locator('#toast').textContent().then(t=>t.includes('copie 2')),'second copy numbered');
 const ids=await page.locator('#trackRows [data-clip]').evaluateAll(n=>n.map(e=>e.dataset.clip));
 assert.equal(new Set(ids).size,ids.length,'clip ids are unique');assert.ok(ids.length>clips);
 await page.locator('#undo').click();await page.locator('#undo').click();
 assert.equal(await heads.count(),before,'undo removes the copies');
 // From the timeline lane too (empty area of a track, where a right-click lands most often).
 const lane=page.locator('#trackRows [data-lane]').first(),box=await lane.boundingBox();
 await page.mouse.click(box.x+box.width-4,box.y+box.height/2,{button:'right'});await page.locator('[data-context-action="lane-duplicate-track"]').click();
 // Two empty copies: clips unticked, count 2. One Undo removes both.
 await page.locator('#duplicateTrackForm').waitFor({state:'visible'});
 await page.locator('#duplicateTrackForm [name=clips]').uncheck();await page.locator('#duplicateTrackForm [name=count]').fill('2');
 await page.locator('#confirmDuplicateTrack').click();
 await page.waitForFunction(n=>document.querySelectorAll('#trackRows [data-select-track]').length===n,before+2);
 const rows=await page.locator('#trackRows [data-track]').evaluateAll(r=>r.map(x=>x.dataset.track));
 for(const id of rows.slice(1,3))assert.equal(await page.locator(`#trackRows [data-track="${id}"] [data-clip]`).count(),0,'copies without clips');
 assert.ok(await page.locator('#toast').textContent().then(t=>t.includes('2 fois')));
 await page.locator('#undo').click();assert.equal(await heads.count(),before,'one undo for the batch');
 // The dialog remembers the last choice.
 await page.keyboard.press('Alt+Shift+D');await page.locator('#duplicateTrackForm').waitFor({state:'visible'});
 assert.equal(await page.locator('#duplicateTrackForm [name=clips]').isChecked(),false,'choice remembered');
 await page.locator('#cancelDuplicateTrack').click();assert.equal(await heads.count(),before,'cancel duplicates nothing');
 assert.deepEqual(errors,[]);console.log('PASS: Duplicate dialog from the menus and Alt+Shift+D, parts, several copies, remembered choice, undo');
}finally{await browser.close();}
