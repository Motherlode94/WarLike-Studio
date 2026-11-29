// Duplicate clips in Chromium: marked on the timeline, announced, listed, muted and undone.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {emptyProject} from '../dist/audio.js';
import {encodeWav} from '../dist/wav.js';
const out='artifacts/duplicate-clips';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1500,height:950}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 const rate=22050,tone=hz=>{const x=new Float32Array(rate*8);for(let i=0;i<x.length;i++)x[i]=Math.sin(i/rate*2*Math.PI*hz)*.3*Math.max(0,Math.sin(i/rate*6));return Buffer.from(encodeWav({numberOfChannels:1,length:x.length,sampleRate:rate,getChannelData:()=>x})).toString('base64');};
 const project=emptyProject();project.name='Doublons QA';project.bpm=120;project.bars=16;
 const base=project.tracks.find(t=>t.type==='audio')||project.tracks[0],track=(id,name,volume,clips)=>({...structuredClone(base),id,name,type:'audio',volume,clips});
 project.tracks=[
  track('lead','LEAD',0,[{id:'a',name:'Prise A',start:1,length:2,audioId:'takeA'},{id:'b',name:'Prise B',start:5,length:2,audioId:'takeB'},{id:'c',name:'Prise C',start:9,length:2,audioId:'takeC'}]),
  track('double','LEAD 2',-8,[{id:'a2',name:'Prise A',start:1,length:2,audioId:'takeA'},{id:'b2',name:'Prise B',start:5.05,length:2,audioId:'takeB'},{id:'d',name:'Autre prise',start:9,length:2,audioId:'takeD'}])];
 await page.locator('#projectInput').setInputFiles({name:'dup.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:0,assets:[['takeA',220],['takeB',260],['takeC',300],['takeD',330]].map(([id,hz])=>({id,name:id+'.wav',data:tone(hz)}))}))});
 await page.locator('#modal').waitFor({state:'hidden'});
 // Marked on the timeline as soon as the session is open, and said in words.
 await page.waitForFunction(()=>document.querySelectorAll('#trackRows [data-duplicate]').length===2,null,{timeout:20000});
 const marks=await page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('#trackRows [data-clip]')].map(n=>[n.dataset.clip,n.dataset.duplicate||null])));
 assert.deepEqual(marks,{a:null,b:null,c:null,a2:'exact',b2:'shifted',d:null},'only the copies on the quieter track are marked; another take is a real double');
 await page.waitForFunction(()=>/LEAD 2 rejoue LEAD/.test(document.getElementById('toast').textContent),null,{timeout:10000});
 assert.match(await page.locator('#toast').innerText(),/LEAD 2 rejoue LEAD : 1 copie exacte, 1 copie décalée \(jusqu’à 100 ms\)\. Une copie ne double pas la voix/);
 assert.match(await page.locator('[data-clip="b2"]').getAttribute('title'),/Copie décalée de 100 ms de LEAD/);
 await page.screenshot({path:out+'/timeline.png'});
 // The list, from the Clip menu command.
 await page.locator('.app-menu-bar button, .menu-anchor button, header button').filter({hasText:/^Édition$/}).first().click();
 await page.locator('[role=menu] button').filter({hasText:/^Clip/}).first().click();
 await page.locator('[role=menu] button').filter({hasText:'Clips en double…'}).first().click();
 const dialog=page.locator('.duplicate-clips');await dialog.waitFor();
 assert.match(await dialog.innerText(),/LEAD 2 rejoue LEAD : 1 copie exacte, 1 copie décalée/);assert.match(await dialog.innerText(),/2 clips · 7,9 s en commun/);
 await page.screenshot({path:out+'/dialog.png'});
 await dialog.locator('[data-duplicate-mute="0"]').first().click();
 await page.waitForFunction(()=>document.querySelectorAll('#trackRows [data-duplicate]').length===0);
 assert.match(await page.locator('#toast').innerText(),/2 clips en double mutés/);
 assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#trackRows .clip.muted')].map(n=>n.dataset.clip).sort()),['a2','b2'],'the copies are muted, the lead and the real double keep playing');
 // One undo brings them back, marks included.
 await page.keyboard.press('Control+z');
 await page.waitForFunction(()=>document.querySelectorAll('#trackRows [data-duplicate]').length===2);
 assert.equal(await page.locator('#trackRows .clip.muted').count(),0);
 assert.deepEqual(errors,[]);
 console.log('duplicate clips browser test passed');
}finally{await browser.close();}
