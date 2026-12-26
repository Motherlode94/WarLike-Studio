// REAPER import in Chromium: the audio the .rpp refers to is found in the project folder and its sub-folders
// in one step, through the folder picker (Chrome, Edge) and through the browser's folder selection elsewhere.
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';
import {chromium} from 'playwright';
import {encodeWav} from '../dist/wav.js';
const out='artifacts/reaper-folder-import';await mkdir(out,{recursive:true});
const item=(position,file)=>`    <ITEM\n      POSITION ${position}\n      LENGTH 1\n      <SOURCE WAVE\n        FILE "${file}"\n      >\n    >\n`;
// Four sources: at the root, in a sub-folder, in a sub-sub-folder under another name case, and one path of an old disk.
const rpp=`<REAPER_PROJECT 0.1 "7.5" 1700000000\n  TEMPO 140 4 4\n  <TRACK {AAA}\n    NAME "Lead"\n${item(0,'root-take.wav')}${item(2,'Media/sub-take.wav')}  >\n  <TRACK {BBB}\n    NAME "Backs"\n${item(4,'Media\\\\Takes\\\\Deep-Take.wav')}${item(6,'D:\\\\Old\\\\Disk\\\\moved-take.wav')}  >\n>\n`;
const tone=frequency=>{const length=4410,data=new Float32Array(length);for(let i=0;i<length;i++)data[i]=.2*Math.sin(2*Math.PI*frequency*i/44100);
 return Buffer.from(encodeWav({numberOfChannels:1,sampleRate:44100,length,getChannelData:()=>data},{bits:16}));};
const folder=path.join(await mkdtemp(path.join(os.tmpdir(),'reaper-')),'BABYGIRL');
const tree={'root-take.wav':220,'Media/sub-take.wav':330,'Media/Takes/deep-take.wav':440,'Exports/Stems/moved-take.wav':550,'Media/unrelated.wav':660};
for(const [file,frequency] of Object.entries(tree)){await mkdir(path.dirname(path.join(folder,file)),{recursive:true});await writeFile(path.join(folder,file),tone(frequency));}
await writeFile(path.join(folder,'notes.txt'),'not audio');
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required'],...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{})});
try{
 const start=async init=>{
  const page=await browser.newPage({viewport:{width:1440,height:960}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(init,Object.fromEntries(await Promise.all(Object.entries(tree).map(async([file,frequency])=>[file,tone(frequency).toString('base64')]))));
  await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
  await page.locator('#reaperInput').setInputFiles({name:'30042026.1.BABYGIRL.rpp',mimeType:'text/plain',buffer:Buffer.from(rpp)});
  await page.locator('#reaperPickFolder').waitFor();
  assert.equal(await page.locator('#reaperMediaCount strong').innerText(),'0 / 4');assert.equal(await page.locator('#confirmReaper').isDisabled(),true);
  assert.match(await page.locator('.reaper-missing').innerText(),/4 audio\(s\) encore introuvable\(s\)[\s\S]*root-take\.wav, sub-take\.wav, deep-take\.wav, moved-take\.wav/);
  return {page,errors};
 };
 // 1. Folder picker: one click, every sub-folder searched, only the wanted files opened.
 const picker=await start(files=>{
  window.reaperQA={opened:[]};
  const bytes=b64=>Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
  const build=(name,prefix)=>({kind:'directory',name,async *entries(){
   const seen=new Set();
   for(const full of Object.keys(files).concat('notes.txt')){
    if(!full.startsWith(prefix))continue;const rest=full.slice(prefix.length),head=rest.split('/')[0];if(seen.has(head))continue;seen.add(head);
    if(rest.includes('/'))yield [head,build(head,prefix+head+'/')];
    else yield [head,{kind:'file',name:head,getFile:async()=>{window.reaperQA.opened.push(full);return new File([bytes(files[full])],head,{type:'audio/wav'});}}];
   }}});
  window.showDirectoryPicker=async()=>build('BABYGIRL','');
 });
 await picker.page.screenshot({path:out+'/missing.png'});
 await picker.page.locator('#reaperPickFolder').click();
 await picker.page.waitForFunction(()=>document.querySelector('#reaperMediaCount strong')?.textContent==='4 / 4');
 assert.match(await picker.page.locator('#toast').innerText(),/4 audio\(s\) retrouvé\(s\) dans « BABYGIRL » · tout est là\./);
 assert.match(await picker.page.locator('#reaperMediaCount').innerText(),/cherché dans « BABYGIRL »/);
 assert.deepEqual((await picker.page.evaluate(()=>window.reaperQA.opened)).sort(),['Exports/Stems/moved-take.wav','Media/Takes/deep-take.wav','Media/sub-take.wav','root-take.wav']);
 assert.equal(await picker.page.locator('.reaper-missing').count(),0);assert.equal(await picker.page.locator('#confirmReaper').isEnabled(),true);
 await picker.page.screenshot({path:out+'/found.png'});
 await picker.page.locator('#confirmReaper').click();
 await picker.page.waitForFunction(()=>/REAPER importé|Import REAPER/.test(document.querySelector('#toast').textContent),null,{timeout:30000});
 assert.match(await picker.page.locator('#toast').innerText(),/REAPER importé : 2 pistes, 4 clips/);
 assert.deepEqual(picker.errors,[]);await picker.page.close();
 // 2. No folder picker: the browser's folder selection, real files on disk.
 const fallback=await start(()=>{delete window.showDirectoryPicker;});
 assert.equal(await fallback.page.evaluate(()=>typeof window.showDirectoryPicker),'undefined');
 const chooser=fallback.page.waitForEvent('filechooser');await fallback.page.locator('#reaperPickFolder').click();
 const dialog=await chooser;assert.equal(dialog.isMultiple(),true);await dialog.setFiles(folder);
 await fallback.page.waitForFunction(()=>document.querySelector('#reaperMediaCount strong')?.textContent==='4 / 4');
 assert.match(await fallback.page.locator('#toast').innerText(),/4 audio\(s\) retrouvé\(s\) dans « BABYGIRL »/);
 assert.equal(await fallback.page.locator('#confirmReaper').isEnabled(),true);
 assert.deepEqual(fallback.errors,[]);
 console.log('REAPER folder import verified: 4 sources found across sub-folders with the folder picker and with the folder selection; project created.');
}finally{await browser.close();}
