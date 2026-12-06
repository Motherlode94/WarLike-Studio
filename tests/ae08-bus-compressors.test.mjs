// AE.08 — VCA bus and Vari-Mu characters of the shared compressor kernel.
import test from 'node:test';import assert from 'node:assert/strict';
import {StereoCompressor,COMPRESSOR_CHARACTERS,characterCurve,characterModel,variMuReduction,compressorCurve} from '../dist/compressor-dsp.js';
import {EFFECTS,formatParam} from '../dist/plugins.js';import {MASTER_MODULES} from '../dist/mastering.js';
const R=48000,tone=a=>i=>a*Math.sin(2*Math.PI*1000*i/R);
function recovery(model,seconds){const c=new StereoCompressor(R),t=tone(.5);let peak=0;for(let i=0;i<seconds*R;i++){c.process(t(i),t(i),-30,4,6,.005,.18,6500,model);peak=Math.max(peak,-c.reduction);}
 for(let j=0;j<12*R;j++){c.process(0,0,-30,4,6,.005,.18,6500,model);if(-c.reduction<1)return j/R;}return Infinity;}
const steady=(model,over,ratio=4)=>{const c=new StereoCompressor(R),t=tone(10**((-30+over-3.01)/20)*Math.SQRT2);for(let i=0;i<R;i++)c.process(t(i),t(i),-30,ratio,0,.005,.18,6500,model);return -c.reduction;};
function harmonics(model,threshold){const c=new StereoCompressor(R),t=tone(.5),out=[];for(let i=0;i<R;i++){c.process(t(i),t(i),threshold,8,6,.005,.18,6500,model);if(i>=R/2)out.push(c.left);}
 const bin=f=>{let re=0,im=0;for(let i=0;i<out.length;i++){const a=2*Math.PI*f*i/R;re+=out[i]*Math.cos(a);im+=out[i]*Math.sin(a);}return re*re+im*im;},f=bin(1000);
 return {h2:10*Math.log10(bin(2000)/f),h3:10*Math.log10(bin(3000)/f),dc:Math.abs(out.reduce((s,x)=>s+x,0)/out.length)};}
