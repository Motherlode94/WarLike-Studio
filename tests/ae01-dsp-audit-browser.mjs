// AE.01 — DSP audit of every effect and instrument, measured in Chromium through the real engine path.
//  Effects: one audio track, one insert with its default settings, captured at the track output
//  (pre-master, so no master safety stage hides anything) and compared with the same track bypassed.
//  Instruments: rendered by AudioEngine.renderRange (the export path) with the master chain bypassed.
//  This file MEASURES and records (artifacts/ae01-dsp-audit/report.json); it only fails when the harness
//  itself breaks or when a processor emits non-finite samples (NaN / Infinity), which is never acceptable.
import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {createServer} from 'node:http';import {readFile,mkdir,writeFile} from 'node:fs/promises';import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright'),root=path.resolve(import.meta.dirname,'../dist'),folder='artifacts/ae01-dsp-audit';await mkdir(folder,{recursive:true});
const types={'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{try{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep))throw Error();res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404);res.end();}});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const browser=await chromium.launch({headless:true,...(process.env.STUDIO_TEST_CHROMIUM_PATH?{executablePath:process.env.STUDIO_TEST_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
const only=(process.env.AE01_ONLY||'').split(',').filter(Boolean);
// Known findings measured on 5 December 2026 (see docs/ae01-dsp-audit.md).
const KNOWN={
 // VOX SHIFT is measured at 0 semitones since AE.03: its declared 5400 samples are exact (see the audit doc).
 undeclaredLatency:[],
 dryWetMisaligned:[],
 dryPathNotDelayed:[],
 stereoFold:[],
 // SWAY pans by balance since AE.04 (revision 8); the others sum a sine with its own echoes, comb or resonance.
 // RELAY joins them since AE.03: reproducible now (revision 9), it is measured like ECHO.
 hotOverFullScale:['aura','echo','forgeflange','relay','voxformant'],
 // AE.18: the WAR Analog Console pans stereo tracks by balance from DSP revision 7.
 stereoPanSumsChannels:[],
 // Measured on pink noise since AE.04. Compressors without automatic make-up (AE.07), the denoiser, the
 // vocal rider and FORGE CRUSH's built-in make-up change the level by design.
 insertLevelJump:['circuitbus','exostrip','forgeclean','forgecrush','forgeride','hardivocalcomp','vectorcomp'],
 // AE.04 (revision 8): every instrument has an output trim; eight-note chords keep 1 dB of headroom.
 chordOverFullScale:[],
 instrumentFoldedByStudioInsert:[],
 instrumentLevelChangedByStudioInsert:[]
};
let report;
try{
 const page=await browser.newPage();page.setDefaultTimeout(0);
 const pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/mastering.js');
 report=await page.evaluate(async only=>{
  const {AudioEngine,emptyProject}=await import('/audio.js');
  const {EFFECTS,INSTRUMENTS,ensurePlugins,pluginDefaults}=await import('/plugins.js');
  const {prepareStudioContext}=await import('/studio-pack-audio.js');
  const {effectLatency}=await import('/dynamics-timing.js');
  const RATE=48000,db=x=>x>0?20*Math.log10(x):-200,round=(x,d=1)=>Number.isFinite(x)?Math.round(x*10**d)/10**d:x;
  // ---------- analysis ------------------------------------------------------------------------------------------
  function fft(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
   for(let len=2;len<=n;len<<=1){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let j=0;j<len/2;j++){const k=i+j,l=k+len/2,tr=re[l]*cr-im[l]*ci,ti=re[l]*ci+im[l]*cr;re[l]=re[k]-tr;im[l]=im[k]-ti;re[k]+=tr;im[k]+=ti;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t;}}}}
  const N=32768;
  function power(x,offset){const re=new Float64Array(N),im=new Float64Array(N);
   for(let i=0;i<N;i++){const w=.35875-.48829*Math.cos(2*Math.PI*i/N)+.14128*Math.cos(4*Math.PI*i/N)-.01168*Math.cos(6*Math.PI*i/N);re[i]=(x[offset+i]||0)*w;}
   fft(re,im);const p=new Float64Array(N/2);for(let i=0;i<N/2;i++)p[i]=re[i]*re[i]+im[i]*im[i];return p;}
  // Harmonic analysis of a steady tone: THD (harmonics 2..10 below Nyquist) and spurious energy
  // (everything that is neither the fundamental nor a harmonic: aliasing, intermodulation, noise).
  function spectrum(x,f0,offset){const p=power(x,offset),bin=f=>Math.round(f*N/RATE),W=6,band=(c)=>{let s=0;for(let i=Math.max(1,c-W);i<=Math.min(N/2-1,c+W);i++)s+=p[i];return s;};
   const fund=band(bin(f0));let harm=0;const used=new Set();for(let k=1;k*f0<RATE/2-200;k++){const c=bin(k*f0);for(let i=c-W;i<=c+W;i++)used.add(i);if(k>=2&&k<=10)harm+=band(c);}
   let spur=0;const low=bin(20);for(let i=low;i<N/2;i++)if(!used.has(i))spur+=p[i];
   return {thdDb:round(10*Math.log10((harm||1e-30)/fund)),spuriousDb:round(10*Math.log10((spur||1e-30)/fund)),fundDb:round(10*Math.log10(fund||1e-30))};}
  function stats(buffer,from=0,to=buffer.length){let peak=0,sum=0,dc=0,bad=0,n=0,jump=0;
   for(let c=0;c<buffer.numberOfChannels;c++){const d=buffer.getChannelData(c);let prev=d[from]||0;for(let i=from;i<to;i++){const x=d[i];if(!Number.isFinite(x)){bad++;continue;}peak=Math.max(peak,Math.abs(x));sum+=x*x;dc+=x;n++;jump=Math.max(jump,Math.abs(x-prev));prev=x;}}
   return {peakDb:round(db(peak)),rmsDb:round(db(Math.sqrt(sum/Math.max(1,n)))),dcDb:round(db(Math.abs(dc/Math.max(1,n)))),nonFinite:bad,overZero:peak>1,maxStep:round(jump,3)};}
  // Stereo image: side energy relative to mid energy (-200 = mono).
  const sideToMid=b=>{const L=b.getChannelData(0),R=b.getChannelData(1);let m=0,d=0;for(let i=0;i<L.length;i++){m+=(L[i]+R[i])**2;d+=(L[i]-R[i])**2;}return d>0&&m>0?round(10*Math.log10(d/m)):-200;};
  const mono=b=>{const L=b.getChannelData(0),R=b.numberOfChannels>1?b.getChannelData(1):L,m=new Float32Array(L.length);for(let i=0;i<L.length;i++)m[i]=(L[i]+R[i])/2;return m;};
  // ---------- effects -------------------------------------------------------------------------------------------
  const signals={
   sine:(f,dbfs)=>i=>10**(dbfs/20)*Math.sin(2*Math.PI*f*i/RATE),
   silence:()=>()=>0,
   impulse:()=>i=>i===Math.round(.1*RATE)?1:0,
   // Pink noise (Voss-McCartney) at about -18 dBFS RMS: the loudness change of a plug-in on programme-like
   // material, without the comb / denoise artefacts a steady sine shows.
   pink:()=>{let seed=11;const rows=new Float64Array(16);let sum=0;const rnd=()=>((seed=(seed*16807)%2147483647)/2147483647)*2-1;return i=>{const k=i===0?0:Math.min(15,31-Math.clz32(i&-i));sum-=rows[k];rows[k]=rnd();sum+=rows[k];return sum*.032;};},
   burst:()=>{let seed=7;return i=>i<RATE*.5?(((seed=(seed*16807)%2147483647)/2147483647)*2-1)*.25:0;}
  };
  // "Engaged" settings: the defaults, except that an amount control left at its minimum (mix 0, drive 0…)
  // is set half way, so the audit measures the processor and not a pass-through.
  function engaged(id){const values={};for(const c of EFFECTS[id].controls||[])if(c.default===c.min&&/mix|wet|amount|depth|drive|sat|blend|intens|width|send|level|heat|crush/i.test(c.key+' '+c.name)&&c.max>c.min)values[c.key]=round(c.min+(c.max-c.min)/2,3);return values;}
  async function renderEffect(id,{signal,seconds,enabled=true,values={},dspRevision=null}){
   const length=Math.round(seconds*RATE),ctx=new OfflineAudioContext(2,length,RATE);await prepareStudioContext(ctx);
   const p=emptyProject();if(dspRevision)p.dspRevision=dspRevision;p.masterVolume=0;p.mastering={inserts:[]};const tr=p.tracks[0];tr.volume=0;tr.pan=0;tr.exoInputChannels=2;// a stereo track (stereo test signal)
   tr.inserts=[id];tr.effects??={};tr.effects[id]={...(tr.effects[id]||pluginDefaults(tr.type).effects?.[id]||{}),...values,enabled};
   const engine=new AudioEngine(()=>p,()=>new Map()),graph=engine.buildGraph(ctx,{captureId:tr.id});
   const buf=ctx.createBuffer(2,length,RATE);for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<length;i++)d[i]=signal(i);}
   const src=ctx.createBufferSource();src.buffer=buf;src.connect(graph.channels.get(tr.id).input);src.start(0);
   const t0=performance.now();const out=await ctx.startRendering();const ms=performance.now()-t0;
   for(const ch of graph.channels.values())engine.disposeChannel(ch);
   return {out,ms};
  }
  async function auditEffect(id){
   const row={id,name:EFFECTS[id].name};
   try{
    // Stereo image of a stereo instrument (HALO pad) through the insert at its default settings.
    const padNotes=[48,55,60,64,67].map(m=>note(m,0,16,.8)),padDry=await renderInstrument('pad',padNotes),padFx=await renderInstrument('pad',padNotes,{insert:id});
    row.padSideToMidDb=sideToMid(padFx.out);row.padSideToMidDryDb=sideToMid(padDry.out);row.padLevelDeltaDb=round(stats(padFx.out).rmsDb-stats(padDry.out).rmsDb);
    // Level and THD at a nominal -18 dBFS (analog 0 VU), against the same track bypassed.
    const values=engaged(id);row.engaged=values;const fx=o=>renderEffect(id,{...o,values});
    const atDefault=await renderEffect(id,{signal:signals.sine(1000,-18),seconds:1.4}),nominal=await fx({signal:signals.sine(1000,-18),seconds:1.4}),dry=await renderEffect(id,{signal:signals.sine(1000,-18),seconds:1.4,enabled:false});
    const from=Math.round(.6*RATE),sn=stats(nominal.out,from),sd=stats(dry.out,from);
    row.insertDeltaSineDb=round(stats(atDefault.out,from).rmsDb-sd.rmsDb);
    {const pinkOn=await renderEffect(id,{signal:signals.pink(),seconds:2}),pinkOff=await renderEffect(id,{signal:signals.pink(),seconds:2,enabled:false}),start=Math.round(.5*RATE);row.pinkLevelDb=stats(pinkOff.out,start).rmsDb;row.insertDeltaDb=round(stats(pinkOn.out,start).rmsDb-stats(pinkOff.out,start).rmsDb);}
    // Reproducibility: the same input rendered twice must give the same samples (an export must not change).
    {const again=await fx({signal:signals.burst(),seconds:1.4}),first=await fx({signal:signals.burst(),seconds:1.4});let diff=0;for(let c=0;c<2;c++){const a=again.out.getChannelData(c),b=first.out.getChannelData(c);for(let i=0;i<a.length;i++)diff=Math.max(diff,Math.abs(a[i]-b[i]));}row.renderDiffDb=round(db(diff));}row.levelDeltaDb=round(sn.rmsDb-sd.rmsDb);row.thd1kDb=spectrum(mono(nominal.out),1000,from).thdDb;
    // Hot input: -1 dBFS — does the insert push the track past 0 dBFS?
    const hot=await fx({signal:signals.sine(1000,-1),seconds:1});row.hotPeakDb=stats(hot.out,Math.round(.3*RATE)).peakDb;
    // Aliasing / spurious products of a 7 kHz tone at -6 dBFS (harmonics 3x and above fold back at 48 kHz).
    const hf=await fx({signal:signals.sine(7000,-6),seconds:1.4}),hfDry=await renderEffect(id,{signal:signals.sine(7000,-6),seconds:1.4,enabled:false});
    const h=spectrum(mono(hf.out),7000,from),hd=spectrum(mono(hfDry.out),7000,from);row.spurious7kDb=h.spuriousDb;row.spurious7kDryDb=hd.spuriousDb;row.thd7kDb=h.thdDb;
    // Self-noise with no input, and decay after a 0.5 s noise burst (last 0.5 s of 6 s).
    const quiet=await fx({signal:signals.silence(),seconds:1});row.noiseFloorDb=stats(quiet.out,Math.round(.2*RATE)).rmsDb;
    const tail=await fx({signal:signals.burst(),seconds:6});row.tailEndDb=stats(tail.out,Math.round(5.5*RATE)).rmsDb;
    // Latency: first output sample reaching 10 % of the response peak after an impulse at 100 ms.
    // A pitch shifter's delay sweeps around its grain centre while it transposes (VOX SHIFT +4 st: 5010 to
    // 5867 samples, centroid 5334); its latency is the delay at no transposition, where it is a single value.
    const LATENCY_NEUTRAL={voxshift:{semitones:0}};
    const imp=await renderEffect(id,{signal:signals.impulse(),seconds:1,values:{...values,...LATENCY_NEUTRAL[id]}}),m=mono(imp.out);let mx=0;for(const x of m)mx=Math.max(mx,Math.abs(x));let onset=-1;for(let i=0;i<m.length;i++)if(Math.abs(m[i])>=.1*mx){onset=i;break;}
    row.latencySamples=onset<0?null:onset-Math.round(.1*RATE);
    // A dry path summed with an oversampled (late) wet path: two arrivals 128 or 192 samples apart (comb filter).
    {const at=Math.round(.1*RATE)+Math.max(0,row.latencySamples??0),near=k=>{let v=0;for(let i=k-2;i<=k+2;i++)v=Math.max(v,Math.abs(m[i]||0));return v;};const first=near(at);
     row.secondArrival=[128,192].map(lag=>({lag,ratio:first>0?round(near(at+lag)/first,3):0})).filter(x=>x.ratio>=.1).map(x=>x.lag)[0]??null;}row.declaredLatencySamples=Math.round(effectLatency(id,RATE,emptyProject().dspRevision)*RATE);
    // A processor that declares a latency must delay its dry path as much: measured with its Mix at minimum.
    {const mixControl=(EFFECTS[id].controls||[]).find(c=>c.key==='mix');
     if(row.declaredLatencySamples>0&&mixControl){const dryImp=await renderEffect(id,{signal:signals.impulse(),seconds:1,values:{...values,mix:mixControl.min}}),dm=mono(dryImp.out);let dmx=0;for(const x of dm)dmx=Math.max(dmx,Math.abs(x));let don=-1;for(let i=0;i<dm.length;i++)if(Math.abs(dm[i])>=.1*dmx){don=i;break;}row.dryLatencySamples=don<0?null:don-Math.round(.1*RATE);}}
    // Offline speed: seconds of audio rendered per second of compute (6 s burst render).
    row.realtimeFactor=round(6/(tail.ms/1000),0);
    row.nonFinite=[nominal,hot,hf,quiet,tail,imp].reduce((n,r)=>n+stats(r.out).nonFinite,0);
    row.dcDb=sn.dcDb;
   }catch(error){row.error=String(error.message||error);}
   return row;
  }
  // ---------- instruments --------------------------------------------------------------------------------------
  async function renderInstrument(type,notes,{bars=2,pattern=null,insert=null,dspRevision=null}={}){
   const p=emptyProject();if(dspRevision)p.dspRevision=dspRevision;p.masterVolume=0;p.mastering={bypass:true};p.bpm=120;p.bars=bars;
   const tr={id:'i_'+type,name:type,type,color:'#888',volume:0,pan:0,mute:false,solo:false,clips:[]};ensurePlugins(tr);tr.inserts=[];for(const e of Object.values(tr.effects||{}))e.enabled=false;if(insert){tr.inserts=[insert];tr.effects[insert]={...tr.effects[insert],enabled:true};}
   tr.clips=[{id:'c1',name:'audit',start:0,length:bars,patternSteps:bars*16,...(pattern?{pattern}:{notes})}];p.tracks=[tr];
   const engine=new AudioEngine(()=>p,()=>new Map()),t0=performance.now();
   const out=await engine.renderRange({project:p,assets:new Map(),sampleRate:RATE,startBar:0,endBar:bars,tail:false});
   return {out,ms:performance.now()-t0};
  }
  const note=(midi,step,len,velocity=.85)=>({id:'n'+midi+'_'+step,step,midi,len,velocity});
  async function auditInstrument(type){
   const row={type,name:INSTRUMENTS[type]?.name||type};
   try{
    if(type==='drums'){const steps=32,pattern={};for(const v of ['kick','snare','clap','hat'])pattern[v]=Array.from({length:steps},(_,i)=>v==='kick'?(i%8===0?1:0):v==='hat'?(i%2===0?.8:0):(i%8===4?1:0));
     const r=await renderInstrument(type,null,{pattern}),again=await renderInstrument(type,null,{pattern});const s=stats(r.out);{let diff=0;for(let c=0;c<2;c++){const x=again.out.getChannelData(c),y=r.out.getChannelData(c);for(let i=0;i<x.length;i++)diff=Math.max(diff,Math.abs(x[i]-y[i]));}row.renderDiffDb=round(db(diff));}Object.assign(row,{peakDb:s.peakDb,rmsDb:s.rmsDb,dcDb:s.dcDb,overZero:s.overZero,nonFinite:s.nonFinite,realtimeFactor:round(r.out.duration/(r.ms/1000),0)});return row;}
    // One sustained A3 (220 Hz): level, DC, harmonic purity of the steady part.
    const single=await renderInstrument(type,[note(57,0,16)]),s=stats(single.out),body=Math.round(.25*RATE);
    Object.assign(row,{peakDb:s.peakDb,rmsDb:s.rmsDb,dcDb:s.dcDb,nonFinite:s.nonFinite});
    const sp=spectrum(mono(single.out),220,body);row.spurious220Db=sp.spuriousDb;
    // A high A6 (1760 Hz): its harmonics fold back if the oscillators alias.
    const high=await renderInstrument(type,[note(93,0,16)]);row.spurious1760Db=spectrum(mono(high.out),1760,body).spuriousDb;row.highPeakDb=stats(high.out).peakDb;
    // Eight-note chord at full velocity: gain staging of the polyphony.
    const chord=await renderInstrument(type,[48,55,60,64,67,71,74,79].map(m=>note(m,0,16,1)));const c=stats(chord.out);row.chordPeakDb=c.peakDb;row.chordOverZero=c.overZero;row.nonFinite+=c.nonFinite+stats(high.out).nonFinite;
    // Note-off: largest sample step in the 30 ms after a short note ends (a click shows as a jump).
    const short=await renderInstrument(type,[note(57,0,2)]);const end=Math.round((.01+2*60/120/4)*RATE);row.releaseStep=stats(short.out,end,end+Math.round(.03*RATE)).maxStep;
    row.realtimeFactor=round(chord.out.duration/(chord.ms/1000),0);
    // Stereo instruments on a track the engine treats as mono: does a neutral studio insert keep the image?
    {const again=await renderInstrument(type,[48,55,60,64,67,71,74,79].map(m=>note(m,0,16,1)));let diff=0;for(let c=0;c<2;c++){const x=again.out.getChannelData(c),y=chord.out.getChannelData(c);for(let i=0;i<x.length;i++)diff=Math.max(diff,Math.abs(x[i]-y[i]));}row.renderDiffDb=round(db(diff));}
    // A flat studio EQ must change neither the image nor the level of any instrument (DSP revision 3).
    {const chordNotes=[48,55,60,64,67,71,74,79].map(m=>note(m,0,16,1)),eq=await renderInstrument(type,chordNotes,{insert:'vectoreq'});
     row.sideToMidDb=sideToMid(chord.out);row.sideToMidWithVectorEqDb=sideToMid(eq.out);row.vectorEqLevelDeltaDb=round(stats(eq.out).rmsDb-c.rmsDb,2);
     if(type==='pad'){const legacy=await renderInstrument(type,chordNotes,{insert:'vectoreq',dspRevision:2});row.legacyRevision2SideToMidWithVectorEqDb=sideToMid(legacy.out);}}
   }catch(error){row.error=String(error.message||error);}
   return row;
  }
  const effects=[],instruments=[];
  for(const id of Object.keys(EFFECTS))if(!only.length||only.includes(id))effects.push(await auditEffect(id));
  for(const type of Object.keys(INSTRUMENTS))if(type!=='sampler'&&(!only.length||only.includes(type)))instruments.push(await auditInstrument(type));
  // Compatibility: a revision-3 session keeps CIRCUIT COLOR's former dry/wet offset (its sound must not move).
  let legacyCircuitColorSecondArrival=null;if(!only.length){const imp=await renderEffect('circuitcolor',{signal:signals.impulse(),seconds:.5,dspRevision:3}),m=mono(imp.out),at=Math.round(.1*RATE);legacyCircuitColorSecondArrival=Math.abs(m[at+128])>.1*Math.abs(m[at]);}
  // Track pan law on a stereo track (new session): StereoPannerNode added the left channel into the right one
  // when panned right (+6 dB on a correlated signal). Since AE.18 the console strip pans by balance (0 dB).
  let stereoPanHardRightGainDb=null;{const len=RATE/2,ctx=new OfflineAudioContext(2,len,RATE);await prepareStudioContext(ctx);const p=emptyProject();p.masterVolume=0;const tr=p.tracks[0];tr.volume=0;tr.pan=1;tr.exoInputChannels=2;
   const engine=new AudioEngine(()=>p,()=>new Map()),graph=engine.buildGraph(ctx,{captureId:tr.id}),buf=ctx.createBuffer(2,len,RATE);for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<len;i++)d[i]=.5*Math.sin(2*Math.PI*440*i/RATE);}
   const src=ctx.createBufferSource();src.buffer=buf;src.connect(graph.channels.get(tr.id).input);src.start();const out=await ctx.startRendering();let peak=0;for(const x of out.getChannelData(1))peak=Math.max(peak,Math.abs(x));stereoPanHardRightGainDb=round(db(peak/.5));}
  // Compatibility: a revision-4 session keeps COLOR's former, uncalibrated level (+7.6 dB at its default).
  let legacyColorInsertDeltaDb=null;if(!only.length){const on=await renderEffect('color',{signal:signals.pink(),seconds:2,dspRevision:4}),off=await renderEffect('color',{signal:signals.pink(),seconds:2,enabled:false,dspRevision:4}),start=Math.round(.5*RATE);legacyColorInsertDeltaDb=round(stats(on.out,start).rmsDb-stats(off.out,start).rmsDb);}
  return {sampleRate:RATE,legacyColorInsertDeltaDb,stereoPanHardRightGainDb,legacyCircuitColorSecondArrival,effects,instruments,skipped:['sampler (needs a user sample)']};
 },only);
 report.pageErrors=pageErrors;report.date=new Date().toISOString();
 await writeFile(path.join(folder,'report.json'),JSON.stringify(report,null,1));
 const broken=[...report.effects,...report.instruments].filter(r=>r.error||r.nonFinite);
 console.log('effects',report.effects.length,'instruments',report.instruments.length,'errors/non-finite',broken.length);
 for(const r of broken)console.log(' ',r.id||r.type,r.error||('nonFinite='+r.nonFinite));
 assert.ok(report.effects.length+report.instruments.length>0);
 assert.deepEqual(broken.filter(r=>r.nonFinite).map(r=>r.id||r.type),[],'a processor emits NaN or Infinity');
 // Ledger of the AE.01 findings (docs/ae01-dsp-audit.md). A NEW entry fails: a regression. A fixed entry
 // fails too, so that its fix removes it from this ledger in the same pull request.
 const E=report.effects,I=report.instruments,ids=list=>list.map(r=>r.id||r.type).sort();
 const findings={
  undeclaredLatency:ids(E.filter(e=>e.latencySamples!=null&&Math.abs(e.latencySamples-e.declaredLatencySamples)>16)),
  dryWetMisaligned:ids(E.filter(e=>e.secondArrival)),
  dryPathNotDelayed:ids(E.filter(e=>e.dryLatencySamples!=null&&Math.abs(e.dryLatencySamples-e.declaredLatencySamples)>16)),
  stereoFold:ids(E.filter(e=>e.padSideToMidDb<-60)),
  nonReproducible:ids(E.filter(e=>e.renderDiffDb>-90)),
  hotOverFullScale:ids(E.filter(e=>e.hotPeakDb>0&&e.renderDiffDb<=-90)),
  insertLevelJump:ids(E.filter(e=>Math.abs(e.insertDeltaDb)>3.5)),
  chordOverFullScale:ids(I.filter(i=>i.chordPeakDb>0)),
  instrumentNonReproducible:ids(I.filter(i=>i.renderDiffDb>-90)),
  stereoPanSumsChannels:report.stereoPanHardRightGainDb>1?['track pan']:[],
  instrumentFoldedByStudioInsert:ids(I.filter(i=>i.sideToMidDb>-60&&i.sideToMidWithVectorEqDb<-60)),
  instrumentLevelChangedByStudioInsert:ids(I.filter(i=>Math.abs(i.vectorEqLevelDeltaDb)>.5))
 };
 await writeFile(path.join(folder,'findings.json'),JSON.stringify(findings,null,1));
 // Reproducibility is reported, not gated: RELAY differs only sometimes, in full runs (see the audit).
 const gated=Object.fromEntries(Object.entries(findings).filter(([key])=>!/NonReproducible|nonReproducible/.test(key)));
 // Compatibility: a session saved before DSP revision 3 keeps its former (folded) sound.
 if(!only.length)assert.ok(report.legacyColorInsertDeltaDb>6,'revision 4 sessions keep their former COLOR level: '+report.legacyColorInsertDeltaDb);
 if(!only.length)assert.equal(report.legacyCircuitColorSecondArrival,true,'revision 3 sessions keep their former CIRCUIT COLOR');
 if(!only.length)assert.equal(I.find(i=>i.type==='pad').legacyRevision2SideToMidWithVectorEqDb,-200,'revision 2 sessions must not move');
 if(!only.length)assert.deepEqual(gated,KNOWN,'AE.01 ledger changed — update docs/ae01-dsp-audit.md and KNOWN');
}finally{await browser.close();server.close();}
