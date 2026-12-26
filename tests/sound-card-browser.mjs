// Sound card shortcut in Chromium: F4 and the CARTE SON button open one list where the browser's separate
// inputs and outputs are folded into sound cards; one click sets the recording input and the MASTER output.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {emptyProject} from '../dist/audio.js';
const out='artifacts/sound-card';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required'],...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{})});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 // A USB interface, the motherboard codec and a webcam, as Chrome lists them on Windows.
 await page.addInitScript(()=>{
  const dev=(kind,deviceId,label,groupId)=>({kind,deviceId,label,groupId});
  window.soundCardQA={allowed:false,sinks:[],asked:0,list:[
   dev('audioinput','default','Default - Microphone (2- Scarlett 2i2 USB) (1235:8210)','g-scar'),
   dev('audioinput','communications','Communications - Microphone (Realtek(R) Audio)','g-real'),
   dev('audioinput','in-scar','Microphone (2- Scarlett 2i2 USB) (1235:8210)','g-scar'),
   dev('audioinput','in-real','Microphone (Realtek(R) Audio)','g-real'),
   dev('audioinput','in-real-line','Entrée ligne (Realtek(R) Audio)','g-real'),
   dev('audioinput','in-cam','Microphone (HD Pro Webcam C920) (046d:082d)','g-cam'),
   dev('audiooutput','default','Default - Haut-parleurs (Realtek(R) Audio)','g-real'),
   dev('audiooutput','communications','Communications - Haut-parleurs (Realtek(R) Audio)','g-real'),
   dev('audiooutput','out-scar','Haut-parleurs (2- Scarlett 2i2 USB) (1235:8210)','g-scar'),
   dev('audiooutput','out-real','Haut-parleurs (Realtek(R) Audio)','g-real')]};
  const qa=window.soundCardQA,media=navigator.mediaDevices;
  // Until the microphone is allowed a browser hides identifiers and labels.
  media.enumerateDevices=async()=>qa.allowed?qa.list:qa.list.map(v=>({kind:v.kind,deviceId:'',label:'',groupId:''}));
  media.getUserMedia=async()=>{qa.asked++;qa.allowed=true;return {getTracks:()=>[]};};
  Object.defineProperty(AudioContext.prototype,'sinkId',{configurable:true,get(){return this.__qaSink||'';}});
  AudioContext.prototype.setSinkId=async function(id){qa.sinks.push(id);if(qa.failSink===id)throw Error('QA sortie refusée');if(id&&!qa.list.some(v=>v.deviceId===id))throw Error('QA sortie débranchée');this.__qaSink=id;};
 });
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 const project=emptyProject();project.name='Carte son QA';
 await page.locator('#projectInput').setInputFiles({name:'card.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:0,assets:[]}))});
 await page.waitForFunction(()=>/Projet importé et sauvegardé|Ouverture impossible/.test(document.querySelector('#toast').textContent));
 assert.equal(await page.locator('#toast').textContent(),'Projet importé et sauvegardé.');await page.locator('#modal').waitFor({state:'hidden'});
 const button=page.locator('#soundCard'),modal=page.locator('#modal'),cards=page.locator('.sc-card'),toast=page.locator('#toast');
 const input=()=>page.evaluate(async()=>(await import('/project-validation.js'),document.querySelector('#recordWorkspaceBar')?.dataset.deviceId));
 const stored=()=>page.evaluate(()=>localStorage.getItem('warlike.studio.outputDevice'));
 await button.waitFor();assert.equal((await button.innerText()).trim(),'CARTE SON');
 // The transport must still fit a 1440 px window with the button in it.
 assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1),'no horizontal overflow at 1440 px');
 // F4 opens the list; before permission it says why it is empty and offers the way out.
 await page.keyboard.press('F4');await page.locator('.sound-card').waitFor();
 assert.equal(await page.locator('#modalTitle').innerText(),'Carte son');
 assert.equal(await cards.count(),1);await page.locator('[data-sc-allow]').click();
 await page.waitForFunction(()=>document.querySelectorAll('.sc-card').length===4);
 assert.equal(await page.evaluate(()=>window.soundCardQA.asked),1);
 // One row per card: no alias, no duplicate, inputs and outputs counted together.
 assert.deepEqual(await cards.evaluateAll(list=>list.map(b=>[b.querySelector('strong').textContent,b.querySelector('small').textContent,b.getAttribute('aria-pressed')])),[
  ['Carte son du système','Entrée et sortie choisies dans les réglages son de l’ordinateur','true'],
  ['Realtek(R) Audio','2 entrées · 1 sortie','false'],
  ['Scarlett 2i2 USB','1 entrée · 1 sortie','false'],
  ['HD Pro Webcam C920','1 entrée · pas de sortie','false']]);
 await page.screenshot({path:out+'/list.png'});
 // One click on the interface: input and output follow.
 await cards.nth(2).click();await page.waitForFunction(()=>document.querySelectorAll('.sc-card')[2]?.getAttribute('aria-pressed')==='true');
 assert.match(await toast.innerText(),/Scarlett 2i2 USB · entrée et sortie réglées/);
 assert.equal(await input(),'in-scar');assert.equal(await stored(),'out-scar');
 assert.equal((await button.innerText()).trim(),'Scarlett 2i2 USB');assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1),'no overflow with a card name');
 assert.equal(await page.locator('.sc-pickers select').count(),0,'a card with one input and one output needs no second menu');
 // A rejected output must not overwrite a working input or preference.
 await page.evaluate(()=>window.soundCardQA.failSink='out-real');
 await cards.nth(1).click();await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('QA sortie refusée'));
 assert.equal(await stored(),'out-scar');assert.equal(await input(),'in-scar');
 await page.evaluate(()=>window.soundCardQA.failSink=null);
 await page.locator('[data-sc-test]').click();await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('Signal de test envoyé'));
 // A card with two inputs shows only its own inputs.
 await cards.nth(1).click();await page.locator('[data-sc-input]').waitFor();
 assert.deepEqual(await page.locator('[data-sc-input] option').allInnerTexts(),['Microphone (Realtek(R) Audio)','Entrée ligne (Realtek(R) Audio)']);
 assert.equal(await input(),'in-real');assert.equal(await stored(),'out-real');
 await page.locator('[data-sc-input]').selectOption('in-real-line');assert.equal(await input(),'in-real-line');
 // An input-only card leaves the output where it was.
 await cards.nth(3).click();await page.waitForFunction(()=>document.querySelectorAll('.sc-card')[3]?.getAttribute('aria-pressed')==='true');
 assert.equal(await input(),'in-cam');assert.equal(await stored(),'out-real');
 await page.screenshot({path:out+'/chosen.png'});
 // F4 closes it again; the microphone settings then start on the same input, without the aliases.
 await page.keyboard.press('F4');await modal.waitFor({state:'hidden'});
 await page.locator('#recordSettings').click();await page.locator('#inputDevice').waitFor();
 assert.equal(await page.locator('#inputDevice').inputValue(),'in-cam');
 assert.equal(await page.locator('#inputDevice option').count(),5,'system default + four real inputs');
 await page.locator('#closeModal').click();await modal.waitFor({state:'hidden'});
 // Card unplugged: the button says so.
 await page.evaluate(()=>{const qa=window.soundCardQA;qa.list=qa.list.filter(v=>v.groupId!=='g-cam');navigator.mediaDevices.dispatchEvent(new Event('devicechange'));});
 await page.waitForFunction(()=>document.querySelector('#soundCard').classList.contains('missing'));
 assert.match(await button.innerText(),/Carte absente/);
 // Back to the system card from the button.
 await button.click();await cards.first().click();await page.waitForFunction(()=>document.querySelector('.sc-card')?.getAttribute('aria-pressed')==='true'&&!document.querySelector('#soundCard').classList.contains('missing'));
 assert.equal(await input(),'');assert.equal(await stored(),null);
 assert.ok(await page.evaluate(()=>window.soundCardQA.sinks.includes('out-scar')&&window.soundCardQA.sinks.includes('out-real')&&window.soundCardQA.sinks.at(-1)===''),'output choices were applied to a live AudioContext');
 assert.deepEqual(errors,[]);
 console.log('Sound card shortcut verified: F4 and button, 3 cards from 10 browser entries, input + output set together.');
}finally{await browser.close();}
