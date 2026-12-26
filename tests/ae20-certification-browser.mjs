// AE.20 — export certification through the real export dialog (studio-workflow.js), in Chromium:
// a session with instruments, a bus fed by an output and an aux send, and a master chain;
//  - stems export, certified: two renders per file within −120 dBFS, stems that feed the master null against
//    the master input, certificate (JSON + text) inside the ZIP, SHA-256 of each WAV matching its bytes;
//  - the same export again (24-bit with seeded dither): the same PCM within −120 dBFS;
//  - an uncertified export after a certified one does not show the old certificate;
//  - a certified mix export: certificate offered beside the WAV.
import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';import {chromium} from 'playwright';
const folder='artifacts/ae20-certification';await mkdir(folder,{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'load'});
 // The studio fills the shared modal with its session list while it starts: wait, or it overwrites the export dialog.
 await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});await page.locator('#modal .session-dashboard').waitFor({state:'attached'});
 const r=await page.evaluate(async()=>{
  const {AudioEngine,emptyProject}=await import('/audio.js');const {installStudioWorkflow}=await import('/studio-workflow.js');
  const {ensurePlugins,placeInsert}=await import('/plugins.js');const {addAuxSend}=await import('/studio-model.js');const {masteringSettings}=await import('/mastering.js');
  const project=emptyProject();project.name='Certification QA';project.bars=2;project.bpm=120;
  const make=(id,type,name)=>{const t={id,name,type,color:'#888',volume:-3,pan:0,mute:false,solo:false,clips:[],inserts:[]};ensurePlugins(t);for(const e of Object.values(t.effects||{}))e.enabled=false;t.inserts=[];return t;};
  const keys=make('keys','keys','Keys'),lead=make('lead','lead','Lead'),bus=make('bus1','bus','Bus');
  keys.clips=[{id:'k',name:'k',start:0,length:2,patternSteps:32,notes:[60,64,67].map((m,i)=>({id:'k'+i,step:0,midi:m,len:12,velocity:.8}))}];
  lead.clips=[{id:'l',name:'l',start:0,length:2,patternSteps:32,notes:[72,74,76,79].map((m,i)=>({id:'l'+i,step:i*6,midi:m,len:4,velocity:.9}))}];
  lead.output='bus1';keys.pan=-.4;placeInsert(bus,0,'echo');bus.effects.echo.enabled=true;bus.effects.echo.mix=.3;
  project.tracks=[keys,lead,bus];let n=0;addAuxSend(project,'keys','bus1',()=>'send'+(n++));
  project.mastering=masteringSettings({inserts:['peak'],bypass:false,peak:{enabled:true,drive:3,ceiling:-1,release:140}});
  const assets=new Map(),engine=new AudioEngine(()=>project,()=>assets),messages=[];
  const workflow=installStudioWorkflow({getProject:()=>project,getEngine:()=>engine,getAssets:()=>assets,currentTrack:()=>keys,getRecordState:()=>({}),toast:m=>messages.push(m),modal:(title,html)=>{document.getElementById('modalBody').innerHTML=html;}});
  const $=id=>document.getElementById(id);
  async function run(mode,{dither=true}={}){workflow.exportModal();$('exportMode').value=mode;$('exportMode').onchange?.();$('exportRate').value='48000';$('exportBits').value='24';$('exportDither').checked=dither;$('exportCertify').checked=true;await $('runExport').onclick();
   return {zip:new Uint8Array(await (await fetch($('downloadRendered').href)).arrayBuffer()),certificate:await (await fetch($('downloadCertificate').href)).text(),link:$('downloadCertificate').textContent,progress:$('exportProgress').textContent};}
  // Minimal reader for the stored (uncompressed) ZIP the exporter writes.
  function unzip(bytes){const v=new DataView(bytes.buffer),files={};let o=0;while(v.getUint32(o,true)===0x04034b50){const size=v.getUint32(o+18,true),len=v.getUint16(o+26,true),name=new TextDecoder().decode(bytes.subarray(o+30,o+30+len));files[name]=bytes.slice(o+30+len,o+30+len+size);o+=30+len+size;}return files;}
  const hex=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
  const first=await run('stems'),files=unzip(first.zip),json=Object.keys(files).find(k=>k.endsWith('_certificat.json')),report=JSON.parse(new TextDecoder().decode(files[json]));
  const shaMatch=[];for(const f of report.files)shaMatch.push((await hex(files[f.name]))===f.sha256);
  // A second export: same files, PCM within −120 dBFS (seeded dither; float rounding measured at −126 to −147 dBFS).
  const second=unzip((await run('stems')).zip),pcm24=b=>{const v=new DataView(b.buffer,b.byteOffset+44),n=(b.length-44)/3,o=new Int32Array(n);for(let i=0;i<n;i++)o[i]=(v.getUint8(i*3)|v.getUint8(i*3+1)<<8|v.getInt8(i*3+2)<<16);return o;};
  let maxStep=0;for(const k of Object.keys(files).filter(k=>k.endsWith('.wav'))){const a=pcm24(files[k]),c=pcm24(second[k]);if(a.length!==c.length){maxStep=Infinity;break;}for(let i=0;i<a.length;i++)maxStep=Math.max(maxStep,Math.abs(a[i]-c[i]));}const identical=maxStep;
  const mix=await run('mix');
  workflow.exportModal();$('exportMode').value='mix';$('exportCertify').checked=false;await $('runExport').onclick();const stale={hidden:$('downloadCertificate').hidden,href:$('downloadCertificate').getAttribute('href')};
  return {names:Object.keys(files),report,text:first.certificate,shaMatch,identical,mixLink:mix.link,mixText:mix.certificate,mixProgress:mix.progress,stale,messages};
 });
 await writeFile(folder+'/stems-certificate.json',JSON.stringify(r.report,null,1));await writeFile(folder+'/stems-certificate.txt',r.text);await writeFile(folder+'/mix-certificate.txt',r.mixText);
 console.log(r.text);
 assert.ok(r.names.some(n=>n.endsWith('_certificat.json'))&&r.names.some(n=>n.endsWith('_certificat.txt')),'certificate inside the ZIP');
 assert.equal(r.report.status,'certified',JSON.stringify(r.report.checks));
 assert.equal(r.report.files.length,3);assert.ok(r.report.files.every(f=>f.reproducible&&/^[0-9a-f]{16}$/.test(f.pcmDigest)&&(f.secondRenderDiffDb==='-inf'||f.secondRenderDiffDb<=-120)),'two renders agree within −120 dBFS');
 assert.ok(r.report.checks.nullTest.passed&&r.report.checks.nullTest.stems===2,'Keys and Bus feed the master; Lead goes through the bus ('+JSON.stringify(r.report.checks.nullTest)+')');
 assert.ok(r.shaMatch.every(Boolean),'SHA-256 of each WAV matches its bytes');
 // −120 dBFS is 8.4 steps of 24 bits (2⁻²³ each): the reproducibility limit, applied to the written files.
 assert.ok(r.identical<=8,'a second export (24-bit, seeded dither) is the same PCM within −120 dBFS ('+r.identical+' steps of 24 bits)');
 assert.equal(r.report.settings.dither,true);assert.equal(r.report.project.dspRevision>=9,true);
 assert.match(r.mixLink,/certifié/);assert.match(r.mixText,/CERTIFIÉ/);assert.match(r.mixProgress,/export certifié/);
 assert.ok(r.stale.hidden&&!r.stale.href,'an uncertified export hides the previous certificate');
 assert.deepEqual(errors,[]);
 console.log('PASS: certified stems (reproducible, null test '+r.report.checks.nullTest.residualDb+' dB, SHA-256), re-export within −120 dBFS with seeded dither, certified mix');
}finally{await browser.close();}
