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
 // Width sur une piste mono : la sortie devient stéréo (canal droit décalé), Width 0 reste mono.
 const monoStereo=async(id,values)=>{const ctx=new OfflineAudioContext(2,sr,sr);await prepareStudioContext(ctx);ctx.__songOrigin=0;const scope={nodes:[],cleanups:[],node:(k,...a)=>ctx[k](...a)};const m=createForgeEffects(ctx,scope,[id])[id];const def=Object.fromEntries(FORGE_EFFECTS[id].controls.map(c=>[c.key,c.default]));syncForgeEffect(id,m,{...def,...values,enabled:true},120,0,true);
  const src=ctx.createBufferSource(),buf=ctx.createBuffer(1,ctx.length,sr),d=buf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=.25*Math.sin(2*Math.PI*500*i/sr);src.buffer=buf;src.connect(m.input);m.output.connect(ctx.destination);src.start();
  const r=await ctx.startRendering(),L=r.getChannelData(0),R=r.getChannelData(1);let side=0,sum=0;for(let i=Math.floor(.1*sr);i<L.length;i++){side+=(L[i]-R[i])**2;sum+=(L[i]+R[i])**2}return 10*Math.log10(side/sum+1e-20)};
 out.tremorWidthMono={width0:+(await monoStereo('forgetremor',{depth:1,rate:4,width:0,mix:1})).toFixed(1),width1:+(await monoStereo('forgetremor',{depth:1,rate:4,width:1,mix:1})).toFixed(1)};
 // CLEAN « Figé » : profil appris sur le bruit seul, puis un accord tenu n'est plus pris pour du bruit.
 const padAfterNoise=ctx=>{const buf=ctx.createBuffer(2,ctx.length,sr);let seed=7;for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++){seed=(seed*16807)%2147483647;const t=i/sr;d[i]=.003*((seed/2147483647)*2-1)+(t>.7?.12*(Math.sin(2*Math.PI*220*t)+Math.sin(2*Math.PI*277*t)+Math.sin(2*Math.PI*330*t)):0);}}return buf;};
 const learnOn=await run('forgeclean',{learn:0},padAfterNoise,9),learnFrozen=await run('forgeclean',{learn:1},padAfterNoise,9);
 out.cleanFrozen={continuous:+rms(learnOn,8,8.8).toFixed(1),frozen:+rms(learnFrozen,8,8.8).toFixed(1)};
 out.flangeSpreadMono={spread0:+(await monoStereo('forgeflange',{spread:0})).toFixed(1),spread180:+(await monoStereo('forgeflange',{spread:180})).toFixed(1)};
 const sw=await run('forgetremor',{depth:1,rate:4,shape:2,groove:1},tone(500),2,0);out.tremorSwing={openLate:+rms(sw,1.25,1.32).toFixed(1),closedLate:+rms(sw,1.38,1.62).toFixed(1)};

 // HEAT: clean when quiet, harmonics when loud, flat two-band split at 0 dB drive.
 const tone2=(f,a)=>ctx=>{const buf=ctx.createBuffer(2,ctx.length,sr);for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=a*Math.sin(2*Math.PI*f*i/sr);}return buf;};
 const heatQuiet=await run('forgeheat',{lowDrive:24,highDrive:24},tone2(300,.01),1);out.heatQuietGain=+(rms(heatQuiet,.4,.9)-rms((await run('forgeheat',{mix:0},tone2(300,.01),1)),.4,.9)).toFixed(2);
 const heatFlat=await run('forgeheat',{lowDrive:0,highDrive:0},tone2(600,.01),1);out.heatSplitFlat=+(rms(heatFlat,.4,.9)-rms((await run('forgeheat',{mix:0},tone2(600,.01),1)),.4,.9)).toFixed(2);
 const harm=(d,f)=>{let re=0,im=0;for(let i=Math.floor(.4*sr);i<Math.floor(.9*sr);i++){re+=d[i]*Math.cos(2*Math.PI*f*i/sr);im+=d[i]*Math.sin(2*Math.PI*f*i/sr);}return 20*Math.log10(Math.hypot(re,im)+1e-12);};
 const hot=await run('forgeheat',{lowStyle:0,lowDrive:24,crossover:5000},tone2(200,.5),1);out.heatTubeH2=+(harm(hot,400)-harm(hot,200)).toFixed(1);out.heatTubeH3=+(harm(hot,600)-harm(hot,200)).toFixed(1);
 // SHARDS: +12 semitones forward doubles the frequency.
 const sh=await run('forgeshards',{pitch:12,splice:200,recycle:0,reverse:0,mix:1,delay:0},tone2(440,.3),1);out.shardsOctave=+(harm(sh,880)-harm(sh,440)).toFixed(1);
 const shr=await run('forgeshards',{pitch:0,splice:300,recycle:0,reverse:1,mix:1},tone2(440,.3),1);out.shardsReverse440=+(harm(shr,440)-harm(sh,440)).toFixed(1);
 // RIDE: a phrase at −30 dB RMS then −10 dB RMS (sine, RMS = peak −3 dB), target −18, range ±6:
 // quiet part ridden +6 (clamped), loud part −6 (clamped); a −50 dB gap below Sensitivity holds.
 const steps=(parts)=>ctx=>{const buf=ctx.createBuffer(2,ctx.length,sr);for(let c=0;c<2;c++){const d=buf.getChannelData(c);let t=0;for(const [sec,dbRms] of parts){const a=10**((dbRms+3.01)/20);for(let i=0;i<sec*sr&&t<d.length;i++,t++)d[t]=a*Math.sin(2*Math.PI*220*t/sr);}}return buf;};
 const ride=await run('forgeride',{target:-18,rangeUp:6,rangeDown:6,sensitivity:-45,speed:.7},steps([[1,-30],[.6,-60],[1.4,-10]]),3);
 out.ride={quiet:+(rms(ride,.7,.95)+30).toFixed(2),gap:+(rms(ride,1.3,1.55)+60).toFixed(2),loud:+(rms(ride,2.6,2.95)+10).toFixed(2)};
 const ride2=await run('forgeride',{target:-18,rangeUp:12,rangeDown:12,sensitivity:-45,speed:.7},steps([[2,-24]]),2);out.ride.toTarget=+(rms(ride2,1.5,1.95)).toFixed(2);
 // LOW: a 60 Hz sine below Frequency gets 120/180 Hz harmonics; a 1 kHz tone passes untouched; Original −24 dB cuts the 60 Hz.
 const low=await run('forgelow',{frequency:90,harmonics:0,original:0,character:.5},tone2(60,.3),1);out.low={h2:+(harm(low,120)-harm(low,60)).toFixed(1),h3:+(harm(low,180)-harm(low,60)).toFixed(1)};
 const lowQuiet=await run('forgelow',{frequency:90,harmonics:0,original:0,character:.5},tone2(60,.03),1);out.low.levelProportional=+((harm(low,120)-harm(lowQuiet,120))).toFixed(1);
 const hi=await run('forgelow',{frequency:90,harmonics:0,original:0},tone2(1000,.3),1);out.low.highPass=+(rms(hi,.4,.9)-rms(await run('forgelow',{mix:0},tone2(1000,.3),1),.4,.9)).toFixed(2);
 const cut=await run('forgelow',{frequency:90,harmonics:-24,original:-24},tone2(60,.3),1);out.low.originalCut=+(harm(cut,60)-harm(low,60)).toFixed(1);
 const peakOf=(d,a,b)=>{let m=0;for(let i=Math.floor(a*sr);i<Math.floor(b*sr);i++)m=Math.max(m,Math.abs(d[i]));return 20*Math.log10(m+1e-20);};
 // CLIP: a full-scale sine with +12 dB drive into a −6 dB ceiling peaks at −6 dB; a quiet sine is untouched (drive 0).
 const clipHot=await run('forgeclip',{drive:12,ceiling:-6,shape:0},tone2(100,1),1);out.clip={hotPeak:+peakOf(clipHot,.3,.9).toFixed(2)};
 const clipQuiet=await run('forgeclip',{drive:0,ceiling:-6,shape:.5},tone2(100,.03),1);out.clip.quietGain=+(rms(clipQuiet,.3,.9)-rms(await run('forgeclip',{mix:0},tone2(100,.03),1),.3,.9)).toFixed(2);
 // INFLATE: Effect 0 is transparent; Effect 1 raises a −12 dB sine's RMS; Clip holds a hot sine under 0 dBFS.
 const infl0=await run('forgeinflate',{effect:0},tone2(200,.25),1);out.inflate={zero:+(rms(infl0,.3,.9)-rms(await run('forgeinflate',{mix:0},tone2(200,.25),1),.3,.9)).toFixed(2)};
 const infl1=await run('forgeinflate',{effect:1,curve:0},tone2(200,.25),1);out.inflate.lift=+(rms(infl1,.3,.9)-rms(infl0,.3,.9)).toFixed(2);
 const inflHot=await run('forgeinflate',{effect:1,input:6,clip:1},tone2(200,.9),1);out.inflate.hotPeak=+peakOf(inflHot,.3,.9).toFixed(2);
 // CLEAN: −50 dBFS white noise everywhere, a 440 Hz phrase from 2.0 to 3.0 s. Noise-only part drops, tone kept, latency 1024 samples.
 const noisy=(withTone)=>ctx=>{const buf=ctx.createBuffer(2,ctx.length,sr);let seed=9;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++){d[i]=(rnd()*2-1)*10**(-50/20)*1.732;if(withTone&&i>=2*sr&&i<3*sr)d[i]+=.3*Math.sin(2*Math.PI*440*i/sr);}}return buf;};
 const clean=await run('forgeclean',{reduction:12,sensitivity:3,smooth:.5},noisy(true),4),raw=await run('forgeclean',{mix:0},noisy(true),4);
 out.clean={noiseDrop:+(rms(clean,1.2,1.9)-rms(raw,1.2,1.9)).toFixed(2),tone:+(rms(clean,2.3,2.9)-rms(raw,2.3,2.9)).toFixed(2)};
 {let a=-1,b=-1;for(let i=0;i<clean.length;i++){if(a<0&&Math.abs(raw[i])>.1)a=i;if(b<0&&Math.abs(clean[i])>.1)b=i;}out.clean.latency=b-a;}
 // LOFI: neutral settings = the input 6 ms later; Bits 4 adds strong quantisation error.
 const lofiN=await run('forgelofi',{noise:0,crackle:0,wobble:0,distort:0,bits:16,downsample:1,tone:20000},tone2(300,.3),1);
 {const lag=Math.round(.006*sr);let e=0,r=0;for(let i=Math.floor(.3*sr);i<Math.floor(.9*sr);i++){const ref=.3*Math.sin(2*Math.PI*300*(i-lag)/sr);e+=(lofiN[i]-ref)**2;r+=ref*ref;}out.lofi={neutralResidual:+(10*Math.log10(e/r+1e-20)).toFixed(1)};}
 const lofi4=await run('forgelofi',{noise:0,crackle:0,wobble:0,distort:0,bits:4,downsample:1,tone:20000},tone2(300,.3),1);
 {const lag=Math.round(.006*sr);let e=0,r=0;for(let i=Math.floor(.3*sr);i<Math.floor(.9*sr);i++){const ref=.3*Math.sin(2*Math.PI*300*(i-lag)/sr);e+=(lofi4[i]-ref)**2;r+=ref*ref;}out.lofi.bits4Residual=+(10*Math.log10(e/r)).toFixed(1);}
 // FLANGE: sane level, moves over time (depth), no NaN.
 const fl=await run('forgeflange',{rate:2,depth:.8,delay:2,feedback:.5,mix:.5},noisy(false),2);
 out.flange={finite:fl.every(Number.isFinite),level:+(rms(fl,.5,1.9)-(-50)).toFixed(1)};
 // OTT: neutral (up/down 0) bands sum flat; at Depth 1 a loud tone is pulled down and a quiet one up.
 const ottDry=await run('forgeott',{mix:0,depth:0},tone2(1000,.5),1);
 const ottFlat=await run('forgeott',{depth:1,upward:0,downward:0},tone2(1000,.5),1);out.ott={flat:+(rms(ottFlat,.3,.9)-rms(ottDry,.3,.9)).toFixed(2)};
 const ottLoud=await run('forgeott',{depth:1},tone2(1000,.5),1);out.ott.loud=+(rms(ottLoud,.4,.9)-rms(ottDry,.4,.9)).toFixed(1);
 const ottQuiet=await run('forgeott',{depth:1},tone2(1000,.003),1),quietDry=await run('forgeott',{depth:0},tone2(1000,.003),1);out.ott.quiet=+(rms(ottQuiet,.4,.9)-rms(quietDry,.4,.9)).toFixed(1);
 const ottSilence=await run('forgeott',{depth:1},ctx=>ctx.createBuffer(2,ctx.length,sr),1);out.ott.silence=+rms(ottSilence,.3,.9).toFixed(0);
 // ALTER: +12 st moves a 220 Hz tone to 440 Hz; neutral = clean 2048-frame delay; Formant alone
 // brightens a 150 Hz saw (spectral centroid up) without moving its fundamental.
 const alt12=await run('forgealter',{pitch:12,formant:0},tone2(220,.3),2);out.alter={octave:+(harm(alt12,440)-harm(alt12,220)).toFixed(1)};
 const alt0=await run('forgealter',{pitch:0,formant:0},tone2(220,.3),2);
 {const lag=2048;let e=0,r=0;for(let i=Math.floor(.5*sr);i<Math.floor(1.5*sr);i++){const ref=.3*Math.sin(2*Math.PI*220*(i-lag)/sr);e+=(alt0[i]-ref)**2;r+=ref*ref;}out.alter.neutralResidual=+(10*Math.log10(e/r)).toFixed(1);}
 const saw=ctx=>{const b=ctx.createBuffer(2,ctx.length,sr);for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<d.length;i++){let v=0;for(let h=1;h<=40;h++)v+=Math.sin(2*Math.PI*150*h*i/sr)/h;d[i]=.15*v;}}return b;};
 const centroid=d=>{let num=0,den=0;for(let f=150;f<=6000;f+=150){const m=10**(harm(d,f)/20);num+=f*m;den+=m;}return num/den;};
 const sawN=await run('forgealter',{pitch:0,formant:0},saw,2),sawF=await run('forgealter',{pitch:0,formant:6},saw,2);
 out.alter.centroidRatio=+(centroid(sawF)/centroid(sawN)).toFixed(2);out.alter.fundamental=+(harm(sawF,150)-harm(sawN,150)).toFixed(1);
 {// A "vowel": 150 Hz harmonics under a single formant at 1 kHz. Pitch +7 alone should keep the
  // strongest harmonic near 1 kHz; Pitch +7 with Formant +7 moves it near 1.5 kHz.
  const vowel=ctx=>{const b=ctx.createBuffer(2,ctx.length,sr);for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<d.length;i++){let v=0;for(let h=1;h<=40;h++){const f=150*h;v+=(Math.exp(-(((f-1000)/180)**2))+.03)*Math.sin(2*Math.PI*f*i/sr);}d[i]=.12*v;}}return b;};
  const peak=(d,f0)=>{let best=0,bf=0;for(let h=1;h*f0<5000;h++){const m=harm(d,h*f0);if(!bf||m>best){best=m;bf=h*f0;}}return Math.round(bf);};
  const f1=150*2**(7/12),p7=await run('forgealter',{pitch:7,formant:0},vowel,2),p7f=await run('forgealter',{pitch:7,formant:7},vowel,2);
  out.alter.keepFormantHz=peak(p7,f1);out.alter.movedFormantHz=peak(p7f,f1);}
 {const t=v=>{let s=0;for(let i=Math.floor(.5*sr);i<Math.floor(1.5*sr);i++)s+=Math.abs(v[i]);return s;};out.alter.pitch75=+(harm(sawF,75)-harm(sawF,150)).toFixed(1);}
 // TUNE: a vowel 40 cents sharp of D3 (in C minor) is pulled to D3 (146.83 Hz) at Retune 0;
 // an in-tune vowel and unvoiced noise pass with their level.
 const vowelAt=f0=>ctx=>{const b=ctx.createBuffer(2,ctx.length,sr);for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<d.length;i++){let v=0;for(let h=1;h*f0<6000;h++){const f=f0*h;v+=(Math.exp(-(((f-800)/220)**2))+.6*Math.exp(-(((f-1200)/260)**2))+.04)*Math.sin(2*Math.PI*f*i/sr);}d[i]=.15*v;}}return b;};
 const f0Of=(d)=>{let best=-1e9,bf=0;for(let f=135;f<=165;f+=.1){const m=harm(d,f);if(m>best){best=m;bf=f;}}return +bf.toFixed(1);};
 const sharp=146.83*2**(40/1200),tuned=await run('forgetune',{key:0,scale:0,speed:0,amount:1},vowelAt(sharp),2);
 out.tune={input:+sharp.toFixed(1),output:f0Of(tuned.subarray(0)),level:+(rms(tuned,.6,1.6)-rms(await run('forgetune',{mix:0},vowelAt(sharp),2),.6,1.6)).toFixed(1)};
 const inTune=await run('forgetune',{key:0,scale:0,speed:0},vowelAt(146.83),2);out.tune.inTuneF0=f0Of(inTune);out.tune.oldPitchLeak=+(harm(tuned,sharp*5)-harm(tuned,146.83*5)).toFixed(1);
 const nz=await run('forgetune',{},noisy(false),2),nzDry=await run('forgetune',{mix:0},noisy(false),2);out.tune.noiseLevel=+(rms(nz,.6,1.6)-rms(nzDry,.6,1.6)).toFixed(2);
 return out;});
