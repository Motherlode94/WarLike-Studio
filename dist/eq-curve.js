import {noteIgnored} from './ignored-errors.js';
import {mountCircuitEqFace,updateCircuitEqFace,circuitProportionalQ} from './circuit-eq-face.js';
import {mountVectorEqFace} from './vector-eq-face.js';
import {circuitEqFilters} from './circuit-eq-model.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),ns='http://www.w3.org/2000/svg';
export function eqBands(id){if(id==='vectoreq')return Array.from({length:6},(_,i)=>({f:'f'+i,g:'g'+i,q:'q'+i,type:'peaking'}));if(id==='circuiteq')return ['low','body','presence','air'].map((g,i)=>({f:['lowFreq','bodyFreq','presenceFreq','airFreq'][i],g,type:i===0?'lowshelf':i===3?'highshelf':'peaking',proportional:true}));if(id==='prism')return ['low','mid','high'].map((g,i)=>({f:g+'Freq',g,q:i===1?'q':null,type:i===0?'lowshelf':i===2?'highshelf':'peaking'}));return null;}
let responseContext;
export function mountEqCurve({root,id,state,definition,checkpoint,change,master=false,getStage=null}){const bands=eqBands(id);if(!bands)return;responseContext??=new OfflineAudioContext(1,128,48000);const filters=(id==='circuiteq'?[...bands,{type:'peaking'},{type:'peaking'}]:bands).map(b=>{const f=responseContext.createBiquadFilter();f.type=b.type;return f;}),section=document.createElement('section');section.className='eq-curve-editor';section.innerHTML='<div><strong>ÉGALISATION · COURBE DIRECTE</strong><span>Glisse : Hz / dB · molette : Q · double-clic : réinitialiser</span></div><svg viewBox="0 0 640 220" preserveAspectRatio="none" tabindex="0" aria-label="Courbe EQ interactive"></svg><output></output>';const target=root.querySelector(master?'.master-module-params':'.plugin-window-params');target.before(section);const svg=section.querySelector('svg'),status=section.querySelector('output'),frequencies=Float32Array.from({length:240},(_,i)=>20*1000**(i/239)),magnitudes=new Float32Array(240),phases=new Float32Array(240);let selected=0,drag=null,circuitFace=null;
 const x=f=>Math.log(f/20)/Math.log(1000)*640,y=g=>110-g/24*100,element=(tag,attrs)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;};
 // Create persistent SVG elements once. Updating attributes cannot remove focus,
 // invalidate pointer targets or interrupt repeated arrow-key editing.
 for(const freq of [50,100,500,1000,5000,10000]){svg.append(element('path',{d:`M${x(freq)} 0V220`,class:'eq-grid'}));const label=element('text',{x:x(freq)+3,y:16});label.textContent=freq>=1000?freq/1000+'k':freq;svg.append(label);}
 for(const gain of [-18,-12,-6,0,6,12,18])svg.append(element('path',{d:`M0 ${y(gain)}H640`,class:gain===0?'eq-zero':'eq-grid'}));
 // Live spectrum behind the curve (as in modern parametric EQs): post-EQ output, read-only
 // tap ending in an AnalyserNode, drawn only while the panel is visible and audio flows.
 const spectrum=element('path',{class:'eq-spectrum'});svg.append(spectrum);
 if(getStage){let tap=null,stageRef=null,frame=0;const bins=new Float32Array(240);
  const attach=stage=>{detachTap();if(!stage?.output?.context)return;const an=stage.output.context.createAnalyser();an.fftSize=8192;an.smoothingTimeConstant=.78;an.minDecibels=-100;an.maxDecibels=0;stage.output.connect(an);tap={an,node:stage.output,data:new Float32Array(an.frequencyBinCount)};stageRef=stage;};
  function detachTap(){if(tap){try{tap.node.disconnect(tap.an);}catch(ignoredError){noteIgnored(ignoredError,'eq-curve · disconnect')}tap=null;}stageRef=null;}
  const draw=()=>{if(!svg.isConnected){detachTap();return;}frame=requestAnimationFrame(draw);
   if(!svg.getClientRects().length){if(tap)detachTap();spectrum.setAttribute('d','');return;}
   const stage=getStage();if(stage!==stageRef)attach(stage);if(!tap){spectrum.setAttribute('d','');return;}
   tap.an.getFloatFrequencyData(tap.data);const sr=tap.an.context.sampleRate,hz=sr/tap.an.fftSize;let loud=false;
   for(let i=0;i<240;i++){const lo=Math.max(1,Math.floor(frequencies[i]/1.0145/hz)),hi=Math.max(lo,Math.ceil(frequencies[i]*1.0145/hz));let m=-100;for(let k=lo;k<=hi&&k<tap.data.length;k++)m=Math.max(m,tap.data[k]);bins[i]=m;if(m>-90)loud=true;}
   if(!loud){spectrum.setAttribute('d','');return;}
   // Tilted +4.5 dB/oct around 1 kHz (pink-noise reference) so a balanced mix reads flat; −90…0 dB over the height.
   let d='M0 220';for(let i=0;i<240;i++){const tilt=4.5*Math.log2(frequencies[i]/1000),v=Math.max(-90,Math.min(0,bins[i]+tilt));d+=`L${x(frequencies[i]).toFixed(1)} ${(220-(v+90)/90*220).toFixed(1)}`;}spectrum.setAttribute('d',d+'L640 220Z');};
  frame=requestAnimationFrame(draw);
 }
 const response=element('polyline',{class:'eq-response'});svg.append(response);
 const points=bands.map((b,i)=>{const point=element('circle',{'data-eq-band':i,tabindex:0,role:'slider','aria-label':'Bande '+(i+1)+' fréquence et gain'});svg.append(point);return point;});
 function paint(){
  const total=new Float64Array(240);
  // CIRCUIT EQ: the very filters of the DSP, for the circuit chosen (circuit-eq-model.js).
  if(id==='circuiteq')circuitEqFilters(state,24000).forEach((d,i)=>{const f=filters[i];f.type=d.type;f.frequency.value=d.frequency;f.gain.value=d.gain;f.Q.value=d.Q;f.getFrequencyResponse(frequencies,magnitudes,phases);for(let j=0;j<240;j++)total[j]+=20*Math.log10(Math.max(1e-6,magnitudes[j]));});
  else bands.forEach((b,i)=>{const f=filters[i];f.frequency.value=state[b.f];f.gain.value=state[b.g];f.Q.value=b.proportional?circuitProportionalQ(state[b.g]):b.q?state[b.q]:.8;f.getFrequencyResponse(frequencies,magnitudes,phases);for(let j=0;j<240;j++)total[j]+=20*Math.log10(Math.max(1e-6,magnitudes[j]));});
  response.setAttribute('points',[...frequencies].map((f,i)=>`${x(f)},${clamp(y(total[i]),1,219)}`).join(' '));
  bands.forEach((b,i)=>{const point=points[i];point.setAttribute('cx',x(state[b.f]));point.setAttribute('cy',y(state[b.g]));point.setAttribute('r',i===selected?8:6);point.setAttribute('class',i===selected?'selected':'');point.setAttribute('aria-valuetext',Math.round(state[b.f])+' Hz, '+state[b.g].toFixed(1)+' dB');});
  if(circuitFace)updateCircuitEqFace(circuitFace,state);
  const b=bands[selected];status.textContent=`B${selected+1} · ${Math.round(state[b.f])} Hz · ${state[b.g].toFixed(2)} dB${b.q?' · Q '+state[b.q].toFixed(1):''}`;
 }
 function update(key,value){const c=definition.controls.find(c=>c.key===key);if(!c)return;state[key]=clamp(value,c.min,c.max);change(key,state[key]);}
 svg.onpointerdown=e=>{const point=e.target.closest('[data-eq-band]');if(e.button!==0||!point)return;selected=Number(point.dataset.eqBand);point.focus({preventScroll:true});checkpoint();drag={x:e.clientX,y:e.clientY,f:state[bands[selected].f],g:state[bands[selected].g]};svg.setPointerCapture(e.pointerId);paint();e.preventDefault();};svg.onpointermove=e=>{if(!drag)return;const b=bands[selected],r=svg.getBoundingClientRect();update(b.f,e.shiftKey?drag.f*1000**((e.clientX-drag.x)/r.width*.1):20*1000**clamp((e.clientX-r.left)/r.width,0,1));update(b.g,e.shiftKey?drag.g-(e.clientY-drag.y)/r.height*48*.1:(.5-(e.clientY-r.top)/r.height)*48);paint();};svg.onpointerup=()=>drag=null;svg.onpointercancel=()=>drag=null;
 svg.onwheel=e=>{const point=e.target.closest('[data-eq-band]');if(!point)return;selected=Number(point.dataset.eqBand);const b=bands[selected];if(!b.q)return;e.preventDefault();checkpoint();update(b.q,state[b.q]+(e.deltaY<0?.1:-.1));paint();};svg.ondblclick=e=>{const point=e.target.closest('[data-eq-band]');if(!point)return;selected=Number(point.dataset.eqBand);checkpoint();for(const key of [bands[selected].f,bands[selected].g,bands[selected].q].filter(Boolean))update(key,definition.controls.find(c=>c.key===key).default);paint();};svg.onkeydown=e=>{const point=e.target.closest('[data-eq-band]');if(point)selected=Number(point.dataset.eqBand);if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();checkpoint();const b=bands[selected];if(e.key==='ArrowLeft'||e.key==='ArrowRight')update(b.f,state[b.f]*2**((e.key==='ArrowRight'?1:-1)/12));else update(b.g,state[b.g]+(e.key==='ArrowUp'?1:-1)*(e.shiftKey?.1:.5));paint();};paint();
 if(id==='vectoreq'||id==='circuiteq'){
  const face=id==='vectoreq'?mountVectorEqFace(root,section,target,state):mountCircuitEqFace(section,target);
  if(face){
   // Observe real state, including precise text entry and host-driven updates.
   // Redraw only on change and stop when the host removes this face.
   const signature=()=>bands.map(b=>[state[b.f],state[b.g],state[b.q]].join(':')).join('|');
   let previous=signature();
   if(id==='circuiteq'){circuitFace=face;section.querySelector('div span').textContent='Glisse : Hz / dB · double-clic : réinitialiser';updateCircuitEqFace(face,state);}
   const watch=()=>{if(!face.isConnected)return;const next=signature();if(next!==previous){previous=next;paint();}requestAnimationFrame(watch);};
   requestAnimationFrame(watch);
  }
 }
 return {redraw:paint};
}
