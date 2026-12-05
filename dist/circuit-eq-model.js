// AE.09 — CIRCUIT EQ circuits. One recipe, used by the DSP and by the drawn curve, so the curve is the sound.
// Behavioural models of well-known console and studio equalisers, built from their published curves
// (bandwidth law, shelf shape), not simulations of their components:
//  0 Proportionnel — the existing law: bell Q grows with the gain (API 550-type proportional Q). Unchanged.
//  1 Console       — constant Q of 0.9 on the bells, whatever the gain (SSL E-type).
//  2 Inductance    — narrower inductor bells (Q 1.6) and shelves with their characteristic shape: a dip
//                    above a low boost, a broad lift under the high shelf (Neve 1073-type).
//  3 Passif        — broad passive bells (Q 0.45); a low boost brings the "dip" a passive program EQ shows
//                    just above it (a low cut, the mirror bump), and the high band adds a wide lift
//                    (Pultec EQP-1A-type behaviour).
export const CIRCUIT_EQ_CIRCUITS=Object.freeze(['Proportionnel','Console','Inductance','Passif']);
export const proportionalQ=gain=>.5+Math.abs(gain)/5;
const BANDS=[['lowFreq','low','lowshelf'],['bodyFreq','body','peaking'],['presenceFreq','presence','peaking'],['airFreq','air','highshelf']];
// Six biquads: the four bands, then the low and high "shape" filters (gain 0 = exact identity).
export function circuitEqFilters(s,nyquist=24000){
 const circuit=Math.round(s?.circuit??0),cap=f=>Math.min(nyquist*.9,Math.max(10,f)),num=(k,d)=>Number.isFinite(s?.[k])?s[k]:d;
 const low=num('low',0),air=num('air',0),lowFreq=num('lowFreq',100),airFreq=num('airFreq',10000);
 const bellQ=g=>circuit===1?.9:circuit===2?1.6:circuit===3?.45:proportionalQ(g);
 const filters=BANDS.map(([f,g,type])=>({type,frequency:cap(num(f,1000)),gain:num(g,0),Q:type==='peaking'?bellQ(num(g,0)):proportionalQ(num(g,0))}));
 let lowShape={frequency:cap(lowFreq*1.8),gain:0,Q:.9},highShape={frequency:cap(airFreq*.55),gain:0,Q:.7};
 if(circuit===2){lowShape.gain=-.25*low;highShape.gain=.2*air;}
 // Linear in the band gain, so that automation ramps (mapped point by point) stay exact through 0 dB.
 if(circuit===3){lowShape={frequency:cap(lowFreq*2.2),gain:-.45*low,Q:.6};highShape={frequency:cap(airFreq),gain:.3*air,Q:.5};}
 return [...filters,{type:'peaking',...lowShape},{type:'peaking',...highShape}];
}
