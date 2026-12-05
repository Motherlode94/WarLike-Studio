// AE.08 — VCA bus and Vari-Mu characters measured through the real engine (GLUE, CIRCUIT BUS, PRESS) in Chromium.
import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {createServer} from 'node:http';import {readFile,mkdir,writeFile} from 'node:fs/promises';import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright'),root=path.resolve(import.meta.dirname,'../dist'),folder='artifacts/ae08-bus-compressors';await mkdir(folder,{recursive:true});
const server=createServer(async(req,res)=>{try{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep))throw Error();res.setHeader('content-type',file.endsWith('.js')?'text/javascript':'text/html');res.end(await readFile(file));}catch{res.writeHead(404);res.end();}});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const browser=await chromium.launch({headless:true,...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try{
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/mastering.js');
 const r=await page.evaluate(async()=>{
  const {AudioEngine,emptyProject}=await import('/audio.js');const {prepareStudioContext}=await import('/studio-pack-audio.js');const RATE=48000,SECONDS=7;
  // A long loud passage (3 s of 1 kHz at -6 dBFS), or a short hit (50 ms), then a quiet probe at -40 dBFS.
  const signal=(loud)=>t=>t<loud?.5*Math.sin(2*Math.PI*1000*t):.01*Math.sin(2*Math.PI*1000*t);
  async function render(id,values,loud){
   const length=SECONDS*RATE,ctx=new OfflineAudioContext(2,length,RATE);await prepareStudioContext(ctx);
   const p=emptyProject();p.masterVolume=0;const tr=p.tracks[0];tr.volume=0;tr.exoInputChannels=2;
   const state={enabled:true,threshold:-30,ratio:4,attack:5,release:180,knee:6,mix:1,makeup:0,output:0,...values};
   if(id==='press')p.mastering={inserts:['press'],press:state};else{tr.inserts=[id];tr.effects[id]={...tr.effects[id],...state};}
   const engine=new AudioEngine(()=>p,()=>new Map()),graph=engine.buildGraph(ctx),buf=ctx.createBuffer(2,length,RATE),f=signal(loud);
   for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<length;i++)d[i]=f(i/RATE);}
   const src=ctx.createBufferSource();src.buffer=buf;src.connect(id==='press'?graph.master:graph.channels.get(tr.id).input);src.start();
   const out=await ctx.startRendering();for(const ch of graph.channels.values())engine.disposeChannel(ch);for(const s of graph.mastering.effects.values())s.dispose();graph.mastering.press?.dispose();graph.mastering.peakProcessor?.dispose();
   return out.getChannelData(0);
  }
  const rms=(y,a,b)=>{let s=0;const i0=Math.round(a*RATE),i1=Math.round(b*RATE);for(let i=i0;i<i1;i++)s+=y[i]*y[i];return 10*Math.log10(s/(i1-i0)+1e-30);};
  // Time after the loud part until the probe is back within 1 dB of its final level.
  const recovery=(y,loud)=>{const fin=rms(y,SECONDS-.5,SECONDS);let t=loud+.02;while(t<SECONDS-.5&&rms(y,t,t+.02)<fin-1)t+=.02;return +(t-loud).toFixed(2);};
  const harmonic=(y,k)=>{const a=2,b=2.5,bin=f=>{let re=0,im=0;for(let i=Math.round(a*RATE);i<Math.round(b*RATE);i++){const w=2*Math.PI*f*i/RATE;re+=y[i]*Math.cos(w);im+=y[i]*Math.sin(w);}return re*re+im*im;};return +(10*Math.log10(bin(1000*k)/bin(1000))).toFixed(1);};
  const out={};
  for(const id of ['glue','circuitbus','press']){const row=out[id]={};
   const legacy=await render(id,{},3),clean=await render(id,{character:0},3);let diff=0;for(let i=0;i<legacy.length;i++)diff=Math.max(diff,Math.abs(legacy[i]-clean[i]));row.legacyDiff=diff;
   for(const [name,character] of [['clean',0],['vca',3],['varimu',4]]){const long=character?await render(id,{character},3):clean,short=await render(id,{character},.05);
    row[name]={long:recovery(long,3),short:recovery(short,.05),h2:harmonic(long,2),level:+rms(long,2,2.5).toFixed(1)};}}
  return out;
 });
 await writeFile(folder+'/measurements.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r));
 for(const [id,row] of Object.entries(r)){
  assert.equal(row.legacyDiff,0,id+': sessions without a character sound exactly as before');
  assert.ok(row.vca.short<row.clean.short*1.3,id+' VCA recovers like Clean after a hit: '+JSON.stringify(row));
  assert.ok(row.vca.long>row.vca.short*2,id+' VCA auto release holds after sustained compression: '+JSON.stringify(row));
  assert.ok(row.clean.h2<-80&&row.vca.h2<-80,id+' Clean and VCA add no colour: '+JSON.stringify(row));
  assert.ok(row.varimu.h2>-60&&row.varimu.h2<-25,id+' Vari-Mu adds even harmonics: '+JSON.stringify(row));
  assert.ok(row.varimu.level>row.clean.level+3,id+' Vari-Mu compresses more gently at the same ratio: '+JSON.stringify(row));
  assert.ok(row.varimu.long>row.varimu.short*1.5,id+' Vari-Mu release slows after sustained compression: '+JSON.stringify(row));
 }
 console.log('PASS: VCA bus and Vari-Mu on GLUE, CIRCUIT BUS and PRESS, measured through the engine; Clean unchanged');
}finally{await browser.close();server.close();}
