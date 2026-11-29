// Edit-window view options in Chromium: track heights, playback follow, pointer-anchored zoom, clip mute.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage({viewport:{width:1600,height:950}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'load'});
 await page.locator('[data-session-tab="demos"]').click();
 await page.locator('#modal button',{hasText:'Trap VOX'}).first().click();
 await page.locator('.track-row .clip').first().waitFor({state:'visible',timeout:30000});
 await page.waitForTimeout(1500);
 const choose=(id,value)=>page.evaluate(([id,value])=>{const n=document.getElementById(id);n.value=value;n.dispatchEvent(new Event('change',{bubbles:true}));},[id,value]);
 const rowHeight=()=>page.evaluate(()=>Math.round(document.querySelector('.track-row').getBoundingClientRect().height));
 const scroll=()=>page.evaluate(()=>{const s=document.getElementById('timelineScroll'),l=document.getElementById('ruler'),p=document.getElementById('playhead');return {left:s.scrollLeft,width:s.clientWidth,label:l.offsetLeft,lane:l.clientWidth,playhead:parseFloat(p.style.left)};});

 // The options live in the Affichage menu of the Edit window.
 await page.locator('summary:visible',{hasText:/^\s*Affichage\s*$/}).click();
 assert.ok(await page.locator('#trackHeightSelect').isVisible(),'track height selector is in the Affichage menu');
 assert.ok(await page.locator('#scrollModeSelect').isVisible(),'scroll mode selector is in the Affichage menu');
 assert.equal(await page.locator('#scrollModeSelect').inputValue(),'page','Page scrolling is the default');
 await page.keyboard.press('Escape');

 // Track heights.
 const standard=await rowHeight();
 const heights={};
 for(const size of ['micro','small','medium','jumbo']){
  await choose('trackHeightSelect',size);await page.waitForTimeout(200);heights[size]=await rowHeight();
  const fit=await page.evaluate(()=>[...document.querySelectorAll('.track-row')].slice(0,9).every(row=>{const head=row.querySelector('.track-head').getBoundingClientRect();return [...row.querySelectorAll('[data-action=mute],[data-action=solo]')].every(b=>{const r=b.getBoundingClientRect();return r.width>=16&&r.top>=head.top-1&&r.bottom<=head.bottom+1&&r.right<=head.right+1;});}));
  assert.ok(fit,size+': Mute and Solo stay inside every track header');
  const clip=await page.evaluate(()=>{const c=document.querySelector('.track-row .clip').getBoundingClientRect(),l=document.querySelector('.track-row .track-lane').getBoundingClientRect();return c.top>=l.top&&c.bottom<=l.bottom+1&&c.height>l.height*.7;});
  assert.ok(clip,size+': clips fill their lane');
 }
 assert.deepEqual(heights,{micro:28,small:50,medium:78,jumbo:172});
 assert.ok(heights.medium<standard&&standard<heights.jumbo,'Standard sits between Medium and Jumbo');
 await choose('trackHeightSelect','micro');
 const visible=await page.evaluate(()=>{const s=document.getElementById('timelineScroll').getBoundingClientRect();return [...document.querySelectorAll('.track-row')].filter(r=>r.getBoundingClientRect().bottom<=s.bottom).length;});
 assert.equal(visible,await page.locator('.track-row').count(),'Micro shows the whole session without vertical scrolling');
 await page.locator('.track-lane').first().click({position:{x:30,y:8}});
 await page.keyboard.press('Control+ArrowDown');await page.waitForTimeout(150);
 assert.equal(await rowHeight(),50,'Ctrl+Down makes tracks taller');
 await page.keyboard.press('Control+ArrowUp');await page.waitForTimeout(150);
 assert.equal(await rowHeight(),28,'Ctrl+Up makes tracks shorter');
 assert.equal(await page.evaluate(()=>localStorage.getItem('warlike.trackHeight')),'micro','the height is remembered');
 await choose('trackHeightSelect','small');

 // Ctrl+wheel zooms around the pointer.
 const before=await scroll();
 await page.mouse.move(1000,500);await page.keyboard.down('Control');
 for(let i=0;i<14;i++){await page.mouse.wheel(0,-200);await page.waitForTimeout(60);}
 await page.keyboard.up('Control');await page.waitForTimeout(200);
 const zoomed=await scroll(),box=await page.locator('#timelineScroll').boundingBox(),pointer=1000-box.x;
 assert.ok(zoomed.lane>before.lane*3,'Ctrl+wheel zooms the timeline in');
 const timeBefore=(before.left+pointer-before.label)/before.lane,timeAfter=(zoomed.left+pointer-zoomed.label)/zoomed.lane;
 assert.ok(Math.abs(timeBefore-timeAfter)<.004,'the bar under the pointer stays under the pointer');

 // Page scrolling follows the playhead.
 await page.evaluate(()=>{document.getElementById('timelineScroll').scrollLeft=0;});
 await page.locator('#rewind').click();await page.waitForTimeout(700);
 await page.locator('#play').click();await page.waitForTimeout(9000);
 const playing=await scroll();
 assert.ok(playing.left>0,'the view pages forward during playback');
 assert.ok(playing.playhead>=playing.left+playing.label-2&&playing.playhead<=playing.left+playing.width+2,'the playhead stays on screen');
 await page.locator('#stop').click();

 // None leaves the view alone.
 await choose('scrollModeSelect','none');
 await page.locator('#rewind').click();await page.evaluate(()=>{document.getElementById('timelineScroll').scrollLeft=0;});await page.waitForTimeout(700);
 await page.locator('#play').click();await page.waitForTimeout(6000);
 assert.equal((await scroll()).left,0,'with scrolling off the view does not move');
 await page.locator('#stop').click();await choose('scrollModeSelect','page');
 await page.locator('#zoomFit').evaluate(n=>n.click());await page.waitForTimeout(300);

 // Clip mute.
 const clip=page.locator('.track-row .clip').nth(1),id=await clip.getAttribute('data-clip');
 await clip.click();await page.keyboard.press('Control+m');await page.waitForTimeout(300);
 const muted=page.locator(`[data-clip="${id}"]`);
 assert.match(await muted.getAttribute('class'),/\bmuted\b/,'Ctrl+M mutes the selected clip');
 assert.match(await muted.getAttribute('aria-label'),/muté/);
 await muted.click({button:'right'});
 assert.equal(await page.locator('[data-context-action="clip-mute"] span').innerText(),'Réactiver le clip');
 await page.locator('[data-context-action="clip-mute"]').click();await page.waitForTimeout(300);
 assert.doesNotMatch(await page.locator(`[data-clip="${id}"]`).getAttribute('class'),/\bmuted\b/,'the context menu unmutes it');
 await page.locator(`[data-clip="${id}"]`).click();await page.keyboard.press('Control+m');await page.waitForTimeout(200);
 await page.keyboard.press('Control+z');await page.waitForTimeout(300);
 assert.doesNotMatch(await page.locator(`[data-clip="${id}"]`).getAttribute('class'),/\bmuted\b/,'undo restores the clip');
 assert.deepEqual(errors,[],'no page error');
 console.log('PASS view options: heights '+JSON.stringify(heights)+', follow at '+playing.left+' px, zoom anchored, clip mute');
}finally{await browser.close();}
