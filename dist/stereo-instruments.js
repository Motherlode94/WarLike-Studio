// Instruments whose voices end in a StereoPanner (or a stereo merger): their track signal is always two
// channels, even when the content is centred. Studio-pack inserts size their output to the track's channel
// count; treating these tracks as mono folded them to mono and cost 3 dB (or 6 dB panned), even with a flat
// EQ. Measured per instrument by tests/ae01-dsp-audit-browser.mjs, which fails if this list drifts.
// Sessions saved before DSP revision 3 keep the old behaviour (WL-COMPAT: old mixes must not move).
export const STEREO_OUTPUT_INSTRUMENTS=new Set(['pad','wlrompler','wlvirtual','wlspectral','wlabyss','wlimperial','wltonewheel','wlmbira','wlngoma','wlkora','wlchoir','wlmatrix']);
export const STEREO_INSERTS_REVISION=3;
// A note with its own pan also goes through a StereoPanner (piano roll per-note pan).
export function instrumentTrackIsStereo(track,dspRevision=1){
 if((dspRevision||1)<STEREO_INSERTS_REVISION||!track)return false;
 return STEREO_OUTPUT_INSTRUMENTS.has(track.type)||!!track.clips?.some(clip=>clip.notes?.some(note=>Number.isFinite(note?.pan)&&note.pan));
}
