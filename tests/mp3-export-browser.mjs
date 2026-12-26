// MP3 export from the real interface in Chromium, decoded back by the browser.
// A local server is needed: AudioWorklet modules of the offline render are not intercepted by context.route.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
import {encodeWav} from '../dist/wav.js';
// A 440 Hz tone, imported like any user file.
const rate=44100,tone=Float32Array.from({length:rate*4},(_,i)=>.4*Math.sin(2*Math.PI*440*i/rate));
const wav=Buffer.from(encodeWav({numberOfChannels:1,sampleRate:rate,length:tone.length,getChannelData:()=>tone},{bits:16}));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.wav':'audio/wav','.png':'image/png'};
const server=createServer(async(request,response)=>{const p=new URL(request.url,'http://local').pathname;try{const body=await readFile(path.join('dist',p==='/'?'index.html':decodeURIComponent(p)));response.writeHead(200,{'content-type':p==='/'?'text/html':mime[path.extname(p)]||'application/octet-stream'});response.end(body);}catch{response.writeHead(404);response.end();}});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const browser=await chromium.launch({headless:true,...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{})});
try{
 const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:960}}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 if(await page.locator('#modal').isVisible())await page.locator('#closeModal').click();
 await page.locator('#audioInput').setInputFiles({name:'ton.wav',mimeType:'audio/wav',buffer:wav});await page.locator('[data-clip]').first().waitFor();
 if(await page.locator('#modal').isVisible())await page.locator('#closeModal').click();
 await page.locator('#exportWav').click();await page.locator('#exportRate').selectOption('96000');
 await page.locator('#exportFormat').selectOption('320');
 assert.equal(await page.locator('#exportRate').inputValue(),'48000','MP3 has no 96 kHz');
 assert.ok(await page.locator('#exportBits').isDisabled());
 await page.locator('#runExport').click();await page.locator('#downloadRendered').waitFor({state:'visible',timeout:120000});
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#downloadRendered').click()]);
 assert.match(download.suggestedFilename(),/\.mp3$/);
 const bytes=await readFile(await download.path());
 const decoded=await page.evaluate(async base64=>{const raw=Uint8Array.from(atob(base64),c=>c.charCodeAt(0)),audio=await new OfflineAudioContext(2,1,48000).decodeAudioData(raw.buffer);return {seconds:audio.duration,channels:audio.numberOfChannels,peak:audio.getChannelData(0).reduce((m,v)=>Math.max(m,Math.abs(v)),0)};},bytes.toString('base64'));
 assert.ok(decoded.seconds>1&&decoded.channels===2&&decoded.peak>.05,JSON.stringify(decoded));
 assert.deepEqual(errors,[]);
 console.log('PASS mix exported to MP3: '+decoded.seconds.toFixed(1)+' s, peak '+decoded.peak.toFixed(3)+', '+Math.round(bytes.length/1024)+' KiB');
}finally{await browser.close();server.close();}
