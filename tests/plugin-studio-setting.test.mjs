import test from 'node:test';
import assert from 'node:assert/strict';
import {STUDIO_STYLES,STUDIO_SETTINGS,studioSetting,sibilancePeak,matchedOutput,hasStudioSetting,SYLLABLE_PEAK} from '../dist/plugin-studio-setting.js';
import {EFFECTS} from '../dist/plugins.js';

const dark={loudness:-24,peak:-8,tone:{chest:-8,warmth:-5.5,box:-3.6,nose:-10,presence:-17,air:-26},sibilance:-44,floor:-58};
test('every type and genre preset gives every supported plug-in values inside its control ranges',()=>{
 assert.ok(STUDIO_STYLES.length>=10);assert.equal(new Set(STUDIO_STYLES.map(s=>s.id)).size,STUDIO_STYLES.length);
 for(const type of Object.keys(STUDIO_SETTINGS)){
  assert.ok(EFFECTS[type],type+' exists');
  for(const style of STUDIO_STYLES){
   const result=studioSetting(type,dark,style.id);assert.ok(result?.values&&result.summary,type+' '+style.id);
   for(const [key,value] of Object.entries(result.values)){const control=EFFECTS[type].controls.find(c=>c.key===key);assert.ok(control,type+' has no control '+key);assert.ok(value>=control.min-1e-9&&value<=control.max+1e-9,type+'.'+key+'='+value+' outside '+control.min+'..'+control.max+' ('+style.id+')');}
  }
 }
});
test('thresholds follow the take, the character follows the genre',()=>{
 const quiet=studioSetting('vectorcomp',{...dark,loudness:-34},'afro-lead').values,loud=studioSetting('vectorcomp',{...dark,loudness:-14},'afro-lead').values;
 assert.equal(Math.round((loud.threshold-quiet.threshold)*10)/10,20,'the same preset compresses a quiet and a loud take alike');
 assert.equal(quiet.threshold,-34+SYLLABLE_PEAK-5);
 const afro=studioSetting('vectorcomp',dark,'afro-lead').values,drill=studioSetting('vectorcomp',dark,'drill-lead').values;
 assert.ok(drill.ratio>afro.ratio&&drill.attack<afro.attack&&drill.threshold<afro.threshold,'drill is harder and faster than afro');
 const eq=studioSetting('vectoreq',dark,'pop-lead').values;assert.ok(eq.g4>2&&eq.g5>4,'a dark take gets presence and air');
 const bright=studioSetting('vectoreq',{...dark,tone:{...dark.tone,presence:-8,air:-12}},'pop-lead').values;assert.ok(bright.g5<eq.g5-4,'a bright take does not');
 assert.ok(studioSetting('vectoreq',dark,'adlibs').values.g0<studioSetting('vectoreq',dark,'rnb-lead').values.g0,'ad-libs are thinner than an R&B lead');
});
test('de-essers act on measured sibilance only',()=>{
 const none=studioSetting('sibil',dark,'pop-lead'),strong=studioSetting('sibil',{...dark,sibilance:-22},'pop-lead');
 assert.match(none.summary,/presque pas de sifflantes/);assert.equal(none.values.range,3);
 assert.equal(strong.values.threshold,-30);assert.equal(strong.values.range,6);
 const rate=44100,x=new Float32Array(rate);let s=5;for(let i=0;i<rate;i++){x[i]=Math.sin(2*Math.PI*200*i/rate)*.5;if(i>rate/2&&i<rate*.6){s=(s*16807)%2147483647;x[i]+=(s/1073741823-1)*.2;}}
 const voiced=new Float32Array(rate);for(let i=0;i<rate;i++)voiced[i]=Math.sin(2*Math.PI*200*i/rate)*.5;
 assert.ok(sibilancePeak([x],rate)>sibilancePeak([voiced],rate)+12,'a noise burst reads as sibilance');
 assert.equal(sibilancePeak([new Float32Array(rate)],rate),null);
});
test('helpers',()=>{
 assert.equal(matchedOutput(-20,-26,0),6);assert.equal(matchedOutput(-20,-60,0,{max:12}),12);assert.equal(matchedOutput(NaN,-20,2),2);
 assert.equal(hasStudioSetting('vectorcomp'),true);assert.equal(hasStudioSetting('exospace'),false);assert.equal(studioSetting('vectorcomp',null,'pop-lead'),null);
 assert.equal(studioSetting('vectorcomp',dark,'unknown').values.ratio,STUDIO_STYLES[0].ratio,'an unknown style falls back to the first');
});
test('noise plug-ins follow the measured floor',()=>{
 const noisy=studioSetting('forgeclean',dark,'pop-lead'),clean=studioSetting('forgeclean',{...dark,floor:-82},'pop-lead'),gate=studioSetting('hush',dark,'pop-lead');
 assert.equal(noisy.values.reduction,18);assert.equal(clean.values.reduction,6);assert.match(clean.summary,/déjà propre/);
 assert.equal(gate.values.threshold,-50,'the gate closes 8 dB above the floor');assert.match(gate.summary,/34,0 dB sous la voix/);
 const none=studioSetting('hush',{...dark,floor:null},'pop-lead');assert.equal(none.values,null);assert.match(none.summary,/aucun silence/);
});