try{
 for(const level of ['0.8','0.08']){const x=r['punch'+level];assert.ok(x.attackPeakGain>9&&x.attackPeakGain<13,'punch attack '+level);assert.ok(Math.abs(x.tailGainSustain+18)<1.5,'punch sustain '+level);}
assert.ok(Math.abs(r['punch0.8'].attackPeakGain-r['punch0.08'].attackPeakGain)<.5,'transient designer is level independent');
 for(const [k,v] of Object.entries(r.bands))if(k.startsWith('flat'))assert.ok(Math.abs(v)<.1,'bands sum flat at '+k+': '+v);
 assert.ok(Math.abs(r.bands.lowGain6-6)<.3);assert.ok(r.bands.midCompressed<-10);
 assert.ok(Math.abs(r.crushInputDiff20dB_outputDiff)<3,'crush levels a 20 dB input change');assert.ok(r.crushDarkness8k<-20);
 assert.ok(r.tremor.open>-17&&r.tremor.closed<-60&&r.tremor.open2>-17,'tremor follows the beat grid');assert.ok(Math.abs(r.cleanFrozen.frozen+16.65)<.5&&r.cleanFrozen.continuous<r.cleanFrozen.frozen-.5,'frozen noise profile keeps a sustained pad: '+JSON.stringify(r.cleanFrozen));assert.ok(r.flangeSpreadMono.spread0<-60&&r.flangeSpreadMono.spread180>-25,'Spread spreads a mono flanger in stereo: '+JSON.stringify(r.flangeSpreadMono));assert.ok(r.tremorWidthMono.width0<-60&&r.tremorWidthMono.width1>-12,'Width spreads a mono track in stereo: '+JSON.stringify(r.tremorWidthMono));assert.ok(r.tremorSwing.openLate>-17&&r.tremorSwing.closedLate<-60,'swing delays the second pulse');
 assert.ok(Math.abs(r.heatQuietGain)<.5,'HEAT clean when quiet '+r.heatQuietGain);assert.ok(Math.abs(r.heatSplitFlat)<.1,'HEAT split flat');assert.ok(r.heatTubeH2>-40,'tube adds even harmonics');
 assert.ok(r.shardsOctave>20,'SHARDS +12 st doubles the pitch '+r.shardsOctave);assert.ok(r.shardsReverse440>20,'reverse grains keep pitch 0');
 assert.ok(Math.abs(r.ride.quiet-6)<1,'RIDE lifts a quiet phrase by the +range '+r.ride.quiet);assert.ok(Math.abs(r.ride.loud+6)<1,'RIDE pulls a loud phrase by the −range '+r.ride.loud);assert.ok(Math.abs(r.ride.gap-r.ride.quiet)<1.5,'RIDE holds under Sensitivity '+r.ride.gap);assert.ok(Math.abs(r.ride.toTarget+18)<1,'RIDE reaches Target inside range '+r.ride.toTarget);
 assert.ok(r.low.h2>-14&&r.low.h3>-14,'LOW generates 2nd/3rd harmonics '+JSON.stringify(r.low));assert.ok(Math.abs(r.low.levelProportional-20)<2,'LOW harmonics follow the bass level');assert.ok(Math.abs(r.low.highPass)<.2,'LOW leaves the top untouched');assert.ok(r.low.originalCut<-10,'LOW Original lowers the band below Frequency (LR4 24 dB/oct slope)');
 assert.ok(Math.abs(r.clip.hotPeak+6)<.35,'CLIP holds the ceiling '+r.clip.hotPeak);assert.ok(Math.abs(r.clip.quietGain)<.1,'CLIP transparent below the knee '+r.clip.quietGain);
 assert.ok(Math.abs(r.inflate.zero)<.05,'INFLATE effect 0 transparent');assert.ok(r.inflate.lift>1,'INFLATE raises mid level '+r.inflate.lift);assert.ok(r.inflate.hotPeak<=.05,'INFLATE clip 0 dB '+r.inflate.hotPeak);
 assert.ok(r.clean.noiseDrop<-8,'CLEAN lowers the noise floor '+r.clean.noiseDrop);assert.ok(Math.abs(r.clean.tone)<1.5,'CLEAN keeps the voice '+r.clean.tone);assert.ok(Math.abs(r.clean.latency-1024)<=2,'CLEAN latency 1024 '+r.clean.latency);
 assert.ok(r.lofi.neutralResidual<-35,'LOFI neutral = clean 6 ms delay (residual = tone filter phase) '+r.lofi.neutralResidual);assert.ok(r.lofi.bits4Residual>-30,'LOFI 4 bits quantises '+r.lofi.bits4Residual);
 assert.ok(r.flange.finite&&Math.abs(r.flange.level)<8,'FLANGE stable '+JSON.stringify(r.flange));
 assert.ok(Math.abs(r.ott.flat)<.1,'OTT bands sum flat '+r.ott.flat);assert.ok(r.ott.loud<-6,'OTT pulls loud down '+r.ott.loud);assert.ok(r.ott.quiet>8,'OTT pulls quiet up '+r.ott.quiet);assert.ok(r.ott.silence<-150,'OTT leaves silence silent');
 assert.ok(r.alter.octave>20,'ALTER +12 st doubles the pitch '+r.alter.octave);assert.ok(r.alter.neutralResidual<-15,'ALTER neutral ≈ delayed input '+r.alter.neutralResidual);
 assert.ok(r.alter.centroidRatio>1.15,'ALTER formant up brightens '+r.alter.centroidRatio);assert.ok(Math.abs(r.alter.keepFormantHz-1000)<200,'ALTER pitch keeps the formant near 1 kHz '+r.alter.keepFormantHz);assert.ok(Math.abs(r.alter.movedFormantHz-1500)<260,'ALTER formant +7 moves it near 1.5 kHz '+r.alter.movedFormantHz);assert.ok(r.alter.pitch75<-20,'ALTER formant keeps the fundamental (no subharmonic) '+r.alter.pitch75);
 assert.ok(Math.abs(r.tune.output-146.8)<.6,'TUNE pulls the sharp vowel to D3 '+JSON.stringify(r.tune));assert.ok(Math.abs(r.tune.level)<1.5,'TUNE keeps the level '+r.tune.level);assert.ok(Math.abs(r.tune.inTuneF0-146.8)<.6,'TUNE leaves an in-tune vowel');assert.ok(r.tune.oldPitchLeak<-12,'TUNE: little of the old pitch remains '+r.tune.oldPitchLeak);assert.ok(Math.abs(r.tune.noiseLevel)<.5,'TUNE passes unvoiced noise '+r.tune.noiseLevel);
 assert.deepEqual(errors,[]);console.log('PASS: FORGE punch level-independent, bands flat sum, crush levelling/darkness, tremor tempo grid and swing, heat clean/harmonics, shards pitch and reverse, ride range/hold/target, low harmonics, clip ceiling, inflate, clean, lofi, flange, ott, alter, tune',JSON.stringify(r));
}finally{await b.close();}
