// The cloud drops calls at random (Worker CPU limit): the projects are listed in the Open tab and a session with
// 17 audio files still downloads and opens, with its progress shown. A lasting failure is said inside the dialog.
import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {extname,resolve} from 'node:path';import {chromium} from 'playwright';
import {emptyProject} from '../dist/audio.js';import {encodeWav} from '../dist/wav.js';
const origin='https://warlike-studio.pages.dev',root=resolve('dist'),id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.wav':'audio/wav','.png':'image/png','.woff2':'font/woff2'};
const samples=Float32Array.from({length:4800},(_,i)=>.2*Math.sin(i/20)),wav=Buffer.from(encodeWav({numberOfChannels:1,length:4800,sampleRate:48000,getChannelData:()=>samples},{bits:16}));
const project=emptyProject();project.name='Session cloud';project.tracks[0].clips=Array.from({length:17},(_,i)=>({id:'clip'+i,name:'Prise '+i,start:i*.1,length:.05,audioId:'take'+i}));
project.__cloudAssets=Object.fromEntries(project.tracks[0].clips.map((c,i)=>[c.audioId,'bbbbbbbb-bbbb-4bbb-8bbb-'+String(i).padStart(12,'0')]));
let calls=0,drops=0,down=false,connected=true;
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url()),p=url.pathname;if(url.origin!==origin)return route.abort();
  if(p==='/api/studio/session'){await new Promise(done=>setTimeout(done,500));connected=true;return route.fulfill({json:{connected:true}});}
  if(p.startsWith('/api/studio/')){
   if(!connected)return route.fulfill({status:401,json:{error:'Connexion WarLike requise'}});
   if(down||++calls%3===0){drops++;return route.fulfill({status:503,json:{error:'Connexion WarLike Server indisponible'}});}
   if(p==='/api/studio/me')return route.fulfill({json:{userId:'WL-QA',studioAccess:true,displayName:'QA'}});
   if(p==='/api/studio/projects')return route.fulfill({json:{projects:[{id,name:project.name,revision:2,updated_at:Date.now()}]}});
   if(p.includes('/assets/'))return route.fulfill({body:wav,contentType:'audio/wav'});
   return route.fulfill({json:{id,project,revision:2,updatedAt:Date.now()}});
  }
  try{const f=p==='/'?'/index.html':decodeURIComponent(p);return route.fulfill({body:await readFile(root+f),contentType:mime[extname(f)]||'application/octet-stream'});}catch{return route.fulfill({status:404,body:''});}
 });
 await page.goto(origin);await page.locator('[data-session-tab="open"]').click();
 const cloud=page.locator('#openCloudProjects'),open=cloud.locator('[data-cloud-open]');await open.waitFor();assert.match(await cloud.innerText(),/Session cloud/);
 if(process.env.SHOT)await page.screenshot({path:process.env.SHOT});
 down=true;await open.click();await page.getByText(/Téléchargement impossible/).waitFor({timeout:30000});
 const seen=await page.locator('#toast').evaluate(el=>!!el.closest('dialog[open]'));assert.ok(seen,'the message is inside the open dialog');
 down=false;await open.click();await cloud.getByText(/fichier \d+ sur 17/).waitFor();
 await page.locator('#modal').waitFor({state:'hidden',timeout:60000});assert.ok(drops>6);
 await page.locator('#projectMenuBtn').click();await page.locator('#myProjects').click();await page.locator('[data-session-tab="open"]').click();
 assert.match(await page.locator('.project-home').innerText(),/Mes projets locaux 1/);await page.getByText(/déjà sur cet appareil/).waitFor();
 connected=false;await page.reload();await page.locator('#modal').waitFor();await page.locator('[data-session-tab="open"]').click();await page.locator('[data-cloud-connect]').waitFor();
 // Coming back from « Associer mon compte »: the list waits for the account to be linked.
 await page.evaluate(()=>sessionStorage.setItem('warlike-studio-pkce',JSON.stringify({verifier:'v'.repeat(43),state:'s'.repeat(32),createdAt:Date.now()})));
 await page.goto(origin+'/?back=1#warlike_studio_pair='+'c'.repeat(43)+'&state='+'s'.repeat(32));
 await page.locator('[data-session-tab="open"]').click();await page.locator('#openCloudProjects [data-cloud-open]').waitFor();
 await page.locator('[data-session-tab="cloud"]').click();await page.getByText('Compte cloud : QA',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);console.log('PASS: cloud projects are listed in Open and download through '+drops+' dropped calls');
}finally{await browser.close();}
