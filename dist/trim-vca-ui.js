// Mixer UI for Trim mode and VCA Masters (Pro Tools reference):
// - TRIM toggle next to the automation mode: the fader cap turns gold, jumps to the
//   trim value (0 dB = null) and moves the trim offset, not the volume automation.
//   COALESCE folds the trim into the volume curve / fader.
// - VCA Master strips: name, no I/O, no inserts, no sends — only mute, fader and the
//   member count. Each track chooses its VCA under its output.
import {TRIM_MIN,TRIM_MAX,VCA_MIN,VCA_MAX,trimDb,trimMode,projectVcas,vcaMembers,createVca,removeVca,assignVca,coalesceTrim,coalesceVca,setTrim} from './trim-vca.js';

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const signed=v=>(v>0?'+':'')+v.toFixed(1)+' dB';

export function decorateTrimVca(root,{project}){
  const p=project();if(!root)return;
  const vcas=projectVcas(p);
  for(const t of p.tracks){
    const strip=root.querySelector(`.mixer-channel[data-mixer-track="${CSS.escape(t.id)}"]`);if(!strip)continue;
    const routing=strip.querySelector('.channel-routing');
    if(routing&&!routing.querySelector('[data-trim-toggle]')){
      const auto=routing.querySelector('[data-automation-track]');
      const html=`<button type="button" class="channel-auto trim-toggle ${trimMode(t)?'on':''}" data-trim-toggle="${esc(t.id)}" aria-pressed="${trimMode(t)}" title="Mode Trim : le fader doré décale le niveau sans réécrire l’automation de volume">TRIM</button>`;
      if(auto)auto.insertAdjacentHTML('afterend',html);else routing.insertAdjacentHTML('beforeend',html);
      if(vcas.length)routing.insertAdjacentHTML('afterend',`<select class="vca-assign" data-track-vca="${esc(t.id)}" aria-label="VCA de ${esc(t.name)}" title="VCA Master"><option value="">VCA · aucun</option>${vcas.map(v=>`<option value="${esc(v.id)}" ${t.vca===v.id?'selected':''}>VCA · ${esc(v.name)}</option>`).join('')}</select>`);
    }
    const buttons=strip.querySelector('.mixer-buttons');
    if(buttons&&!buttons.querySelector('[data-polarity]'))buttons.insertAdjacentHTML('afterbegin',`<button type="button" class="polarity ${t.polarity?'on':''}" data-polarity="${esc(t.id)}" aria-pressed="${t.polarity===true}" aria-label="Inverser la polarité de ${esc(t.name)}" title="Ø · inverser la polarité (phase) de la piste">Ø</button>`);
    const fader=strip.querySelector('.mixer-fader input[data-volume]');
    const label=strip.querySelector('[data-db]');
    strip.classList.toggle('trim-mode',trimMode(t));
    if(trimMode(t)&&fader){
      // Pro Tools: the fader becomes the trim fader (gold cap) and reads the trim value.
      fader.removeAttribute('data-volume');fader.dataset.trim=t.id;fader.min=TRIM_MIN;fader.max=TRIM_MAX;fader.step=.5;fader.value=trimDb(t);fader.setAttribute('aria-label','Trim '+t.name);
      const scale=strip.querySelector('.mixer-fader .fader-scale');
      if(scale)scale.innerHTML=[12,0,-6,-12,-18,-24].map(v=>`<span style="--pt-tick:${(TRIM_MAX-v)/(TRIM_MAX-TRIM_MIN)*100}%">${v>0?'+'+v:v}</span>`).join('');
      if(label)label.innerHTML=`<span class="trim-readout" data-trim-db="${esc(t.id)}">TRIM ${signed(trimDb(t))}</span>`;
    }else if(label&&trimDb(t))label.insertAdjacentHTML('afterend',`<small class="trim-badge" data-trim-db="${esc(t.id)}" title="Décalage Trim en attente de fusion">TRIM ${signed(trimDb(t))}</small>`);
    if(trimDb(t)&&!strip.querySelector('[data-trim-coalesce]'))(strip.querySelector('.fader-db')||strip).insertAdjacentHTML('afterend',`<button type="button" class="channel-auto trim-coalesce" data-trim-coalesce="${esc(t.id)}" title="Coalesce : fusionner le Trim dans l’automation de volume">COALESCE TRIM</button>`);
    if(t.vca){const v=vcas.find(x=>x.id===t.vca);if(v&&!strip.querySelector('.vca-member-tag'))strip.querySelector('.channel-name')?.insertAdjacentHTML('afterend',`<small class="vca-member-tag">VCA ${esc(v.name)}${v.volume?' · '+signed(v.volume):''}${v.mute?' · M':''}</small>`);}
  }
  root.querySelectorAll('.mixer-vca').forEach(n=>n.remove());
  const master=root.querySelector('.mixer-master');
  const html=vcas.map(v=>{const n=vcaMembers(p,v.id).length;return `<div class="mixer-channel mixer-vca" data-vca="${esc(v.id)}" style="--track-color:${esc(v.color)}"><div class="channel-top"><button type="button" data-vca-delete="${esc(v.id)}" title="Supprimer ${esc(v.name)}" aria-label="Supprimer le VCA ${esc(v.name)}">×</button><span>VCA</span><span>MASTER</span></div><input class="channel-name vca-name" data-vca-name="${esc(v.id)}" value="${esc(v.name)}" maxlength="40" aria-label="Nom du VCA"><div class="vca-panel" title="Pas d’entrée, de sortie, d’insert ni d’envoi : le VCA décale le niveau des pistes membres."><span>AUCUN SIGNAL</span><strong>${n} piste${n>1?'s':''} membre${n>1?'s':''}</strong><small>${esc(vcaMembers(p,v.id).map(t=>t.name).join(' · ')||'Choisis ce VCA sous la sortie d’une piste.')}</small></div><div class="mixer-buttons"><button class="${v.mute?'on':''}" data-vca-mute="${esc(v.id)}" aria-pressed="${v.mute}" aria-label="Mute VCA ${esc(v.name)}">M</button></div><div class="mixer-fader"><div class="fader-scale"><span style="--pt-tick:0%">+12</span><span style="--pt-tick:20%">0</span><span style="--pt-tick:40%">-12</span><span style="--pt-tick:60%">-24</span><span style="--pt-tick:80%">-36</span><span style="--pt-tick:100%">-48</span></div><input type="range" min="${VCA_MIN}" max="${VCA_MAX}" step=".5" value="${v.volume}" data-vca-volume="${esc(v.id)}" aria-label="Niveau VCA ${esc(v.name)}"></div><div class="fader-db"><span data-vca-db="${esc(v.id)}">${signed(v.volume)}</span></div><button type="button" class="channel-auto" data-vca-coalesce="${esc(v.id)}" ${v.volume||v.mute?'':'disabled'} title="Coalesce : transférer le niveau du VCA dans les pistes membres">COALESCE VCA</button><div class="channel-footer">${esc(v.name)}</div></div>`;}).join('');
  if(master){master.insertAdjacentHTML('beforebegin',html);const cap=master.querySelector('.master-strip-caption');if(cap&&!cap.querySelector('[data-vca-new]'))cap.insertAdjacentHTML('beforeend',' <button class="vox-rack-mini" type="button" data-vca-new title="Nouveau VCA Master">+ VCA</button>');}
  else root.insertAdjacentHTML('beforeend',html);
}

