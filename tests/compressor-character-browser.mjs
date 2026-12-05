// AE.07 — compressor characters (Clean / FET / Optical) through the real worklet and engine path in Chromium.
// A -6 dBFS tone burst (short 50 ms, or long 3 s) drives VECTOR COMP into 18 dB of reduction; a quiet probe tone
// (-40 dBFS, below threshold) then shows how the gain recovers. Also: harmonic content at heavy reduction.
import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {createServer} from 'node:http';import {readFile,mkdir,writeFile} from 'node:fs/promises';import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright'),root=path.resolve(import.meta.dirname,'../dist'),folder='artifacts/compressor-character';await mkdir(folder,{recursive:true});
const server=createServer(async(req,res)=>{try{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep))throw Error();res.setHeader('content-type',file.endsWith('.js')?'text/javascript':'text/html');res.end(await readFile(file));}catch{res.writeHead(404);res.end();}});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const browser=await chromium.launch({headless:true,...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try{
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/mastering.js');
 const result=await page.evaluate(async()=>{
  const {AudioEngine,emptyProject}=await import('/audio.js');const {prepareStudioContext}=await import('/studio-pack-audio.js');const RATE=48000;
  async function render(character,{burst=0,seconds=4,probe=true,steady=false}={}){
   const length=Math.round(seconds*RATE),ctx=new OfflineAudioContext(2,length,RATE);await prepareStudioContext(ctx);
   const p=emptyProject();p.masterVolume=0;const tr=p.tracks[0];tr.volume=0;tr.exoInputChannels=2;tr.inserts=['vectorcomp'];
   tr.effects.vectorcomp={...tr.effects.vectorcomp,enabled:true,threshold:-30,ratio:4,attack:5,release:180,knee:6,mix:1,output:0,character};
   const engine=new AudioEngine(()=>p,()=>new Map()),graph=engine.buildGraph(ctx,{captureId:tr.id}),buf=ctx.createBuffer(2,length,RATE);
   for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<length;i++){const t=i/RATE;d[i]=steady?.5*Math.sin(2*Math.PI*1000*t):(t<burst?.5*Math.sin(2*Math.PI*1000*t):0)+(probe&&t>=burst?.01*Math.sin(2*Math.PI*2000*t):0);}}
   const src=ctx.createBufferSource();src.buffer=buf;src.connect(graph.channels.get(tr.id).input);src.start();const out=await ctx.startRendering();for(const ch of graph.channels.values())engine.disposeChannel(ch);return out.getChannelData(0);
  }
  // Time after the burst until the probe is within 1 dB of its final level, and until half the reduction is back.
  async function recovery(character,burst){
   const y=await render(character,{burst,seconds:burst+7}),win=Math.round(.01*RATE),rms=[];for(let i=Math.round(burst*RATE)+Math.round(.007*RATE);i+win<y.length;i+=win){let s=0;for(let j=0;j<win;j++)s+=y[i+j]**2;rms.push(10*Math.log10(s/win+1e-30));}
   const final=rms.at(-1),first=rms[0],full=rms.findIndex(v=>v>final-1)*.01,half=rms.findIndex(v=>v>first+(final-first)/2)*.01;return {reductionDb:+(final-first).toFixed(1),half:+half.toFixed(2),full:+full.toFixed(2)};
  }
  async function thd(character){const y=await render(character,{steady:true,seconds:1.5,probe:false}),out=y.subarray(RATE,RATE+24000);const bin=f=>{let re=0,im=0;for(let i=0;i<out.length;i++){const a=2*Math.PI*f*i/RATE;re+=out[i]*Math.cos(a);im+=out[i]*Math.sin(a);}return re*re+im*im;};let h=0;for(let k=2;k<=7;k++)h+=bin(1000*k);return +(10*Math.log10(h/bin(1000))).toFixed(1);}
  const r={};for(const [name,c] of [['clean',0],['fet',1],['optical',2]])r[name]={short:await recovery(c,.05),long:await recovery(c,3.5),thd:await thd(c)};return r;
 });
 await writeFile(path.join(folder,'report.json'),JSON.stringify(result,null,1));console.log(JSON.stringify(result));
 const {clean,fet,optical}=result;
 assert.ok(Math.abs(clean.short.full-clean.long.full)<=.03,'Clean release does not depend on the programme');
 assert.ok(fet.short.full<clean.short.full*.75&&fet.long.full>fet.short.full*2,'FET program-dependent release');
 for(const r of [optical.short,optical.long])assert.ok(r.half>=.03&&r.half<=.15,'Optical first half ~60 ms: '+r.half);
 assert.ok(optical.long.full>optical.short.full*2&&optical.long.full>2,'Optical slow tail grows with the compression');
 assert.ok(fet.thd>-45&&fet.thd<-20&&clean.thd<-70&&optical.thd<-60,'harmonics: FET coloured, Clean and Optical clean');
 console.log('PASS: compressor characters measured through the engine');
}finally{await browser.close();server.close();}
