import {detectPitch,targetNote,nearestInClasses} from './tune-dsp.js?v=0.14.0';
// Vocal ranges (Hz) searched by the pitch detector; 0 keeps the historical 65 Hz - 1 kHz.
export const VOCAL_RANGES=Object.freeze([[65,1000],[175,1000],[100,700],[65,350]]);
// Edit Notes: a 12-bit mask of enabled pitch classes (bit 0 = C). 0 = the notes of the key and scale.
export const maskClasses=mask=>{const m=Math.round(mask)||0,out=[];for(let n=0;n<12;n++)if(m&(1<<n))out.push(n);return out;};
// Humanize: a note held longer than 120 ms is corrected up to five times more slowly (by 600 ms), so the
// sustain keeps its natural movement while note attacks are still caught at the Retune speed.
export const humanizeFactor=(humanize,age)=>{const h=Math.max(0,Math.min(100,humanize||0))/100;if(!h)return 1;const x=Math.max(0,Math.min(1,(age-.12)/.48));return 1+4*h*x*x*(3-2*x);};
// Flex Tune: a deviation smaller than the window (up to ±50 cents at 100) is only partly corrected, the
// closer to the target the less, so expressive bends near the note survive; larger errors are fully tuned.
export const flexShift=(shift,flex)=>{const w=Math.max(0,Math.min(100,flex||0))/100*.5;if(!w)return shift;const k=Math.min(1,Math.abs(shift)/w);return shift*k*k;};
export class VocalKernel{
 constructor(rate){this.rate=rate;this.rings=[new Float32Array(16384),new Float32Array(16384)];this.at=0;this.frames=0;this.phase=0;this.ratio=1;this.target=1;this.voiced=0;this.confident=0;this.detectedFrequency=0;this.detectedMidi=null;this.targetMidi=null;this.grain=Math.round(rate*.04);this.base=Math.round(rate*.02);this.latency=this.base+this.grain/2;this.analysis=new Float32Array(512);this.noteStart=0;this.deviation=null;}
 read(channel,delay){const ring=this.rings[channel],pos=(this.at-delay+32768)%16384,i=Math.floor(pos),f=pos-i;return ring[i]*(1-f)+ring[(i+1)%16384]*f;}
 process(input,output,p){const length=output[0].length,channels=Math.min(output.length,2),key=Math.round(p.key??9),scale=['minor','major','chromatic'][Math.round(p.scale??0)],amount=p.amount??1,mix=p.mix??1,speed=(p.speed??35)*humanizeFactor(p.humanize,this.targetMidi===null?0:(this.frames-this.noteStart)/this.rate),alpha=1-Math.exp(-1/(this.rate*Math.max(.001,speed/1000))),reference=p.reference>0?p.reference:440,[low,high]=VOCAL_RANGES[Math.round(p.range??0)]||VOCAL_RANGES[0],notes=Math.round(p.notes??0),flex=p.flex??0;
  for(let i=0;i<length;i++){
   for(let c=0;c<2;c++)this.rings[c][this.at]=input[c]?.[i]??input[0]?.[i]??0;
   if(++this.frames%512===0&&this.frames>=2048){for(let j=0;j<512;j++)this.analysis[j]=(this.read(0,2047-j*4)+this.read(0,2046-j*4)+this.read(0,2045-j*4)+this.read(0,2044-j*4))*.25;const detected=detectPitch(this.analysis,this.rate/4,low,high);this.confident=detected?1:0;this.detectedFrequency=detected?.frequency??0;if(detected){const midi=69+12*Math.log2(detected.frequency/reference),target=notes?nearestInClasses(midi,maskClasses(notes)):targetNote(midi,key,scale);if(target!==this.targetMidi)this.noteStart=this.frames;this.detectedMidi=midi;this.targetMidi=target;this.deviation=(midi-target)*100;// A scale never leaves a note more than a semitone away; a custom note set can (up to a tritone).
   const reach=notes?6:2;this.target=2**(Math.max(-reach,Math.min(reach,flexShift(target-midi,flex)*amount))/12);}else{this.detectedMidi=null;this.targetMidi=null;this.deviation=null;this.target=1;}}
   this.ratio+=(this.target-this.ratio)*alpha;this.voiced+=(this.confident-this.voiced)*.003;this.phase=(this.phase+(1-this.ratio)/this.grain+1)%1;const phase2=(this.phase+.5)%1,weight=.5-.5*Math.cos(2*Math.PI*this.phase),blend=this.voiced*Math.min(1,Math.abs(this.ratio-1)*2000)*mix;
   for(let c=0;c<channels;c++){const dry=this.read(c,this.latency),wet=this.read(c,this.base+this.phase*this.grain)*weight+this.read(c,this.base+phase2*this.grain)*(1-weight);output[c][i]=dry*(1-blend)+wet*blend;}
   this.at=(this.at+1)%16384;
  }return true;
 }
}
