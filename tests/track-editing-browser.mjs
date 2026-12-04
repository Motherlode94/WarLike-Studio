// Moving and editing clips and tracks with the mouse in Chromium, on the Drill demo session:
//  - a clip dropped on a track that cannot take it (drum pattern → melodic track) says why while dragging,
//    keeps its time, goes back exactly where it was and a message explains it;
//  - a clip still changes track when the track can take it (melodic → melodic), without changing its time;
//  - the track grip « ⠿ » is grabbed next to the glyph, not only on its 12 px; the track is reordered;
//  - the site-wide « Mises à jour en cours » notice no longer covers clips (it sits in the status bar);
//  - a clip still moves in time, is resized by its edge and opens in the Piano Roll by double-click.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const out='artifacts/track-editing';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:8765/?demo=drill');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 await page.waitForFunction(()=>document.querySelectorAll('[data-lane] [data-clip]').length>100);
 const lanes=await page.evaluate(()=>[...document.querySelectorAll('[data-lane]')].map(l=>l.dataset.lane));
 const where=id=>page.evaluate(id=>{const n=document.querySelector(`[data-clip="${id}"]`);return {lane:n.closest('[data-lane]').dataset.lane,left:n.style.left,width:n.style.width}},id);
 const clipOf=async(lane,i)=>{const c=page.locator(`[data-lane="${lane}"] [data-clip]`).nth(i);return {id:await c.getAttribute('data-clip'),box:await c.boundingBox()};};
 const laneMid=async lane=>{const r=await page.locator(`[data-lane="${lane}"]`).boundingBox();return r.y+r.height/2;};
 // 1. Drum pattern onto the 808 (melodic): refused, explained, back in place.
 {const {id,box}=await clipOf(lanes[0],2),before=await where(id),y=await laneMid(lanes[1]);
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2+20);await page.mouse.down();await page.mouse.move(box.x+box.width/2+14,y,{steps:10});
  const tip=await page.evaluate(()=>{const t=document.getElementById('clipMoveTip');return {text:t.textContent,refused:t.classList.contains('refused')}});
  assert.ok(tip.refused&&/^✕ 808 · SLIDES : un motif de batterie va sur une piste de batterie$/.test(tip.text),'the tip says why: '+JSON.stringify(tip));
  assert.match(await page.locator(`[data-lane="${lanes[1]}"]`).getAttribute('class'),/clip-drop-invalid/);
  await page.screenshot({path:out+'/refused.png'});
  await page.mouse.up();
  assert.deepEqual(await where(id),before,'the clip goes back exactly where it was (same track, same time)');
  assert.equal(await page.locator('#toast').textContent(),'Clip non déplacé vers 808 · SLIDES : un motif de batterie va sur une piste de batterie.');}
 // 2. Violin → piano: moves, time held.
 {const {id,box}=await clipOf(lanes[2],2),before=await where(id),y=await laneMid(lanes[3]);
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2+20);await page.mouse.down();await page.mouse.move(box.x+box.width/2+6,y,{steps:10});
  assert.match(await page.evaluate(()=>document.getElementById('clipMoveTip').textContent),/^→ PIANO · TENSION · .* · temps verrouillé$/);
  await page.mouse.up();const after=await where(id);
  assert.equal(after.lane,lanes[3],'melodic clip lands on the melodic track aimed at');assert.equal(after.left,before.left,'time held');}
 // 3. Move in time, resize by the right edge.
 {const {id,box}=await clipOf(lanes[3],4),before=await where(id);
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2+20);await page.mouse.down();await page.mouse.move(box.x+box.width*1.6,box.y+box.height/2+20,{steps:10});await page.mouse.up();
  const moved=await where(id);assert.ok(parseFloat(moved.left)>parseFloat(before.left),'moved later in time: '+before.left+' → '+moved.left);
  const r=await page.locator(`[data-clip="${id}"]`).boundingBox();
  await page.mouse.move(r.x+r.width-2,r.y+r.height/2);await page.mouse.down();await page.mouse.move(r.x+r.width+50,r.y+r.height/2,{steps:8});await page.mouse.up();
  assert.notEqual((await where(id)).width,moved.width,'resized by its right edge');}
 // 4. Track grip grabbed next to the glyph (9 px above, 3 px to its left).
 {const order=()=>page.evaluate(()=>[...document.querySelectorAll('#trackRows>[data-track]')].map(n=>n.dataset.track));
  const before=await order(),grip=await page.locator('#trackRows>[data-track]').nth(0).locator('.track-grip').boundingBox();
  assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.className,[grip.x-3,grip.y-9]),'track-grip','the grip is under the pointer next to the glyph');
  const rows=await page.evaluate(()=>[...document.querySelectorAll('#trackRows>[data-track]')].slice(0,4).map(n=>{const r=n.getBoundingClientRect();return r.top+r.height/2}));
  await page.mouse.move(grip.x-3,grip.y-9);await page.mouse.down();await page.mouse.move(grip.x-3,rows[3]-8,{steps:12});await page.mouse.up();
  const after=await order();assert.deepEqual(after.slice(0,3),[before[1],before[2],before[0]],'the first track moved below the third');}
 // 5. The update notice does not cover the clips any more.
 {const nb=await page.locator('.warlike-update-notice').boundingBox(),scroll=await page.locator('#timelineScroll').boundingBox();
  assert.ok(nb.y>=scroll.y+scroll.height-1,'the notice sits below the timeline: '+JSON.stringify([nb,scroll]));
  await page.locator('.warlike-update-notice>summary').click();assert.equal(await page.locator('.warlike-update-notice').getAttribute('open'),'','still opens on click');
  await page.locator('.warlike-update-notice>summary').click();}
 // 6. Double-click opens the clip in the Piano Roll.
 {const {box}=await clipOf(lanes[3],2);await page.mouse.dblclick(box.x+box.width/2,box.y+box.height/2+20);
  await page.locator('text=PIANO ROLL').first().waitFor();}
 await page.screenshot({path:out+'/piano-roll.png'});
 assert.deepEqual(errors,[]);
 console.log('track editing browser: PASS');
}finally{await browser.close();}
