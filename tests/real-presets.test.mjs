import test from 'node:test';
import assert from 'node:assert/strict';
import {REAL_VOCAL_PRESETS,REAL_MASTER_PRESETS,TRIM_STAGE,stemStats,levelMatchTrim,describeChange,adaptThresholds,makeupFor} from '../dist/real-presets.js';
import {MIX_TEMPLATES,MASTER_TEMPLATES} from '../dist/mix-master-templates.js';

const tone=(hz,gain,seconds=2,rate=44100)=>{const data=new Float32Array(rate*seconds);for(let i=0;i<data.length;i++)data[i]=Math.sin(2*Math.PI*hz*i/rate)*gain;return data;};
test('measured presets are registered and end with the level trim',()=>{
 assert.equal(REAL_VOCAL_PRESETS.length,11);assert.equal(REAL_MASTER_PRESETS.length,6);
 for(const p of REAL_VOCAL_PRESETS){assert.ok(MIX_TEMPLATES.some(t=>t.id===p.id));assert.equal(p.real,true);assert.equal(p.calibrate,'level');assert.equal(p.stages.at(-1).id,TRIM_STAGE,p.id);assert.ok(Number.isFinite(p.press));}
 for(const p of REAL_MASTER_PRESETS){assert.ok(MASTER_TEMPLATES.some(t=>t.id===p.id));assert.equal(p.calibrate,'loudness');assert.ok(p.target.lufs<=-9&&p.target.lufs>=-16);assert.equal(p.target.truePeak,-1);}
 assert.equal(new Set([...REAL_VOCAL_PRESETS,...REAL_MASTER_PRESETS].map(p=>p.id)).size,17);
});
test('stemStats reads level and tone',()=>{
 const low=stemStats([tone(100,.25)],44100),high=stemStats([tone(6000,.25)],44100),quiet=stemStats([tone(100,.025)],44100);
 assert.ok(Math.abs(low.loudness-quiet.loudness-20)<.5,'20 dB apart');
 assert.ok(low.bands.low>low.bands.presence+20);assert.ok(high.bands.presence>high.bands.low+20||high.bands.air>high.bands.low+20);
 assert.equal(stemStats([new Float32Array(44100)],44100),null,'silence has no statistics');
});
test('level match, make-up and thresholds follow the measurement',()=>{
 assert.equal(levelMatchTrim({loudness:-18},{loudness:-24}),6);
 assert.equal(levelMatchTrim({loudness:-18},{loudness:-40}),12,'bounded');
 assert.equal(makeupFor({loudness:-18},{loudness:-25},2),9);assert.equal(makeupFor({loudness:-18},{loudness:-60},0),18);assert.equal(makeupFor(null,null,3),3);
 const quiet=adaptThresholds({press:9},-30),loud=adaptThresholds({press:9},-12);
 assert.equal(quiet.vectorcomp.threshold,-31);assert.equal(loud.vectorcomp.threshold,-13);
 assert.equal(loud.vectorcomp.threshold-quiet.vectorcomp.threshold,18,'a quiet take and a loud take are compressed alike');
});
test('the report names what changed',()=>{
 const dry={loudness:-18,range:20,bands:{low:-3,body:-7,presence:-20,air:-24},width:-90,space:-34},wet={...dry,range:14,bands:{low:-3,body:-7,presence:-12,air:-18}};
 const text=describeChange(dry,wet).join(' · ');
 assert.match(text,/présence \+8,0 dB/);assert.match(text,/air \+6,0 dB/);assert.match(text,/dynamique resserrée de 6,0 dB/);
 assert.deepEqual(describeChange(dry,dry),[]);
});