export function installTrimVca({project,checkpoint,changed,render,toast,uid}){
  const track=id=>project().tracks.find(t=>t.id===id),vca=id=>projectVcas(project()).find(v=>v.id===id);
  const readout=t=>document.querySelectorAll(`[data-trim-db="${CSS.escape(t.id)}"]`).forEach(n=>n.textContent='TRIM '+signed(trimDb(t)));
  document.addEventListener('pointerdown',e=>{if(e.target.matches?.('[data-trim],[data-vca-volume]'))checkpoint();},true);
  document.addEventListener('input',e=>{
    const el=e.target;
    if(el.dataset?.trim){const t=track(el.dataset.trim);if(!t)return;setTrim(t,el.value);readout(t);changed();}
    else if(el.dataset?.vcaVolume){const v=vca(el.dataset.vcaVolume);if(!v)return;v.volume=Math.max(VCA_MIN,Math.min(VCA_MAX,Number(el.value)||0));document.querySelectorAll(`[data-vca-db="${CSS.escape(v.id)}"]`).forEach(n=>n.textContent=signed(v.volume));changed();}
  });
  document.addEventListener('change',e=>{
    const el=e.target;
    if(el.dataset?.trim||el.dataset?.vcaVolume){render();return;}
    if(el.dataset?.trackVca!==undefined){const t=track(el.dataset.trackVca);if(!t)return;checkpoint();assignVca(project(),t,el.value);changed(true);render();}
    else if(el.dataset?.vcaName){const v=vca(el.dataset.vcaName);if(!v)return;checkpoint();v.name=el.value.trim().slice(0,40)||v.name;changed(true);render();}
  });
  document.addEventListener('dblclick',e=>{const el=e.target.closest?.('input[data-trim],input[data-vca-volume]');if(!el)return;e.preventDefault();checkpoint();el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));},true);
  document.addEventListener('click',e=>{
    const b=e.target.closest?.('[data-polarity],[data-trim-toggle],[data-trim-coalesce],[data-vca-new],[data-vca-mute],[data-vca-coalesce],[data-vca-delete]');if(!b)return;
    const p=project();
    if(b.dataset.polarity){const t=track(b.dataset.polarity);if(!t)return;checkpoint();if(t.polarity)delete t.polarity;else t.polarity=true;changed(true);render();}
    else if(b.dataset.trimToggle){const t=track(b.dataset.trimToggle);if(!t)return;checkpoint();t.automation??={mode:'off',curves:{}};if(t.automation.trim)delete t.automation.trim;else t.automation.trim=true;changed(true);render();toast(t.automation.trim?'Trim · fader doré : décale le niveau de '+t.name+' sans toucher à son automation.':'Trim désactivé · le décalage reste appliqué jusqu’au Coalesce.');}
    else if(b.dataset.trimCoalesce){const t=track(b.dataset.trimCoalesce);if(!t)return;checkpoint();const db=coalesceTrim(t);changed(true);render();toast('Trim '+signed(db)+' fusionné dans le volume de '+t.name+'.');}
    else if(b.hasAttribute('data-vca-new')){try{checkpoint();const v=createVca(p,uid());changed(true);render();toast(v.name+' créé · choisis-le sous la sortie des pistes à piloter.');}catch(error){toast(error.message);}}
    else if(b.dataset.vcaMute){const v=vca(b.dataset.vcaMute);if(!v)return;checkpoint();v.mute=!v.mute;changed(true);render();}
    else if(b.dataset.vcaCoalesce){const v=vca(b.dataset.vcaCoalesce);if(!v)return;checkpoint();const n=vcaMembers(p,v.id).length,db=coalesceVca(p,v.id);changed(true);render();toast('VCA '+v.name+' '+signed(db)+' transféré dans '+n+' piste(s).');}
    else if(b.dataset.vcaDelete){const v=vca(b.dataset.vcaDelete);if(!v)return;if(v.volume&&!confirm('Le VCA '+v.name+' décale encore ses pistes de '+signed(v.volume)+'. Supprimer sans fusionner ?'))return;checkpoint();removeVca(p,v.id);changed(true);render();}
  });
}
