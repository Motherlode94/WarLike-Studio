import {resizeStudio} from './browser-viewport.mjs';
import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';import {chromium} from 'playwright';
// AE.11 — VOX TUNE window: tessiture, key and scale, Edit Notes, diapason, Retune Speed / Humanize / Flex Tune
// knobs, live pitch graph and deviation meter, AutoKey on a real sung line played through the real worklet.
const out='artifacts/vox-tune';await mkdir(out,{recursive:true});
// A "sung" line in La mineur, 20 cents sharp, with vibrato: La Do Mi La Sol Mi Ré Do Si La (La and Mi held).
const sr=48000,notes=[[69,.9],[72,.5],[76,.7],[81,.6],[79,.4],[76,.7],[74,.4],[72,.5],[71,.4],[69,1.1]],seconds=notes.reduce((a,[,d])=>a+d,0)*2+.5,n=Math.round(sr*seconds),data=new Int16Array(n);
{let i=0,phase=0;for(let rep=0;rep<2;rep++)for(const [midi,dur] of notes){const len=Math.round(dur*sr);for(let j=0;j<len;j++,i++){const f=440*2**((midi-69+.2)/12)*(1+.004*Math.sin(2*Math.PI*5.5*j/sr));phase+=2*Math.PI*f/sr;const env=Math.min(1,j/480,(len-j)/480);data[i]=Math.round(9000*env*(Math.sin(phase)+.4*Math.sin(2*phase)+.2*Math.sin(3*phase)));}}}
const wav=Buffer.alloc(44+n*2);wav.write('RIFF',0);wav.writeUInt32LE(36+n*2,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(sr,24);wav.writeUInt32LE(sr*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(n*2,40);Buffer.from(data.buffer).copy(wav,44);
await writeFile(out+'/voice.wav',wav);
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 await page.locator('#audioInput').setInputFiles(out+'/voice.wav');await page.locator('#trackRows .clip').first().waitFor();
 await page.locator('[data-view="mixer"]').click();await page.locator('#mixerView [data-mixer-track]').first().locator('.insert-slot.empty [data-insert-slot]').first().click();
 await page.locator('#pluginSearch').fill('VOX TUNE');await page.locator('[data-picker-load="voxtune"]').click();await page.locator('#modal').waitFor({state:'hidden'});
 const face=page.locator('#pluginFloat .vox-tune-hardware');await face.waitFor();
 const param=key=>face.locator(`[data-param="voxtune.${key}"]`);
 assert.equal(await face.locator('[data-param]').count(),10,'all ten host parameters are in the window');assert.equal(await face.locator('[data-vt-note]').count(),24);
 for(const key of ['speed','humanize','flex','amount','mix','reference'])assert.ok(await param(key).locator("xpath=..").isVisible(),key+' knob visible');
 const speedKnob=await face.locator('.vt-speed .knob').boundingBox(),smallKnob=await face.locator('[data-vt-slot="humanize"] .knob').boundingBox();assert.ok(speedKnob.width>=2*smallKnob.width,'Retune Speed is the large knob');
 // Selects and Edit Notes write the host parameters.
 await face.locator('[data-vt-range]').selectOption('2');assert.equal(await param('range').inputValue(),'2');
 await face.locator('[data-vt-key]').selectOption('0');await face.locator('[data-vt-scale]').selectOption('1');assert.equal(await param('key').inputValue(),'0');assert.equal(await param('scale').inputValue(),'1');
 await page.waitForFunction(()=>document.querySelectorAll('#pluginFloat [data-vt-note][aria-pressed="true"]').length===14,null,{timeout:5000});
 await face.locator('[data-vt-note="4"][data-vt-octave="0"]').click();assert.equal(await param('notes').inputValue(),String(0b101010110101&~(1<<4)));
 await page.waitForFunction(()=>document.querySelectorAll('#pluginFloat [data-vt-note][aria-pressed="true"]').length===12);
 await face.locator('[data-vt-notes-reset]').click();assert.equal(await param('notes').inputValue(),'0');
 // AutoKey: the window is set to Do majeur; listening to the line must settle on La mineur.
 await face.locator('[data-vt-autokey]').click();assert.equal(await face.locator('[data-vt-autokey]').getAttribute('aria-pressed'),'true');
 await page.locator('#play').click();
 await page.waitForFunction(()=>/Tonalité trouvée/.test(document.querySelector('#pluginFloat [data-vt-autokey-status]')?.textContent||''),null,{timeout:30000});
 const autokeyStatus=await face.locator('[data-vt-autokey-status]').textContent();assert.equal(await param('key').inputValue(),'9',autokeyStatus);assert.equal(await param('scale').inputValue(),'0');await page.waitForFunction(()=>document.querySelector('#pluginFloat [data-vt-key]')?.value==='9'&&document.querySelector('#pluginFloat [data-vt-scale]')?.value==='0',null,{timeout:3000});
 const autokey=await face.locator('[data-vt-autokey-status]').textContent();
 // Live display: deviation of the sung pitch (~ +20 cents) and a drawn pitch graph.
 await page.waitForFunction(()=>{const t=document.querySelector('#pluginFloat [data-vt-dev]')?.textContent||'';return /cents/.test(t);},null,{timeout:10000});
 const deviations=[];for(let i=0;i<12;i++){const t=await face.locator('[data-vt-dev]').textContent();const v=Number(t.replace(/[^\d+−-]/g,'').replace('−','-'));if(/cents/.test(t))deviations.push(v);await page.waitForTimeout(120);}
 const drawn=await face.locator('[data-vt-graph]').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let lit=0;for(let i=3;i<d.length;i+=4)if(d[i]>0)lit++;return lit;});
 await page.screenshot({path:out+'/track.png'});await page.locator('#play').click();
 const median=deviations.sort((a,b)=>a-b)[deviations.length>>1];assert.ok(median>=8&&median<=32,'deviation readout near +20 cents: '+JSON.stringify(deviations));assert.ok(drawn>400,'pitch graph drawn: '+drawn);
 await page.locator('#pluginFloat [data-float-close]').click();
 // Master instance: same window, master parameters.
 await page.locator('#mixerView .mixer-master .insert-slot.empty [data-insert-slot]').first().click();await page.locator('#pluginSearch').fill('VOX TUNE');await page.locator('[data-picker-load="voxtune"]').click();await page.locator('#modal').waitFor({state:'hidden'});
 const master=page.locator('#masteringView .vox-tune-hardware');await master.waitFor();assert.equal(await master.locator('[data-master-param]').count(),10);
 await master.locator('[data-vt-key]').selectOption('7');assert.equal(await master.locator('[data-master-param="voxtune.key"]').inputValue(),'7');
 await page.screenshot({path:out+'/master.png'});await resizeStudio(page,{width:390,height:844});await master.waitFor({state:'visible'});await master.scrollIntoViewIfNeeded();
 const handle=await page.waitForFunction(()=>{const face=document.querySelector('#masteringView .vox-tune-hardware'),rect=face?.getBoundingClientRect();const previous=window.__voxMobileMeasurement;const valid=!!rect&&rect.width>0&&rect.width<=390&&rect.height>0;const now=performance.now();if(!valid){delete window.__voxMobileMeasurement;return false;}if(!previous||previous.face!==face||previous.width!==rect.width||previous.height!==rect.height){window.__voxMobileMeasurement={face,width:rect.width,height:rect.height,since:now};return false;}return now-previous.since>=350?{width:rect.width,height:rect.height}:false;},{},{timeout:15000});
 const mobile=await handle.jsonValue();await handle.dispose();assert.ok(mobile.width>0&&mobile.width<=390,'Mobile VOX TUNE: '+JSON.stringify(mobile));await page.screenshot({path:out+'/mobile.png'});
 assert.deepEqual(errors,[]);
 console.log('PASS: VOX TUNE window, Edit Notes, AutoKey ('+autokey+'), live deviation '+median+' cents, master and mobile');
}finally{await browser.close();}
