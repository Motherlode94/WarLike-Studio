// PLUG-S.03: HARDI instruments that have a recorded counterpart in Studio play its recordings instead of
// three oscillators per family. Before, two HARDI instruments of the same family (MBIRA and MALLET,
// HARPA and PULSE) rendered the same waveform, and FLUTE, HARPA and PULSE were nearly identical.
// The HARDI controls keep their meaning and map onto the sampled voice:
//  - Tone (low-pass Hz) → Brightness, Body → the 2.6 kHz shelf, Attack / Release as they are;
//  - Output keeps its scale (HARDI −12 dB is the sampled 0 dB).
// HARDI REED, CHOIRA, SOUL, PULSE and AMBIENT have no recording and stay synthesised (each its own family).
export const HARDI_SAMPLE_BANKS=Object.freeze({
 hardiharpa:'harp',hardimbira:'kalimba',hardicelesta:'vibes',hardimallet:'marimba',
 hardiflute:'flute',hardibrass:'trumpet',hardistrings:'cello'
});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function hardiSampleParams(values={}){
 const n=(k,d)=>Number.isFinite(values[k])?values[k]:d;
 return {brightness:clamp(n('tone',6000)*2.2,500,18000),tone:clamp((n('body',.6)-.6)*20,-8,8),attack:clamp(n('attack',.005),.001,.8),
  release:clamp(n('release',1),.05,3),dynamics:.8,width:clamp(.7+n('motion',.25)*.6,0,1),transpose:0,output:clamp(n('output',-12)+12,-18,6)};
}
