import {noteIgnored} from './ignored-errors.js';
// FORGE live displays: one instrument-grade screen per FORGE plug-in, above its knobs, in the
// spirit of the analysers and interactive graphs of third-party plug-ins (FabFilter, Waves,
// Soundtoys). Read-only taps (AnalyserNode / worklet telemetry) and edits that go through the
// panel's own range inputs, so undo, automation and presets keep working unchanged.
import {clipTransfer,inflateTransfer} from './forge-audio.js';
const NOTE=['Do','Do♯','Ré','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si'];
const SCALE_SETS=[[0,2,3,5,7,8,10],[0,2,4,5,7,9,11],[0,1,2,3,4,5,6,7,8,9,10,11]];
export const FORGE_DISPLAY_KINDS=Object.freeze({
 forgeclip:'transfer',forgeinflate:'transfer',forgeride:'ride',forgeott:'ott',forgetune:'tune',forgealter:'xy',
 forgelow:'spectrum',forgeclean:'clean',forgelofi:'scope',forgeflange:'scope',forgetremor:'scope',forgeheat:'scope',
 forgecrush:'scope',forgepunch:'scope',forgebands:'scope',forgeshards:'scope'
});
export const noteName=midi=>Number.isFinite(midi)?NOTE[((Math.round(midi)%12)+12)%12]+(Math.floor(Math.round(midi)/12)-1):'—';
const live=new Set();let frame=0;
const dbOf=v=>20*Math.log10(Math.max(1e-9,v));
function css(){return getComputedStyle(document.documentElement);}

export function mountForgeDisplay(panel,{id,state,getStage,trackKey=()=>null}){
 const type=String(id).split('__')[0],kind=FORGE_DISPLAY_KINDS[type];if(!kind)return null;
 const params=panel.querySelector('.plugin-window-params');if(!params||panel.querySelector('.forge-display'))return null;
 const inputs=new Map([...panel.querySelectorAll('input[data-param]')].map(i=>[i.dataset.param.split('.').at(-1),i]));
 const edit=(key,value)=>{const input=inputs.get(key);if(!input)return;const min=Number(input.min),max=Number(input.max),step=Number(input.step)||0,v=Math.max(min,Math.min(max,step?Math.round(value/step)*step:value));if(Number(input.value)===v)return;input.value=String(v);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));};
 const root=document.createElement('section');root.className='forge-display forge-display-'+kind;root.setAttribute('aria-label','Écran '+type.replace('forge','FORGE ').toUpperCase());
 root.innerHTML='<canvas></canvas><div class="forge-display-readout"></div>';
 params.before(root);
 const canvas=root.querySelector('canvas'),readout=root.querySelector('.forge-display-readout');
 const entry={type,kind,root,canvas,readout,state,getStage,edit,trackKey,taps:null,stage:null,tele:{},history:[],drag:null};
 bindPointer(entry);live.add(entry);if(!frame)frame=requestAnimationFrame(loop);return entry;
}

function bindPointer(e){
 const c=e.canvas;const pos=ev=>{const r=c.getBoundingClientRect();return {x:(ev.clientX-r.left)/r.width,y:(ev.clientY-r.top)/r.height};};
 const apply=(p)=>{const s=e.state();if(!s)return;
  if(e.kind==='xy'){e.edit('pitch',(p.x*2-1)*12);e.edit('formant',(1-p.y)*24-12);}
  else if(e.kind==='ride')e.edit('target',-60*Math.max(0,Math.min(1,p.y)));
  else if(e.kind==='spectrum')e.edit('frequency',20*1000**Math.max(0,Math.min(1,p.x)));
  else if(e.kind==='transfer'&&e.type==='forgeclip')e.edit('ceiling',(1-Math.max(0,Math.min(1,p.y)))*42-36);
 };
 if(!['xy','ride','spectrum'].includes(e.kind)&&e.type!=='forgeclip')return;
 c.classList.add('interactive');
 c.addEventListener('pointerdown',ev=>{if(ev.button!==0)return;c.setPointerCapture(ev.pointerId);e.drag=true;apply(pos(ev));ev.preventDefault();});
 c.addEventListener('pointermove',ev=>{if(e.drag)apply(pos(ev));});
 const end=()=>{e.drag=null;};c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end);
 c.addEventListener('dblclick',()=>{if(e.kind==='xy'){e.edit('pitch',0);e.edit('formant',0);}});
}

