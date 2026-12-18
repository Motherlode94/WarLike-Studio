import {noteIgnored} from './ignored-errors.js';
// WaveShaperNode oversampling ('2x', '4x') delays the shaped signal by the browser's resampling filters
// (Chromium: 128 and 192 frames at every sample rate). Since DSP revision 4 that delay is declared to the
// delay compensation and applied to the dry path of the processors that blend dry and shaped signal, so
// they no longer comb-filter. Measured once per browser; the Chromium values stand until then.
export const OVERSAMPLING_REVISION=4;
// AE.03: EMBER's drive (tanh up to ×16) folded harmonics back at −71 dB with 2x; 4x from DSP revision 9.
export const EMBER_4X_REVISION=9;
export const emberOversample=revision=>(revision||1)>=EMBER_4X_REVISION?'4x':'2x';
const frames=new Map([['none',0],['2x',128],['4x',192]]);
let measuring=null;
export const oversampleFrames=mode=>frames.get(mode)??0;
export const oversamplingCompensated=ctx=>(ctx?.__dspRevision||1)>=OVERSAMPLING_REVISION;
// Delay (seconds) to put on a dry path running beside a shaper with this oversampling.
export const dryAlignment=(ctx,mode)=>oversamplingCompensated(ctx)?oversampleFrames(mode)/ctx.sampleRate:0;
export function measureOversamplingLatency(){
 if(measuring||typeof OfflineAudioContext==='undefined')return measuring||Promise.resolve();
 measuring=(async()=>{for(const mode of ['2x','4x']){try{
  const rate=48000,length=2048,ctx=new OfflineAudioContext(1,length,rate),buffer=ctx.createBuffer(1,length,rate),source=ctx.createBufferSource(),shaper=ctx.createWaveShaper();
  buffer.getChannelData(0)[64]=1;source.buffer=buffer;shaper.curve=new Float32Array([-1,0,1]);shaper.oversample=mode;source.connect(shaper);shaper.connect(ctx.destination);source.start();
  const out=(await ctx.startRendering()).getChannelData(0);let peak=0,at=64;for(let i=0;i<length;i++)if(Math.abs(out[i])>peak){peak=Math.abs(out[i]);at=i;}
  if(peak>.5)frames.set(mode,at-64);
 }catch(ignoredError){noteIgnored(ignoredError,'oversampling-latency · cleanup')}}})();
 return measuring;
}
