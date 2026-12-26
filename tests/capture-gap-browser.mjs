// A take with the 10 ms of silence a late microphone block leaves: Studio opens it with the hole filled,
// keeps the recorded file as it is, and finds the same session again after a reload.
import assert from 'node:assert/strict';import {chromium} from 'playwright';
import {emptyProject} from '../dist/audio.js';import {encodeWav} from '../dist/wav.js';
const RATE=48000,voice=i=>.3*Math.sin(2*Math.PI*180*i/RATE),take=new Float32Array(RATE*2);
for(let i=0;i<take.length;i++)take[i]=i<48010?voice(i):i<48490?0:voice(i-480);
const wav=encodeWav({numberOfChannels:1,length:take.length,sampleRate:RATE,getChannelData:()=>take},{bits:32});
const project=emptyProject();project.name='Prise trouee';project.bpm=120;project.bars=2;project.tracks[0].type='audio';project.tracks[0].clips=[{id:'gapclip1',name:'Prise',start:0,length:1,audioId:'gaptake1'}];
const file={format:'chayah-studio',project,masterVolume:0,assets:[{id:'gaptake1',name:'Prise.wav',data:Buffer.from(wav).toString('base64')}]};
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 // Every buffer the page decodes: the longest exact-zero run inside the take.
 await page.addInitScript(()=>{window.takes=[];const decode=BaseAudioContext.prototype.decodeAudioData;BaseAudioContext.prototype.decodeAudioData=async function(...a){const b=await decode.apply(this,a),d=b.getChannelData(0);let run=0,longest=0;for(let i=100;i<d.length-100;i++){run=Math.abs(d[i])<1e-6?run+1:0;if(run>longest)longest=run;}if(Math.abs(b.duration-2)<.01)window.takes.push(longest);return b;};});
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryImport').click();
 await page.locator('#projectInput').setInputFiles({name:'Prise trouee.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 // The import first checks the raw file, then the session opens on the repaired one.
 await page.waitForFunction(()=>window.takes.length>1,null,{timeout:30000});await page.locator('#modal').waitFor({state:'hidden'});
 const opened=await page.evaluate(()=>window.takes.at(-1));assert.ok(opened<5,'hole filled when opening: '+opened);
 const stored=()=>page.evaluate(async()=>{const names=(await indexedDB.databases()).map(d=>d.name),seen=[];for(const name of names){const db=await new Promise((ok,no)=>{const r=indexedDB.open(name);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});for(const store of db.objectStoreNames){const all=await new Promise(ok=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>ok(r.result);});const walk=(v,depth)=>{if(!v||depth>5)return;if(v instanceof ArrayBuffer){seen.push([v.byteLength,[...new Uint8Array(await0(v))].join(',')]);return;}if(typeof v==='object'&&!ArrayBuffer.isView(v))for(const x of Object.values(v))walk(x,depth+1);};const await0=v=>v.slice(44+48010*4,44+48490*4);for(const v of all)walk(v,0);}db.close();}return seen.filter(([n])=>n===44+96000*4).map(([,hole])=>[...new Set(hole.split(','))].join());});
 const files=await stored();assert.ok(files.length,'the take is stored');assert.ok(files.every(x=>x==='0'),'the recorded file keeps its original bytes');
 await page.reload();await page.waitForFunction(()=>window.takes.length>0||document.querySelector('[data-project-open]'),null,{timeout:30000});
 if(!await page.evaluate(()=>window.takes.length)){await page.locator('[data-project-open]').first().click();await page.waitForFunction(()=>window.takes.length>0);}
 assert.ok(await page.evaluate(()=>window.takes.at(-1))<5,'hole filled again after a reload');
 assert.deepEqual(errors,[]);console.log('PASS: a 10 ms capture hole is filled on opening and after a reload; the file is untouched');
}finally{await browser.close();}
