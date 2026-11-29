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
// ---- FORGE CLEAN: STFT noise reduction (N=1024, hop 256, sqrt-Hann analysis + synthesis).
// Output sample p leaves at p+N: a fixed 1024-frame latency reported to the mixer.
const CLEAN_N=1024,CLEAN_H=256,CLEAN_U=8,CLEAN_BIAS=2.5,CLEAN_CLEAR=16,CLEAN_PRESENCE=[.015,.06],CLEAN_SILENCE=CLEAN_N*CLEAN_N*1e-10/4;
function fft(re,im,inverse){const n=re.length;for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
  for(let len=2;len<=n;len<<=1){const ang=2*Math.PI/len*(inverse?1:-1),wr=Math.cos(ang),wi=Math.sin(ang);for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let j=0;j<len/2;j++){const a=i+j,b=a+len/2,tr=re[b]*cr-im[b]*ci,ti=re[b]*ci+im[b]*cr;re[b]=re[a]-tr;im[b]=im[a]-ti;re[a]+=tr;im[a]+=ti;const nr=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=nr;}}}
  if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n;}}
class ForgeClean extends AudioWorkletProcessor{
  // 48 log-spaced bands (40 Hz–20 kHz) of the learnt noise floor, the signal and the gain, for the face.
  report(){const c=this.ch[0],B=CLEAN_N/2+1,bands=48,noise=[],signal=[],gain=[];for(let b=0;b<bands;b++){const lo=Math.max(1,Math.floor(40*2**(b*9/bands)/sampleRate*CLEAN_N)),hi=Math.max(lo+1,Math.min(B,Math.floor(40*2**((b+1)*9/bands)/sampleRate*CLEAN_N)));let nn=0,ss=0,gg=0;for(let k=lo;k<hi;k++){nn+=c.noise[k];ss+=c.ps[k];gg+=c.gain[k];}const w=hi-lo;noise.push(10*Math.log10(nn/w+1e-20));signal.push(10*Math.log10(ss/w+1e-20));gain.push(20*Math.log10(gg/w+1e-9));}this.port.postMessage({type:'forge-clean',noise,signal,gain});}
  static get parameterDescriptors(){const k=(name,def,min,max)=>({name,defaultValue:def,minValue:min,maxValue:max,automationRate:'k-rate'});return [k('reduction',12,0,30),k('sensitivity',3,-6,12),k('smooth',.5,0,1),k('learn',0,0,1)];}
  constructor(){super();this.alive=true;this.port.onmessage=e=>{if(e.data?.type==='dispose')this.alive=false;if(e.data?.type==='forge-monitor')this.monitor=e.data.enabled===true;};
    const N=CLEAN_N,B=N/2+1;this.win=Float32Array.from({length:N},(_,i)=>Math.sqrt(.5-.5*Math.cos(2*Math.PI*i/N)));
    this.ch=[0,1].map(()=>({inp:new Float32Array(N),w:0,out:new Float32Array(N+CLEAN_H),fill:0,ps:new Float32Array(B),noise:new Float32Array(B),gain:new Float32Array(B).fill(1),frames:0,
      minCur:new Float32Array(B).fill(Infinity),mins:new Float32Array(CLEAN_U*B).fill(Infinity),sub:0,count:0,prior:new Float32Array(B)}));
    // Minimum statistics over a sliding four-second window, kept as CLEAN_U sub-window minima (Martin, 2001).
    this.D=Math.max(4,Math.round(4*sampleRate/CLEAN_H/CLEAN_U));this.raw=new Float32Array(B);
    this.re=new Float32Array(N);this.im=new Float32Array(N);this.g=new Float32Array(B);
    this.pos=0;this.rise=10**(6/10/(sampleRate/CLEAN_H));this.minLearn=Math.ceil(.5*sampleRate/CLEAN_H);}
  frame(c,red,sens,smooth,frozen=false){
    const N=CLEAN_N,B=N/2+1,{re,im,win,g,raw}=this;for(let i=0;i<N;i++){re[i]=c.inp[(c.w+i)%N]*win[i];im[i]=0;}fft(re,im,false);
    const floor=10**(-red/20),over=10**(sens/10),alpha=.9+.085*smooth;c.frames++;
    let total=0;for(let k=0;k<B;k++){const p=re[k]*re[k]+im[k]*im[k];total+=p;c.ps[k]=c.frames===1?p:.7*c.ps[k]+.3*p;}
    // Digital silence (no clip under the cursor, the start of playback) is not room noise: learning from it would set
    // the floor to zero and switch the reduction off for the next seconds. Learning waits until the analysis window
    // is full of real signal again.
    c.sounding=total>CLEAN_SILENCE?(c.sounding||0)+1:0;
    const learning=!(frozen&&c.frames>this.minLearn)&&c.sounding>CLEAN_N/CLEAN_H+3;
    if(learning)for(let k=0;k<B;k++)if(c.ps[k]<c.minCur[k])c.minCur[k]=c.ps[k];
    if(learning){
      // Noise floor = lowest smoothed power seen in the last four seconds. Unlike a floor that creeps upward, it does
      // not climb into a held note; a note held longer than the window is caught by the spectral cap below.
      for(let k=0;k<B;k++){let m=c.minCur[k];for(let u=0;u<CLEAN_U;u++){const v=c.mins[u*B+k];if(v<m)m=v;}raw[k]=m;}
      if(++c.count>=this.D){c.mins.set(c.minCur,c.sub*B);c.sub=(c.sub+1)%CLEAN_U;c.count=0;c.minCur.set(c.ps);}
      // Noise is smooth across frequency, a voice is made of narrow harmonics: a bin may not sit more than 3 dB
      // above the quietest of its neighbours, so harmonics never become part of the noise profile.
      for(let k=0;k<B;k++){let m=raw[k];for(let j=Math.max(0,k-3),e=Math.min(B-1,k+3);j<=e;j++)if(raw[j]<m)m=raw[j];c.noise[k]=Math.min(raw[k],2*m);}
    }
    // Decision-directed a priori SNR and Wiener gain (Ephraim & Malah, 1984): the gain follows the voice at once and
    // decays smoothly in the noise, which removes the "musical" chirping of plain spectral subtraction.
    let voiced=0;const from=Math.max(1,Math.round(100/sampleRate*N)),to=Math.min(B-1,Math.round(6000/sampleRate*N));
    for(let k=0;k<B;k++){const post=c.ps[k]/(CLEAN_BIAS*over*c.noise[k]+1e-20),prio=alpha*c.prior[k]+(1-alpha)*Math.max(post-1,0),w=prio/(1+prio);c.prior[k]=Math.min(w*w*post,1e4);g[k]=w;if(k>=from&&k<=to&&c.ps[k]>CLEAN_CLEAR*over*c.noise[k])voiced++;}
    // Presence of a voice in this frame: the share of bins that stand clear of the noise. Between phrases it falls
    // to zero and every bin settles on the same floor — full reduction, and no chirping residue in the silences.
    const target=Math.max(0,Math.min(1,(voiced/(to-from+1)-CLEAN_PRESENCE[0])/(CLEAN_PRESENCE[1]-CLEAN_PRESENCE[0])));
    c.presence=c.presence===undefined?target:c.presence+(target-c.presence)*(target>c.presence?.7:.05);
    for(let k=0;k<B;k++){const w=(g[Math.max(0,k-1)]+2*g[k]+g[Math.min(B-1,k+1)])/4;c.gain[k]=floor+Math.max(0,w-floor)*c.presence;}
    for(let k=0;k<B;k++){const v=c.gain[k];re[k]*=v;im[k]*=v;if(k>0&&k<N/2){re[N-k]=re[k];im[N-k]=-im[k];}}
    fft(re,im,true);
    // sqrt-Hann analysis × sqrt-Hann synthesis = Hann; Hann at 75 % overlap sums to 2 → scale 0.5.
    c.out.copyWithin(0,CLEAN_H);c.out.fill(0,N);for(let i=0;i<N;i++)c.out[i]+=re[i]*win[i]*.5;
  }
  process(inputs,outputs,params){
    const input=inputs[0],output=outputs[0];if(!input.length){return this.alive;}
    const red=params.reduction[0],sens=params.sensitivity[0],smooth=params.smooth[0],frozen=params.learn[0]>=.5,n=input[0].length,nc=Math.min(2,output.length);
    for(let i=0;i<n;i++){
      for(let ci=0;ci<nc;ci++){const c=this.ch[ci],x=(input[ci]||input[0])[i];
        // inp holds the last N input samples; out[0..H) is the finished block delayed by N.
        output[ci][i]=c.out[this.pos];c.inp[c.w]=x;c.w=(c.w+1)%CLEAN_N;}
      if(++this.pos===CLEAN_H){this.pos=0;for(let ci=0;ci<nc;ci++)this.frame(this.ch[ci],red,sens,smooth,frozen);}
      if(this.monitor&&this.pos===0&&(this.reportFrames=(this.reportFrames||0)+1)%24===0)this.report();
    }
    return this.alive;
  }
}

