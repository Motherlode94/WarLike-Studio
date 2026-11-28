import assert from 'node:assert/strict';
import {chromium} from 'playwright';
// FORGE processors measured offline in a real browser (AudioWorklet DSP).
const b=await chromium.launch({headless:true});
const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:8765/');await p.waitForTimeout(1500);
const r=await p.evaluate(async()=>{
 const {createForgeEffects,syncForgeEffect}=await import('/forge-audio.js');const {FORGE_EFFECTS}=await import('/forge-pack.js');const {prepareStudioContext}=await import('/studio-pack-audio.js');
 const sr=48000;
 async function run(id,values,make,seconds=2,origin=0){const ctx=new OfflineAudioContext(2,sr*seconds,sr);await prepareStudioContext(ctx);ctx.__songOrigin=origin;const scope={nodes:[],cleanups:[],node:(k,...a)=>ctx[k](...a)};const m=createForgeEffects(ctx,scope,[id])[id];const def=Object.fromEntries(FORGE_EFFECTS[id].controls.map(c=>[c.key,c.default]));syncForgeEffect(id,m,{...def,...values,enabled:true},120,0,true);const src=ctx.createBufferSource();src.buffer=make(ctx);src.connect(m.input);m.output.connect(ctx.destination);src.start(0);const out=await ctx.startRendering();return out.getChannelData(0);}
 const hits=(level)=>ctx=>{const buf=ctx.createBuffer(2,ctx.length,sr);for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let k=0;k<4;k++){const s=Math.floor(k*.5*sr);for(let i=0;i<.45*sr;i++)d[s+i]=level*Math.sin(2*Math.PI*180*i/sr)*Math.exp(-i/(.12*sr));}}return buf;};
 const noise=(level)=>ctx=>{const buf=ctx.createBuffer(2,ctx.length,sr);let s=1;for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++){s=(s*16807)%2147483647;d[i]=level*((s/2147483647)*2-1);}}return buf;};
 const rms=(d,a,b)=>{let e=0;for(let i=Math.floor(a*sr);i<Math.floor(b*sr);i++)e+=d[i]*d[i];return 10*Math.log10(e/((b-a)*sr)+1e-20);};
 const peak=(d,a,b)=>{let m=0;for(let i=Math.floor(a*sr);i<Math.floor(b*sr);i++)m=Math.max(m,Math.abs(d[i]));return 20*Math.log10(m+1e-12);};
 const out={};
 for(const level of [.8,.08]){const flat=await run('forgepunch',{},hits(level)),atk=await run('forgepunch',{attack:12},hits(level)),sus=await run('forgepunch',{sustain:-18},hits(level));
  out['punch'+level]={attackPeakGain:+(peak(atk,.5,.52)-peak(flat,.5,.52)).toFixed(2),tailGainAttack:+(rms(atk,.75,.9)-rms(flat,.75,.9)).toFixed(2),tailGainSustain:+(rms(sus,.75,.9)-rms(flat,.75,.9)).toFixed(2),headGainSustain:+(peak(sus,.5,.505)-peak(flat,.5,.505)).toFixed(2)};}
 // Bands: neutral ratio 1 → flat; low +6 dB on a 80 Hz tone; high gain on 8 kHz.
 const tone=f=>ctx=>{const buf=ctx.createBuffer(2,ctx.length,sr);for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=.25*Math.sin(2*Math.PI*f*i/sr);}return buf;};
 const neutral={lowRatio:1,midRatio:1,highRatio:1};
 out.bands={};for(const f of [60,180,500,1500,3200,8000,14000]){const y=await run('forgebands',neutral,tone(f),1),dry=await run('forgebands',{...neutral,mix:0},tone(f),1);out.bands['flat'+f]=+(rms(y,.5,.9)-rms(dry,.5,.9)).toFixed(2);}
 const lowUp=await run('forgebands',{...neutral,lowGain:6},tone(60),1),lowRef=await run('forgebands',neutral,tone(60),1);out.bands.lowGain6=+(rms(lowUp,.5,.9)-rms(lowRef,.5,.9)).toFixed(2);
 const comp=await run('forgebands',{lowRatio:1,midRatio:8,highRatio:1,midThreshold:-30},tone(1000),1),compRef=await run('forgebands',neutral,tone(1000),1);out.bands.midCompressed=+(rms(comp,.5,.9)-rms(compRef,.5,.9)).toFixed(2);
 // Crush: loud vs quiet output difference shrinks (level destroyer), darkness cuts highs.
 const loud=await run('forgecrush',{crush:.8,crunch:0,darkness:0,output:0},noise(.5),1),quiet=await run('forgecrush',{crush:.8,crunch:0,darkness:0,output:0},noise(.05),1);out.crushInputDiff20dB_outputDiff=+(rms(loud,.3,.9)-rms(quiet,.3,.9)).toFixed(2);
 const bright=await run('forgecrush',{crush:.3,darkness:0},tone(8000),1),dark=await run('forgecrush',{crush:.3,darkness:1},tone(8000),1);out.crushDarkness8k=+(rms(dark,.3,.9)-rms(bright,.3,.9)).toFixed(2);
 // Tremor: 120 bpm, 1/4 rate (0.5 s), square, depth 1: first half of each beat open, second half closed.
 const t=await run('forgetremor',{depth:1,rate:4,shape:2},tone(500),2,0);out.tremor={open:+rms(t,.52,.72).toFixed(1),closed:+rms(t,.78,.98).toFixed(1),open2:+rms(t,1.02,1.22).toFixed(1)};
 const sw=await run('forgetremor',{depth:1,rate:4,shape:2,groove:1},tone(500),2,0);out.tremorSwing={openLate:+rms(sw,1.25,1.32).toFixed(1),closedLate:+rms(sw,1.38,1.62).toFixed(1)};
 return out;});
try{
 for(const level of ['0.8','0.08']){const x=r['punch'+level];assert.ok(x.attackPeakGain>9&&x.attackPeakGain<13,'punch attack '+level);assert.ok(Math.abs(x.tailGainSustain+18)<1.5,'punch sustain '+level);}
assert.ok(Math.abs(r['punch0.8'].attackPeakGain-r['punch0.08'].attackPeakGain)<.5,'transient designer is level independent');
 for(const [k,v] of Object.entries(r.bands))if(k.startsWith('flat'))assert.ok(Math.abs(v)<.1,'bands sum flat at '+k+': '+v);
 assert.ok(Math.abs(r.bands.lowGain6-6)<.3);assert.ok(r.bands.midCompressed<-10);
 assert.ok(Math.abs(r.crushInputDiff20dB_outputDiff)<3,'crush levels a 20 dB input change');assert.ok(r.crushDarkness8k<-20);
 assert.ok(r.tremor.open>-17&&r.tremor.closed<-60&&r.tremor.open2>-17,'tremor follows the beat grid');assert.ok(r.tremorSwing.openLate>-17&&r.tremorSwing.closedLate<-60,'swing delays the second pulse');
 assert.deepEqual(errors,[]);console.log('PASS: FORGE punch level-independent, bands flat sum, crush levelling/darkness, tremor tempo grid and swing',JSON.stringify(r));
}finally{await b.close();}
