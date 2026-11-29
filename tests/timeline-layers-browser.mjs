// Playback smoothness guard: clip previews must not each become a compositor layer.
// With one drawn <canvas> per clip, a full-song demo had about 400 layers and the Edit window stuttered while playing.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1500,height:950}}),page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 await page.locator('[data-session-tab="demos"]').click();await page.locator('#modal button',{hasText:/^Trap VOX/}).first().click();
 await page.waitForFunction(()=>!document.getElementById('modal').open,null,{timeout:60000});
 await page.waitForFunction(()=>{const c=[...document.querySelectorAll('[data-clip-canvas]')];return c.length>50&&c.every(x=>x.style.backgroundImage.startsWith('url('));},null,{timeout:30000});
 const clips=await page.evaluate(()=>{const c=[...document.querySelectorAll('[data-clip-canvas]')];return {count:c.length,pictures:new Set(c.map(x=>x.style.backgroundImage)).size};});
 assert.ok(clips.count>100,'a full song: '+clips.count+' clips');assert.ok(clips.pictures>10,'clips show their own preview: '+clips.pictures+' different pictures');
 const cdp=await context.newCDPSession(page);await cdp.send('DOM.enable');await cdp.send('LayerTree.enable');
 const layers=await new Promise(resolve=>{cdp.on('LayerTree.layerTreeDidChange',e=>{if(e.layers)resolve(e.layers);});setTimeout(()=>resolve(null),6000);});
 assert.ok(layers,'layer tree received');
 assert.ok(layers.length<clips.count/2,'far fewer compositor layers than clips: '+layers.length+' layers for '+clips.count+' clips');
 // The picture follows an edit: muting notes changes nothing here, but a different zoom redraws at the new size.
 const before=await page.evaluate(()=>document.querySelector('[data-clip-canvas]').style.backgroundImage.length);
 await page.locator('#zoomIn').evaluate(n=>n.click());await page.waitForTimeout(600);
 const after=await page.evaluate(()=>{const c=document.querySelector('[data-clip-canvas]');return {length:c.style.backgroundImage.length,ok:c.style.backgroundImage.startsWith('url(')};});
 assert.ok(after.ok&&after.length!==before,'previews are redrawn at the new zoom');
 assert.deepEqual(errors,[]);
 console.log('timeline layers browser test passed · '+layers.length+' layers for '+clips.count+' clips');
}finally{await browser.close();}
