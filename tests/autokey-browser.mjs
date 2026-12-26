// AUTOKEY and “Télécharger en fichier” in Chromium, against a fake cloud: no account, no real server.
// A private cloud project is saved to a .chayah file, then opened, and its instrumental is analysed.
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {emptyProject} from '../dist/audio.js';
import {placeInsert,ensurePlugins} from '../dist/plugins.js';
import {encodeWav} from '../dist/wav.js';
const out='artifacts/autokey';await mkdir(out,{recursive:true});
// La mineur, 100 BPM, 24 s.
const rate=22050,length=rate*24,data=new Float32Array(length),chords=[[45,57,60,64],[50,57,62,65],[52,59,64,67],[45,57,60,64]];
for(let i=0;i<length;i++){const t=i/rate,chord=chords[Math.floor(t/2.4)%4],phase=t%.6;for(const m of chord)data[i]+=.08*Math.exp(-phase*3)*Math.sin(2*Math.PI*440*2**((m-69)/12)*t);if(phase<.02)data[i]+=.5*Math.sin(2*Math.PI*1800*t)*(1-phase/.02);}
const wav=Buffer.from(encodeWav({numberOfChannels:1,sampleRate:rate,length,getChannelData:()=>data},{bits:16}));
const project=emptyProject();project.name='Instru cloud';project.bpm=120;project.bars=16;
const track=project.tracks.find(t=>t.type==='audio')||project.tracks[0];track.type='audio';ensurePlugins(track);
track.clips=[{id:'beat1',audioId:'voice1',name:'beat',start:1,length:12,sourceOffset:0,recorded:true}];placeInsert(track,0,'forgekey');
const projectId='11111111-1111-4111-8111-111111111111',assetId='22222222-2222-4222-8222-222222222222';
project.__cloudAssets={voice1:assetId};
const origin='https://warlike-studio.pages.dev',mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.wav':'audio/wav','.png':'image/png'};
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required'],...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{})});
try{
 const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:960}}),errors=[];
 await context.route(origin+'/**',async route=>{
  const url=new URL(route.request().url()),p=url.pathname;
  if(p==='/api/studio/me')return route.fulfill({json:{userId:'qa-user',studioAccess:true,displayName:'QA'}});
  if(p==='/api/studio/projects')return route.fulfill({json:{projects:[{id:projectId,name:project.name,revision:1}]}});
  if(p==='/api/studio/projects/'+projectId)return route.fulfill({json:{id:projectId,revision:1,project}});
  if(p==='/api/studio/projects/'+projectId+'/assets/'+assetId)return route.fulfill({contentType:'audio/wav',body:wav});
  if(p.startsWith('/api/'))return route.fulfill({status:404,json:{}});
  try{await route.fulfill({contentType:p==='/'?'text/html':mime[path.extname(p)]||'application/octet-stream',body:await readFile(path.join('dist',p==='/'?'index.html':decodeURIComponent(p)))});}catch{await route.fulfill({status:404,body:''});}
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 await page.locator('[data-session-tab="cloud"]').click();await page.locator('#studioCloudOpen').click();
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-cloud-file]').click()]);
 assert.equal(download.suggestedFilename(),'Instru cloud.chayah');
 const saved=JSON.parse(await readFile(await download.path(),'utf8'));
 assert.equal(saved.format,'chayah-studio');assert.ok(Buffer.from(saved.assets[0].data,'base64').equals(wav),'audio must be byte identical');
 console.log('PASS cloud project saved to a file with its audio');
 await page.locator('[data-cloud-open]').click();await page.getByText('Projet téléchargé depuis le cloud.').waitFor();
 if(await page.locator('#modal').isVisible())await page.locator('#closeModal').click();
 // Recorded takes are moved together: 100 ms earlier at 120 BPM is 0.05 bar.
 await page.locator('[data-clip="beat1"]').click({button:'right'});await page.getByText('Recaler les prises voix…').click();
 await page.locator('#realignMs').fill('100');await page.locator('#realignApply').click();
 await page.getByText('1 prise(s) recalée(s) de 100 ms',{exact:false}).waitFor();
 assert.match(await page.locator('#modal').isVisible()?'open':'closed',/closed/);
 console.log('PASS recorded takes are moved together');
 await page.getByRole('button',{name:'Mix',exact:true}).first().click();
 await page.locator('#mixerView [data-insert-open="forgekey"]').first().click();
 await page.getByRole('button',{name:'Détecter tonalité et BPM'}).click();
 await page.locator('[data-autokey-key]').waitFor();
 assert.match(await page.locator('[data-autokey-bpm]').innerText(),/^(99\.\d|100\.\d) BPM$/);
 assert.match(await page.locator('[data-autokey-key]').innerText(),/La mineur/);
 await page.locator('[data-autokey-tempo]').first().click();await page.locator('[data-autokey-apply]').click();
 assert.equal(await page.locator('#bpm').inputValue(),'100');
 assert.equal(await page.locator('#sessionRoot').inputValue(),'9');assert.equal(await page.locator('#sessionScale').inputValue(),'minor');
 await page.screenshot({path:out+'/autokey.png'});
 // The insert only reads: what goes in comes out, active or bypassed.
 const drift=await page.evaluate(async()=>{const {createForgeEffects,syncForgeEffect}=await import('/forge-audio.js'),worst=[];
  for(const enabled of [true,false]){const ctx=new OfflineAudioContext(1,4800,48000),source=ctx.createBufferSource(),buffer=ctx.createBuffer(1,4800,48000),x=buffer.getChannelData(0);for(let i=0;i<x.length;i++)x[i]=.5*Math.sin(i/7);
   const m=createForgeEffects(ctx,{nodes:[],cleanups:[],node:(kind,...args)=>ctx[kind](...args)},['forgekey']).forgekey;syncForgeEffect('forgekey',m,{enabled,length:75},100,0,true);
   source.buffer=buffer;source.connect(m.input);m.output.connect(ctx.destination);source.start();const y=(await ctx.startRendering()).getChannelData(0);worst.push(Math.max(...x.map((v,i)=>Math.abs(v-y[i]))));}
  return worst;});
 assert.ok(drift.every(d=>d<1e-6),'signal changed: '+drift);
 console.log('PASS AUTOKEY leaves the signal unchanged, active or bypassed');
 assert.deepEqual(errors,[]);
 console.log('PASS AUTOKEY reads 100 BPM / La mineur and applies them to the session');
}finally{await browser.close();}
