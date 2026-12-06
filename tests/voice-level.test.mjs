// Recorded voice aligned on its loudness while singing (recording.js voiceLevelGain), DSP revision 10.
import test from 'node:test';import assert from 'node:assert/strict';
import {voiceLevelGain,activeLevel,normalisationGain,measureChannels,VOICE_LEVEL_REVISION,VOICE_TARGET_RMS_DB,VOICE_PEAK_CEILING_DB} from '../dist/recording.js';
import {DSP_REVISION} from '../dist/filter-q.js';
const RATE=48000,buf=ch=>({numberOfChannels:1,length:ch.length,sampleRate:RATE,getChannelData:()=>ch});
// Sung phrases: 1.5 s of tone at -28 dBFS RMS, 0.5 s of silence, repeated; optional plosive spike.
function take({rmsDb=-28,plosive=0,seconds=8}={}){const a=10**(rmsDb/20)*Math.SQRT2,x=new Float32Array(RATE*seconds);for(let i=0;i<x.length;i++){const t=i/RATE;x[i]=t%2<1.5?a*Math.sin(2*Math.PI*220*t):0;}if(plosive)x[RATE]=plosive;return x;}
const db=g=>10**(g/20);
test('revision 10 aligns recorded voice',()=>{assert.equal(VOICE_LEVEL_REVISION,10);assert.ok(DSP_REVISION>=10);});
test('the active parts land at 0 VU (-18 dBFS RMS); silences do not drag the level down',()=>{
 const x=take(),g=voiceLevelGain(buf(x));assert.ok(Math.abs(g.gainDb-10)<.3,String(g.gainDb));
 const level=activeLevel([x.map(v=>v*db(g.gainDb))],RATE);assert.ok(Math.abs(level.activeRmsDb-VOICE_TARGET_RMS_DB)<.3);
});
test('one plosive no longer pulls the whole take down (the old peak rule did)',()=>{
 const x=take({plosive:.25}),g=voiceLevelGain(buf(x)),old=normalisationGain(measureChannels([x]));
 assert.ok(old.gainDb<7,'peak rule: '+old.gainDb.toFixed(1)+' dB');
 // The peak ceiling still holds: the plosive ends at -2 dBFS at most.
 assert.ok(20*Math.log10(.25*db(g.gainDb))<=VOICE_PEAK_CEILING_DB+.01);assert.ok(g.gainDb>old.gainDb,'more level than the peak rule ('+g.gainDb.toFixed(1)+' dB)');
 const clean=voiceLevelGain(buf(take()));assert.ok(clean.gainDb-old.gainDb>3,'a take without plosive gains several dB over the peak rule');
});
test('a hot take is turned down, silence is left alone, limits hold',()=>{
 assert.ok(voiceLevelGain(buf(take({rmsDb:-8}))).gainDb<0);
 assert.equal(voiceLevelGain(buf(new Float32Array(RATE))).gainDb,0);
 assert.ok(voiceLevelGain(buf(take({rmsDb:-60}))).gainDb<=30);
});
