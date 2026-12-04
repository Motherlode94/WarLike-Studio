import assert from 'node:assert/strict';import {mkdir} from 'node:fs/promises';import {chromium} from 'playwright';
// The microphone return avoids the processed graph; FORGE TUNE remains enabled
// for session playback. Actual impulse timing is checked by live-session-browser.
const out='artifacts/low-latency';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 await page.locator('[data-view="mixer"]').click();await page.locator('#mixerView [data-mixer-track]').first().locator('.insert-slot.empty [data-insert-slot]').first().click();
 await page.locator('#pluginSearch').fill('FORGE TUNE');await page.locator('[data-picker-load="forgetune"]').click();await page.locator('#modal').waitFor({state:'hidden'});
 await page.locator('#pluginFloat [data-float-close]').click();await page.locator('[data-view="arrange"]').click();
 {const w=page.locator('.reference-window-menu');if(await w.count()&&!(await w.evaluate(el=>el.open)))await w.locator(':scope > summary').click();await page.locator('#recordWorkspaceToggle').click();}
 const menu=page.locator('.record-advanced-menu');if(await menu.count()&&!(await menu.evaluate(el=>el.open)))await menu.locator('summary').click();
 await page.locator('#recordWorkspaceMic').click();await page.locator('#inputMonitor').waitFor({state:'visible'});await page.locator('#inputMonitor').check();
 await page.locator('#saveAudioSetup').click();await page.locator('#modal').waitFor({state:'hidden'});
 const toasts=[];await page.exposeFunction('__toast',t=>toasts.push(t));
 await page.evaluate(()=>{const el=document.getElementById('toast');new MutationObserver(()=>window.__toast(el.textContent)).observe(el,{childList:true,characterData:true,subtree:true});});
 await page.locator('#record').click();await page.waitForTimeout(2500);await page.locator('#record').click().catch(()=>{});
 await page.waitForFunction(()=>document.querySelectorAll('#trackRows .clip').length>0,null,{timeout:20000});
 const llm=toasts.find(t=>/Retour casque direct actif/.test(t));assert.ok(llm&&/navigateur/.test(llm),'Direct-return toast: '+JSON.stringify(toasts));
 await page.locator('[data-view="mixer"]').click();
 const still=await page.locator('#mixerView [data-mixer-track]').first().locator('[data-insert-open="forgetune"]').count();assert.equal(still,1,'FORGE TUNE still on the track');
 await page.screenshot({path:out+'/after.png'});
 assert.deepEqual(errors,[]);console.log('PASS low latency monitoring:',llm);
}finally{await browser.close();}
