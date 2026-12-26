// VOX MIX face: the presets of the channel, the reduction of its two compressors, then the controls by stage.
import {VOX_MIX_BANKS} from './vox-mix-model.js';
const entries=new WeakMap();
export function mountVoxMix(root,{state,getStage,presets=[],current=-1,choose,esc=String}){
 const params=root.querySelector('.plugin-window-params');if(!params||root.querySelector('.vox-mix-hardware'))return;
 const keys=new Map([...params.querySelectorAll('.param')].map(n=>[(n.querySelector('input,select')?.dataset.param||'').split('.').at(-1),n]));
 if(VOX_MIX_BANKS.flatMap(([,k])=>k).some(k=>!keys.has(k)))return;
 const face=document.createElement('section');face.className='vox-mix-hardware';face.setAttribute('aria-label','VOX MIX tranche vocale complète');
 face.innerHTML='<header class="vox-mix-brand"><small>WARLIKE / VOIX</small><strong>VOX MIX</strong><small>TRANCHE VOCALE COMPLÈTE</small></header>'+
  '<div class="vox-mix-presets" role="group" aria-label="Presets de mix voix">'+presets.map((name,i)=>'<button type="button" data-vox-mix-preset="'+i+'" aria-pressed="'+(i===current)+'">'+esc(name)+'</button>').join('')+'</div>'+
  '<div class="vox-mix-meter"><span>RÉDUCTION</span><div role="img" aria-label="Réduction de gain des compresseurs"><i></i></div><output>0,0 dB</output></div>';
 params.before(face);face.append(params);params.classList.add('vox-mix-controls');
 params.replaceChildren(...VOX_MIX_BANKS.map(([label,list])=>{const bank=document.createElement('section');bank.className='vox-mix-bank';const h=document.createElement('h4');h.textContent=label;bank.append(h,...list.map(k=>keys.get(k)));return bank;}));
 face.querySelectorAll('[data-vox-mix-preset]').forEach(b=>b.onclick=()=>choose?.(Number(b.dataset.voxMixPreset)));
 entries.set(face,{state,getStage});paint(face);
}
function paint(face){
 const e=entries.get(face),s=e?.state();if(!s)return;
 const level=s.enabled===false?null:e.getStage?.()?.parts?.voxlevel,read=node=>Math.min(0,Number.isFinite(node?.reduction)?node.reduction:0),total=read(level?.comp)+read(level?.second);
 face.querySelector('.vox-mix-meter i').style.width=Math.min(100,-total/18*100)+'%';
 face.querySelector('.vox-mix-meter output').textContent=(total<-.05?'−':'')+Math.abs(total).toFixed(1).replace('.',',')+' dB';
}
export function updateVoxMixFaces(root=document){root.querySelectorAll('.vox-mix-hardware').forEach(paint);}
