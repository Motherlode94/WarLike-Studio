import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';import {chromium} from 'playwright';
// Live spectrum behind the EQ curve: appears while audio plays through the EQ, disappears at rest.
const out='artifacts/eq-spectrum';await mkdir(out,{recursive:true});
const sr=48000,n=sr*6,data=new Int16Array(n);let b=0;for(let i=0;i<n;i++){const w=Math.random()*2-1;b=.97*b+.03*w;data[i]=Math.round(6000*(b*6+w*.25+.4*Math.sin(2*Math.PI*110*i/sr)));}
const wav=Buffer.alloc(44+n*2);wav.write('RIFF',0);wav.writeUInt32LE(36+n*2,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(sr,24);wav.writeUInt32LE(sr*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(n*2,40);Buffer.from(data.buffer).copy(wav,44);
await writeFile(out+'/noise.wav',wav);
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});try{
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 await page.locator('#audioInput').setInputFiles(out+'/noise.wav');await page.locator('#trackRows .clip').first().waitFor();
 await page.locator('[data-view="mixer"]').click();await page.locator('#mixerView [data-mixer-track]').first().locator('.insert-slot.empty [data-insert-slot]').first().click();
 await page.locator('#pluginSearch').fill('VECTOR EQ');await page.locator('[data-picker-load="vectoreq"]').click();await page.locator('#modal').waitFor({state:'hidden'});
 const spec=page.locator('#pluginFloat .eq-spectrum');await spec.waitFor({state:'attached'});
 assert.equal(await spec.getAttribute('d')||'','','no spectrum at rest');
 await page.locator('#play').click();
 await page.waitForFunction(()=>(document.querySelector('#pluginFloat .eq-spectrum')?.getAttribute('d')||'').length>200,null,{timeout:15000});
 await page.waitForTimeout(800);await page.screenshot({path:out+'/playing.png'});
 await page.locator('#play').click();
 assert.deepEqual(errors,[]);console.log('PASS live EQ spectrum while playing');
}finally{await browser.close();}