function attach(e,stage){
 detach(e);e.stage=stage;if(!stage?.output?.context)return;const ctx=stage.output.context;
 const mk=src=>{const a=ctx.createAnalyser();a.fftSize=e.kind==='spectrum'||e.kind==='clean'?4096:2048;a.smoothingTimeConstant=.75;src.connect(a);return a;};
 e.taps={inA:mk(stage.input),outA:mk(stage.output),buf:new Float32Array(2048),spec:null};
 const ports=[];if(e.type==='forgetune'&&stage.proc)ports.push(stage.proc);if(e.type==='forgeclean'&&stage.proc)ports.push(stage.proc);if(e.type==='forgeride'&&stage.proc)ports.push(stage.proc);
 if(e.type==='forgeott'&&stage.bands)for(const [band,b] of Object.entries(stage.bands)){b.proc.port.onmessage=m=>{if(m.data?.type==='forge-ott')e.tele[band]={...m.data,at:performance.now()};};b.proc.port.postMessage({type:'forge-monitor',enabled:true});}
 for(const node of ports){const prev=node.port.onmessage;e.prevHandler=prev;node.port.onmessage=m=>{prev?.(m);if(m.data?.type)e.tele[m.data.type]={...m.data,at:performance.now()};};node.port.postMessage({type:'forge-monitor',enabled:true});}
 e.ports=ports;
}
function detach(e){
 if(e.taps){for(const [k,src] of [['inA',e.stage?.input],['outA',e.stage?.output]])try{src?.disconnect(e.taps[k]);}catch(ignoredError){noteIgnored(ignoredError,'forge-displays · disconnect')}}
 for(const node of e.ports||[]){try{node.port.postMessage({type:'forge-monitor',enabled:false});node.port.onmessage=e.prevHandler||null;}catch(ignoredError){noteIgnored(ignoredError,'forge-displays · port')}}
 if(e.type==='forgeott'&&e.stage?.bands)for(const b of Object.values(e.stage.bands))try{b.proc.port.postMessage({type:'forge-monitor',enabled:false});b.proc.port.onmessage=null;}catch(ignoredError){noteIgnored(ignoredError,'forge-displays · port')}
 e.taps=null;e.stage=null;e.ports=[];
}
const peakOf=(a,buf)=>{a.getFloatTimeDomainData(buf);let m=0;for(let i=0;i<buf.length;i++)m=Math.max(m,Math.abs(buf[i]));return m;};

function loop(){
 frame=0;
 for(const e of live){if(!e.root.isConnected){detach(e);live.delete(e);continue;}
  const visible=e.root.getClientRects().length>0,s=e.state();
  const stage=visible&&s?.enabled!==false?e.getStage():null;if(stage!==e.stage)attach(e,stage);
  try{draw(e,s);}catch(error){e.readout.textContent='Écran indisponible : '+error.message;}
 }
 if(live.size)frame=requestAnimationFrame(loop);
}

function setup(e){
 const c=e.canvas,r=c.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1),w=Math.max(10,Math.round(r.width*dpr)),h=Math.max(10,Math.round(r.height*dpr));
 if(c.width!==w||c.height!==h){c.width=w;c.height=h;}const g=c.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,w,h);
 const st=css(),ink=st.getPropertyValue('--forge-ink').trim()||'#e7eef7',accent=st.getPropertyValue('--forge-accent').trim()||'#f0a060',dim=st.getPropertyValue('--forge-dim').trim()||'#ffffff22';
 g.lineWidth=dpr*1.5;return {g,w,h,dpr,ink,accent,dim};
}
function grid(d,nx,ny){const {g,w,h,dim,dpr}=d;g.strokeStyle=dim;g.lineWidth=dpr;g.beginPath();for(let i=1;i<nx;i++){const x=Math.round(i*w/nx)+.5;g.moveTo(x,0);g.lineTo(x,h);}for(let j=1;j<ny;j++){const y=Math.round(j*h/ny)+.5;g.moveTo(0,y);g.lineTo(w,y);}g.stroke();g.lineWidth=dpr*1.5;}
function text(d,str,x,y,align='left',color=d.ink){const {g,dpr}=d;g.fillStyle=color;g.font=`${11*dpr}px Consolas,monospace`;g.textAlign=align;g.fillText(str,x,y);}

function draw(e,s){
 const d=setup(e);if(!s){e.readout.textContent='';return;}
 const on=s.enabled!==false,t=e.taps,inPk=t?peakOf(t.inA,t.buf):0,outPk=t?peakOf(t.outA,t.buf):0;
 ({transfer:drawTransfer,ride:drawRide,ott:drawOtt,tune:drawTune,xy:drawXY,spectrum:drawSpectrum,clean:drawClean,scope:drawScope})[e.kind](e,s,d,{on,inPk,outPk});
}

