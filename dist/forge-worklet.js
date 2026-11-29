// FORGE audio processors (AudioWorklet). Original DSP.
const db=x=>10**(x/20);
const coef=(seconds,sr)=>seconds<=0?0:Math.exp(-1/(seconds*sr));

// Differential-envelope transient designer: two fast/slow follower pairs, level independent.
class ForgePunch extends AudioWorkletProcessor{
  static get parameterDescriptors(){return [{name:'attack',defaultValue:0,minValue:-15,maxValue:15,automationRate:'k-rate'},{name:'sustain',defaultValue:0,minValue:-24,maxValue:24,automationRate:'k-rate'}];}
  constructor(){super();const sr=sampleRate;this.alive=true;this.port.onmessage=e=>{if(e.data?.type==='dispose')this.alive=false;};
    this.aFastA=coef(.0002,sr);this.aSlowA=coef(.02,sr);this.aRel=coef(.06,sr);this.sA=coef(.001,sr);this.sFastR=coef(.03,sr);this.sSlowR=coef(.45,sr);this.smooth=coef(.0015,sr);
    this.ef=0;this.es=0;this.sf=0;this.ss=0;this.g=1;}
  process(inputs,outputs,params){
    const input=inputs[0],output=outputs[0];if(!input.length){return this.alive;}
    const atk=params.attack[0],sus=params.sustain[0],n=input[0].length,ch=Math.min(input.length,output.length);
    for(let i=0;i<n;i++){
      let x=0;for(let c=0;c<ch;c++){const v=Math.abs(input[c][i]);if(v>x)x=v;}
      this.ef=x>this.ef?x+(this.ef-x)*this.aFastA:x+(this.ef-x)*this.aRel;
      this.es=x>this.es?x+(this.es-x)*this.aSlowA:x+(this.es-x)*this.aRel;
      this.sf=x>this.sf?x+(this.sf-x)*this.sA:x+(this.sf-x)*this.sFastR;
      this.ss=x>this.ss?x+(this.ss-x)*this.sA:x+(this.ss-x)*this.sSlowR;
      const a=this.ef>1e-6?Math.max(0,(this.ef-this.es)/this.ef):0,s=this.ss>1e-6?Math.max(0,(this.ss-this.sf)/this.ss):0;
      const target=db(atk*Math.min(1,a*1.5)+sus*Math.min(1,s*1.5));
      this.g=target+(this.g-target)*this.smooth;
      for(let c=0;c<ch;c++)output[c][i]=input[c][i]*this.g;
    }
    return this.alive;
  }
}

