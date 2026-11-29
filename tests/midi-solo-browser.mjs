// MIDI file export / import and Solo Safe in Chromium.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import { chromium } from 'playwright';
import {decodeMidi} from '../dist/midi-file.js';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1600,height:950},acceptDownloads:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'load'});
 await page.locator('[data-session-tab="demos"]').click();
 await page.locator('#modal button',{hasText:'Trap VOX'}).first().click();
 await page.locator('.track-row .clip').first().waitFor({state:'visible',timeout:30000});await page.waitForTimeout(1500);
 await page.evaluate(()=>{const n=document.getElementById('trackHeightSelect');n.value='micro';n.dispatchEvent(new Event('change',{bubbles:true}));});
 const toast=()=>page.locator('#toast').innerText();
 const menu=async(button,group,item)=>{await page.locator('#'+button).click();await page.getByRole('menuitem',{name:group}).click();await page.getByRole('menuitem',{name:item}).click();};

 // Export: instrument and drum tracks, session tempo.
 const [download]=await Promise.all([page.waitForEvent('download'),menu('fileMenuBtn','Import / Export','Exporter MIDI (.mid)')]);
 assert.match(download.suggestedFilename(),/\.mid$/);
 const bytes=await readFile(await download.path()),midi=decodeMidi(bytes);
 assert.equal(midi.bpm,138,'the file carries the session tempo');
 assert.equal(midi.tracks.length,6,'the six instrument tracks of the demo are exported, audio and buses are not');
 assert.equal(midi.tracks[0].drums,true);assert.ok(midi.tracks.every(t=>t.notes.length>0));
 const bars=Number(await page.locator('#bars').inputValue());
 assert.ok(bars>=76,'the demo is a full song');
 assert.ok(Math.max(...midi.tracks.flatMap(t=>t.notes.map(n=>n.step+n.len)))<=bars*16+.01,'notes stay inside the session');
 assert.match(await toast(),/MIDI exporté · 6 pistes · 138 BPM/);

 // Import the same file: one new track per MIDI track, notes kept.
 const rows=()=>page.locator('#trackRows .track-row'),before=await rows().count(),clips=await page.locator('#trackRows .clip').count();
 await page.locator('#midiInput').setInputFiles({name:'reprise.mid',mimeType:'audio/midi',buffer:bytes});
 await page.waitForFunction(()=>/MIDI importé|impossible|pas un fichier/.test(document.querySelector('#toast').textContent));
 assert.match(await toast(),/MIDI importé · 6 clips · 6 nouvelles pistes/);
 assert.equal(await rows().count(),before+6);assert.equal(await page.locator('#trackRows .clip').count(),clips+6);
 const again=await Promise.all([page.waitForEvent('download'),menu('fileMenuBtn','Import / Export','Exporter MIDI (.mid)')]).then(async([d])=>decodeMidi(await readFile(await d.path())));
 assert.equal(again.tracks.length,12);
 for(let i=0;i<6;i++)assert.equal(again.tracks[6+i].notes.length,midi.tracks[i].notes.length,'track '+(i+1)+' comes back with every note');
 assert.deepEqual(again.tracks[7].notes.map(n=>[n.midi,n.step,n.len]),midi.tracks[1].notes.map(n=>[n.midi,n.step,n.len]),'pitches, positions and lengths survive the round trip');
 await page.keyboard.press('Control+z');await page.waitForTimeout(500);
 assert.equal(await rows().count(),before,'one undo removes the whole import');
 // A file that is not MIDI is refused.
 await page.locator('#midiInput').setInputFiles({name:'faux.mid',mimeType:'audio/midi',buffer:Buffer.from('RIFF0000WAVEfmt ')});
 await page.waitForFunction(()=>/pas un fichier MIDI/.test(document.querySelector('#toast').textContent));
 assert.equal(await rows().count(),before);

 // Solo Safe: Ctrl-click a Solo button.
 const solo=i=>rows().nth(i).locator('[data-action=solo]');
 await solo(3).click({modifiers:['Control']});await page.waitForTimeout(300);
 assert.match(await solo(3).getAttribute('class'),/solo-safe/);assert.match(await toast(),/Solo Safe/);
 await solo(0).click();await page.waitForTimeout(300);
 assert.equal(await solo(0).getAttribute('aria-pressed'),'true');assert.equal(await solo(3).getAttribute('aria-pressed'),'false','a safed track is not soloed itself');
 await page.locator('[data-view="mixer"]').click();await page.waitForTimeout(400);
 assert.match(await page.locator('#mixerView [data-mixer-track]').nth(3).locator('[data-solo]').getAttribute('class'),/solo-safe/,'the mixer shows the same state');
 await page.locator('#mixerView [data-mixer-track]').nth(3).locator('[data-solo]').click({modifiers:['Control']});await page.waitForTimeout(300);
 assert.doesNotMatch(await page.locator('#mixerView [data-mixer-track]').nth(3).locator('[data-solo]').getAttribute('class'),/solo-safe/,'Ctrl-click again removes Solo Safe');
 assert.deepEqual(errors,[],'no page error');
 console.log('PASS MIDI export / import round trip ('+midi.tracks.map(t=>t.notes.length).join('+')+' notes), bad file refused, Solo Safe on track and mixer');
}finally{await browser.close();}
