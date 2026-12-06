import {chromium} from 'playwright';import {writeFile} from 'node:fs/promises';
const b=await chromium.launch({headless:true});const page=await b.newPage();await page.goto('http://127.0.0.1:8765/');
const r=await page.evaluate(async()=>{
 const {AudioEngine,emptyProject}=await import('/audio.js');const {prepareStudioContext}=await import('/studio-pack-audio.js');const {EFFECTS,pluginDefaults,placeInsert}=await import('/plugins.js');
 const {createVocalDemoSession}=await import('/vocal-demo-sessions.js');const {createRecordedVocalDemoMedia}=await import('/recorded-vocal-audio.js');const {voiceLevelGain}=await import('/recording.js');
 const RATE=48000,demo=createVocalDemoSession('vox-rnb'),media=await createRecordedVocalDemoMedia(demo),dec=new OfflineAudioContext(2,RATE,RATE);
 const first=await dec.decodeAudioData(media[0].data.slice(0));const SECS=Math.min(8,first.duration),src=first.getChannelData(0).slice(Math.round(RATE*1),Math.round(RATE*(1+SECS)));
 const g=10**(voiceLevelGain({numberOfChannels:1,length:src.length,sampleRate:first.sampleRate,getChannelData:()=>src}).gainDb/20);const sig=src.map(x=>x*g);
 async function render(id,enabled,values={}){const length=sig.length,ctx=new OfflineAudioContext(2,length,first.sampleRate);await prepareStudioContext(ctx);const p=emptyProject();p.masterVolume=0;p.mastering={inserts:[]};const tr=p.tracks[0];tr.volume=0;tr.pan=0;tr.inserts=Array(tr.inserts.length).fill(null);placeInsert(tr,0,id);Object.assign(tr.effects[id],values);tr.effects[id].enabled=enabled;
  const engine=new AudioEngine(()=>p,()=>new Map()),graph=engine.buildGraph(ctx,{captureId:tr.id}),buf=ctx.createBuffer(1,length,ctx.sampleRate);buf.getChannelData(0).set(sig);const s=ctx.createBufferSource();s.buffer=buf;s.connect(graph.channels.get(tr.id).input);s.start(0);const out=await ctx.startRendering();for(const ch of graph.channels.values())engine.disposeChannel(ch);return out.getChannelData(0);}
 function compare(on,off){const n=on.length;let best=-1,lag=0;for(let L=0;L<6000;L++){let a=0;for(let i=RATE;i<RATE+12000;i+=4)a+=on[i+L]*off[i];if(a>best){best=a;lag=L;}}let po=0,pf=0,pd=0,cr=0;for(let i=RATE/4;i<n-6000;i++){po+=on[i+lag]**2;pf+=off[i]**2;cr+=on[i+lag]*off[i];}const k=cr/pf;for(let i=RATE/4;i<n-6000;i++)pd+=(on[i+lag]-k*off[i])**2;return {levelDb:+(10*Math.log10(po/pf)).toFixed(1),changeDb:pd>0?+(10*Math.log10(pd/po)).toFixed(1):-999};}
 const rows=[];for(const id of ['sibil','exofocus'])for(const threshold of [-24,-28,-32,-36,-40,-44]){const values={threshold};const on=await render(id,true,values),off=await render(id,false,values);rows.push({id,threshold,...compare(on,off)});}
 let q=0;for(const x of sig)q+=x*x;return {voiceRmsDb:+(10*Math.log10(q/sig.length)).toFixed(1),rows};});
await writeFile('/tmp/fxv/real.json',JSON.stringify(r,null,1));console.log('voice RMS',r.voiceRmsDb);
for(const x of r.rows)console.log(x.id,JSON.stringify(x));
console.log('acting:',r.rows.filter(x=>!x.error&&x.changeDb>=-40).length,'/',r.rows.length);
await b.close();