test('five characters on GLUE, CIRCUIT BUS, PRESS, VECTOR COMP and HARDI VOCALCOMP, Clean by default',()=>{
 assert.deepEqual(COMPRESSOR_CHARACTERS,['Clean','FET','Optique','VCA','Vari-Mu']);
 for(const c of [EFFECTS.glue,EFFECTS.circuitbus,EFFECTS.vectorcomp,EFFECTS.hardivocalcomp,MASTER_MODULES.press,MASTER_MODULES.circuitbus].map(d=>d.controls.find(c=>c.key==='character'))){
  assert.equal(c.default,0);assert.equal(c.max,4);assert.equal(formatParam(c,3),'VCA');assert.equal(formatParam(c,4),'Vari-Mu');}
 assert.equal(characterModel(2.6),3);assert.equal(characterModel(9),4);assert.equal(characterModel(-1),0);assert.equal(characterModel(undefined),0);
});
test('VCA bus: auto release — as quick as Clean after a hit, held after sustained compression',()=>{
 const clean=recovery(0,.05),short=recovery(3,.05),long=recovery(3,3);
 assert.ok(Math.abs(short-clean)<.05,'short '+short+' vs clean '+clean);assert.ok(long>short*2.5&&long<3,'long '+long);
 // Same static law as Clean (2 ms averaged detection): within 0.2 dB.
 for(const over of [6,12,24])assert.ok(Math.abs(steady(3,over)-steady(0,over))<.2,'static at +'+over);
});
test('Vari-Mu: the ratio rises with the level and the display draws the measured law',()=>{
 const gr=[3,6,12,24,30].map(o=>steady(4,o)),slope=(a,b,oa,ob)=>(ob-oa)/((ob-oa)-(b-a));
 assert.ok(gr[0]<.7,'gentle just above the threshold: '+gr[0]);
 assert.ok(slope(gr[0],gr[1],3,6)<slope(gr[3],gr[4],24,30),'local ratio grows: '+gr.map(x=>x.toFixed(2)));
 assert.ok(slope(gr[3],gr[4],24,30)>2.5,'reaches toward the set ratio');
 [3,6,12,24,30].forEach((o,i)=>assert.ok(Math.abs(gr[i]-(o-(characterCurve(-30+o,-30,4,0,4)+30)))<.15,'curve at +'+o));
 assert.equal(variMuReduction(-40,-30,4),0);assert.equal(characterCurve(-10,-30,4,6,0),compressorCurve(-10,-30,4,6));
});
test('Vari-Mu: even harmonics growing with the reduction, no DC; VCA stays clean',()=>{
 const light=harmonics(4,-10),hard=harmonics(4,-40),vca=harmonics(3,-40);
 assert.ok(hard.h2>light.h2+20&&hard.h2>-45&&hard.h2<-25,'h2 light '+light.h2.toFixed(1)+' hard '+hard.h2.toFixed(1));
 assert.ok(hard.h3<hard.h2-40,'even, not odd: h3 '+hard.h3.toFixed(1));assert.ok(hard.dc<1e-4,'dc '+hard.dc);
 assert.ok(vca.h2<-100&&vca.h3<-100,'VCA');
});
test('Vari-Mu: attack of at least 1 ms whatever the setting',()=>{
 const rise=model=>{const c=new StereoCompressor(R),t=tone(.5),g=[];for(let i=0;i<R/4;i++){c.process(t(i),t(i),-30,4,6,.0001,.18,6500,model);g.push(-c.reduction);}const fin=g.at(-1);return g.findIndex(x=>x>=.63*fin)/R;};
 assert.ok(rise(4)>rise(3)+.0008,'vari-mu '+rise(4)+' vca '+rise(3));
});
test('racks, projects and edit snapshots saved before AE.08 still load, with Clean (WL-COMPAT-001)',async()=>{
 const {masteringSettings,exportMasterRack,importMasterRack}=await import('../dist/mastering.js');const {placeRackModule}=await import('../dist/master-rack-model.js');
 const {capturePluginEdit,applyPluginEdit}=await import('../dist/plugin-edit-history.js');const {LATER_CONTROLS}=await import('../dist/control-compat.js');
 const project={mastering:masteringSettings()},s=project.mastering;s.press.enabled=true;
 const ids=['circuitbus','vectorcomp','glue','voxclean'].map((id,index)=>placeRackModule(s,{index},id,MASTER_MODULES));
 const old=exportMasterRack(project);for(const id of ['press',...ids])for(const key of Object.keys(old.mastering[id]))if(LATER_CONTROLS.has(id.split('__')[0]+'.'+key))delete old.mastering[id][key];
 assert.equal(old.mastering.press.character,undefined);
 const reopened={mastering:masteringSettings(structuredClone(old.mastering))};for(const id of ['press',...ids.filter(id=>id!=='voxclean')])assert.equal(reopened.mastering[id].character,0,id+' reopens with Clean');
 const target={mastering:masteringSettings()};importMasterRack(target,structuredClone(old));assert.equal(target.mastering.press.character,0);assert.equal(target.mastering.voxclean?.gate??-90,-90);
 // A value that was always saved still has to be there.
 const broken=structuredClone(old);delete broken.mastering.press.threshold;assert.throws(()=>importMasterRack(target,broken),/invalides/);
 const track={effects:{glue:{...Object.fromEntries(EFFECTS.glue.controls.map(c=>[c.key,c.default])),enabled:true,character:4}}},snap=capturePluginEdit(track,'glue',EFFECTS.glue);delete snap.values.character;
 assert.ok(applyPluginEdit(track,'glue',EFFECTS.glue,snap));assert.equal(track.effects.glue.character,0);
 const bad=capturePluginEdit(track,'glue',EFFECTS.glue);delete bad.values.threshold;assert.equal(applyPluginEdit(track,'glue',EFFECTS.glue,bad),false);
});
