// AE.04 — Calibration at 0 VU. Like studio hardware lined up at the console's nominal level, a saturator
// since DSP revision 5 has unity gain for a small signal (−18 dBFS): Drive adds harmonics and soft
// compression, not loudness. Before, raising Drive also raised the level (COLOR +7.6 dB at its default),
// so every A/B comparison favoured the louder setting. Older sessions keep their former level.
export const CALIBRATION_REVISION=5;
export const calibrated=ctx=>(ctx?.__dspRevision||1)>=CALIBRATION_REVISION;
// Small-signal slope of a WaveShaper curve at its centre (input 0), per unit of input.
export function curveSlope(curve){
 if(!curve||curve.length<3)return 1;const n=curve.length,i=Math.round((n-1)/2),step=2/(n-1);
 return (curve[Math.min(n-1,i+1)]-curve[Math.max(0,i-1)])/(2*step);
}
// Gain of shaper (and any gain before it) for a sine at the nominal level (−18 dBFS RMS), DC removed.
// Measured on the curve itself rather than by its slope at zero: an asymmetric curve (EMBER's Character)
// can be almost flat at zero while still passing the nominal signal.
export const NOMINAL_AMPLITUDE=10**(-18/20)*Math.SQRT2;
export function curveNominalGain(curve,preGain=1){
 if(!curve||curve.length<2)return preGain;const n=curve.length,at=x=>{const p=(Math.max(-1,Math.min(1,x))+1)/2*(n-1),i=Math.min(n-2,Math.floor(p)),f=p-i;return curve[i]*(1-f)+curve[i+1]*f;};
 const steps=256,ys=[];let mean=0;for(let j=0;j<steps;j++){const y=at(preGain*NOMINAL_AMPLITUDE*Math.sin(2*Math.PI*(j+.5)/steps));ys.push(y);mean+=y/steps;}
 let power=0;for(const y of ys)power+=(y-mean)**2/steps;return Math.sqrt(power)/(NOMINAL_AMPLITUDE/Math.SQRT2);
}
// Gain that brings the shaper back to unity at the nominal level; continuous in every control. It may cut
// as much as a strong drive adds (down to −30 dB) but never boosts more than +12 dB, so no setting can turn
// the calibration into a large amplification.
export const CALIBRATION_LIMIT=10**(12/20),CALIBRATION_FLOOR=10**(-30/20);
export const calibrationGain=(curve,preGain=1)=>{const g=curveNominalGain(curve,preGain);return Math.max(CALIBRATION_FLOOR,Math.min(CALIBRATION_LIMIT,g>0?1/g:CALIBRATION_LIMIT));};
// A calibration stage between `from` and `to`, only in calibrated sessions (the graph is unchanged before).
export function calibrationStage(ctx,node,from,to){if(!calibrated(ctx)){from.connect(to);return null;}const g=node('createGain');from.connect(g);g.connect(to);return g;}
