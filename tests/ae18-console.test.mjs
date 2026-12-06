// AE.18 — WAR Analog Console: pan law and channel-strip color (console-dsp.js).
import test from 'node:test';import assert from 'node:assert/strict';
import {panGains,ConsoleStrip,CONSOLE_MODELS,consoleSettings,usesConsoleStrip,consoleLaw,LAW_LEGACY,LAW_BALANCE,CONSOLE_REVISION} from '../dist/console-dsp.js';
import {DSP_REVISION} from '../dist/filter-q.js';
const db=x=>20*Math.log10(x),RATE=48000;
function run(model,drive,{freq=1000,level=10**(-18/20),seconds=.5,stereo=false,pan=0,law=LAW_BALANCE}={}){
 const n=Math.round(RATE*seconds),strip=new ConsoleStrip(RATE),l=new Float32Array(n),r=stereo?new Float32Array(n):null,ol=new Float32Array(n),or=new Float32Array(n);
 for(let i=0;i<n;i++){l[i]=level*Math.sin(2*Math.PI*freq*i/RATE);if(r)r[i]=l[i];}
 for(let i=0;i<n;i+=128){const e=Math.min(n,i+128);strip.process(l.subarray(i,e),r?r.subarray(i,e):null,ol.subarray(i,e),or.subarray(i,e),[pan],law,model,drive);}
 return {l,ol,or};
}
// Amplitude of one frequency over the last 0.25 s (whole cycles at 48 kHz for 1 kHz multiples).
function amp(y,freq){const n=RATE/4,o=y.length-n;let re=0,im=0;for(let i=0;i<n;i++){re+=y[o+i]*Math.cos(2*Math.PI*freq*(o+i)/RATE);im+=y[o+i]*Math.sin(2*Math.PI*freq*(o+i)/RATE);}return 2*Math.hypot(re,im)/n;}

test('revision 7 is the console revision; new sessions use the strip, older ones only with a color',()=>{
 assert.equal(DSP_REVISION,7);assert.equal(CONSOLE_REVISION,7);
 assert.equal(usesConsoleStrip(7,null),true);assert.equal(usesConsoleStrip(6,null),false);assert.equal(usesConsoleStrip(undefined,{}),false);
 assert.equal(usesConsoleStrip(6,{model:2}),true,'an older session that picks a color');
 assert.equal(consoleLaw(7),LAW_BALANCE);assert.equal(consoleLaw(6),LAW_LEGACY,'older sessions keep their pan law');
 assert.deepEqual(consoleSettings(undefined),{model:0,drive:0});assert.deepEqual(consoleSettings({model:9,drive:40}),{model:CONSOLE_MODELS.length-1,drive:12});assert.deepEqual(consoleSettings({model:'x',drive:-3}),{model:0,drive:0});
});

test('legacy law reproduces the StereoPannerNode (Web Audio spec)',()=>{
 for(const p of [-1,-.5,0,.3,1]){
  const x=(p+1)/2;assert.deepEqual(panGains(p,false,LAW_LEGACY),[Math.cos(x*Math.PI/2),Math.sin(x*Math.PI/2)]);
  const g=panGains(p,true,LAW_LEGACY);
  if(p<=0){assert.equal(g[0],1);assert.ok(Math.abs(g[1]-Math.cos((p+1)*Math.PI/2))<1e-12);assert.ok(Math.abs(g[2]-Math.sin((p+1)*Math.PI/2))<1e-12);assert.equal(g[3],0);}
  else{assert.ok(Math.abs(g[0]-Math.cos(p*Math.PI/2))<1e-12);assert.equal(g[1],0);assert.equal(g[2],1);assert.ok(Math.abs(g[3]-Math.sin(p*Math.PI/2))<1e-12);}
 }
 // The audit's finding: a correlated stereo signal panned hard right gains +6 dB.
 const g=panGains(1,true,LAW_LEGACY);assert.ok(Math.abs(db(g[2]+g[3])-6.02)<.01);
});

test('balance law: the opposite side is attenuated, nothing is summed; mono keeps equal power',()=>{
 for(const p of [-1,-.6,-.2,0,.2,.6,1]){const [ll,rl,rr,lr]=panGains(p,true,LAW_BALANCE);assert.equal(rl,0);assert.equal(lr,0);assert.ok(ll<=1&&rr<=1);}
 assert.deepEqual(panGains(0,true,LAW_BALANCE),[1,0,1,0],'centre is unity, as before');
 const right=panGains(1,true,LAW_BALANCE);assert.ok(right[0]<1e-15&&right[2]===1,'hard right: left side silent, right side at unity');
 const half=panGains(.5,true,LAW_BALANCE);assert.ok(Math.abs(db(half[0])+3.01)<.01,'half way: −3 dB on the opposite side');
 assert.deepEqual(panGains(.4,false,LAW_BALANCE),panGains(.4,false,LAW_LEGACY),'mono law is unchanged');
 // Correlated stereo panned anywhere never gets louder than at the centre.
 for(let p=-1;p<=1;p+=.1){const [ll,,rr]=panGains(p,true,LAW_BALANCE);assert.ok(Math.max(ll,rr)<=1);}
});

