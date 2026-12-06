// AE.10 — Lampe / Bande / Transformateur through the real engine (CIRCUIT COLOR, VOX WARM, HARDI TAPE) in Chromium.
import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {createServer} from 'node:http';import {readFile,mkdir,writeFile} from 'node:fs/promises';import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright'),root=path.resolve(import.meta.dirname,'../dist'),folder='artifacts/ae10-saturation-circuits';await mkdir(folder,{recursive:true});
const server=createServer(async(req,res)=>{try{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep))throw Error();res.setHeader('content-type',file.endsWith('.js')?'text/javascript':'text/html');res.end(await readFile(file));}catch{res.writeHead(404);res.end();}});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const browser=await chromium.launch({headless:true,...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try{
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/mastering.js');
 const r=await page.evaluate(async()=>{
  const {AudioEngine,emptyProject}=await import('/audio.js');const {prepareStudioContext}=await import('/studio-pack-audio.js');const RATE=48000;
  const base={circuitcolor:{drive:6,bias:.3,tone:20000,mix:1,output:0},voxwarm:{drive:6,bias:.2,tone:18000,mix:1,output:0},harditape:{drive:6,tone:18000,mix:1,output:0,bump:0}};
  async function render(id,values,signal,seconds,automate=null){
   const length=Math.round(seconds*RATE),ctx=new OfflineAudioContext(2,length,RATE);await prepareStudioContext(ctx);
   const p=emptyProject();p.masterVolume=0;const tr=p.tracks[0];tr.volume=0;tr.exoInputChannels=2;tr.inserts=[id];tr.effects[id]={...tr.effects[id],...base[id],...values,enabled:true};
   const engine=new AudioEngine(()=>p,()=>new Map()),graph=engine.buildGraph(ctx,{captureId:tr.id}),buf=ctx.createBuffer(2,length,RATE);
   for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<length;i++)d[i]=signal(i);}
   const src=ctx.createBufferSource();src.buffer=buf;src.connect(graph.channels.get(tr.id).input);src.start();if(automate){tr.automation={mode:'read',curves:{[id+':circuit']:automate}};engine.scheduleAutomation(ctx,graph,0,p.bars,0);}const out=await ctx.startRendering();for(const ch of graph.channels.values())engine.disposeChannel(ch);return out.getChannelData(0);
  }
  const sine=(f,dbfs)=>i=>10**(dbfs/20)*Math.SQRT2*Math.sin(2*Math.PI*f*i/RATE);
  const bin=(y,f,a,b)=>{let re=0,im=0;for(let i=a;i<b;i++){const w=2*Math.PI*f*i/RATE;re+=y[i]*Math.cos(w);im+=y[i]*Math.sin(w);}return Math.sqrt(re*re+im*im)*2/(b-a);};
  const thd=(y,f)=>{const a=RATE/2,b=RATE;let h=0;for(let k=2;k<=6;k++)h+=bin(y,k*f,a,b)**2;return +(10*Math.log10(h/bin(y,f,a,b)**2)).toFixed(1);};
  const peakAt=y=>{let p=0,at=0;for(let i=0;i<y.length;i++)if(Math.abs(y[i])>p){p=Math.abs(y[i]);at=i;}return at;};
  const out={};
  for(const id of Object.keys(base)){const row=out[id]={};
   const legacy=await render(id,{},sine(1000,-18),.5),classic=await render(id,{circuit:0},sine(1000,-18),.5);let d=0;for(let i=0;i<legacy.length;i++)d=Math.max(d,Math.abs(legacy[i]-classic[i]));row.legacyDiff=d;
   const imp=i=>i===2000?.02:0;row.classicDelay=peakAt(await render(id,{circuit:0,drive:0},imp,.2))-2000;
   for(const model of [1,2,3]){const nominal=await render(id,{circuit:model},sine(1000,-18),1);const level=20*Math.log10(bin(nominal,1000,RATE/2,RATE)/(10**(-18/20)*Math.SQRT2));
    const half=await render(id,{circuit:model,mix:.5},sine(1000,-18),1),halfLevel=20*Math.log10(bin(half,1000,RATE/2,RATE)/(10**(-18/20)*Math.SQRT2));
    row[model]={level:+level.toFixed(2),halfMix:+halfLevel.toFixed(2),delay:peakAt(await render(id,{circuit:model,drive:0},imp,.2))-2000,thd40:thd(await render(id,{circuit:model,drive:12},sine(40,-12),1),40),thd1k:thd(await render(id,{circuit:model,drive:12},sine(1000,-12),1),1000)};}}
  // Automation of the circuit sounds like the same circuit set by hand; leaving Classique replays nothing.
  {const sig=sine(1000,-18),hand=await render('circuitcolor',{circuit:3,drive:12},sig,.6),auto=await render('circuitcolor',{circuit:0,drive:12},sig,.6,[{bar:0,value:3},{bar:4,value:3}]);let e=0,ref=0;for(let i=RATE/4;i<hand.length;i++){e+=(hand[i]-auto[i])**2;ref+=hand[i]**2;}out.automation=+(10*Math.log10(e/ref+1e-30)).toFixed(1);
   const burst=i=>i<RATE/4?.25*Math.sin(2*Math.PI*440*i/RATE):0,back=await render('circuitcolor',{circuit:0,drive:6},burst,2,[{bar:0,value:1},{bar:.125,value:0},{bar:.75,value:1},{bar:4,value:1}]);let peak=0;for(let i=Math.round(1.55*RATE);i<back.length;i++)peak=Math.max(peak,Math.abs(back[i]));out.stalePeak=peak;}
  return out;
 });
 await writeFile(folder+'/measurements.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r));
 for(const [id,row] of Object.entries(r).filter(([id])=>!['automation','stalePeak'].includes(id))){
  assert.equal(row.legacyDiff,0,id+': sessions without a circuit sound exactly as before');
  for(const model of [1,2,3]){const m=row[model];
   assert.ok(Math.abs(m.delay-row.classicDelay)<=1,id+'/'+model+' same latency as the WaveShaper: '+m.delay+' vs '+row.classicDelay);
   assert.ok(Math.abs(m.level)<1.5,id+'/'+model+' calibrated at the nominal level: '+m.level);
   assert.ok(Math.abs(m.halfMix-m.level)<1,id+'/'+model+' dry and circuit aligned (no comb at 50 % mix): '+JSON.stringify(m));}
  assert.ok(row[3].thd40>row[3].thd1k+20,id+' transformer distorts the low end: '+JSON.stringify(row[3]));
  assert.ok(row[1].thd1k>-50&&row[2].thd1k>-50,id+' tube and tape colour at 1 kHz: '+JSON.stringify(row));
 }
 assert.ok(r.automation<-60,'circuit automation = circuit set by hand: '+r.automation);assert.ok(r.stalePeak<1e-4,'nothing replayed when a circuit is engaged again: '+r.stalePeak);
 assert.deepEqual(errors,[]);console.log('PASS: three circuits on CIRCUIT COLOR, VOX WARM and HARDI TAPE through the engine; Classique unchanged');
}finally{await browser.close();server.close();}
