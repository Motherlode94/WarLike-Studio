// Tone of a voice, measured with an FFT, and the EQ that brings a take toward a balanced lead vocal.
//
// A take recorded dark (far from the microphone, a soft voice, a dull capsule) stays dark through any preset whose
// EQ moves are fixed: +2 dB of "air" on a voice that has no air changes nothing. The match measures the take first.
export const TONE_BANDS=Object.freeze([
 {key:'chest',lo:90,hi:180,centre:125},{key:'warmth',lo:180,hi:450,centre:300},{key:'box',lo:450,hi:1100,centre:700},
 {key:'nose',lo:1100,hi:2400,centre:1600},{key:'presence',lo:2400,hi:5500,centre:3600},{key:'air',lo:5500,hi:16000,centre:9000}
]);
// Band levels of a balanced, modern lead vocal relative to its total level (dB). An editorial target derived from
// the long-term average spectrum of sung voice, brightened as commercial vocals are; not a measurement of any record.
export const VOCAL_TONE_TARGET=Object.freeze({chest:-13,warmth:-5,box:-4,nose:-8,presence:-12,air:-18});
function fft(re,im){
 const n=re.length;
 for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
 for(let len=2;len<=n;len<<=1){const angle=-2*Math.PI/len,wr=Math.cos(angle),wi=Math.sin(angle);
  for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let k=0;k<len/2;k++){const a=i+k,b=a+len/2,xr=re[b]*cr-im[b]*ci,xi=re[b]*ci+im[b]*cr;re[b]=re[a]-xr;im[b]=im[a]-xi;re[a]+=xr;im[a]+=xi;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t;}}}
}
const db=x=>10*Math.log10(x+1e-20),round=v=>Math.round(v*10)/10;
// Average power spectrum of the frames where the voice is actually present (within 20 dB of the loudest frame).
export function averageSpectrum(channels,sampleRate,size=4096){
 const L=channels[0],R=channels[1]||channels[0],frames=[],window=new Float32Array(size);
 for(let i=0;i<size;i++)window[i]=.5-.5*Math.cos(2*Math.PI*i/size);
 for(let start=0;start+size<=L.length;start+=size/2){let energy=0;for(let i=start;i<start+size;i++){const m=(L[i]+R[i])/2;energy+=m*m;}frames.push({start,energy});}
 if(!frames.length)return null;
 const gate=Math.max(...frames.map(f=>f.energy))*.01,power=new Float64Array(size/2);let used=0;
 if(!(gate>0))return null;
 const re=new Float64Array(size),im=new Float64Array(size);
 for(const frame of frames){if(frame.energy<gate)continue;for(let i=0;i<size;i++){re[i]=(L[frame.start+i]+R[frame.start+i])/2*window[i];im[i]=0;}fft(re,im);for(let k=0;k<size/2;k++)power[k]+=re[k]*re[k]+im[k]*im[k];used++;}
 for(let k=0;k<power.length;k++)power[k]/=used;
 return {power,binHz:sampleRate/size};
}
export function bandLevel(spectrum,lo,hi){let sum=0;const from=Math.max(1,Math.ceil(lo/spectrum.binHz)),to=Math.min(spectrum.power.length-1,Math.floor(hi/spectrum.binHz));for(let k=from;k<=to;k++)sum+=spectrum.power[k];return sum;}
// Levels of the six voice bands relative to the whole voice (dB).
export function toneProfile(channels,sampleRate){
 const spectrum=averageSpectrum(channels,sampleRate);if(!spectrum)return null;
 const total=bandLevel(spectrum,60,16000);if(!(total>0))return null;
 return Object.fromEntries(TONE_BANDS.map(b=>[b.key,round(db(bandLevel(spectrum,b.lo,b.hi))-db(total))]));
}
// Gains for the six-band EQ. `amount` is how much of the gap is corrected; cuts and boosts are bounded.
// `previous` lets a second pass correct what the first one left (the bands overlap, so one pass is approximate).
export function toneMatchGains(profile,{target=VOCAL_TONE_TARGET,amount=.75,maxBoost=9,maxCut=6,previous=null}={}){
 if(!profile)return null;
 const gaps=TONE_BANDS.map(b=>(target[b.key]-profile[b.key])*amount),mean=gaps.reduce((a,b)=>a+b,0)/gaps.length;
 // Only the shape matters: remove the common part so the EQ does not act as a volume control.
 // Lows are never pushed hard: a thin take boosted at 125 Hz gains rumble, not body.
 const ceiling=b=>b.key==='chest'?Math.min(3,maxBoost):b.key==='warmth'?Math.min(4,maxBoost):maxBoost;
 return TONE_BANDS.map((b,i)=>round(Math.max(-maxCut,Math.min(ceiling(b),(previous?.[i]||0)+gaps[i]-mean*(previous?0:.5)))));
}
// The rest of a chain adds its own colour (air shelf, saturation). Where the finished voice ends more than `allow` dB
// above the target, the tone EQ gives that excess back. Returns the corrections (zero or negative), one per band.
export function toneOvershoot(wetProfile,{target=VOCAL_TONE_TARGET,allow=3}={}){
 if(!wetProfile)return null;
 return TONE_BANDS.map(b=>-round(Math.max(0,wetProfile[b.key]-target[b.key]-allow)));
}
// Values for the VECTOR EQ plug-in.
export function toneMatchEq(gains){
 const values={output:0};
 TONE_BANDS.forEach((b,i)=>{values['f'+i]=b.centre;values['g'+i]=gains?.[i]||0;values['q'+i]=i===5?.7:1.1;});
 return values;
}
const NAMES={chest:'coffre',warmth:'chaleur',box:'bas-médium',nose:'médium',presence:'présence',air:'air'};
export function describeTone(before,after){
 if(!before||!after)return [];
 return TONE_BANDS.map(b=>({name:NAMES[b.key],change:round(after[b.key]-before[b.key])})).filter(x=>Math.abs(x.change)>=1.5).map(x=>x.name+' '+(x.change>0?'+':'−')+Math.abs(x.change).toFixed(1).replace('.',',')+' dB');
}
