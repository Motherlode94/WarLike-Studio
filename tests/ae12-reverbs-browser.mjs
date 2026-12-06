// AE.12 — Salle / Chambre / Plaque / Ressort through the real engine (AURA, EXO SPACE) in Chromium.
import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {createServer} from 'node:http';import {readFile,mkdir,writeFile} from 'node:fs/promises';import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright'),root=path.resolve(import.meta.dirname,'../dist'),folder='artifacts/ae12-reverbs';await mkdir(folder,{recursive:true});
const server=createServer(async(req,res)=>{try{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep))throw Error();res.setHeader('content-type',file.endsWith('.js')?'text/javascript':'text/html');res.end(await readFile(file));}catch{res.writeHead(404);res.end();}});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const browser=await chromium.launch({headless:true,...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try{
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/mastering.js');
 const r=await page.evaluate(async()=>{
  const {AudioEngine,emptyProject}=await import('/audio.js');const {prepareStudioContext}=await import('/studio-pack-audio.js');const RATE=48000;
  let seed=5;const noise=()=>((seed=(seed*16807)%2147483647)/2147483647*2-1);
  // Wet signal only: the plug-in rendered with its mix, minus the same render with the effect bypassed.
  async function render(id,values,signal,seconds){
   const length=Math.round(seconds*RATE),ctx=new OfflineAudioContext(2,length,RATE);await prepareStudioContext(ctx);
   const p=emptyProject();p.masterVolume=0;const tr=p.tracks[0];tr.volume=0;tr.exoInputChannels=2;
   if(id==='aura'){tr.inserts=['aura'];tr.effects.aura={...tr.effects.aura,enabled:true,mix:.3,preDelay:0,decay:1.8,tone:20000,...values};}
   else{tr.inserts=['exospace'];tr.effects.exospace={...tr.effects.exospace,enabled:true,predelay:0,decay:1.8,damping:16000,width:1,mix:1,output:0,...values};}
   const engine=new AudioEngine(()=>p,()=>new Map()),graph=engine.buildGraph(ctx,{captureId:tr.id}),buf=ctx.createBuffer(2,length,RATE);
   seed=5;for(let i=0;i<length;i++){const v=signal(i);buf.getChannelData(0)[i]=v;buf.getChannelData(1)[i]=v;}
   const src=ctx.createBufferSource();src.buffer=buf;src.connect(graph.channels.get(tr.id).input);src.start();const out=await ctx.startRendering();for(const ch of graph.channels.values())engine.disposeChannel(ch);return [out.getChannelData(0),out.getChannelData(1)];
  }
  const burst=i=>i<RATE?noise()*.177:0,imp=i=>i===0?1:0;
  const rms=(y,a,b)=>{let s=0;for(let i=Math.round(a*RATE);i<Math.round(b*RATE);i++)s+=y[i]*y[i];return Math.sqrt(s/(Math.round(b*RATE)-Math.round(a*RATE)))};
  const db=x=>20*Math.log10(x+1e-30);
  const band=(x,f)=>{const w=2*Math.PI*f/RATE,al=Math.sin(w)/2.8,c=Math.cos(w),a0=1+al;const y=new Float64Array(x.length);let x1=0,x2=0,y1=0,y2=0;for(let i=0;i<x.length;i++){const v=(al*x[i]-al*x2)/a0-(-2*c/a0)*y1-((1-al)/a0)*y2;x2=x1;x1=x[i];y2=y1;y1=v;y[i]=v}return y};
  const rt60=x=>{let e=0;const E=new Float64Array(x.length);for(let i=x.length-1;i>=0;i--){e+=x[i]*x[i];E[i]=e}let i5=-1,i25=-1;for(let i=0;i<x.length;i++){const d=10*Math.log10(E[i]/E[0]+1e-30);if(i5<0&&d<-5)i5=i;if(d<-25){i25=i;break}}return +((i25-i5)/RATE*3).toFixed(2)};
  const out={};
  for(const id of ['aura','exospace']){const row=out[id]={};
   const dry=await render(id,{mix:0},burst,2.5),legacy=await render(id,{},burst,2.5),classic=await render(id,{type:0},burst,2.5);
   let d=0;for(let i=0;i<legacy[0].length;i++)d=Math.max(d,Math.abs(legacy[0][i]-classic[0][i]));row.legacyDiff=d;
   const wet=y=>y.map((v,i)=>v-dry[0][i]);const ref=rms(wet(classic[0]),.3,1);row.classic=+db(ref).toFixed(1);
   const dryImp=await render(id,{mix:0},imp,4);
   for(const [name,type] of [['salle',1],['chambre',2],['plaque',3],['ressort',4]]){
    const w=await render(id,{type},burst,2.5),both=await render(id,{type,mix:id==='aura'?.7:1},imp,4);
    // AURA keeps its dry path at every mix: remove it so only the reverberation is measured.
    const l=both[0].map((v,i)=>v-(id==='aura'?dryImp[0][i]:0)),rr=both[1].map((v,i)=>v-(id==='aura'?dryImp[1][i]:0));
    const wl=wet(w[0]);let c=0,a=0,b=0;for(let i=RATE*.2;i<RATE*1.2;i++){c+=l[i]*rr[i];a+=l[i]*l[i];b+=rr[i]*rr[i]}
    row[name]={levelVsClassic:+(db(rms(wl,.3,1))-db(ref)).toFixed(1),rt1k:rt60(band(l,1000)),rt250:rt60(band(l,250)),rt4k:rt60(band(l,4000)),corr:+(c/Math.sqrt(a*b)).toFixed(2),finite:l.every(Number.isFinite)};
   }
  }
  return out;
 });
 await writeFile(folder+'/measurements.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r));
 if(process.env.AE12_CALIBRATE)process.exit(0);
 for(const [id,row] of Object.entries(r)){
  assert.equal(row.legacyDiff,0,id+': sessions without a type sound exactly as before');
  for(const name of ['salle','chambre','plaque','ressort']){const m=row[name];
   assert.ok(m.finite,id+'/'+name+' finite');
   assert.ok(Math.abs(m.levelVsClassic)<=1.5,id+'/'+name+' level matched to Classique: '+JSON.stringify(m));
   assert.ok(Math.abs(m.corr)<.35,id+'/'+name+' decorrelated stereo: '+m.corr);
  }
  for(const name of ['salle','chambre','plaque'])assert.ok(row[name].rt1k>1.8*.75&&row[name].rt1k<1.8*1.25,id+'/'+name+' RT60 at 1 kHz follows Decay: '+row[name].rt1k);
  assert.ok(row.salle.rt250>row.salle.rt4k*1.3,id+' hall: lows last longer than highs '+JSON.stringify(row.salle));
  assert.ok(row.plaque.rt4k>row.plaque.rt1k*.8,id+' plate: bright, almost flat decay '+JSON.stringify(row.plaque));
 }
 assert.deepEqual(errors,[]);console.log('PASS: Salle, Chambre, Plaque and Ressort on AURA and EXO SPACE through the engine; Classique unchanged');
}finally{await browser.close();server.close();}
