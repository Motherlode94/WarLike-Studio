// Web Audio reads the Q of 'lowpass' and 'highpass' biquads in dB (resonance), not as a
// linear Q. A Butterworth (maximally flat) response is therefore Q = 20·log10(1/√2)
// = −3.01 dB. Early Studio code passed linear values (0.707, 0.5), which adds a small
// resonant bump (≈ +0.5…+0.7 dB) at the cutoff.
// Sessions saved before the fix keep that sound (WL-COMPAT: old mixes must not move);
// sessions with dspRevision ≥ 2 get the flat response.
export const BUTTERWORTH_Q_DB=20*Math.log10(Math.SQRT1_2);
// Revision 3: stereo instruments keep their image through studio-pack inserts (stereo-instruments.js).
// Revision 4: WaveShaper oversampling delay declared and applied to the dry paths (oversampling-latency.js).
// Revision 5: saturators calibrated at 0 VU (analog-calibration.js).
// Revision 6: VOX DOUBLER with real voices, detune in cents and filtered doubles (vox-doubler-model.js).
// Revision 7: WAR Analog Console strip, balance pan law for stereo tracks (console-dsp.js).
// Revision 8: instruments aligned in level, SWAY pans by balance (instrument-levels.js).
// Revision 9: RELAY computed in one processor (deterministic), EMBER oversampled 4x (relay-dsp.js, oversampling-latency.js).
// Revision 10: recorded takes aligned on their loudness while singing, not their peak (recording.js).
export const DSP_REVISION=10;
export const butterQ=(ctx,legacy)=>(ctx?.__dspRevision||1)>=2?BUTTERWORTH_Q_DB:legacy;
