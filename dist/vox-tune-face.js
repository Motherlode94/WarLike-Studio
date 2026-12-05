import {SCALES} from './tune-dsp.js?v=0.14.0';
import {detectKey} from './key-detect.js';
export const VOX_TUNE_KEYS=Object.freeze(['Do','Do♯','Ré','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si']);
export const VOX_TUNE_SCALES=Object.freeze(['minor','major','chromatic']);
export const VOX_TUNE_RANGES=Object.freeze(['Large','Soprano','Alto / Ténor','Grave']);
// Every host parameter, by place in the window. The range inputs stay the single source of every value.
export const VOX_TUNE_BANKS=Object.freeze([['KEY / SCALE',['key','scale','range','reference','notes']],['CORRECTION',['speed','humanize','flex','amount','mix']]]);
export function allowedPitchClasses(key,scale){return (SCALES[VOX_TUNE_SCALES[Math.round(scale)]]||SCALES.minor).map(n=>((n+Math.round(key))%12+12)%12);}
// Edit Notes: 12-bit mask (bit 0 = Do). 0 means "the notes of the key and scale".
export const scaleMask=(key,scale)=>allowedPitchClasses(key,scale).reduce((m,n)=>m|1<<n,0);
export function enabledPitchClasses(s){const mask=Math.round(s?.notes||0);return mask?[...Array(12).keys()].filter(n=>mask&1<<n):allowedPitchClasses(s?.key??9,s?.scale??0);}
export function toggledMask(s,pitchClass){const mask=Math.round(s?.notes||0)||scaleMask(s?.key??9,s?.scale??0),next=mask^1<<pitchClass;return next||mask;}
export function pitchLabel(midi){if(!Number.isFinite(midi))return '—';const n=Math.round(midi);return VOX_TUNE_KEYS[(n%12+12)%12]+(Math.floor(n/12)-1);}
// AutoKey: pitch classes sung (weighted by time) → Krumhansl-Kessler key, as for clips (key-detect.js).
export const AUTOKEY_SECONDS=6;
// A key and its relative (La mineur / Do majeur) share their notes: a sung line settles it by its tonic,
// the note held the longest. The relative wins only when its tonic clearly outweighs.
export function autoKeyFromHistogram(histogram){const total=histogram.reduce((a,b)=>a+b,0);if(total<AUTOKEY_SECONDS)return null;const key=detectKey(histogram);if(!key)return null;
 const pick=histogram[key.relative.root]>histogram[key.root]*1.15?{root:key.relative.root,scale:key.relative.scale,name:key.relative.name}:key;
 return {key:pick.root,scale:pick.scale==='major'?1:0,name:pick.name};}
