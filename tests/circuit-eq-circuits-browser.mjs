// AE.09 — CIRCUIT EQ circuits in Chromium: the sound of each circuit, measured with sine tones through the
// engine (track insert), must equal the curve drawn from circuit-eq-model.js (Web Audio biquad responses).
import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {createServer} from 'node:http';import {readFile,mkdir,writeFile} from 'node:fs/promises';import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright'),root=path.resolve(import.meta.dirname,'../dist'),folder='artifacts/circuit-eq-circuits';await mkdir(folder,{recursive:true});
const server=createServer(async(req,res)=>{try{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep))throw Error();res.setHeader('content-type',file.endsWith('.js')?'text/javascript':'text/html');res.end(await readFile(file));}catch{res.writeHead(404);res.end();}});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const browser=await chromium.launch({headless:true,...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try{
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/mastering.js');
 const result=await page.evaluate(async()=>{
  const {AudioEngine,emptyProject}=await import('/audio.js');const {prepareStudioContext}=await import('/studio-pack-audio.js');const {circuitEqFilters}=await import('/circuit-eq-model.js');
  const RATE=48000,freqs=[40,100,220,600,1000,3000,5500,10000,15000],setting={lowFreq:100,low:8,bodyFreq:600,body:-6,presenceFreq:3000,presence:4,airFreq:10000,air:6,output:0};
  async function measure(state){
   const seconds=freqs.length*.3,length=Math.round(seconds*RATE),ctx=new OfflineAudioContext(2,length,RATE);await prepareStudioContext(ctx);
   const p=emptyProject();p.masterVolume=0;const tr=p.tracks[0];tr.volume=0;tr.exoInputChannels=2;tr.inserts=['circuiteq'];tr.effects.circuiteq={...tr.effects.circuiteq,...state};
   const engine=new AudioEngine(()=>p,()=>new Map()),graph=engine.buildGraph(ctx,{captureId:tr.id}),buf=ctx.createBuffer(2,length,RATE),seg=Math.round(.3*RATE);
   for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<length;i++){const f=freqs[Math.floor(i/seg)];d[i]=.1*Math.sin(2*Math.PI*f*(i%seg)/RATE);}}
   const src=ctx.createBufferSource();src.buffer=buf;src.connect(graph.channels.get(tr.id).input);src.start();const y=(await ctx.startRendering()).getChannelData(0);for(const ch of graph.channels.values())engine.disposeChannel(ch);
   return freqs.map((f,k)=>{let s=0,n=0;for(let i=k*seg+Math.round(.15*RATE);i<(k+1)*seg;i++){s+=y[i]*y[i];n++;}return 20*Math.log10(Math.sqrt(s/n)/(.1/Math.SQRT2));});
  }
  function model(state){const ctx=new OfflineAudioContext(1,128,RATE),total=new Float32Array(freqs.length),mag=new Float32Array(freqs.length),ph=new Float32Array(freqs.length);
   for(const d of circuitEqFilters(state,RATE/2)){const f=ctx.createBiquadFilter();f.type=d.type;f.frequency.value=d.frequency;f.gain.value=d.gain;f.Q.value=d.Q;f.getFrequencyResponse(Float32Array.from(freqs),mag,ph);for(let i=0;i<freqs.length;i++)total[i]+=20*Math.log10(mag[i]);}return [...total];}
  const out={};for(const circuit of [0,1,2,3]){const s={...setting,enabled:true,circuit};out[circuit]={measured:(await measure(s)).map(v=>+v.toFixed(2)),model:model(s).map(v=>+v.toFixed(2))};}
  return {freqs,out};
 });
 await writeFile(path.join(folder,'report.json'),JSON.stringify(result,null,1));
 for(const [circuit,{measured,model}] of Object.entries(result.out))measured.forEach((m,i)=>assert.ok(Math.abs(m-model[i])<.35,'circuit '+circuit+' at '+result.freqs[i]+' Hz: sound '+m+' dB, curve '+model[i]+' dB'));
 const at=(c,f)=>result.out[c].measured[result.freqs.indexOf(f)];
 assert.ok(at(3,220)<at(0,220)-1.5,'passive circuit: dip above the low boost');assert.ok(at(2,5500)>at(0,5500)+.8,'inductor: lift under the high shelf');
 console.log('PASS: each CIRCUIT EQ circuit sounds like its curve',JSON.stringify(result.out));
}finally{await browser.close();server.close();}
