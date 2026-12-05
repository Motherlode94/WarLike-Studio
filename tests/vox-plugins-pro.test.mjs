import test from 'node:test';import assert from 'node:assert/strict';
import {doublerVoices,doublerLayout,detuneCents,DOUBLER_VOICES_REVISION} from '../dist/vox-doubler-model.js';
import {voxGateControl} from '../dist/vox-clean-model.js';
import {EFFECTS,formatParam} from '../dist/plugins.js';
import {DSP_REVISION} from '../dist/filter-q.js';
import {STEPPED_UNITS} from '../dist/automation.js';
const S={voices:2,detune:8,delay:24,width:.7,mix:.3,lowcut:20,tone:20000};
test('VOX DOUBLER: real voices from revision 6; older sessions keep two lines',()=>{
 assert.ok(DSP_REVISION>=DOUBLER_VOICES_REVISION);
 for(const n of [1,2,3,4]){const v=doublerVoices({...S,voices:n});assert.equal(v.filter(x=>x.active).length,n);assert.equal(v.filter(x=>!x.active&&x.level===0).length,4-n);
  const pans=v.filter(x=>x.active).map(x=>x.pan);if(n>1){assert.equal(Math.min(...pans),-.7);assert.equal(Math.max(...pans),.7);}
  const power=v.reduce((a,x)=>a+x.level**2,0);assert.ok(Math.abs(power-(n===1?.25:.5))<1e-9,'wet power for '+n);}
 assert.deepEqual(doublerVoices(S).filter(v=>v.active).map(v=>v.level),[.5,.5],'two voices: same level as before');
 assert.equal(doublerLayout(S,5).voices.length,2);assert.equal(doublerLayout(S,DSP_REVISION).voices.length,4);
});
test('VOX DOUBLER: Detune is the peak pitch deviation in cents',()=>{
 for(const cents of [2,8,20,30])for(const v of doublerVoices({...S,voices:4,detune:cents}))assert.ok(Math.abs(detuneCents(v)-cents)<1e-9,cents+' ct');
 assert.equal(detuneCents(doublerVoices({...S,detune:0})[0]),0);
});
test('VOX CLEAN: noise expander curve, off by default; listen is a stepped switch',()=>{
 const r=12,c=x=>voxGateControl(r,x/32);assert.equal(c(1),0);assert.equal(c(2),0);assert.ok(Math.abs(c(.5)-(.5-1))<1e-12,'1:2 below the threshold');assert.ok(Math.abs(c(.01)-(10**(-12/20)-1))<1e-12,'bounded by the range');
 const ctl=key=>EFFECTS.voxclean.controls.find(c=>c.key===key);assert.equal(ctl('gate').default,-90);assert.equal(formatParam(ctl('gate'),-90),'Off');assert.equal(formatParam(ctl('gate'),-55),'-55 dB');assert.equal(ctl('listen').default,0);assert.ok(STEPPED_UNITS.has(ctl('listen').unit));
});
test('VOX LEVEL: Classique character and peak attack, defaults unchanged',()=>{
 const ctl=key=>EFFECTS.voxlevel.controls.find(c=>c.key===key);assert.equal(ctl('character').default,0);assert.equal(formatParam(ctl('character'),1),'Classique FET → Optique');assert.equal(ctl('peakAttack').default,2);
});
