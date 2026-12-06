// AE.03 — EMBER oversampled 4x and RELAY computed in one processor (DSP revision 9), in Chromium.
import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';import {chromium} from 'playwright';
const folder='artifacts/ae03-ember-relay';await mkdir(folder,{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 const r=await page.evaluate(async()=>{
  const {AudioEngine,emptyProject}=await import('/audio.js');const {prepareStudioContext}=await import('/studio-pack-audio.js');const {pluginDefaults}=await import('/plugins.js');const RATE=48000;
  async function fx(id,rev,{values={},seconds=1.5,fill}){const length=Math.round(seconds*RATE),ctx=new OfflineAudioContext(2,length,RATE);await prepareStudioContext(ctx);
   const p=emptyProject();p.dspRevision=rev;p.masterVolume=0;p.mastering={inserts:[]};const tr=p.tracks[0];tr.volume=0;tr.pan=0;tr.exoInputChannels=2;tr.inserts=[id];
   tr.effects[id]={...(tr.effects[id]||pluginDefaults(tr.type).effects?.[id]||{}),enabled:true,...values};
   const engine=new AudioEngine(()=>p,()=>new Map()),graph=engine.buildGraph(ctx,{captureId:tr.id}),stage=graph.channels.get(tr.id).stages[id],buf=ctx.createBuffer(2,length,RATE);fill(buf);
   const src=ctx.createBufferSource();src.buffer=buf;src.connect(graph.channels.get(tr.id).input);src.start(0);const out=await ctx.startRendering();
   const kind=id==='relay'?(stage.worklet?'worklet':'native'):stage.shaper?.oversample;for(const ch of graph.channels.values())engine.disposeChannel(ch);return {out,kind};}
  const res={};
  // RELAY: an impulse, then the repeats. Left at T, right at T + 1.5 T, left again at T + 1.5 T + T…
  const impulse=b=>{b.getChannelData(0)[1000]=1;b.getChannelData(1)[1000]=1;};
  const peaks=o=>{const p=[];for(let c=0;c<2;c++){const x=o.getChannelData(c);for(let i=1;i<x.length-1;i++)if(Math.abs(x[i])>.02&&Math.abs(x[i])>=Math.abs(x[i-1])&&Math.abs(x[i])>Math.abs(x[i+1])&&x[i]>0)p.push([c,i]);}return p;};
  const relay=rev=>fx('relay',rev,{values:{mix:1,feedback:.5,tone:16000,beats:.5},seconds:3,fill:impulse});
  const first=await relay(9);res.relayKind=first.kind;res.relayPeaks=peaks(first.out);
  const diffs=[];for(let k=0;k<6;k++){await fx(['echo','orbit','aura','slap'][k%4],9,{fill:impulse});const again=await relay(9);let d=0;for(let c=0;c<2;c++){const a=again.out.getChannelData(c),b=first.out.getChannelData(c);for(let i=0;i<a.length;i++)d=Math.max(d,Math.abs(a[i]-b[i]));}diffs.push(d);}
  res.relayMaxDiff=Math.max(...diffs);res.relayLegacyKind=(await relay(8)).kind;
  // EMBER: a 7 kHz tone at −6 dBFS. Every product of the shaper lands on a multiple of 1 kHz; all but the
  // real harmonics (7, 14, 21 kHz) were folded back (aliasing).
  const tone=b=>{for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=.5*Math.sin(2*Math.PI*7000*i/RATE);}};
  const level=(x,f,from)=>{let re=0,im=0;for(let i=from;i<from+RATE;i++){re+=x[i]*Math.cos(2*Math.PI*f*i/RATE);im+=x[i]*Math.sin(2*Math.PI*f*i/RATE);}return 2*Math.hypot(re,im)/RATE;};
  for(const rev of [8,9]){const {out,kind}=await fx('ember',rev,{values:{mix:1},seconds:1.3,fill:tone}),x=out.getChannelData(0),from=RATE/4,fund=level(x,7000,from);
   const alias=Math.max(...Array.from({length:23},(_,k)=>(k+1)*1000).filter(f=>f%7000).map(f=>level(x,f,from)));res['ember'+rev]={kind,aliasDb:+(20*Math.log10(alias/fund)).toFixed(1),h3Db:+(20*Math.log10(level(x,21000,from)/fund)).toFixed(1)};}
  // EMBER dry/wet stays aligned at 4x (no comb filter): an impulse at mix 50 % gives one peak.
  {const {out}=await fx('ember',9,{values:{mix:.5,drive:0,character:0},seconds:.2,fill:b=>{b.getChannelData(0)[2000]=.25;b.getChannelData(1)[2000]=.25;}}),x=out.getChannelData(0);
   const strong=[];for(let i=1;i<x.length-1;i++)if(Math.abs(x[i])>.02&&Math.abs(x[i])>=Math.abs(x[i-1])&&Math.abs(x[i])>Math.abs(x[i+1]))strong.push(i);res.emberPeaks=strong;}
  return res;
 });
 await writeFile(folder+'/measurements.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r));
 const T=.5*60/120*48000;
 assert.equal(r.relayKind,'worklet');assert.equal(r.relayLegacyKind,'native','sessions before revision 9 keep the native circuit');
 const want=[[0,1000+T],[1,1000+T+1.5*T],[0,1000+2*T+1.5*T]];
 for(const [c,at] of want)assert.ok(r.relayPeaks.some(([pc,i])=>pc===c&&Math.abs(i-at)<=2),'repeat on '+(c?'right':'left')+' at '+at+' ('+JSON.stringify(r.relayPeaks)+')');
 assert.equal(r.relayMaxDiff,0,'six renders, between other effects, are identical');
 assert.equal(r.ember8.kind,'2x');assert.equal(r.ember9.kind,'4x');
 assert.ok(r.ember9.aliasDb<r.ember8.aliasDb-10,'4x folds back less ('+r.ember8.aliasDb+' → '+r.ember9.aliasDb+' dB)');
 assert.ok(Math.abs(r.ember9.h3Db-r.ember8.h3Db)<1,'same saturation character (3rd harmonic '+r.ember8.h3Db+' / '+r.ember9.h3Db+' dB)');
 assert.equal(r.emberPeaks.length,1,'dry and wet aligned at 4x ('+r.emberPeaks+')');
 assert.deepEqual(errors,[]);
 console.log('PASS: RELAY repeats on time and identical render after render; EMBER 4x aliasing '+r.ember8.aliasDb+' → '+r.ember9.aliasDb+' dB, dry/wet aligned; older sessions unchanged');
}finally{await browser.close();}