// CLIP / INFLATE: static transfer curve (input dB → output dB) with the live input peak.
function drawTransfer(e,s,d,{on,inPk,outPk}){
 const {g,w,h,accent,ink}=d;grid(d,6,6);
 const range=36,toX=db=>(db+range)/(range+6)*w,toY=db=>h-(db+range)/(range+6)*h;
 const f=e.type==='forgeclip'?(x=>{const ceil=10**(s.ceiling/20),drive=10**(s.drive/20);return clipTransfer(x*drive/ceil,(Math.round(s.shape*100)/100)*.5)*ceil;}):(x=>{const pre=10**(s.input/20);return inflateTransfer(x*pre,s.effect,s.curve,s.clip>=.5);});
 g.strokeStyle=d.dim;g.beginPath();g.moveTo(toX(-range),toY(-range));g.lineTo(toX(6),toY(6));g.stroke();
 g.strokeStyle=on?accent:ink;g.beginPath();for(let i=0;i<=200;i++){const db=-range+i*(range+6)/200,y=dbOf(Math.abs(f(10**(db/20))));i?g.lineTo(toX(db),toY(y)):g.moveTo(toX(db),toY(y));}g.stroke();
 if(e.type==='forgeclip'){g.setLineDash([4*d.dpr,4*d.dpr]);g.strokeStyle=ink;g.beginPath();g.moveTo(0,toY(s.ceiling));g.lineTo(w,toY(s.ceiling));g.stroke();g.setLineDash([]);text(d,'CEILING '+s.ceiling.toFixed(1)+' dB',w-6*d.dpr,toY(s.ceiling)-5*d.dpr,'right');}
 if(inPk>1e-5){const x=dbOf(inPk);g.fillStyle=ink;g.beginPath();g.arc(toX(Math.min(6,x)),toY(dbOf(Math.abs(f(inPk)))),4*d.dpr,0,7);g.fill();}
 const over=e.type==='forgeclip'&&inPk>1e-5?dbOf(inPk)+s.drive-s.ceiling:0;
 e.readout.textContent=`ENTRÉE ${inPk>1e-5?dbOf(inPk).toFixed(1):'—'} dB · SORTIE ${outPk>1e-5?dbOf(outPk).toFixed(1):'—'} dB`+(e.type==='forgeclip'?` · ÉCRÊTAGE ${over>0?over.toFixed(1)+' dB':'aucun'}`:'')+(e.type==='forgeclip'?' · glisser : plafond':'');
}
// RIDE: scrolling history of the input level and of the fader ride, Target line (drag it).
function drawRide(e,s,d,{on,inPk}){
 const {g,w,h,accent,ink}=d;grid(d,8,4);const ride=e.tele.ride?.db??0,now=performance.now();
 if(!e.lastPush||now-e.lastPush>40){e.lastPush=now;e.history.push({lvl:inPk>1e-6?dbOf(inPk):-80,ride});if(e.history.length>240)e.history.shift();}
 const y=db=>Math.max(0,Math.min(h,-db/60*h)),n=e.history.length;
 g.strokeStyle=d.dim;g.fillStyle=d.dim;g.beginPath();e.history.forEach((p,i)=>{const x=w-(n-1-i)*w/239;i?g.lineTo(x,y(p.lvl)):g.moveTo(x,y(p.lvl));});g.stroke();
 const mid=h/2;g.strokeStyle=on?accent:ink;g.beginPath();e.history.forEach((p,i)=>{const x=w-(n-1-i)*w/239,yy=mid-p.ride/24*mid;i?g.lineTo(x,yy):g.moveTo(x,yy);});g.stroke();
 g.setLineDash([5*d.dpr,4*d.dpr]);g.strokeStyle=ink;g.beginPath();g.moveTo(0,y(s.target));g.lineTo(w,y(s.target));g.stroke();g.setLineDash([]);
 text(d,'TARGET '+s.target.toFixed(1)+' dB',6*d.dpr,y(s.target)-5*d.dpr);
 e.readout.textContent=`RIDE ${ride>=0?'+':''}${ride.toFixed(1)} dB · gris : niveau d’entrée · orange : fader automatique · glisser : Target`;
}
// OTT: per band, upward (up) / downward (down) gain right now.
function drawOtt(e,s,d,{on}){
 const {g,w,h,accent,ink}=d;const bands=[['low','LOW 88'],['mid','MID'],['high','HIGH 2.5k']],bw=w/3,mid=h/2;grid(d,3,4);
 const fresh=b=>e.tele[b]&&performance.now()-e.tele[b].at<400?e.tele[b].gainDb:0;
 bands.forEach(([b,label],i)=>{const v=on?fresh(b):0,x=i*bw+bw*.25,hh=Math.min(mid,Math.abs(v)/24*mid);g.fillStyle=v>=0?accent:ink;g.fillRect(x,v>=0?mid-hh:mid,bw*.5,hh);text(d,label,i*bw+bw/2,h-6*d.dpr,'center');text(d,(v>=0?'+':'')+v.toFixed(1),i*bw+bw/2,14*d.dpr,'center');});
 g.strokeStyle=ink;g.beginPath();g.moveTo(0,mid);g.lineTo(w,mid);g.stroke();
 e.readout.textContent=`DEPTH ${Math.round(s.depth*100)} % · au-dessus de la ligne : remontée (upward) · en dessous : écrasement (downward)`;
}
// TUNE: keyboard of the scale, detected note and correction needle.
function drawTune(e,s,d,{on}){
 const {g,w,h,accent,ink}=d,r=e.tele['forge-tune'],fresh=r&&performance.now()-r.at<500&&r.frequency>0;
 const sess=e.trackKey()||{key:9,scale:0},key=s.key>=12?sess.key:Math.round(s.key),scale=s.scale>=3?sess.scale:Math.round(s.scale),set=SCALE_SETS[scale]||SCALE_SETS[2];
 const kw=w/12;for(let i=0;i<12;i++){const inScale=set.includes((i-key+12)%12),target=fresh&&((Math.round(r.target)%12+12)%12)===i;g.fillStyle=target?accent:inScale?'#ffffff30':'#00000040';g.fillRect(i*kw+1,h*.55,kw-2,h*.45-1);text(d,NOTE[i],i*kw+kw/2,h-6*d.dpr,'center',target?'#111':ink);}
 const cents=fresh?Math.max(-100,Math.min(100,(r.midi-Math.round(r.midi))*100)):0;g.strokeStyle=d.dim;g.beginPath();g.moveTo(w/2,h*.08);g.lineTo(w/2,h*.48);g.stroke();
 g.strokeStyle=fresh?accent:d.dim;g.lineWidth=3*d.dpr;g.beginPath();g.moveTo(w/2,h*.5);g.lineTo(w/2+cents/100*w*.45,h*.1);g.stroke();g.lineWidth=1.5*d.dpr;
 text(d,fresh?noteName(r.midi):'—',8*d.dpr,h*.22);text(d,fresh?(cents>=0?'+':'')+cents.toFixed(0)+' c':'',w-8*d.dpr,h*.22,'right');
 e.readout.textContent=fresh?`CHANTÉ ${noteName(r.midi)} ${r.frequency.toFixed(1)} Hz → CIBLE ${noteName(r.target)} · correction ${(r.cents>=0?'+':'')+r.cents.toFixed(0)} cents`:`EN ATTENTE DE VOIX · tonalité ${NOTE[key]} ${['mineure','majeure','chromatique'][scale]}${s.key>=12||s.scale>=3?' (session)':''}`;
}
// ALTER: XY pad, X = pitch, Y = formant (drag; double-click to reset).
function drawXY(e,s,d,{on}){
 const {g,w,h,accent,ink}=d;grid(d,8,8);g.strokeStyle=ink;g.beginPath();g.moveTo(w/2,0);g.lineTo(w/2,h);g.moveTo(0,h/2);g.lineTo(w,h/2);g.stroke();
 const x=(s.pitch+12)/24*w,y=(1-(s.formant+12)/24)*h;g.fillStyle=on?accent:ink;g.beginPath();g.arc(x,y,7*d.dpr,0,7);g.fill();
 text(d,'GRAVE',6*d.dpr,h/2-6*d.dpr);text(d,'AIGU',w-6*d.dpr,h/2-6*d.dpr,'right');text(d,'FORMANT +',w/2+6*d.dpr,14*d.dpr);text(d,'FORMANT −',w/2+6*d.dpr,h-6*d.dpr);
 e.readout.textContent=`PITCH ${(s.pitch>=0?'+':'')+s.pitch.toFixed(1)} st · FORMANT ${(s.formant>=0?'+':'')+s.formant.toFixed(1)} st · glisser le point, double-clic : zéro`;
}
function spectrumPath(d,a,arr,color,fill){const {g,w,h}=d;a.getFloatFrequencyData(arr);const sr=a.context.sampleRate,hz=sr/a.fftSize;g.beginPath();g.moveTo(0,h);for(let px=0;px<=w;px+=2*d.dpr){const f=20*1000**(px/w),v=arr[Math.min(arr.length-1,Math.round(f/hz))],y=h-(Math.max(-100,Math.min(0,v))+100)/100*h;g.lineTo(px,y);}g.lineTo(w,h);g.closePath();g.fillStyle=fill;g.fill();g.strokeStyle=color;g.stroke();}
// LOW: output spectrum with the Frequency split (drag it).
function drawSpectrum(e,s,d,{on}){
 const {g,w,h,accent,ink}=d;grid(d,10,5);if(e.taps){e.taps.spec??=new Float32Array(e.taps.outA.frequencyBinCount);spectrumPath(d,e.taps.outA,e.taps.spec,on?accent:ink,'#f0a06022');}
 const x=Math.log(s.frequency/20)/Math.log(1000)*w;g.strokeStyle=ink;g.setLineDash([5*d.dpr,4*d.dpr]);g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();g.setLineDash([]);
 for(let k=2;k<=5;k++){const hx=Math.log(s.frequency*k/20)/Math.log(1000)*w;g.fillStyle=accent;g.fillRect(hx-1,h*.15,2*d.dpr,h*.1);}
 text(d,Math.round(s.frequency)+' Hz',x+6*d.dpr,14*d.dpr);
 e.readout.textContent='Spectre de sortie · ligne : fréquence de coupure · marques : harmoniques 2 à 5 générées · glisser : Frequency';
}
// CLEAN: learnt noise floor vs signal per band, and the reduction applied.
function drawClean(e,s,d,{on}){
 const {g,w,h,accent,ink}=d;grid(d,10,5);const r=e.tele['forge-clean'];
 if(!r||performance.now()-r.at>1500){e.readout.textContent=on?'Apprentissage du bruit… joue la piste':'BYPASS';return;}
 const top=Math.max(...r.signal,...r.noise),y=v=>Math.max(0,Math.min(h,(top-v)/110*h)),bx=i=>i/(r.signal.length-1)*w;
 g.fillStyle='#ffffff20';g.beginPath();g.moveTo(0,h);r.signal.forEach((v,i)=>g.lineTo(bx(i),y(v)));g.lineTo(w,h);g.fill();
 g.strokeStyle=ink;g.setLineDash([4*d.dpr,3*d.dpr]);g.beginPath();r.noise.forEach((v,i)=>i?g.lineTo(bx(i),y(v)):g.moveTo(bx(i),y(v)));g.stroke();g.setLineDash([]);
 g.strokeStyle=accent;g.beginPath();r.gain.forEach((v,i)=>{const yy=Math.min(h,-v/30*h);i?g.lineTo(bx(i),yy):g.moveTo(bx(i),yy);});g.stroke();
 const avg=r.gain.reduce((a,b)=>a+b,0)/r.gain.length;e.readout.textContent=`pointillés : bruit appris · gris : signal · orange : réduction appliquée (moyenne ${avg.toFixed(1)} dB)`;
}
// Generic oscilloscope: input (grey) and output (accent), with in/out peaks.
function drawScope(e,s,d,{on,inPk,outPk}){
 const {g,w,h,accent,ink}=d;grid(d,8,4);if(!e.taps){e.readout.textContent=on?'Lance la lecture pour voir le signal':'BYPASS';return;}
 const draw=(a,color)=>{const b=e.taps.buf;a.getFloatTimeDomainData(b);let start=0;for(let i=1;i<b.length/2;i++)if(b[i-1]<0&&b[i]>=0){start=i;break;}g.strokeStyle=color;g.beginPath();for(let px=0;px<=w;px+=d.dpr){const v=b[start+Math.floor(px/w*(b.length/2))]||0,y=h/2-v*h*.45;px?g.lineTo(px,y):g.moveTo(px,y);}g.stroke();};
 draw(e.taps.inA,d.dim);draw(e.taps.outA,on?accent:ink);
 const gain=inPk>1e-5&&outPk>1e-5?dbOf(outPk)-dbOf(inPk):null;
 e.readout.textContent=`ENTRÉE ${inPk>1e-5?dbOf(inPk).toFixed(1):'—'} dB · SORTIE ${outPk>1e-5?dbOf(outPk).toFixed(1):'—'} dB${gain===null?'':` · ${gain>=0?'+':''}${gain.toFixed(1)} dB`} · gris : avant · couleur : après`;
}