// ---- FORGE LOFI: wobble (fractional delay modulated by wow 0.6 Hz + random flutter ~7 Hz),
// tanh distortion, sample-and-hold downsampling, bit reduction, tape hiss and vinyl crackle.
class ForgeLofi extends AudioWorkletProcessor{
  static get parameterDescriptors(){const k=(name,def,min,max)=>({name,defaultValue:def,minValue:min,maxValue:max,automationRate:'k-rate'});return [k('noise',.2,0,1),k('crackle',0,0,1),k('wobble',.3,0,1),k('distort',.15,0,1),k('bits',16,4,16),k('downsample',1,1,16)];}
  constructor(){super();this.alive=true;this.port.onmessage=e=>{if(e.data?.type==='dispose')this.alive=false;};
    this.size=4096;this.buf=[new Float32Array(this.size),new Float32Array(this.size)];this.w=0;this.t=0;this.flut=0;this.flutTarget=0;this.hold=[0,0];this.count=0;this.seed=22222;this.hiss=[0,0];this.pop=0;}
  rnd(){this.seed=(this.seed*16807)%2147483647;return this.seed/2147483647;}
  process(inputs,outputs,params){
    const input=inputs[0],output=outputs[0];if(!input.length)return this.alive;
    const noise=params.noise[0],crackle=params.crackle[0],wob=params.wobble[0],dist=params.distort[0],bits=Math.round(params.bits[0]),ds=Math.max(1,Math.round(params.downsample[0])),n=input[0].length,nc=Math.min(2,output.length);
    const q=bits>=16?0:2**(bits-1),drive=1+dist*12,norm=Math.tanh(drive),base=Math.round(.006*sampleRate),depth=wob*.0025*sampleRate;
    for(let i=0;i<n;i++){
      this.t+=1/sampleRate;if(this.count%256===0)this.flutTarget=this.rnd()*2-1;this.flut+=(this.flutTarget-this.flut)*.002;
      const mod=depth*(.75*Math.sin(2*Math.PI*.6*this.t)+.25*this.flut),delay=base+mod;
      if(crackle>0&&this.rnd()<crackle*crackle*.0006)this.pop=(this.rnd()*2-1)*.5*crackle;
      const take=this.count%ds===0;this.count++;
      for(let c=0;c<nc;c++){const x=(input[c]||input[0])[i],b=this.buf[c];b[this.w]=x;
        let r=this.w-delay;while(r<0)r+=this.size;const i0=Math.floor(r),fr=r-i0,y0=b[i0%this.size],y1=b[(i0+1)%this.size];let y=y0+(y1-y0)*fr;
        if(dist>0)y=Math.tanh(drive*y)/drive*(1+dist*2);
        if(take)this.hold[c]=q?Math.round(y*q)/q:y;y=this.hold[c];
        const white=this.rnd()*2-1;this.hiss[c]=.97*this.hiss[c]+.03*white;y+=noise*.02*(this.hiss[c]*4+white*.15)+this.pop;
        output[c][i]=y;}
      this.pop*=.985;this.w=(this.w+1)%this.size;
    }
    return this.alive;
  }
}