// Level destroyer: driven brick-wall gain reduction with level-dependent release, then
// makeup and asymmetric transistor-style saturation.
class ForgeCrush extends AudioWorkletProcessor{
  static get parameterDescriptors(){return [{name:'crush',defaultValue:.35,minValue:0,maxValue:1,automationRate:'k-rate'},{name:'crunch',defaultValue:.3,minValue:0,maxValue:1,automationRate:'k-rate'},{name:'slow',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'}];}
  constructor(){super();this.alive=true;this.port.onmessage=e=>{if(e.data?.type==='dispose')this.alive=false;};this.env=0;this.gain=1;}
  process(inputs,outputs,params){
    const input=inputs[0],output=outputs[0];if(!input.length)return this.alive;
    const drive=db(params.crush[0]*36),crunch=params.crunch[0],makeup=db(crunch*14),k=1+crunch*3,norm=Math.tanh(k),slow=params.slow[0]>=.5,base=slow?.42:.07,thr=.25,n=input[0].length,ch=Math.min(input.length,output.length);
    for(let i=0;i<n;i++){
      let x=0;for(let c=0;c<ch;c++){const v=Math.abs(input[c][i]*drive);if(v>x)x=v;}
      // Louder input holds the gain down longer, like the vintage auto-release circuit.
      const rel=Math.exp(-1/(base*(1+2*Math.min(1,this.env))*sampleRate));
      this.env=x>this.env?x:x+(this.env-x)*rel;
      const target=this.env>thr?thr/this.env:1;this.gain=target<this.gain?target:target+(this.gain-target)*.999;
      for(let c=0;c<ch;c++){let y=input[c][i]*drive*this.gain*makeup;y=y+.18*crunch*y*Math.abs(y);output[c][i]=Math.tanh(k*y)/norm;}
    }
    return this.alive;
  }
}

// Tempo-synced tremolo. Phase follows the song: beats = (time - origin) · bpm / 60.
class ForgeTremor extends AudioWorkletProcessor{
  static get parameterDescriptors(){const k=(name,def,min,max)=>({name,defaultValue:def,minValue:min,maxValue:max,automationRate:'k-rate'});return [k('depth',.6,0,1),k('rate',.5,1/16,16),k('shape',0,0,5),k('groove',0,-1,1),k('feel',0,-50,50),k('accent',0,0,1),k('width',0,0,1),k('bpm',120,20,400),k('origin',0,-1e9,1e9)];}
  constructor(){super();this.alive=true;this.port.onmessage=e=>{if(e.data?.type==='dispose')this.alive=false;};this.g=[1,1];this.smooth=coef(.002,sampleRate);}
  lfo(shape,p){switch(shape){case 1:return Math.abs(2*p-1);case 2:return p<.5?1:0;case 3:return 1-p;case 4:return p;case 5:return p<.25?1:0;default:return .5+.5*Math.cos(2*Math.PI*p);}}
  process(inputs,outputs,params){
    const input=inputs[0],output=outputs[0];if(!input.length)return this.alive;
    const depth=params.depth[0],rate=params.rate[0],shape=Math.round(params.shape[0]),groove=params.groove[0],feel=params.feel[0]/1000,accent=params.accent[0],width=params.width[0],bps=params.bpm[0]/60,origin=params.origin[0];
    const n=input[0].length,ch=output.length,last=input.length-1,split=1+groove/3;
    for(let i=0;i<n;i++){
      const beats=(currentTime+i/sampleRate-origin-feel)*bps,cycles=beats/rate;
      for(let c=0;c<Math.max(ch,1)&&c<2;c++){
        const pos=cycles+(c===1?width*.5:0),pair=Math.floor(pos/2),inPair=pos-pair*2;
        // Groove: shuffle (<0) or swing (>0) moves the second cycle of each pair.
        const warped=inPair<split?inPair/split:1+(inPair-split)/(2-split),index=pair*2+Math.floor(warped),phase=warped-Math.floor(warped);
        const onBeat=Math.abs((index*rate)%1)<1e-6||rate>=1,d=depth*(onBeat?1:1-accent);
        const target=1-d*(1-this.lfo(shape,phase));this.g[c]=target+(this.g[c]-target)*this.smooth;
      }
      for(let c=0;c<ch;c++)output[c][i]=input[Math.min(c,last)][i]*this.g[Math.min(c,1)];
    }
    return this.alive;
  }
}
// Granular pitch echo: two Hann-windowed grains at 50 % overlap read the recent past at
// 2^(pitch/12) speed, forwards or backwards; Recycle feeds the output back into the buffer.
class ForgeShards extends AudioWorkletProcessor{
  static get parameterDescriptors(){const k=(name,def,min,max)=>({name,defaultValue:def,minValue:min,maxValue:max,automationRate:'k-rate'});return [k('pitch',12,-48,48),k('splice',350,10,4000),k('delay',0,0,4000),k('recycle',.25,0,.95),k('reverse',1,0,1)];}
  constructor(){super();this.alive=true;this.port.onmessage=e=>{if(e.data?.type==='dispose')this.alive=false;};this.size=1<<20;this.buf=[new Float32Array(this.size),new Float32Array(this.size)];this.w=0;this.voices=[{start:0,k:0,len:1,rate:1,rev:false},{start:0,k:0,len:1,rate:1,rev:false}];this.next=0;this.fb=[0,0];}
  read(c,pos){const b=this.buf[c],m=this.size-1,i=Math.floor(pos),f=pos-i;return b[i&m]*(1-f)+b[(i+1)&m]*f;}
  process(inputs,outputs,params){
    const input=inputs[0],output=outputs[0];if(!output.length)return this.alive;
    const n=output[0].length,ch=Math.min(2,output.length),rate=2**(params.pitch[0]/12),len=Math.max(16,Math.round(params.splice[0]/1000*sampleRate)),delay=Math.round(params.delay[0]/1000*sampleRate),recycle=params.recycle[0],rev=params.reverse[0]>=.5;
    for(let i=0;i<n;i++){
      if(this.next<=0){const v=this.voices[0].k>=this.voices[0].len?this.voices[0]:this.voices[1];v.len=len;v.k=0;v.rate=rate;v.rev=rev;v.start=this.w-delay-len*rate-2;this.next=len>>1;}
      this.next--;
      const out=[0,0];
      for(const v of this.voices){if(v.k>=v.len)continue;const win=.5-.5*Math.cos(2*Math.PI*(v.k+.5)/v.len),pos=v.start+(v.rev?(v.len-1-v.k):v.k)*v.rate;for(let c=0;c<ch;c++)out[c]+=this.read(c,pos)*win;v.k++;}
      for(let c=0;c<ch;c++){const x=input[c]?.[i]??input[0]?.[i]??0;this.buf[c][this.w&(this.size-1)]=x+recycle*out[c];output[c][i]=out[c];}
      if(ch===1)this.buf[1][this.w&(this.size-1)]=this.buf[0][this.w&(this.size-1)];
      this.w++;
    }
    return this.alive;
  }
}
// Level rider: RMS (30 ms) of the linked channels; while it is above Sensitivity the gain
// glides (in dB) toward Target − level, clamped to [−Range−, +Range+]; below Sensitivity
// it holds, so breaths and gaps are not pulled up. Zero latency, gain smoothed per sample.
class ForgeRide extends AudioWorkletProcessor{
  static get parameterDescriptors(){const k=(name,def,min,max)=>({name,defaultValue:def,minValue:min,maxValue:max,automationRate:'k-rate'});return [k('target',-18,-40,0),k('rangeUp',6,0,12),k('rangeDown',6,0,12),k('sensitivity',-45,-70,-20),k('speed',.5,0,1)];}
  constructor(){super();this.alive=true;this.port.onmessage=e=>{if(e.data?.type==='dispose')this.alive=false;};this.ms=0;this.rideDb=0;this.rms=coef(.03,sampleRate);this.report=0;}
  process(inputs,outputs,params){
    const input=inputs[0],output=outputs[0];if(!input.length)return this.alive;
    const target=params.target[0],up=params.rangeUp[0],down=params.rangeDown[0],sens=params.sensitivity[0],speed=params.speed[0];
    // Speed 0 → 600 ms, 1 → 40 ms (log), the ride time constant.
    const tau=.6*(.04/.6)**speed,glide=coef(tau,sampleRate),n=input[0].length,ch=Math.min(input.length,output.length);
    for(let i=0;i<n;i++){
      let sq=0;for(let c=0;c<ch;c++)sq+=input[c][i]*input[c][i];sq/=Math.max(1,ch);
      this.ms=sq+(this.ms-sq)*this.rms;
      const level=10*Math.log10(this.ms+1e-12);
      if(level>sens){const want=Math.max(-down,Math.min(up,target-level));this.rideDb=want+(this.rideDb-want)*glide;}
      const g=10**(this.rideDb/20);for(let c=0;c<ch;c++)output[c][i]=input[c][i]*g;
    }
    this.report+=n;if(this.report>=2400){this.report=0;this.port.postMessage({type:'ride',db:this.rideDb});}
    return this.alive;
  }
}

// Psychoacoustic bass: input is the band below Frequency. With u = x/env (env = peak
// follower), Chebyshev polynomials T2..T5 of u turn a sine into its exact 2nd..5th harmonics;
// multiplying by env restores a level-proportional result (quiet bass, quiet harmonics).
// Character blends even (round) and odd (biting) series. The constant term of T2/T4 and the
// fundamental leakage are removed afterwards by the high-pass in forge-audio.js.
class ForgeLow extends AudioWorkletProcessor{
  static get parameterDescriptors(){return [{name:'character',defaultValue:.35,minValue:0,maxValue:1,automationRate:'k-rate'},{name:'frequency',defaultValue:90,minValue:20,maxValue:400,automationRate:'k-rate'}];}
  constructor(){super();this.alive=true;this.port.onmessage=e=>{if(e.data?.type==='dispose')this.alive=false;};this.env=[0,0];}
  process(inputs,outputs,params){
    const input=inputs[0],output=outputs[0];if(!input.length)return this.alive;
    const odd=params.character[0],even=1-odd,f=params.frequency[0],n=input[0].length,ch=Math.min(input.length,output.length);
    // Hold ≈ one period of the lowest note so env tracks the cycle peak, not the waveform.
    const rel=coef(1.5/Math.max(20,f),sampleRate),att=coef(.0005,sampleRate);
    for(let c=0;c<ch;c++){const x=input[c],y=output[c];let env=this.env[c]||0;
      for(let i=0;i<n;i++){const v=x[i],a=Math.abs(v);env=a>env?a+(env-a)*att:a+(env-a)*rel;
        if(env<1e-6){y[i]=0;continue;}
        const u=Math.max(-1,Math.min(1,v/env)),u2=u*u;
        const t2=2*u2-1,t3=u*(4*u2-3),t4=8*u2*u2-8*u2+1,t5=u*(16*u2*u2-20*u2+5);
        y[i]=env*(even*(.7*t2+.3*t4)+odd*(.7*t3+.3*t5));}
      this.env[c]=env;}
    return this.alive;
  }
}
registerProcessor('forge-shards',ForgeShards);
registerProcessor('forge-ride',ForgeRide);
registerProcessor('forge-low',ForgeLow);
registerProcessor('forge-punch',ForgePunch);
registerProcessor('forge-crush',ForgeCrush);
registerProcessor('forge-tremor',ForgeTremor);
