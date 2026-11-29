// Drag and drop in Chromium: browser items, session clips and inserts, with real mouse drags.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1600,height:950}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'load'});
 await page.locator('[data-session-tab="demos"]').click();
 await page.locator('#modal button',{hasText:'Trap VOX'}).first().click();
 await page.locator('.track-row .clip').first().waitFor({state:'visible',timeout:30000});
 await page.waitForTimeout(1500);
 // Small tracks keep the whole session on screen for the drags.
 await page.evaluate(()=>{const n=document.getElementById('trackHeightSelect');n.value='small';n.dispatchEvent(new Event('change',{bubbles:true}));});
 const toast=()=>page.locator('#toast').innerText();
 const rows=()=>page.locator('#trackRows .track-row');
 const strip=i=>page.locator('#mixerView [data-mixer-track]').nth(i);
 const inserts=i=>strip(i).evaluate(n=>[...n.querySelectorAll('.insert-slot')].map(s=>s.querySelector('[data-insert-open]')?.dataset.insertOpen.split('__')[0]||'-').join(' '));
 // A drag driven step by step, so the hint and the target can be read before the drop.
 async function drag(source,target,{position,hold=0,alt=false,read}={}){
  await source.scrollIntoViewIfNeeded();const from=await source.boundingBox(),to=await target.boundingBox();
  const x=to.x+(position?.x??to.width/2),y=to.y+(position?.y??to.height/2);
  await page.mouse.move(from.x+Math.min(20,from.width/2),from.y+from.height/2);await page.mouse.down();
  await page.mouse.move(from.x+Math.min(20,from.width/2)+12,from.y+from.height/2+8,{steps:3});
  if(alt)await page.keyboard.down('Alt');
  await page.mouse.move(x,y,{steps:8});await page.mouse.move(x+1,y,{steps:2});
  await page.waitForTimeout(Math.max(120,hold));
  const seen=read?await read():null;
  await page.mouse.up();if(alt)await page.keyboard.up('Alt');await page.waitForTimeout(500);return seen;
 }
 await page.locator('#showSoundList').click();await page.waitForTimeout(400);
 const effect=id=>page.locator(`[data-open-fx="${id}"]:visible`).first();

 // Effect from the browser to a track: first free insert, plugin window opens.
 const hint=await drag(effect('prism'),rows().nth(1).locator('.track-lane'),{position:{x:300,y:30},read:async()=>({text:await page.locator('.dnd-hint').innerText(),target:await page.locator('.dnd-target').count(),kind:await page.evaluate(()=>document.body.dataset.dnd)})});
 assert.deepEqual([hint.target,hint.kind],[1,'effect'],'the track under the pointer is highlighted during the drag');
 assert.match(hint.text,/Insérer PRISM en [A-L]/,'the hint names the insert before the drop');
 assert.match(await toast(),/PRISM · insert [A-L]/);
 assert.match(await page.locator('.floating-plugin:visible h2').first().innerText(),/PRISM/,'the plugin opens after the drop');
 assert.equal(await page.locator('.dnd-hint').isVisible(),false,'the hint disappears after the drop');
 assert.equal(await page.evaluate(()=>document.body.dataset.dnd),undefined);
 await page.keyboard.press('Escape');

 // Instrument to the empty space: new track.
 const instrument=page.locator('[data-instrument]:visible').nth(3),type=await instrument.getAttribute('data-instrument');
 const before=await rows().count();
 await page.evaluate(()=>{const s=document.getElementById('timelineScroll');s.scrollTop=s.scrollHeight;});
 await drag(instrument,page.locator('.timeline-empty'));
 assert.equal(await rows().count(),before+1,'dropping an instrument below the tracks creates a track');
 assert.match(await toast(),/créée/);
 await page.evaluate(()=>{document.getElementById('timelineScroll').scrollTop=0;});

 // Instrument on an instrument track: sound replaced, clips kept.
 const third=rows().nth(2),clipsBefore=await third.locator('.clip').count();
 await drag(instrument,third.locator('.track-head'),{position:{x:150,y:12}});
 assert.match(await toast(),/notes conservées/);
 assert.equal(await third.locator('.clip').count(),clipsBefore,'the clips stay on the track');
 // Refused on an audio track: nothing changes and the hint says why.
 const audioRow=page.locator('#trackRows .track-row:has(.track-controls select)').first();
 const refused=await drag(instrument,audioRow.locator('.track-lane'),{position:{x:200,y:20},read:async()=>({text:await page.locator('.dnd-hint').innerText(),refused:await page.locator('.dnd-refused').count()})});
 assert.equal(refused.refused,1);assert.match(refused.text,/piste instrument/);
 assert.equal(await rows().count(),before+1);

 // Clip from the session list to another instrument track, at the bar under the pointer.
 await page.locator('#showTrackList').click();await page.waitForTimeout(300);
 // A clip of the third track (a note clip) goes to the fourth track, another instrument.
 const sourceTrack=await rows().nth(2).getAttribute('data-track'),listed=page.locator(`[data-sidebar-clip][data-sidebar-track="${sourceTrack}"]`).first(),target=rows().nth(3),lane=target.locator('.track-lane');
 const sessionBars=Number(await page.locator('#bars').inputValue());
 const count=await target.locator('.clip').count(),box=await lane.boundingBox();
 // A full song is wider than the window: the drop goes 500 px into the lane, which is on screen.
 const dropX=500,landing=Math.floor(Math.round(dropX/box.width*sessionBars*16)/16)+1;
 const marker=await drag(listed,lane,{position:{x:dropX,y:30},hold:200,read:async()=>({shown:await page.locator('.dnd-marker').isVisible(),hint:await page.locator('.dnd-hint').innerText()})});
 assert.equal(marker.shown,true,'a marker shows where the clip will land: '+marker.hint);
 assert.equal(await target.locator('.clip').count(),count+1,'the clip is copied onto the track');
 assert.match(await toast(),new RegExp('placé sur .* mesure '+landing+'\\.'),'the clip lands on the bar under the pointer: '+landing);
 await page.keyboard.press('Control+z');await page.waitForTimeout(400);
 assert.equal(await target.locator('.clip').count(),count,'one undo removes the dropped clip');

 // Holding a drag over the Mix tab brings the mixer forward (FL Studio window buttons).
 await page.locator('#showSoundList').click();await page.waitForTimeout(300);
 {
  const source=effect('echo');await source.scrollIntoViewIfNeeded();const from=await source.boundingBox(),tab=await page.locator('[data-view="mixer"]').boundingBox();
  await page.mouse.move(from.x+20,from.y+from.height/2);await page.mouse.down();await page.mouse.move(from.x+32,from.y+from.height/2+8,{steps:3});
  await page.mouse.move(tab.x+tab.width/2,tab.y+tab.height/2,{steps:8});await page.mouse.move(tab.x+tab.width/2+1,tab.y+tab.height/2);
  await page.waitForTimeout(900);
  assert.equal(await page.evaluate(()=>document.body.dataset.studioView),'mixer','the Mix window comes to the front during the drag');
  // Still dragging: drop on a precise empty insert of the fifth strip.
  const empty=strip(4).locator('.insert-slot.empty').first(),letter=await empty.locator('span').first().innerText(),to=await empty.boundingBox();
  await page.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:8});await page.mouse.move(to.x+to.width/2+1,to.y+to.height/2);
  await page.mouse.up();await page.waitForTimeout(600);
  assert.match(await toast(),new RegExp('ECHO · insert '+letter),'the effect lands in the insert it was dropped on');
  await page.keyboard.press('Escape');
 }

 // Insert dragged to another strip moves; Alt copies.
 const sourceInserts=await inserts(0),destInserts=await inserts(5);
 const moved=sourceInserts.split(' ')[0];assert.notEqual(moved,'-');
 await drag(strip(0).locator('[data-insert-open]').first(),strip(5).locator('.insert-slot.empty').first());
 assert.match(await toast(),/déplacé sur/);
 assert.equal((await inserts(0)).split(' ')[0],'-','the source insert is empty after a move');
 assert.equal((await inserts(5)).split(' ').filter(x=>x===moved).length,destInserts.split(' ').filter(x=>x===moved).length+1);
 await page.keyboard.press('Escape');
 await page.keyboard.press('Control+z');await page.waitForTimeout(400);
 assert.equal(await inserts(0),sourceInserts,'undo puts the insert back');
 await drag(strip(0).locator('[data-insert-open]').first(),strip(5).locator('.insert-slot.empty').first(),{alt:true});
 assert.match(await toast(),/copié sur/);
 assert.equal(await inserts(0),sourceInserts,'Alt keeps the source insert');
 await page.keyboard.press('Escape');

 // The Master rack is not a drop target.
 const master=await drag(effect('prism'),page.locator('.mixer-master .insert-slot').first(),{read:()=>page.locator('.dnd-hint').innerText()});
 assert.match(master,/Master Rack/);


 // A preset dragged from the browser: the effect is inserted with that setting.
 await page.locator('[data-view="arrange"]').click();await page.waitForTimeout(400);
 const presets=page.locator('[data-browser-presets="prism"]');await presets.scrollIntoViewIfNeeded();
 await presets.locator(':scope > summary').click();await presets.locator('details details > summary').first().click();
 const preset=presets.locator('.sidebar-preset:visible').first(),presetName=await preset.innerText();
 const presetHint=await drag(preset,rows().nth(4).locator('.track-lane'),{position:{x:200,y:20},hold:200,read:()=>page.locator('.dnd-hint').innerText()});
 assert.match(presetHint,new RegExp('Insérer PRISM en [A-L] · .* · preset « '+presetName+' »'));
 assert.match(await toast(),new RegExp('PRISM · '+presetName+' · insert [A-L]'));
 await page.keyboard.press('Escape');
 // An instrument preset on a track that already plays this instrument only loads the sound.
 const sounds=page.locator('[data-browser-presets="piano"]');await sounds.scrollIntoViewIfNeeded();
 await sounds.locator(':scope > summary').click();await sounds.locator('details details > summary').first().click();
 const sound=sounds.locator('.sidebar-preset:visible').first(),soundName=await sound.innerText();
 const pianoRow=page.locator('#trackRows .track-row',{has:page.locator('.track-subtitle',{hasText:/GRAND/})}).first();
 await drag(sound,pianoRow.locator('.track-head'),{position:{x:150,y:12},hold:150});
 assert.equal(await toast(),soundName+' appliqué à '+(await pianoRow.locator('.track-title').innerText())+'.');
 await page.keyboard.press('Escape');

 // FL layout: holding a sound over the Channel Rack button opens the rack; dropping in the rack adds a channel.
 await page.evaluate(()=>{const n=document.getElementById('studioLayoutProfile');n.selectedIndex=1;n.dispatchEvent(new Event('change',{bubbles:true}));});await page.waitForTimeout(700);
 assert.equal(await page.evaluate(()=>document.body.dataset.layoutProfile),'fl');
 {
  const move=async(box,dx=0)=>{await page.mouse.move(box.x+box.width/2+dx,box.y+box.height/2,{steps:8});await page.mouse.move(box.x+box.width/2+dx+1,box.y+box.height/2);};
  const source=page.locator('[data-instrument="bass"]:visible').first();await source.scrollIntoViewIfNeeded();const from=await source.boundingBox();
  await page.mouse.move(from.x+15,from.y+from.height/2);await page.mouse.down();await page.mouse.move(from.x+27,from.y+from.height/2+8,{steps:3});
  await move(await page.locator('[data-fl-window="rack"]').boundingBox());await page.waitForTimeout(900);
  await page.locator('.fl-rack-window .rack-channel').first().waitFor({state:'visible'});
  const channels=await page.locator('.rack-channel').count();
  await move(await page.locator('.fl-rack-window .rack-toolbar').first().boundingBox());await page.waitForTimeout(200);
  assert.match(await page.locator('.dnd-hint').innerText(),/Ajouter un canal/);
  await page.mouse.up();await page.waitForTimeout(700);
  assert.equal(await page.locator('.rack-channel').count(),channels+1,'the rack gains a channel');
  assert.match(await toast(),/^Canal .* créé\.$/);
  // Another instrument on an existing channel replaces its sound and keeps the notes.
  const piano=page.locator('[data-instrument="piano"]:visible').first();await piano.scrollIntoViewIfNeeded();const p=await piano.boundingBox();
  await page.mouse.move(p.x+15,p.y+p.height/2);await page.mouse.down();await page.mouse.move(p.x+27,p.y+p.height/2+8,{steps:3});
  await move(await page.locator('.rack-channel').nth(1).locator('.rack-channel-name').boundingBox());await page.waitForTimeout(200);
  assert.match(await page.locator('.dnd-hint').innerText(),/Remplacer l’instrument de .* notes conservées/);
  await page.mouse.up();await page.waitForTimeout(700);
  assert.match(await page.locator('.rack-channel').nth(1).locator('.rack-channel-name small').innerText(),/GRAND/,'the channel shows its new instrument');
 }
 assert.deepEqual(errors,[],'no page error');
 console.log('PASS drag and drop: effect to track and to insert, instrument to new and existing track, session clip to the bar under the pointer, spring-loaded Mix tab, insert move / Alt copy, refusals, effect and instrument presets, Channel Rack');
}finally{await browser.close();}
