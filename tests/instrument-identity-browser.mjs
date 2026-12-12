// PLUG-S.04 — instruments must not sound the same. Before this lot several rendered the same waveform:
// HARDI MBIRA = HARDI MALLET (0.999), HARDI HARPA ≈ PULSE ≈ FLUTE (0.98), WL STEEL ≈ CLEAN ≈ JAZZ ≈ NYLON
// (0.93–0.99, the string brightness was stuck). Renders the same two notes through each instrument and
// compares the waveforms of the first note (correlation, 1 = identical).
//   node tests/instrument-identity-browser.mjs   (STUDIO_TEST_CHROMIUM_PATH to use another Chromium)
import {createRequire} from 'node:module';import {createServer} from 'node:http';import {readFile,writeFile,mkdir} from 'node:fs/promises';import assert from 'node:assert/strict';import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright'),root=path.resolve(import.meta.dirname,'../dist'),folder='docs/validation/plug-s04';await mkdir(folder,{recursive:true});
const types={'.js':'text/javascript','.html':'text/html','.json':'application/json','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{try{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep))throw Error();res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
const LIST=['hardiharpa','hardimbira','hardicelesta','hardimallet','hardiflute','hardireed','hardibrass','hardistrings','hardichoira','hardisoul','hardipulse','hardiambient','wlsteel','wlnylon','wlfolk12','wljazz','wlclean','wlcrunch','wlmuted','pluck','wltitan','wlkora'];
try{
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/mastering.js');
 const waves=await page.evaluate(async list=>{const {AudioEngine,emptyProject}=await import('/audio.js'),{ensurePlugins}=await import('/plugins.js'),out={};
  for(const type of list){const q=emptyProject();q.bpm=120;q.bars=1;q.masterVolume=0;q.mastering={bypass:true};const tr=q.tracks[0];tr.type=type;tr.volume=0;tr.inserts=[];tr.effects={};delete tr.instrument;ensurePlugins(tr);
   tr.clips=[{id:'c',start:0,length:1,notes:[{id:'a',midi:60,step:0,len:8,velocity:.9},{id:'b',midi:64,step:8,len:8,velocity:.9}]}];
   const d=(await new AudioEngine(()=>q,()=>new Map()).renderRange({sampleRate:44100,tail:false})).getChannelData(0);out[type]=Array.from(d.slice(441,441+4096));}
  return out;},LIST);
 const corr=(a,b)=>{let d=0,x=0,y=0;for(let i=0;i<a.length;i++){d+=a[i]*b[i];x+=a[i]*a[i];y+=b[i]*b[i];}return d/Math.sqrt(x*y+1e-30);};
 const pairs=[];for(let i=0;i<LIST.length;i++)for(let j=i+1;j<LIST.length;j++)pairs.push({a:LIST[i],b:LIST[j],corr:+corr(waves[LIST[i]],waves[LIST[j]]).toFixed(3)});pairs.sort((p,q)=>q.corr-p.corr);
 await writeFile(folder+'/instrument-identity.json',JSON.stringify({closest:pairs.slice(0,15)},null,1));
 for(const type of LIST)assert.ok(Math.max(...waves[type].map(Math.abs))>1e-3,type+' is silent');
 for(const p of pairs)assert.ok(p.corr<.97,`${p.a} and ${p.b} render the same waveform (${p.corr})`);
 // The pairs that were identical before this lot are now clearly apart.
 const was=[['hardimbira','hardimallet'],['hardiharpa','hardipulse'],['hardiharpa','hardiflute'],['hardiflute','hardipulse'],['wlsteel','wlclean'],['wlnylon','wljazz'],['wljazz','wlclean'],['wlsteel','wljazz']];
 for(const [a,b] of was){const p=pairs.find(p=>p.a===a&&p.b===b||p.a===b&&p.b===a);assert.ok(p.corr<.9,`${a}/${b} still too close (${p.corr})`);}
 console.log('PASS PLUG-S.04: '+LIST.length+' instruments, closest pair '+pairs[0].a+'/'+pairs[0].b+' '+pairs[0].corr);
}finally{await browser.close();server.close();}
