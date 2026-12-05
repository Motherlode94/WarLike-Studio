// Preserve original native EQ controls, host automation, and presets.
export const CIRCUIT_EQ_BANDS=Object.freeze([
 {label:'LF',type:'LOW SHELF',frequency:'lowFreq',gain:'low',color:'#cc755f'},
 {label:'LMF',type:'BELL',frequency:'bodyFreq',gain:'body',color:'#d9ab5d'},
 {label:'HMF',type:'BELL',frequency:'presenceFreq',gain:'presence',color:'#72b6ad'},
 {label:'HF',type:'HIGH SHELF',frequency:'airFreq',gain:'air',color:'#87a6d1'}
].map(Object.freeze));
import {circuitEqFilters,CIRCUIT_EQ_CIRCUITS,proportionalQ} from './circuit-eq-model.js';
export const circuitProportionalQ=proportionalQ;
export function mountCircuitEqFace(section,params){
 const controls=[...params.querySelectorAll('.param')],keys=new Map(controls.map(node=>{const input=node.querySelector('input');return [(input?.dataset.param||input?.dataset.masterParam||'').split('.').at(-1),node];}));
 // 10 controls since AE.09 (Circuit); 9 for hosts and layouts from before it.
 if(![9,10].includes(controls.length)||![...CIRCUIT_EQ_BANDS.flatMap(b=>[b.frequency,b.gain]),'output'].every(k=>keys.has(k)))return;
 const face=document.createElement('section');face.className='circuit-eq-hardware';face.setAttribute('aria-label','CIRCUIT EQ Console Hardware');
 face.innerHTML='<header class="circuit-eq-brand"><small>WARLIKE / CIRCUIT CONSOLE</small><strong>EQ <span>04</span></strong><small data-circuit-name>PROPORTIONAL-Q · FOUR BAND</small></header><div class="circuit-eq-display"></div><footer>LF / HF SHELF · LMF / HMF BELL · NATIVE STEREO DSP</footer>';
 section.before(face);face.querySelector('.circuit-eq-display').append(section);face.querySelector('footer').before(params);params.classList.add('circuit-eq-controls');
 const banks=CIRCUIT_EQ_BANDS.map((b,i)=>{const bank=document.createElement('section');bank.className='circuit-eq-bank';bank.dataset.circuitBand=String(i);bank.style.setProperty('--circuit-band',b.color);const title=document.createElement('h4');title.textContent=b.label+' / '+b.type;bank.append(title,keys.get(b.frequency),keys.get(b.gain));if(b.type==='BELL'){const out=document.createElement('output');out.dataset.circuitQ=String(i);bank.append(out);}return bank;});
 const output=document.createElement('section');output.className='circuit-eq-bank circuit-eq-output';const title=document.createElement('h4');title.textContent=keys.has('circuit')?'CIRCUIT / OUTPUT':'OUTPUT';output.append(title,...(keys.has('circuit')?[keys.get('circuit')]:[]),keys.get('output'));params.replaceChildren(...banks,output);
 const note=document.createElement('small');note.textContent='Réponse calculée des filtres du circuit choisi, avant gain de sortie. Q fixé par le circuit sur les médiums ; pas de réglage Q indépendant.';face.querySelector('.circuit-eq-display').append(note);
 return face;
}
export function updateCircuitEqFace(face,state){
 const filters=circuitEqFilters(state),circuit=Math.round(state.circuit??0);
 for(const output of face.querySelectorAll('[data-circuit-q]'))output.textContent=(circuit===0?'AUTO Q ':'Q ')+filters[Number(output.dataset.circuitQ)].Q.toFixed(2);
 const name=face.querySelector('[data-circuit-name]');if(name)name.textContent=['PROPORTIONAL-Q','CONSOLE · CONSTANT Q','INDUCTOR','PASSIVE PROGRAM'][circuit]+' · FOUR BAND';
}
