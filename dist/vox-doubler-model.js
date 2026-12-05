// Existing two-delay topology; no promise of independent pitch-shifted voices.
export function doublerVoice(s,sign){
 const base=(s.delay+(sign>0?3:0))/1000,depth=Math.min(s.detune/10000,base-.001);
 return {base,depth:Math.max(0,depth),rate:sign>0?.7:.53,pan:s.width*sign,level:Math.min(1,s.voices/2)/2};
}
export function doublerLayout(s,revision=1){
 if((revision||1)>=DOUBLER_VOICES_REVISION)return {dry:s.enabled===false?1:1-s.mix,wet:s.enabled===false?0:s.mix,voices:doublerVoices(s)};
 return {dry:s.enabled===false?1:1-s.mix,wet:s.enabled===false?0:s.mix,voices:[-1,1].map(sign=>doublerVoice(s,sign))};
}
// DSP revision 6 — real voices. Four modulated delay lines: Voices sets how many sound (1 to 4), each with
// its own delay, rate and place in the stereo field; Detune is the true peak pitch deviation in cents of
// each double (a delay modulated as d(t) = D·sin(2πft) bends the pitch by up to 2πfD, so D = (2^(c/1200)−1)/(2πf)).
// The doubles are filtered (low cut, tone) before the mix, as on a doubling bus. Older sessions keep the
// two-line law above.
export const DOUBLER_VOICES_REVISION=6;
const OFFSETS=[0,3,7,12],RATES=[.53,.7,.61,.83];
export function doublerVoices(s){
 const count=Math.max(1,Math.min(4,Math.round(s.voices??2))),level=.5*Math.sqrt(2/Math.max(2,count));
 return OFFSETS.map((offset,i)=>{
  const active=i<count,pan=count===1?-s.width*.5:s.width*(-1+2*i/(count-1)),base=(s.delay+offset)/1000,rate=RATES[i];
  const depth=Math.max(0,Math.min((2**((s.detune??0)/1200)-1)/(2*Math.PI*rate),base-.001));
  return {base,depth,rate,pan:active?pan:0,level:active?level:0,active};
 });
}
export const detuneCents=v=>1200*Math.log2(1+2*Math.PI*v.rate*v.depth);