test('Numérique is transparent; every model keeps the level at 0 VU',()=>{
 const flat=run(0,0,{stereo:true});// stereo at the centre: unity on both sides
for(let i=0;i<flat.l.length;i++)assert.equal(flat.ol[i],flat.l[i]);
 for(let m=1;m<CONSOLE_MODELS.length;m++)for(const drive of [0,6,12]){const {ol}=run(m,drive,{stereo:true});const gain=db(amp(ol,1000)/10**(-18/20));assert.ok(Math.abs(gain)<.1,CONSOLE_MODELS[m].name+' drive '+drive+': '+gain.toFixed(3)+' dB');}
});

test('harmonics grow with level and drive, stay discreet at 0 VU; even harmonics carry no DC',()=>{
 const rows=[];
 for(let m=1;m<CONSOLE_MODELS.length;m++){
  const vu=run(m,0,{stereo:true}),hot=run(m,0,{level:10**(-6/20),stereo:true}),driven=run(m,12,{stereo:true});
  const h=(r,lv)=>({h2:db(amp(r.ol,2000)/lv),h3:db(amp(r.ol,3000)/lv)});
  const a=h(vu,10**(-18/20)),b=h(hot,10**(-6/20)),c=h(driven,10**(-18/20));rows.push({model:CONSOLE_MODELS[m].name,vu:a,hot:b,driven:c});
  assert.ok(a.h3<-60,'discreet at 0 VU ('+a.h3.toFixed(1)+' dB)');assert.ok(b.h3>a.h3+15,'more color when hotter');assert.ok(c.h3>a.h3+15,'drive brings the color in');
  let dc=0;const tail=vu.ol.subarray(vu.ol.length-RATE/4);for(const v of tail)dc+=v;assert.ok(Math.abs(dc/tail.length)<1e-6,'no DC');
 }
 assert.ok(rows[0].vu.h2>rows[1].vu.h2,'Britannique has more second harmonic than Américaine');
 assert.ok(rows[1].hot.h3>rows[2].hot.h3,'Américaine has more odd harmonics than VCA');
 console.log(JSON.stringify(rows.map(r=>({model:r.model,'H2@0VU':+r.vu.h2.toFixed(1),'H3@0VU':+r.vu.h3.toFixed(1),'H3@-6dBFS':+r.hot.h3.toFixed(1),'H3@+12dB drive':+r.driven.h3.toFixed(1)}))));
});

test('crosstalk is high-passed and well below the signal',()=>{
 for(let m=1;m<CONSOLE_MODELS.length;m++){
  for(const [f,max] of [[100,CONSOLE_MODELS[m].crosstalkDb-15],[10000,CONSOLE_MODELS[m].crosstalkDb+1]]){const {or}=run(m,0,{freq:f,pan:-1,stereo:false});const leak=db(amp(or,f)/10**(-18/20)+1e-20);assert.ok(leak<max,CONSOLE_MODELS[m].name+' '+f+' Hz: '+leak.toFixed(1));}
 }
});

test('changing model or drive glides: no jump in the waveform',()=>{
 const n=RATE/2,strip=new ConsoleStrip(RATE),l=new Float32Array(n),ol=new Float32Array(n),or=new Float32Array(n);
 for(let i=0;i<n;i++)l[i]=.5*Math.sin(2*Math.PI*220*i/RATE);
 for(let i=0;i<n;i+=128){const e=i+128,model=i<n/2?0:2,drive=i<n/2?0:12;strip.process(l.subarray(i,e),null,ol.subarray(i,e),or.subarray(i,e),[0],LAW_BALANCE,model,drive);}
 let jump=0;for(let i=2;i<n;i++)jump=Math.max(jump,Math.abs((ol[i]-ol[i-1])-(ol[i-1]-ol[i-2])));
 const smooth=.5*(2*Math.PI*220/RATE)**2*Math.SQRT1_2*1.5;assert.ok(jump<smooth*4,'second difference '+jump.toExponential(2));
});

test('aliasing stays far below the signal at 0 VU',()=>{
 // 7 kHz at 0 VU: the 7th harmonic (49 kHz) folds to 1 kHz at 48 kHz.
 for(let m=1;m<CONSOLE_MODELS.length;m++){const {ol}=run(m,0,{freq:7000,stereo:true});const alias=db(amp(ol,1000)/10**(-18/20)+1e-20);assert.ok(alias<-100,CONSOLE_MODELS[m].name+': '+alias.toFixed(1)+' dB');}
});
