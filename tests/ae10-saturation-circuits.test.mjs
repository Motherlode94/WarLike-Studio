// AE.10 — Lampe, Bande and Transformateur circuits (analog-circuit-dsp.js), measured on the pure DSP.
import test from 'node:test';import assert from 'node:assert/strict';
import {AnalogCircuit,CIRCUIT_MODELS,CIRCUIT_FIR_FRAMES,circuitNominalGain,circuitStaticTransfer,circuitModel} from '../dist/analog-circuit-dsp.js';
import {circuitCalibration} from '../dist/analog-circuit-audio.js';
import {EFFECTS,formatParam} from '../dist/plugins.js';import {STEPPED_UNITS} from '../dist/automation.js';import {LATER_CONTROLS} from '../dist/control-compat.js';
const R=48000,db=x=>20*Math.log10(x+1e-30);
function run(model,f,amp,driveDb,bias=.5,seconds=.5){const c=new AnalogCircuit(R),n=Math.round(seconds*R),out=[];for(let i=0;i<n;i++)out.push(c.process(amp*Math.sin(2*Math.PI*f*i/R),10**(driveDb/20),bias,model));return out.slice(Math.round(n/2));}
const bin=(y,f)=>{let re=0,im=0;for(let i=0;i<y.length;i++){const a=2*Math.PI*f*i/R;re+=y[i]*Math.cos(a);im+=y[i]*Math.sin(a);}return Math.sqrt(re*re+im*im)*2/y.length;};
const thd=(y,f)=>{let h=0;for(let k=2;k<=7;k++)if(k*f<R/2)h+=bin(y,k*f)**2;return 10*Math.log10(h/bin(y,f)**2);};
test('CIRCUIT COLOR, VOX WARM and HARDI TAPE offer the circuits, Classique by default and stepped',()=>{
 assert.deepEqual(CIRCUIT_MODELS,['Classique','Lampe','Bande','Transformateur']);
 for(const id of ['circuitcolor','voxwarm','harditape']){const c=EFFECTS[id].controls.find(c=>c.key==='circuit');assert.equal(c.default,0);assert.equal(c.max,3);assert.equal(formatParam(c,2),'Bande');assert.ok(STEPPED_UNITS.has(c.unit));assert.ok(LATER_CONTROLS.has(id+'.circuit'),'older states stay valid');}
 assert.equal(circuitModel(7),3);assert.equal(circuitModel('x'),0);
});
test('exact integer latency and aliasing far below the signal (own 4× oversampler)',()=>{
 for(const model of [1,2,3]){const c=new AnalogCircuit(R);let at=0,peak=0;for(let i=0;i<200;i++){const y=c.process(i===10?.01:0,1,.5,model);if(Math.abs(y)>peak){peak=Math.abs(y);at=i;}}assert.equal(at-10,CIRCUIT_FIR_FRAMES,'model '+model);}
 assert.equal(CIRCUIT_FIR_FRAMES,24);
 const y=run(1,7000,.5,8),f=db(bin(y,7000));for(const alias of [13000,20000,6000])assert.ok(db(bin(y,alias))-f<-75,'alias at '+alias+': '+(db(bin(y,alias))-f).toFixed(1));
});
test('Lampe: even harmonics, and grid conduction after loud peaks (colour and level move, then recover)',()=>{
 const y=run(1,1000,.25,6);assert.ok(db(bin(y,2000))-db(bin(y,1000))>-45,'h2 present');
 const probe=(burst,from)=>{const c=new AnalogCircuit(R),out=[];for(let i=0;i<R*1.6;i++){const t=i/R,x=burst&&t<.5?.9*Math.sin(2*Math.PI*200*t):.15*Math.sin(2*Math.PI*1000*t);const v=c.process(x,10**(6/20),.5,1);if(t>=from&&t<from+.05)out.push(v);}return out;};
 const fresh=probe(false,.5),after=probe(true,.5),later=probe(true,1.5);
 const h2=y=>db(bin(y,2000))-db(bin(y,1000));
 assert.ok(Math.abs(h2(after)-h2(fresh))>4,'bias shifted after the burst: '+h2(after).toFixed(1)+' vs '+h2(fresh).toFixed(1));
 assert.ok(db(bin(after,1000))<db(bin(fresh,1000))-.8,'softer right after');
 assert.ok(Math.abs(h2(later)-h2(fresh))<3,'recovered a second later: '+h2(later).toFixed(1));
});
test('Bande: the highs saturate first, hysteresis gives odd harmonics, head bump at 60 Hz',()=>{
 const comp=f=>db(bin(run(2,f,.3,9),f))-db(bin(run(2,f,.003,9),f));
 assert.ok(comp(8000)<comp(500)-1.5,'8 kHz compressed more than 500 Hz: '+comp(8000).toFixed(1)+' / '+comp(500).toFixed(1));
 const y=run(2,1000,.25,6);assert.ok(db(bin(y,3000))-db(bin(y,1000))>-40,'h3');assert.ok(db(bin(y,2000))-db(bin(y,1000))<-80,'no even');
 const bump=db(bin(run(2,60,.001,0,.5,1),60))-db(bin(run(2,1000,.001,0,.5,1),1000));assert.ok(bump>1.5&&bump<3.5,'head bump '+bump.toFixed(2));
});
test('Transformateur: distortion in the low end, falling with frequency',()=>{
 const t40=thd(run(3,40,.3,4,.5,1),40),t200=thd(run(3,200,.3,4),200),t2k=thd(run(3,2000,.3,4),2000);
 assert.ok(t40>-40,'40 Hz '+t40.toFixed(1));assert.ok(t200<t40-10&&t2k<t200-20,'falls: '+[t40,t200,t2k].map(x=>x.toFixed(1)));
});
test('calibrated at the nominal level and drawn from the same static core',()=>{
 for(const model of [1,2,3])for(const drive of [0,6,18]){const g=circuitNominalGain(model,10**(drive/20),.5)*circuitCalibration(model,drive,.5,R);assert.ok(Math.abs(db(g))<.05,model+'/'+drive+': '+db(g).toFixed(2));}
 for(const model of [1,2,3]){const f=circuitStaticTransfer(model,6,.5);assert.ok(Math.abs(Math.max(Math.abs(f(1)),Math.abs(f(-1)))-1)<1e-9);assert.ok(Math.abs(f(0))<1e-9);}
});
test('switching circuit moves the classic path and the worklet in the same instant (no 20 ms dip or bump)',async()=>{
 const {syncCircuit}=await import('../dist/analog-circuit-audio.js');
 const calls=[],param=name=>({setValueAtTime:(v,t)=>calls.push([name,'step',v,t])});
 const m={classic:{gain:param('classic')},circuitTrim:{gain:param('trim')},circuit:{parameters:new Map([['model',param('model')],['drive',param('drive')],['bias',param('bias')]])}};
 const smooth=(p,v)=>calls.push(['smoothed',v]);
 syncCircuit({sampleRate:48000},m,{circuit:2},smooth,1.5,{driveDb:6,bias:.5});
 const classic=calls.find(c=>c[0]==='classic'),model=calls.find(c=>c[0]==='model');
 assert.deepEqual(classic,['classic','step',0,1.5]);assert.deepEqual(model,['model','step',2,1.5]);
 calls.length=0;syncCircuit({sampleRate:48000},m,{circuit:0},smooth,2,{driveDb:6,bias:.5});
 assert.deepEqual(calls.find(c=>c[0]==='classic'),['classic','step',1,2]);
});
