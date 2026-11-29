import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';import {chromium} from 'playwright';
// Every FORGE plug-in shows a live screen above its knobs while audio plays; the interactive ones
// (ALTER XY pad, RIDE target, LOW frequency, CLIP ceiling) edit the real parameter.
const out='artifacts/forge-displays';await mkdir(out,{recursive:true});
const sr=48000,n=sr*8,pcm=new Int16Array(n);let seed=5;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
for(let i=0;i<n;i++){const f0=147*2**(.3/12);let v=0;for(let h=1;h*f0<5000;h++){const f=f0*h;v+=(Math.exp(-(((f-800)/220)**2))+.5*Math.exp(-(((f-1200)/260)**2))+.05)*Math.sin(2*Math.PI*f*i/sr);}const gate=(i/sr%1)<.75?1:0;pcm[i]=Math.round(7000*(v*gate*.5+(rnd()*2-1)*.01));}
const wav=Buffer.alloc(44+n*2);wav.write('RIFF',0);wav.writeUInt32LE(36+n*2,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(sr,24);wav.writeUInt32LE(sr*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(n*2,40);Buffer.from(pcm.buffer).copy(wav,44);
await writeFile(out+'/voice.wav',wav);
const ids=['forgeclip','forgeinflate','forgeride','forgeott','forgetune','forgealter','forgelow','forgeclean','forgelofi','forgeflange','forgetremor','forgeheat','forgecrush','forgepunch','forgebands','forgeshards'];
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 await page.locator('#audioInput').setInputFiles(out+'/voice.wav');await page.locator('#trackRows .clip').first().waitFor();
 const report={};
 for(const id of ids){
  await page.locator('[data-view="mixer"]').click();
  const strip=page.locator('#mixerView [data-mixer-track]').first();
  // One plug-in at a time on insert A: remove the previous one if any.
  const open=strip.locator('[data-insert-open]').first();if(await open.count()){await open.click({button:'right'});await page.locator('[data-context-action="insert-remove"]').click();}
  await strip.locator('.insert-slot.empty [data-insert-slot]').first().click();
  await page.locator('#pluginSearch').fill(id.replace('forge','FORGE '));await page.locator(`[data-picker-load="${id}"]`).click();await page.locator('#modal').waitFor({state:'hidden'});
  const display=page.locator('#pluginFloat .forge-display');await display.waitFor();
  await page.locator('#stop').click();await page.locator('#play').click();await page.waitForTimeout(1600);
  const painted=await display.locator('canvas').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let lit=0;for(let i=3;i<d.length;i+=16)if(d[i]>0)lit++;return lit;});
  const text=(await display.locator('.forge-display-readout').textContent()).trim();
  report[id]={painted,text:text.slice(0,90)};
  await display.screenshot({path:`${out}/${id}.png`});
  if(id==='forgealter'){const box=await display.locator('canvas').boundingBox();await page.mouse.move(box.x+box.width*.8,box.y+box.height*.25);await page.mouse.down();await page.mouse.up();report[id].pitch=Number(await page.locator('#pluginFloat input[data-param$=".pitch"]').inputValue());report[id].formant=Number(await page.locator('#pluginFloat input[data-param$=".formant"]').inputValue());}
  if(id==='forgelow'){const box=await display.locator('canvas').boundingBox();await page.mouse.click(box.x+box.width*Math.log(150/20)/Math.log(1000),box.y+box.height/2);report[id].frequency=Number(await page.locator('#pluginFloat input[data-param$=".frequency"]').inputValue());}
  if(id==='forgeride'){const box=await display.locator('canvas').boundingBox();await page.mouse.click(box.x+20,box.y+box.height*.3);report[id].target=Number(await page.locator('#pluginFloat input[data-param$=".target"]').inputValue());}
  await page.locator('#play').click();await page.locator('#pluginFloat [data-float-close]').click();
 }
 console.log(JSON.stringify(report,null,1));
 for(const [id,r] of Object.entries(report)){assert.ok(r.painted>50,id+' screen painted');assert.ok(r.text.length>10,id+' readout');}
 assert.ok(Math.abs(report.forgealter.pitch-7.2)<.3&&Math.abs(report.forgealter.formant-6)<.3,'ALTER XY pad edits pitch/formant');
 assert.ok(Math.abs(report.forgelow.frequency-150)<4,'LOW drag sets Frequency');assert.ok(Math.abs(report.forgeride.target+18)<1,'RIDE drag sets Target');
 assert.ok(/CHANTÉ|EN ATTENTE/.test(report.forgetune.text));
 assert.deepEqual(errors,[]);console.log('PASS FORGE displays: 16 screens live, 3 interactive edits');
}finally{await browser.close();}
