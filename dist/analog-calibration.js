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
// Gain that brings shaper (and any gain before it) back to unity for a small signal.
export const calibrationGain=(curve,preGain=1)=>{const g=curveSlope(curve)*preGain;return g>1e-3?1/g:1;};
// A calibration stage between `from` and `to`, only in calibrated sessions (the graph is unchanged before).
export function calibrationStage(ctx,node,from,to){if(!calibrated(ctx)){from.connect(to);return null;}const g=node('createGain');from.connect(g);g.connect(to);return g;}
