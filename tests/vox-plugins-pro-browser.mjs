// VOX LEVEL, VOX CLEAN and VOX DOUBLER — the new controls measured through the real engine in Chromium.
import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {createServer} from 'node:http';import {readFile,mkdir,writeFile} from 'node:fs/promises';import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright'),root=path.resolve(import.meta.dirname,'../dist'),folder='artifacts/vox-plugins-pro';await mkdir(folder,{recursive:true});
const server=createServer(async(req,res)=>{try{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep))throw Error();res.setHeader('content-type',file.endsWith('.js')?'text/javascript':'text/html');res.end(await readFile(file));}catch{res.writeHead(404);res.end();}});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const browser=await chromium.launch({headless:true,...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try{
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/mastering.js');
 const r=await page.evaluate(async()=>{
  const {AudioEngine,emptyProject}=await import('/audio.js');const {prepareStudioContext}=await import('/studio-pack-audio.js');const RATE=48000;
  async function render(id,state,signal,seconds,{dspRevision=null,automate=null}={}){
   const length=Math.round(seconds*RATE),ctx=new OfflineAudioContext(2,length,RATE);await prepareStudioContext(ctx);
   const p=emptyProject();if(dspRevision)p.dspRevision=dspRevision;p.masterVolume=0;const tr=p.tracks[0];tr.volume=0;tr.exoInputChannels=2;tr.inserts=[id];tr.effects[id]={...tr.effects[id],...state,enabled:true};
   const engine=new AudioEngine(()=>p,()=>new Map()),graph=engine.buildGraph(ctx,{captureId:tr.id}),buf=ctx.createBuffer(2,length,RATE);
   for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<length;i++)d[i]=signal(i/RATE,c);}
   const src=ctx.createBufferSource();src.buffer=buf;src.connect(graph.channels.get(tr.id).input);src.start();if(automate){tr.automation={mode:'read',curves:Object.fromEntries(Object.entries(automate).map(([k,v])=>[id+':'+k,[{bar:0,value:v},{bar:p.bars,value:v}]]))};engine.scheduleAutomation(ctx,graph,0,p.bars,0);}const out=await ctx.startRendering();for(const ch of graph.channels.values())engine.disposeChannel(ch);return [out.getChannelData(0),out.getChannelData(1)];
  }
  const rmsDb=(y,a,b)=>{let s=0;for(let i=Math.round(a*RATE);i<Math.round(b*RATE);i++)s+=y[i]*y[i];return 10*Math.log10(s/(Math.round(b*RATE)-Math.round(a*RATE))+1e-30);};
  const tone=(f,amp)=>t=>amp*Math.sin(2*Math.PI*f*t);
  const out={};
  // Automation reaches the DSP: a curve on each new control must sound like the same value set by hand.
  {const diff=(a,b)=>{let e=0,r=0;for(let i=0;i<a.length;i++){e+=(a[i]-b[i])**2;r+=b[i]*b[i];}return 10*Math.log10(e/(r+1e-30)+1e-30);};let seed=9;const noise=()=>((seed=(seed*16807)%2147483647)/2147483647*2-1);
   const phrase=t=>t<1?.3*Math.sin(2*Math.PI*220*t)+.05*Math.sin(2*Math.PI*7000*t):.003*noise(),cases=[
    ['voxlevel',{peakAttack:10,character:0,peakThreshold:-30,autoGain:false},{peakAttack:.1,character:1}],['voxclean',{gate:-90,listen:0},{gate:-50}],['voxclean',{listen:0},{listen:1}],['voxdoubler',{voices:2},{voices:4}]];out.automation={};
   for(const [id,base,auto] of cases){seed=9;const [hl,hr]=await render(id,{...base,...auto},phrase,2,{dspRevision:6});seed=9;const [al,ar]=await render(id,base,phrase,2,{dspRevision:6,automate:auto});seed=9;const [bl]=await render(id,base,phrase,2,{dspRevision:6});
    out.automation[id+':'+Object.keys(auto).join('+')]={vsHand:+Math.max(diff(al,hl),diff(ar,hr)).toFixed(1),vsStatic:+diff(bl,hl).toFixed(1)};}}
  // VOX LEVEL: after a loud phrase, a quiet probe shows how the gain comes back (Clean vs Classique FET → Optique).
  {const sig=t=>t<3?.5*Math.sin(2*Math.PI*300*t):.01*Math.sin(2*Math.PI*2000*t);const rec={};
   for(const character of [0,1]){const [y]=await render('voxlevel',{autoGain:false,character,peakThreshold:-12,levelThreshold:-30,ratio:4,release:240,mix:1,output:0},sig,8);const fin=rmsDb(y,7.5,8);let t=3.02;while(t<7.5&&rmsDb(y,t,t+.02)<fin-1)t+=.02;rec[character]=+(t-3).toFixed(2);}
   out.levelRecovery=rec;}
  // VOX CLEAN: a phrase, then 2 s of room noise at -60 dBFS; the expander lowers that noise. Listen: only sibilance.
  {let seed=5;const noise=()=>((seed=(seed*16807)%2147483647)/2147483647*2-1);const sig=t=>t<1?.3*Math.sin(2*Math.PI*220*t):.001*noise();
   const [off]=await render('voxclean',{gate:-90},sig,3),[on]=await render('voxclean',{gate:-50,gateRange:18},sig,3);out.gate={offDb:+rmsDb(off,2,3).toFixed(1),onDb:+rmsDb(on,2,3).toFixed(1),phraseOffDb:+rmsDb(off,.4,.9).toFixed(1),phraseOnDb:+rmsDb(on,.4,.9).toFixed(1)};
   const mix=t=>.3*Math.sin(2*Math.PI*200*t)+.3*Math.sin(2*Math.PI*7000*t);const band=(y,f)=>{let re=0,im=0;const a=Math.round(.5*RATE),n=RATE;for(let i=a;i<a+n;i++){const w=2*Math.PI*f*(i-a)/RATE;re+=y[i]*Math.cos(w);im+=y[i]*Math.sin(w);}return 20*Math.log10(2*Math.hypot(re,im)/n+1e-12);};
   const [normal]=await render('voxclean',{threshold:-40,range:12,frequency:7000},mix,1.6),[listen]=await render('voxclean',{threshold:-40,range:12,frequency:7000,listen:1},mix,1.6);
   out.listen={normal200:+band(normal,200).toFixed(1),normal7k:+band(normal,7000).toFixed(1),listen200:+band(listen,200).toFixed(1),listen7k:+band(listen,7000).toFixed(1)};}
  // VOX DOUBLER: impulse → one echo per voice, at the expected delays; revision 5 keeps two.
  {const impulse=t=>Math.abs(t-.05)<.5/RATE?1:0;const echoes=async(voices,dspRevision=null)=>{const [L,R]=await render('voxdoubler',{voices,detune:0,delay:24,width:.7,mix:1},impulse,.3,{dspRevision});const peaks=[];for(let i=Math.round(.06*RATE);i<Math.round(.2*RATE);i++){const v=Math.abs(L[i])+Math.abs(R[i]);if(v>.05&&v>=Math.abs(L[i-1])+Math.abs(R[i-1])&&v>=Math.abs(L[i+1])+Math.abs(R[i+1])){const ms=+((i/RATE-.05)*1000).toFixed(1);if(!peaks.length||ms-peaks.at(-1)>.5)peaks.push(ms);}}return peaks;};
   out.doubler={four:await echoes(4),two:await echoes(2),legacyFour:await echoes(4,5)};
   // Detune: instantaneous pitch of a single double (mix 100 %) on a 1 kHz tone, from zero crossings.
   const [y]=await render('voxdoubler',{voices:1,detune:20,delay:24,width:0,mix:1},tone(1000,.5),4);let last=null,min=1e9,max=0;for(let i=RATE;i<4*RATE;i++)if(y[i-1]<0&&y[i]>=0){const t=(i-1+y[i-1]/(y[i-1]-y[i]))/RATE;if(last!==null){const f=1/(t-last);min=Math.min(min,f);max=Math.max(max,f);}last=t;}
   out.doubler.detuneCents=+(1200*Math.log2(max/1000)).toFixed(1);out.doubler.detuneCentsDown=+(1200*Math.log2(1000/min)).toFixed(1);}
  return out;
 });
 await writeFile(path.join(folder,'report.json'),JSON.stringify(r,null,1));console.log(JSON.stringify(r));
 assert.ok(r.levelRecovery[1]>r.levelRecovery[0]*1.5,'Classique (optical phrase stage) recovers more slowly: '+JSON.stringify(r.levelRecovery));
 for(const [k,v] of Object.entries(r.automation))assert.ok(v.vsHand<-60&&v.vsStatic>-40,'automation of '+k+' reaches the DSP: '+JSON.stringify(v));
 assert.ok(r.gate.offDb-r.gate.onDb>10&&Math.abs(r.gate.phraseOffDb-r.gate.phraseOnDb)<.5,'expander lowers the noise between phrases, not the phrase: '+JSON.stringify(r.gate));
 assert.ok(r.listen.listen7k>r.listen.listen200+25&&r.listen.normal200>r.listen.listen200+25,'listen: only the removed sibilance: '+JSON.stringify(r.listen));
 assert.deepEqual(r.doubler.four.length,4);assert.deepEqual(r.doubler.two.length,2);assert.deepEqual(r.doubler.legacyFour.length,2,'revision 5 keeps two lines');
 for(const [i,expected] of [24,27,31,36].entries())assert.ok(Math.abs(r.doubler.four[i]-expected)<.2,'voice '+i+' at '+r.doubler.four[i]+' ms');
 assert.ok(Math.abs(r.doubler.detuneCents-20)<2&&Math.abs(r.doubler.detuneCentsDown-20)<2,'Detune 20 ct measured '+r.doubler.detuneCents+' / '+r.doubler.detuneCentsDown);
 console.log('PASS: VOX LEVEL, VOX CLEAN and VOX DOUBLER measured through the engine');
}finally{await browser.close();server.close();}
