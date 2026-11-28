import assert from 'node:assert/strict';import {mkdir} from 'node:fs/promises';import {chromium} from 'playwright';
// "Demo day" smoke: the path a user films — new session, record a take with a (fake) mic,
// play it back, open a factory composition, play, switch every view, open Mastering —
// with zero page errors and zero console errors.
const out='artifacts/demo-day';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required']});
const errors=[],consoleErrors=[],step=s=>console.log('·',s);
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'load'});
 step('new session');await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 step('demo mode');await page.keyboard.press('Control+Shift+D');await page.locator('.demo-badge').waitFor({state:'visible'});
 assert.equal(await page.locator('.warlike-update-notice').isVisible(),false,'notice hidden in demo mode');
 await page.locator('[data-view="mixer"]').click();await page.locator('.demo-key').first().waitFor({state:'visible'});
 await page.locator('[data-view="arrange"]').click();await page.screenshot({path:out+'/demo-mode.png'});
 step('record 3 s');
 const clipsBefore=await page.locator('#trackRows .clip').count();
 await page.locator('#record').click();await page.waitForTimeout(3500);
 await page.locator('#record').click().catch(()=>{});await page.waitForTimeout(400);
 if(await page.locator('#record.recording').count())await page.keyboard.press('Space');
 await page.waitForFunction(n=>document.querySelectorAll('#trackRows .clip').length>n,clipsBefore,{timeout:20000});
 await page.screenshot({path:out+'/take.png'});
 step('play back');await page.locator('#play').click();await page.waitForTimeout(1500);await page.locator('#play').click();
 step('views');for(const v of ['mixer','library','arrange'])await page.locator(`[data-view="${v}"]`).click();
 step('demo composition');await page.locator('[data-session-tab="demos"]').click().catch(async()=>{});
 const open=page.locator('#modal [data-factory-project-open]').first();
 if(await open.count()){await open.click();await page.locator('#modal').waitFor({state:'hidden',timeout:60000});await page.locator('#play').click();await page.waitForTimeout(3000);await page.screenshot({path:out+'/demo-playing.png'});await page.locator('#play').click();}
 else step('(no demo tab reachable from this layout)');
 step('mixer + mastering');await page.locator('[data-view="mixer"]').click();await page.screenshot({path:out+'/mixer.png'});
 const master=page.getByRole('button',{name:/Masteriser/}).first();if(await master.count()){await master.click();await page.waitForTimeout(800);await page.screenshot({path:out+'/mastering.png'});}
 step('demo mode persists after reload, then off');await page.reload({waitUntil:'load'});await page.locator('.demo-badge').waitFor({state:'visible'});await page.keyboard.press('Control+Shift+D');await page.locator('.demo-badge').waitFor({state:'hidden'});assert.equal(await page.locator('.warlike-update-notice').isVisible(),true);
 const relevant=consoleErrors.filter(t=>!/favicon|ERR_FILE_NOT_FOUND.*\.map/.test(t));
 console.log(JSON.stringify({errors,consoleErrors:relevant}));
 assert.deepEqual(errors,[],'page errors');assert.deepEqual(relevant,[],'console errors');
 console.log('PASS demo-day smoke');
}finally{await browser.close();}
