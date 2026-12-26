import {voiceShiftLatency} from './voice-shift-timing.js';
import {oversampleFrames,OVERSAMPLING_REVISION,emberOversample} from './oversampling-latency.js';
// Both dynamics processors use the same fixed, sample-rounded anticipation.
export const dynamicsFrames=rate=>Math.ceil(rate*.006);
export const dynamicsLatency=(rate,stages=1)=>stages*dynamicsFrames(rate)/rate;

// Shapers oversampled by the WaveShaperNode: their delay is declared since DSP revision 4 (oversampling-latency.js).
const OVERSAMPLED={color:'2x',ember:'2x',circuitcolor:'2x',harditape:'2x',voxwarm:'4x',forgeclip:'4x',forgeinflate:'4x',forgeheat:'4x'};
export function effectLatency(id,rate=48000,revision=1){
 const type=String(id||'').split('__')[0];
 if((revision||1)>=OVERSAMPLING_REVISION&&OVERSAMPLED[type])return oversampleFrames(type==='ember'?emberOversample(revision):OVERSAMPLED[type])/rate;
 // VOX MIX: its two compressors, then its 4x oversampled saturation.
 if(type==='voxmix')return dynamicsLatency(rate,2)+((revision||1)>=OVERSAMPLING_REVISION?oversampleFrames('4x')/rate:0);
 if(['voxlevel','elianaguard'].includes(type))return dynamicsLatency(rate,2);
 if(['peak','vectorlimit','press','glue','circuitbus','vectorcomp','exostrip','hardibus','hardivocalcomp','hardideess','elianaembrace','forgebands'].includes(type))return dynamicsLatency(rate);
 if(type==='forgeclean')return 1024/rate;
 if(type==='forgealter'||type==='forgetune')return 2048/rate;
 if(type==='forgelofi')return Math.round(.006*rate)/rate;
 return type==='voxshift'?voiceShiftLatency(rate):type==='voxtune'?.04:0;
}

// Low Latency Monitoring (as in Pro Tools): while a take is monitored through its track, the
// inserts that add latency (STFT / lookahead plug-ins) are bypassed on that track only, so
// the singer hears himself without delay. Runtime view only: the session keeps its inserts.
// Only plug-ins above 10 ms count: the 6 ms compressor look-ahead is inaudible and keeps the
// monitored voice controlled.
export const LOW_LATENCY_THRESHOLD=.01;
export function latentInserts(track,rate=48000){return (track?.inserts||[]).filter(id=>id&&track.effects?.[id]?.enabled&&effectLatency(id,rate)>LOW_LATENCY_THRESHOLD);}
export function lowLatencyEffects(track,rate=48000){const latent=latentInserts(track,rate);if(!latent.length)return track.effects;const e={...track.effects};for(const id of latent)e[id]={...e[id],enabled:false};return e;}