const active=new Map(),subscriptions=new WeakMap();
function detach(entry){
 if(!entry.node)return;const sub=subscriptions.get(entry.node);if(sub){sub.entries.delete(entry);if(!sub.entries.size){entry.node.port.removeEventListener('message',sub.listener);entry.node.port.postMessage({type:'vox-tune-monitor',enabled:false});subscriptions.delete(entry.node);}}
 entry.node=null;entry.report=null;entry.reportAt=0;
}
function attach(entry,node){
 let sub=subscriptions.get(node);if(!sub){sub={entries:new Set(),listener:null};sub.listener=e=>{if(e.data?.type==='vox-tune-telemetry')for(const item of sub.entries)receive(item,e.data);};subscriptions.set(node,sub);node.port.addEventListener('message',sub.listener);node.port.start();node.port.postMessage({type:'vox-tune-monitor',enabled:true});}
 sub.entries.add(entry);entry.node=node;
}
function receive(entry,report){
 const now=performance.now(),dt=entry.reportAt?Math.min(.25,(now-entry.reportAt)/1000):0;entry.report=report;entry.reportAt=now;
 const voiced=Number.isFinite(report.midi)&&report.frequency>0;
 entry.history.push({t:now,midi:voiced?report.midi:null,target:voiced?report.target:null,out:voiced?report.midi+report.cents/100:null});
 while(entry.history.length&&now-entry.history[0].t>4000)entry.history.shift();
 if(entry.listening&&voiced){entry.histogram[((Math.round(report.midi)%12)+12)%12]+=dt;}
}
const KEYS_LAYOUT=[0,1,2,3,4,5,6,7,8,9,10,11];
export function mountVoxTune(root,{state,getStage,checkpoint,master=false}){
 const params=root.querySelector(master?'.master-module-params':'.plugin-window-params');if(!params||root.querySelector('.vox-tune-hardware'))return;
 const nodes=[...params.querySelectorAll('.param')],keys=new Map(nodes.map(n=>{const i=n.querySelector('input');return [(i?.dataset.param||i?.dataset.masterParam||'').split('.').at(-1),n];}));
 if(VOX_TUNE_BANKS.flatMap(([,ks])=>ks).some(k=>!keys.has(k)))return;
 const face=document.createElement('section');face.className='vox-tune-hardware vox-tune-pro';face.setAttribute('aria-label','VOX TUNE');
 face.innerHTML=`<header class="vt-top">
  <div class="vt-brand"><strong>VOX TUNE</strong><small>WARLIKE · VOX LAB</small></div>
  <label class="vt-field"><span>Tessiture</span><select data-vt-range aria-label="Tessiture">${VOX_TUNE_RANGES.map((r,i)=>`<option value="${i}">${r}</option>`).join('')}</select></label>
  <div class="vt-field"><span>Tonalité &amp; gamme</span><div class="vt-pair"><select data-vt-key aria-label="Tonalité">${VOX_TUNE_KEYS.map((k,i)=>`<option value="${i}">${k}</option>`).join('')}</select><select data-vt-scale aria-label="Gamme"><option value="0">Mineure</option><option value="1">Majeure</option><option value="2">Chromatique</option></select></div></div>
  <div class="vt-field vt-ref" data-vt-slot="reference"><span>Diapason</span></div>
 </header>
 <div class="vt-body">
  <section class="vt-main">
   <div class="vt-row"><button type="button" class="vt-autokey" data-vt-autokey aria-pressed="false"><i></i>AutoKey · écouter</button><output class="vt-autokey-status" data-vt-autokey-status>Joue la voix pour trouver sa tonalité.</output></div>
   <canvas class="vt-graph" data-vt-graph width="640" height="96" aria-label="Hauteur chantée (trait clair) et corrigée (violet) sur 4 secondes"></canvas>
   <div class="vt-meter"><div class="vt-meter-head"><span>Écart à la note</span><output data-vt-dev>—</output></div><div class="vt-bar"><i data-vt-needle></i></div><div class="vt-ticks"><span>−100</span><span>−50</span><span>0</span><span>+50</span><span>+100</span></div></div>
   <div class="vox-tune-readouts"><div><span>CHANTÉ</span><output data-tune-detected>—</output><small data-tune-hz>— Hz</small></div><div><span>CIBLE</span><output data-tune-target>—</output><small data-tune-status>HORS SIGNAL</small></div><div><span>CORRECTION</span><output data-tune-cents>—</output><small>cents · avant mix</small></div></div>
   <div class="vt-notes"><div class="vt-notes-head"><span>Notes</span><output data-vt-notes-mode>Gamme</output><button type="button" data-vt-notes-reset>Revenir à la gamme</button></div><div class="vt-piano" data-vt-piano role="group" aria-label="Notes corrigées"></div></div>
  </section>
  <aside class="vt-side"><div class="vt-speed" data-vt-slot="speed"><h4>Retune Speed</h4></div><div class="vt-pair-knobs"><div data-vt-slot="humanize"></div><div data-vt-slot="flex"></div></div><div class="vt-pair-knobs"><div data-vt-slot="amount"></div><div data-vt-slot="mix"></div></div></aside>
 </div>
 <div class="vt-hidden-params" hidden></div>
 <footer>YIN · MONOPHONIQUE · LATENCE 40 ms · Humanize ralentit les notes tenues · Flex Tune laisse passer les écarts proches de la note</footer>`;
 function edit(key,value){const input=keys.get(key).querySelector('input');if(Number(input.value)===value)return;checkpoint?.();input.value=String(value);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}
 face.querySelector('[data-vt-range]').onchange=e=>edit('range',Number(e.target.value));
 face.querySelector('[data-vt-key]').onchange=e=>edit('key',Number(e.target.value));
 face.querySelector('[data-vt-scale]').onchange=e=>edit('scale',Number(e.target.value));
 face.querySelector('[data-vt-notes-reset]').onclick=()=>edit('notes',0);
 // Two octaves; a note toggles its pitch class in every octave (octave sync).
 const piano=face.querySelector('[data-vt-piano]');
 for(let octave=0;octave<2;octave++)for(const n of KEYS_LAYOUT){const b=document.createElement('button');b.type='button';b.dataset.vtNote=String(n);b.dataset.vtOctave=String(octave);b.className=[1,3,6,8,10].includes(n)?'black':'white';b.textContent=VOX_TUNE_KEYS[n]+(n===0?String(3+octave):'');b.setAttribute('aria-label',VOX_TUNE_KEYS[n]);b.onclick=()=>{const s=state();if(s)edit('notes',toggledMask(s,n));};piano.append(b);}
 const entry={state,getStage,node:null,report:null,reportAt:0,history:[],listening:false,histogram:new Array(12).fill(0)};
 face.querySelector('[data-vt-autokey]').onclick=()=>{entry.listening=!entry.listening;entry.histogram.fill(0);paint(face,entry);};
 entry.apply=found=>{edit('key',found.key);edit('scale',found.scale);};
 // The face lives inside the host parameter container, so every knob stays a descendant of it.
 params.prepend(face);
 for(const slot of face.querySelectorAll('[data-vt-slot]'))slot.append(keys.get(slot.dataset.vtSlot));
 face.querySelector('.vt-hidden-params').append(...['key','scale','range','notes'].map(k=>keys.get(k)));
 params.classList.add('vox-tune-controls');
 active.set(face,entry);paint(face,entry);
}
function drawGraph(canvas,history){
 const g=canvas.getContext('2d');if(!g)return;const w=canvas.width,h=canvas.height,now=performance.now();g.clearRect(0,0,w,h);
 const voiced=history.filter(p=>p.midi!==null);
 // Vertical scale: the notes of the last four seconds, at least six semitones, one line per semitone.
 let lo=Math.min(...voiced.map(p=>Math.min(p.midi,p.out,p.target))),hi=Math.max(...voiced.map(p=>Math.max(p.midi,p.out,p.target)));if(!voiced.length){lo=66;hi=72;}if(hi-lo<6){const mid=(hi+lo)/2;lo=mid-3;hi=mid+3;}lo=Math.floor(lo-.5);hi=Math.ceil(hi+.5);
 const y=m=>h-4-(m-lo)/(hi-lo)*(h-8),x=t=>w-(now-t)/4000*w;
 g.lineWidth=1;for(let n=lo;n<=hi;n++){g.strokeStyle=(n%12+12)%12===0?'rgba(200,180,240,.32)':'rgba(180,160,220,.12)';g.beginPath();g.moveTo(0,y(n));g.lineTo(w,y(n));g.stroke();}
 for(const [key,colour,width] of [['midi','rgba(240,235,250,.8)',1.5],['out','#b99cf0',2.5]]){g.strokeStyle=colour;g.lineWidth=width;g.beginPath();let pen=false;for(const p of history){if(p[key]===null){pen=false;continue;}const px=x(p.t),py=y(p[key]);if(pen)g.lineTo(px,py);else g.moveTo(px,py);pen=true;}g.stroke();}
}
function paint(face,e){
 const s=e.state();if(!s){detach(e);return;}const enabled=s.enabled!==false;
 const node=enabled&&face.getClientRects().length?e.getStage()?.pitch??null:null;
 if(node!==e.node){detach(e);if(node)attach(e,node);}
 const report=e.reportAt&&performance.now()-e.reportAt<500?e.report:null,voiced=report&&Number.isFinite(report.midi)&&report.frequency>0;
 face.querySelector('[data-tune-detected]').textContent=voiced?pitchLabel(report.midi):'—';
 face.querySelector('[data-tune-hz]').textContent=voiced?report.frequency.toFixed(1)+' Hz':'— Hz';
 face.querySelector('[data-tune-target]').textContent=voiced?pitchLabel(report.target):'—';
 face.querySelector('[data-tune-cents]').textContent=voiced?(report.cents>=0?'+':'')+report.cents.toFixed(1):'—';
 face.querySelector('[data-tune-status]').textContent=!enabled?'BYPASS':voiced?'VOISÉ':'HORS SIGNAL';
 const deviation=voiced&&Number.isFinite(report.deviation)?report.deviation:null;
 face.querySelector('[data-vt-dev]').textContent=deviation===null?'—':(deviation>=0?'+':'')+deviation.toFixed(0)+' cents';
 const needle=face.querySelector('[data-vt-needle]');needle.hidden=deviation===null;if(deviation!==null)needle.style.left=(50+Math.max(-100,Math.min(100,deviation))/2)+'%';
 const set=(selector,value)=>{const el=face.querySelector(selector);if(el&&document.activeElement!==el&&el.value!==String(value))el.value=String(value);};
 set('[data-vt-range]',Math.round(s.range??0));set('[data-vt-key]',Math.round(s.key??9));set('[data-vt-scale]',Math.round(s.scale??0));
 const enabledNotes=enabledPitchClasses(s),custom=Math.round(s.notes||0)!==0;face.querySelector('[data-vt-notes-mode]').textContent=custom?'Notes choisies':'Gamme';face.querySelector('[data-vt-notes-reset]').disabled=!custom;
 for(const b of face.querySelectorAll('[data-vt-note]')){const n=Number(b.dataset.vtNote);b.setAttribute('aria-pressed',String(enabledNotes.includes(n)));b.classList.toggle('tonic',n===Math.round(s.key??9));b.classList.toggle('target',!!voiced&&((Math.round(report.target)%12+12)%12)===n);}
 const auto=face.querySelector('[data-vt-autokey]'),status=face.querySelector('[data-vt-autokey-status]');auto.setAttribute('aria-pressed',String(e.listening));
 if(e.listening){const heard=e.histogram.reduce((a,b)=>a+b,0),found=autoKeyFromHistogram(e.histogram);if(found){e.listening=false;e.apply(found);status.textContent='Tonalité trouvée : '+found.name+'. Vérifie à l’oreille.';auto.setAttribute('aria-pressed','false');}else status.textContent='Écoute… '+heard.toFixed(1).replace('.',',')+' s de voix sur '+AUTOKEY_SECONDS+' s.';}
 drawGraph(face.querySelector('[data-vt-graph]'),e.history);
}
export function updateVoxTuneFaces(){for(const [face,e] of active){if(!face.isConnected){detach(e);active.delete(face);}else paint(face,e);}}
