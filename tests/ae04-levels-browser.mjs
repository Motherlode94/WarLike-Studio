// AE.04 — instrument levels and SWAY's pan law (DSP revision 8), in Chromium.
//  AE04_MEASURE=1 node tests/ae04-levels-browser.mjs   prints the trim table for dist/instrument-levels.js
//  node tests/ae04-levels-browser.mjs                  checks every instrument at revision 8, and that
//                                                      revision 7 sessions are unchanged.
import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';import {chromium} from 'playwright';
const folder='artifacts/ae04-levels';await mkdir(folder,{recursive:true});
const measure=!!process.env.AE04_MEASURE;
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 const r=await page.evaluate(async measure=>{
  const {AudioEngine,emptyProject}=await import('/audio.js');const {INSTRUMENTS,ensurePlugins}=await import('/plugins.js');
  const L=await import('/instrument-levels.js');const RATE=48000;
  const note=(midi,step,len,velocity=.85)=>({id:'n'+midi+'_'+step,step,midi,len,velocity});
  async function render(type,notes,revision){
   const p=emptyProject();p.dspRevision=revision;p.masterVolume=0;p.mastering={bypass:true};p.bpm=120;p.bars=2;
   const tr={id:'i_'+type,name:type,type,color:'#888',volume:0,pan:0,mute:false,solo:false,clips:[]};ensurePlugins(tr);tr.inserts=[];for(const e of Object.values(tr.effects||{}))e.enabled=false;
   tr.clips=[{id:'c1',name:'lv',start:0,length:2,patternSteps:32,notes}];p.tracks=[tr];
   const out=await new AudioEngine(()=>p,()=>new Map()).renderRange({project:p,assets:new Map(),sampleRate:RATE,startBar:0,endBar:2,tail:false});
   let peak=0;for(let c=0;c<out.numberOfChannels;c++)for(const x of out.getChannelData(c))peak=Math.max(peak,Math.abs(x));
   return +(20*Math.log10(peak+1e-12)).toFixed(2);
  }
  const chord=()=>[48,55,60,64,67,71,74,79].map(m=>note(m,0,16,1)),rows=[];
  const types=Object.keys(INSTRUMENTS).filter(t=>t!=='sampler'&&t!=='drums');
  for(const type of types){
   const rev=measure?7:8,single=await render(type,[note(57,0,16)],rev),full=await render(type,chord(),rev);
   rows.push({type,single,chord:full,trim:measure?L.computeTrimDb(single,full):L.instrumentTrimDb(type,8)});
  }
  const out={rows,missing:types.filter(t=>!(t in L.INSTRUMENT_TRIM_DB))};
  if(!measure){
   // Revision 7 sessions do not move.
   out.legacy={keys:[await render('keys',[note(57,0,16)],7)],bass:await render('bass',chord(),7)};
   // SWAY on a correlated stereo signal, auto-pan at full depth: revision 7 sums (+6 dB), revision 8 does not.
   const {prepareStudioContext}=await import('/studio-pack-audio.js');
   async function sway(revision){
    const length=RATE,ctx=new OfflineAudioContext(2,length,RATE);await prepareStudioContext(ctx);
    const p=emptyProject();p.dspRevision=revision;p.masterVolume=0;const tr=p.tracks[0];tr.volume=0;tr.pan=0;tr.exoInputChannels=2;tr.inserts=['sway'];
    tr.effects.sway={...tr.effects.sway,enabled:true,rate:2,depth:0,pan:1,mix:1,output:0};
    const engine=new AudioEngine(()=>p,()=>new Map()),graph=engine.buildGraph(ctx,{captureId:tr.id}),buf=ctx.createBuffer(2,length,RATE);
    for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<length;i++)d[i]=.25*Math.sin(2*Math.PI*1000*i/RATE);}
    const src=ctx.createBufferSource();src.buffer=buf;src.connect(graph.channels.get(tr.id).input);src.start();const o=await ctx.startRendering();for(const c of graph.channels.values())engine.disposeChannel(c);
    let peak=0;for(let c=0;c<2;c++)for(const x of o.getChannelData(c))peak=Math.max(peak,Math.abs(x));return +(20*Math.log10(peak/.25)).toFixed(2);
   }
   out.sway={rev7:await sway(7),rev8:await sway(8)};
   // Library and preset auditions (straight to the master) hear the same trim as playback.
   {const ctx=new OfflineAudioContext(2,128,RATE),p8=emptyProject(),e8=new AudioEngine(()=>p8,()=>new Map());e8.ctx=ctx;e8.master=ctx.createGain();
    const n=e8.previewOutput('hardiambient');out.preview={trimDb:+(20*Math.log10(n.gain.value)).toFixed(2),wantDb:L.instrumentTrimDb('hardiambient',8),reused:e8.previewOutput('hardiambient')===n,drumsDirect:e8.previewOutput('drums')===e8.master};
    p8.dspRevision=7;out.preview.legacyDirect=e8.previewOutput('hardiambient')===e8.master;}
  }
  return out;
 },measure);
 await writeFile(folder+'/levels.json',JSON.stringify(r,null,1));
 if(measure){console.log(JSON.stringify(Object.fromEntries(r.rows.map(x=>[x.type,x.trim]))));console.log(JSON.stringify(r.rows));process.exit(0);}
 const {TARGET_NOTE_DB,CHORD_CEILING_DB}=await import('../dist/instrument-levels.js');
 assert.deepEqual(r.missing,[],'every instrument has a measured trim');
 const notes=r.rows.map(x=>x.single),spread=Math.max(...notes)-Math.min(...notes);
 for(const x of r.rows){
  assert.ok(x.chord<=CHORD_CEILING_DB+.3,x.type+': eight-note chord at '+x.chord+' dBFS');
  const chordLimited=x.chord>=CHORD_CEILING_DB-.5;if(!chordLimited)assert.ok(Math.abs(x.single-TARGET_NOTE_DB)<.5,x.type+': one note at '+x.single+' dBFS');
 }
 assert.ok(Math.abs(r.legacy.keys[0]-r.rows.find(x=>x.type==='keys').single+r.rows.find(x=>x.type==='keys').trim)<.05,'revision 7 keeps the old level of keys');
 assert.ok(r.legacy.bass>0,'revision 7 bass chord still goes over 0 dBFS, as before ('+r.legacy.bass+')');
 assert.ok(r.sway.rev7>5.5,'SWAY revision 7 keeps its law ('+r.sway.rev7+' dB)');assert.ok(Math.abs(r.sway.rev8)<.05,'SWAY revision 8 pans by balance ('+r.sway.rev8+' dB)');
 assert.equal(r.preview.trimDb,r.preview.wantDb,'auditions hear the trim');assert.ok(r.preview.reused&&r.preview.drumsDirect&&r.preview.legacyDirect,'one node per type; drums and older sessions go straight to the master');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({spread:+spread.toFixed(1),sway:r.sway,chordLimited:r.rows.filter(x=>x.chord>=CHORD_CEILING_DB-.5).map(x=>x.type+' '+x.single)}));
 console.log('PASS: '+r.rows.length+' instruments aligned (one note '+TARGET_NOTE_DB+' dBFS, chords ≤ '+CHORD_CEILING_DB+' dBFS), revision 7 unchanged, SWAY by balance');
}finally{await browser.close();}
