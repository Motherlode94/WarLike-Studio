import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';import {chromium} from 'playwright';
// Tap tempo sets the session BPM; "Détecter le tempo…" on an imported 140 BPM loop offers 140 and applies it.
const out='artifacts/tempo-tools';await mkdir(out,{recursive:true});
const sr=44100,bpm=140,seconds=8,n=sr*seconds,d=new Float32Array(n),six=60/bpm/4;let seed=3;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
const hit=(t,f,l,dec)=>{const s=Math.floor(t*sr);for(let i=0;i<.2*sr&&s+i<n;i++)d[s+i]+=l*(f?Math.sin(2*Math.PI*f*i/sr):(rnd()*2-1))*Math.exp(-i/(dec*sr));};
for(let k=0;k*six<seconds;k++){const t=k*six,p=k%16;hit(t,0,.1,.006);if([0,6,10].includes(p))hit(t,50,.8,.08);if([4,12].includes(p))hit(t,0,.5,.04);}
const pcm=new Int16Array(n);for(let i=0;i<n;i++)pcm[i]=Math.max(-32767,Math.min(32767,Math.round(d[i]*26000)));
const wav=Buffer.alloc(44+n*2);wav.write('RIFF',0);wav.writeUInt32LE(36+n*2,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(sr,24);wav.writeUInt32LE(sr*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(n*2,40);Buffer.from(pcm.buffer).copy(wav,44);
await writeFile(out+'/loop140.wav',wav);
const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 // Tap 5 times at 100 BPM (600 ms).
 await page.locator('.tap-tempo').waitFor();await page.evaluate(()=>new Promise(r=>{let i=0;const b=document.querySelector('.tap-tempo');const go=()=>{b.click();if(++i<5)setTimeout(go,600);else setTimeout(r,100);};go();}));
 const tapped=Number(await page.locator('#bpm').inputValue());assert.ok(Math.abs(tapped-100)<=4,'tap tempo ≈ 100: '+tapped);
 await page.locator('#audioInput').setInputFiles(out+'/loop140.wav');await page.locator('#trackRows .clip').first().waitFor();
 await page.locator('#trackRows .clip').first().click({button:'right',position:{x:10,y:40}});
 await page.getByRole('menuitem',{name:/Détecter le tempo/}).click();
 const primary=page.locator('[data-tempo-apply]').first();await primary.waitFor();const label=await primary.textContent();
 await page.screenshot({path:out+'/detect.png'});
 const values=await page.locator('[data-tempo-apply]').evaluateAll(b=>b.map(x=>Number(x.dataset.tempoApply)));
 assert.ok(values.some(v=>Math.abs(v-140)<=1),'140 offered: '+values);
 await page.locator('[data-tempo-apply]').filter({hasText:/14\d\.\d BPM|13\d\.\d BPM/}).first().click();
 await page.waitForFunction(()=>Math.abs(Number(document.getElementById('bpm').value)-140)<=1);
 assert.deepEqual(errors,[]);console.log('PASS tap tempo',tapped,'· detect',label.trim(),values);
}finally{await browser.close();}