// ---- FORGE FLANGE: modulated short delay with feedback, independent LFO phase per channel.
class ForgeFlange extends AudioWorkletProcessor{
  static get parameterDescriptors(){const k=(name,def,min,max)=>({name,defaultValue:def,minValue:min,maxValue:max,automationRate:'k-rate'});return [k('rate',.25,.01,20),k('depth',.7,0,1),k('delay',2,.1,20),k('feedback',.5,-.98,.98),k('spread',90,0,180)];}
  constructor(){super();this.alive=true;this.port.onmessage=e=>{if(e.data?.type==='dispose')this.alive=false;};this.size=2048;this.buf=[new Float32Array(this.size),new Float32Array(this.size)];this.w=0;this.phase=0;this.fb=[0,0];}
  process(inputs,outputs,params){
    const input=inputs[0],output=outputs[0];if(!input.length)return this.alive;
    const rate=params.rate[0],depth=params.depth[0],center=params.delay[0]/1000*sampleRate,fb=params.feedback[0],spread=params.spread[0]/360,n=input[0].length,nc=Math.min(2,output.length);
    for(let i=0;i<n;i++){
      this.phase=(this.phase+rate/sampleRate)%1;
      for(let c=0;c<nc;c++){const x=(input[c]||input[0])[i],b=this.buf[c],lfo=.5-.5*Math.cos(2*Math.PI*(this.phase+c*spread));
        // Sweep from ~0.1 ms up to center·(1+depth).
        const d=Math.max(4,center*(1-depth)+center*2*depth*lfo);let r=this.w-d;while(r<0)r+=this.size;const i0=Math.floor(r),fr=r-i0,y=b[i0%this.size]+(b[(i0+1)%this.size]-b[i0%this.size])*fr;
        b[this.w]=x+Math.tanh(fb*y);output[c][i]=y;}
      this.w=(this.w+1)%this.size;
    }
    return this.alive;
  }
}
// ---- FORGE OTT band: one band of the upward/downward compressor. Peak detector (fast
// attack, Time-scaled release); downward above −24 dBFS at 1:7, upward below −36 dBFS at
// 3:1 (max +24 dB, fading out toward −72 dBFS so silence is not pulled up).
class ForgeOttBand extends AudioWorkletProcessor{
  static get parameterDescriptors(){const k=(name,def,min,max)=>({name,defaultValue:def,minValue:min,maxValue:max,automationRate:'k-rate'});return [k('time',.3,0,1),k('upward',1,0,1),k('downward',1,0,1),k('attackMs',3,.1,50),k('releaseMs',80,5,2000)];}
  constructor(){super();this.alive=true;this.port.onmessage=e=>{if(e.data?.type==='dispose')this.alive=false;if(e.data?.type==='forge-monitor')this.monitor=e.data.enabled===true;};this.env=0;this.gDb=0;this.count=0;}
  process(inputs,outputs,params){
    const input=inputs[0],output=outputs[0];if(!input.length)return this.alive;
    const t=params.time[0],up=params.upward[0],down=params.downward[0],n=input[0].length,ch=Math.min(input.length,output.length);
    const scale=.1+t*3.9,att=coef(params.attackMs[0]*scale/1000,sampleRate),rel=coef(params.releaseMs[0]*scale/1000,sampleRate),smooth=coef(.002,sampleRate);
    for(let i=0;i<n;i++){
      let x=0;for(let c=0;c<ch;c++)x=Math.max(x,Math.abs(input[c][i]));
      this.env=x>this.env?x+(this.env-x)*att:x+(this.env-x)*rel;
      const l=20*Math.log10(this.env+1e-9);let target=0;
      if(l>-24)target=-(l+24)*(1-1/7)*down;
      else if(l<-36&&l>-72)target=Math.min(24,(-36-l)*(1-1/3))*up*Math.min(1,(l+72)/12);
      this.gDb=target+(this.gDb-target)*smooth;const g=10**(this.gDb/20);
      for(let c=0;c<ch;c++)output[c][i]=input[c][i]*g;
    }
    this.count+=n;if(this.monitor&&this.count>=1600){this.count=0;this.port.postMessage({type:'forge-ott',gainDb:this.gDb,levelDb:20*Math.log10(this.env+1e-9)});}
    return this.alive;
  }
}
// ---- FORGE ALTER: pitch and formant shifted independently (the Little AlterBoy idea).
// STFT 2048 / hop 512, Hann² overlap-add. Each frame: true bin frequencies from the phase
// advance (phase vocoder), spectral envelope by cepstral liftering (formants), fine
// structure = magnitude / envelope. The fine structure moves by the pitch ratio, the
// envelope by the formant ratio, so Pitch alone keeps the timbre and Formant alone keeps
// the note. Latency 2048 frames, reported to the mixer.
const ALTER_N=2048,ALTER_H=512;
// Lifter ≈ 1.4 ms: below the period of a 400 Hz voice, fine enough to keep formant peaks.
const ALTER_LIFTER=Math.round(.0014*sampleRate);
class ForgeAlter extends AudioWorkletProcessor{
  static get parameterDescriptors(){return [{name:'pitch',defaultValue:0,minValue:-12,maxValue:12,automationRate:'k-rate'},{name:'formant',defaultValue:0,minValue:-12,maxValue:12,automationRate:'k-rate'}];}
  constructor(){super();this.alive=true;this.port.onmessage=e=>{if(e.data?.type==='dispose')this.alive=false;};
    const N=ALTER_N,B=N/2+1;this.win=Float32Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N));
    this.ch=[0,1].map(()=>({inp:new Float32Array(N),w:0,out:new Float32Array(N+ALTER_H),prev:new Float32Array(B),sum:new Float32Array(B)}));
    this.re=new Float32Array(N);this.im=new Float32Array(N);this.cr=new Float32Array(N);this.ci=new Float32Array(N);
    this.mag=new Float32Array(B);this.freq=new Float32Array(B);this.env=new Float32Array(B);this.nf=new Float32Array(B);this.nq=new Float32Array(B);this.pos=0;}
  frame(c,pitch,formant){
    const N=ALTER_N,H=ALTER_H,B=N/2+1,{re,im,cr,ci,win,mag,freq,env,nf,nq}=this,two=2*Math.PI,expect=two*H/N;
    for(let i=0;i<N;i++){re[i]=c.inp[(c.w+i)%N]*win[i];im[i]=0;}fft(re,im,false);
    for(let k=0;k<B;k++){const m=Math.hypot(re[k],im[k]),ph=Math.atan2(im[k],re[k]);let d=ph-c.prev[k]-k*expect;c.prev[k]=ph;d-=two*Math.round(d/two);mag[k]=m;freq[k]=k+d/expect;}
    // Spectral envelope: real cepstrum of the log magnitude, keep the first coefficients.
    for(let k=0;k<N;k++){const kk=k<B?k:N-k;cr[k]=Math.log(mag[kk]+1e-9);ci[k]=0;}fft(cr,ci,true);
    for(let q=0;q<N;q++){const keep=q<ALTER_LIFTER||q>N-ALTER_LIFTER;if(!keep){cr[q]=0;ci[q]=0;}else ci[q]=0;}fft(cr,ci,false);
    for(let k=0;k<B;k++)env[k]=Math.exp(cr[k]);
    const ratio=2**(pitch/12),fr=2**(formant/12);nf.fill(0);nq.fill(0);
    for(let k=0;k<B;k++){const t=Math.round(k*ratio);if(t>=B)break;const fine=mag[k]/(env[k]+1e-12);if(fine>nf[t]){nf[t]=fine;nq[t]=freq[k]*ratio;}}
    for(let k=0;k<B;k++){
      // Envelope moved by the formant ratio (read at k/fr, linear interpolation).
      const x=k/fr,i0=Math.floor(x),e=i0+1<B?env[i0]+(env[i0+1]-env[i0])*(x-i0):(i0<B?env[i0]:0);
      const m=nf[k]*e;c.sum[k]+=expect*nq[k];re[k]=m*Math.cos(c.sum[k]);im[k]=m*Math.sin(c.sum[k]);
      if(k>0&&k<N/2){re[N-k]=re[k];im[N-k]=-im[k];}}
    fft(re,im,true);
    // Hann analysis × Hann synthesis at 75 % overlap sums to 1.5.
    c.out.copyWithin(0,H);c.out.fill(0,N);for(let i=0;i<N;i++)c.out[i]+=re[i]*win[i]/1.5;
  }
  process(inputs,outputs,params){
    const input=inputs[0],output=outputs[0];if(!input.length)return this.alive;
    const pitch=params.pitch[0],formant=params.formant[0],n=input[0].length,nc=Math.min(2,output.length);
    for(let i=0;i<n;i++){
      for(let ci=0;ci<nc;ci++){const c=this.ch[ci],x=(input[ci]||input[0])[i];output[ci][i]=c.out[this.pos];c.inp[c.w]=x;c.w=(c.w+1)%ALTER_N;}
      if(++this.pos===ALTER_H){this.pos=0;for(let ci=0;ci<nc;ci++)this.frame(this.ch[ci],pitch,formant);}
    }
    return this.alive;
  }
}
// ---- FORGE TUNE: pitch correction by TD-PSOLA (pitch-synchronous overlap-add), the method
// that keeps a voice's formants: two-period Hann grains taken every input period and laid
// down every output period. YIN pitch detection (decimated ×2) every 256 samples, nearest
// note of the key/scale, Retune speed in ms (0 = hard tune). Unvoiced or silent passages go
// through unchanged (Hann OLA at 50 %). Fixed latency TUNE_LATENCY frames, reported.
const TUNE_LATENCY=2048,TUNE_RING=8192,TUNE_SCALES=[[0,2,3,5,7,8,10],[0,2,4,5,7,9,11],[0,1,2,3,4,5,6,7,8,9,10,11]];
function tuneTarget(midi,key,scale){const set=TUNE_SCALES[scale]||TUNE_SCALES[2];let best=midi,dist=1e9;for(let n=Math.floor(midi)-12;n<=Math.ceil(midi)+12;n++){if(!set.includes(((n-key)%12+12)%12))continue;const d=Math.abs(n-midi);if(d<dist){dist=d;best=n;}}return best;}
class ForgeTune extends AudioWorkletProcessor{
  static get parameterDescriptors(){const k=(name,def,min,max)=>({name,defaultValue:def,minValue:min,maxValue:max,automationRate:'k-rate'});return [k('key',0,0,11),k('scale',0,0,2),k('speed',0,0,400),k('amount',1,0,1)];}
  constructor(){super();this.alive=true;this.port.onmessage=e=>{if(e.data?.type==='dispose')this.alive=false;if(e.data?.type==='forge-monitor')this.monitor=e.data.enabled===true;};
    this.inp=[new Float32Array(TUNE_RING),new Float32Array(TUNE_RING)];this.acc=[new Float32Array(TUNE_RING),new Float32Array(TUNE_RING)];
    this.n=0;this.nextSynth=0;this.ana=0;this.period=0;this.voiced=false;this.cents=0;this.pmax=Math.ceil(sampleRate/80);this.pmin=Math.floor(sampleRate/900);
    this.dec=new Float32Array(512);this.yin=new Float32Array(Math.ceil(this.pmax/2)+2);this.detected=0;}
  at(c,i){return this.inp[c][((i%TUNE_RING)+TUNE_RING)%TUNE_RING];}
  detect(key,scale,speed,amount){
    // YIN on the last 1024 input samples decimated by 2 (512 points), lags down to 80 Hz.
    const W=256,d=this.dec,y=this.yin,maxT=Math.min(y.length-1,Math.floor(this.pmax/2)),minT=Math.max(2,Math.floor(this.pmin/2));let energy=0;
    for(let j=0;j<512;j++){const i=this.n-1024+j*2;const v=(this.at(0,i)+this.at(0,i+1)+this.at(1,i)+this.at(1,i+1))*.25;d[j]=v;energy+=v*v;}
    let voiced=false,tau=0;
    if(energy/512>1e-6){let run=0;y[0]=1;for(let t=1;t<=maxT;t++){let s=0;for(let j=0;j<W;j++){const df=d[j]-d[j+t];s+=df*df;}run+=s;y[t]=run>0?s*t/run:1;}
      for(let t=minT;t<maxT;t++)if(y[t]<.15){while(t+1<maxT&&y[t+1]<y[t])t++;const a=y[t-1],b=y[t],c=y[t+1],den=a-2*b+c;tau=t+(den?.5*(a-c)/den:0);voiced=true;break;}}
    this.voiced=voiced;if(!voiced){this.cents=0;if(this.monitor&&this.n%2048===0)this.port.postMessage({type:'forge-tune',frequency:0});return;}
    const period=tau*2,f=sampleRate/period,midi=69+12*Math.log2(f/440),target=tuneTarget(midi,key,scale),want=(target-midi)*100*amount;
    this.period=this.period?.5*this.period+.5*period:period;this.detected=f;
    const k=speed<=0?1:1-Math.exp(-256/(speed/1000*sampleRate));this.cents+=(want-this.cents)*k;
    if(this.monitor&&this.n%2048===0)this.port.postMessage({type:'forge-tune',frequency:f,midi,target,cents:this.cents});
  }
  process(inputs,outputs,params){
    const input=inputs[0],output=outputs[0];if(!input.length)return this.alive;
    const key=Math.round(params.key[0]),scale=Math.round(params.scale[0]),speed=params.speed[0],amount=params.amount[0],n=input[0].length,nc=Math.min(2,output.length);
    for(let i=0;i<n;i++){
      const w=this.n%TUNE_RING;for(let c=0;c<2;c++)this.inp[c][w]=(input[c]||input[0])[i];
      if(this.n%256===0&&this.n>=1024)this.detect(key,scale,speed,amount);
      // Lay down every grain whose input is fully available (centre ≤ now − pmax).
      while(this.nextSynth<=this.n-this.pmax){
        const s=this.nextSynth,voiced=this.voiced&&this.period>0;let P,a,hop;
        if(voiced){P=Math.round(this.period);while(this.ana+P<=s)this.ana+=P;if(this.ana>s+P)this.ana=s;a=Math.abs(this.ana-s)<=Math.abs(this.ana+P-s)?this.ana:this.ana+P;hop=Math.max(this.pmin,Math.round(P/2**(this.cents/1200)));}
        else{P=256;a=s;hop=256;this.ana=s;}
        const gain=voiced?Math.min(1.5,hop/P):1;
        for(let j=-P;j<P;j++){const wv=.5+.5*Math.cos(Math.PI*j/P),idx=((s+j)%TUNE_RING+TUNE_RING)%TUNE_RING;for(let c=0;c<nc;c++)this.acc[c][idx]+=this.at(c,a+j)*wv*gain;}
        this.nextSynth+=hop;
      }
      const r=((this.n-TUNE_LATENCY)%TUNE_RING+TUNE_RING)%TUNE_RING;
      for(let c=0;c<nc;c++){output[c][i]=this.n>=TUNE_LATENCY?this.acc[c][r]:0;this.acc[c][r]=0;}
      this.n++;
    }
    return this.alive;
  }
}
registerProcessor('forge-shards',ForgeShards);
registerProcessor('forge-tune',ForgeTune);
registerProcessor('forge-alter',ForgeAlter);
registerProcessor('forge-ott-band',ForgeOttBand);
registerProcessor('forge-clean',ForgeClean);
registerProcessor('forge-lofi',ForgeLofi);
registerProcessor('forge-flange',ForgeFlange);
registerProcessor('forge-ride',ForgeRide);
registerProcessor('forge-low',ForgeLow);
registerProcessor('forge-punch',ForgePunch);
registerProcessor('forge-crush',ForgeCrush);
registerProcessor('forge-tremor',ForgeTremor);
