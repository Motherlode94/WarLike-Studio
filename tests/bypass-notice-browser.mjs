// PLUG-S.03 — a session whose plug-ins are all in bypass (reported as "plug-ins that do nothing").
// Opens such a session through the real import, checks the inserts read BYP, the notice names them,
// "Activer" switches them on, the sound changes while playing, and the saved session keeps them on.
//   node tests/bypass-notice-browser.mjs   (STUDIO_TEST_CHROMIUM_PATH to use another Chromium)
import {createRequire} from 'node:module';import {createServer} from 'node:http';import {readFile,mkdir} from 'node:fs/promises';import assert from 'node:assert/strict';import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright'),root=path.resolve(import.meta.dirname,'../dist'),folder='docs/validation/plug-s03';await mkdir(folder,{recursive:true});
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{try{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep))throw Error();res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
// 40 s voice-like test signal (48 kHz stereo 16-bit WAV).
const sr=48000,n=sr*40,wav=Buffer.alloc(44+n*4);wav.write('RIFF',0);wav.writeUInt32LE(36+n*4,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22);wav.writeUInt32LE(sr,24);wav.writeUInt32LE(sr*4,28);wav.writeUInt16LE(4,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(n*4,40);
for(let i=0;i<n;i++){const t=i/sr,env=(i%24000)<16000?1:.35,v=env*(.35*Math.sin(2*Math.PI*196*t)+.18*Math.sin(2*Math.PI*392*t)+.08*Math.sin(2*Math.PI*2900*t)+.04*Math.sin(2*Math.PI*7200*t));wav.writeInt16LE(Math.round(v*30000),44+i*4);wav.writeInt16LE(Math.round(v*30000),46+i*4);}
const browser=await chromium.launch({headless:true,...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{}),args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage({viewport:{width:1600,height:960},acceptDownloads:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 // Tap every analyser the app creates, to read the level actually heard.
 await page.addInitScript(()=>{const ca=AudioContext.prototype.createAnalyser;globalThis.__taps=[];AudioContext.prototype.createAnalyser=function(...a){const an=ca.apply(this,a);__taps.push({ctx:this,an});return an;};
  globalThis.__level=async()=>{const ts=__taps.filter(t=>t.ctx.state==='running');for(const t of ts)t.x??=(()=>{const x=t.ctx.createAnalyser();x.fftSize=8192;t.an.connect(x);return x;})();const acc=new Map();
   for(let k=0;k<20;k++){await new Promise(r=>setTimeout(r,100));for(const t of ts){const d=new Float32Array(8192);t.x.getFloatTimeDomainData(d);let r=0;for(const v of d)r+=v*v;acc.set(t,(acc.get(t)||0)+r/8192);}}
   return Math.max(...[...acc.values()].map(v=>10*Math.log10(v/20+1e-20)));};});
 const url='http://127.0.0.1:'+server.address().port+'/';await page.goto(url);
 const project=await page.evaluate(async()=>{const {emptyProject}=await import('/audio.js'),{ensurePlugins,placeInsert}=await import('/plugins.js');
  const p=emptyProject();p.name='QA bypass';p.bpm=120;p.bars=20;const bus={id:'busv1',name:'BUS CHANTEUR 1',type:'bus',volume:0,pan:0,clips:[],output:'master'};ensurePlugins(bus);placeInsert(bus,0,'vectorcomp');
  const lead=p.tracks[0];Object.assign(lead,{id:'v1lead',name:'CHANTEUR 1 · LEAD',type:'audio',volume:0,output:'busv1',clips:[{id:'take',name:'Prise',audioId:'voice',start:0,length:20,fadeIn:0,fadeOut:0}]});ensurePlugins(lead);
  for(const [i,fx] of ['voxclean','voxtune','vectoreq','vectorcomp','sibil'].entries())placeInsert(lead,i,fx);
  Object.assign(lead.effects.vectorcomp,{threshold:-36,ratio:8});Object.assign(bus.effects.vectorcomp,{threshold:-30,ratio:6});
  for(const t of [lead,bus])for(const id of t.inserts.filter(Boolean))t.effects[id].enabled=false;p.tracks.push(bus);
  p.mastering={inserts:['balance','press','peak',null,null,null,null,null,null,null,null,null],bypass:true};return p;});
 await page.locator('#projectInput').setInputFiles({name:'qa-bypass.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:0,assets:[{id:'voice',name:'voice.wav',data:wav.toString('base64')}]}))});
 const notice=page.locator('#bypassNotice');await notice.waitFor();
 assert.match(await notice.textContent(),/6 plugins en bypass sur 2 pistes · chaîne master en bypass \(3 modules\)/);
 await page.locator('#modal').waitFor({state:'hidden'});
 await page.locator('[data-select-track="v1lead"]:visible').first().click();await page.waitForTimeout(400);
 const labels=await page.locator('[data-insert-track="v1lead"][data-insert-bypass]:visible').allTextContents();assert.ok(labels.length>=5&&labels.every(x=>x==='BYP'),JSON.stringify(labels));
 await page.screenshot({path:folder+'/before.png'});
 await page.locator('#play').click();await page.waitForTimeout(1500);const off=await page.evaluate(()=>__level());
 await notice.locator('[data-bypass-enable]').click();await page.waitForFunction(()=>/9 plugins activés · master actif/.test(document.querySelector('#toast').textContent));
 assert.equal(await notice.count(),0);
 const after=await page.locator('[data-insert-track="v1lead"][data-insert-bypass]:visible').allTextContents();assert.ok(after.length>=5&&after.every(x=>x==='●'),JSON.stringify(after));
 await page.waitForTimeout(600);const on=await page.evaluate(()=>__level());await page.screenshot({path:folder+'/after.png'});
 assert.ok(Number.isFinite(off)&&Number.isFinite(on)&&Math.abs(on-off)>3,'the plug-ins must change what is heard: '+off.toFixed(1)+' → '+on.toFixed(1)+' dB');
 await page.locator('#play').click();
 await page.locator('#projectMenuBtn').click();const download=page.waitForEvent('download');await page.locator('#saveProject').click();const saved=JSON.parse(await readFile(await (await download).path(),'utf8')).project;
 for(const t of saved.tracks)for(const id of t.inserts.filter(Boolean))assert.equal(t.effects[id].enabled,true,t.id+' '+id);assert.equal(saved.mastering.bypass,false);
 assert.deepEqual(errors,[]);
 console.log(`PASS PLUG-S.03: bypassed plug-ins shown as BYP, notice names 6 + master, "Activer" switches them on (heard level ${off.toFixed(1)} → ${on.toFixed(1)} dB), saved session keeps them on`);
}finally{await browser.close();server.close();}
