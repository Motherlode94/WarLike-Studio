// Groups UI: Group ID indicator on each mixer strip (above the pan, like Pro Tools)
// and a Groups window (list with active switches, create / modify / delete).
import {GROUP_ATTRS,projectGroups,groupsOf,createGroup,removeGroup} from './mix-groups.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function decorateGroups(root,project){
  for(const strip of root.querySelectorAll('.mixer-channel[data-mixer-track]')){
    strip.querySelector('.group-id')?.remove();
    const gs=groupsOf(project,strip.dataset.mixerTrack);
    const html=`<button type="button" class="group-id ${gs.length?'has':''}" data-group-open="${esc(strip.dataset.mixerTrack)}" title="${gs.length?esc(gs.map(g=>g.letter+' · '+g.name+(g.active?'':' (suspendu)')).join(', ')):'Aucun groupe · clic pour gérer les groupes'}">${gs.length?gs.map(g=>`<b class="${g.active?'':'off'}">${g.letter}</b>`).join(''):'<span>GRP —</span>'}</button>`;
    // Inside an existing strip section, so the console grid (and fader height) is unchanged.
    const host=strip.querySelector('.mixer-buttons')||strip.querySelector('.pan-control');if(host)host.insertAdjacentHTML('beforeend',html);
  }
}

export function installGroups(d){
  const p=()=>d.project();
  function open(preselect=[]){
    const project=p(),groups=projectGroups(project);
    const list=groups.map(g=>`<tr><td><button type="button" class="grp-active ${g.active?'on':''}" data-grp-toggle="${esc(g.id)}" aria-pressed="${g.active}" title="${g.active?'Actif · clic pour suspendre':'Suspendu · clic pour activer'}">${g.letter}</button></td><td><input data-grp-name="${esc(g.id)}" value="${esc(g.name)}" maxlength="40" aria-label="Nom du groupe"></td><td>${g.members.map(id=>{const t=project.tracks.find(x=>x.id===id);return t?`<span class="io-chip" style="--chip:${esc(t.color)}">${esc(t.name)}</span>`:'';}).join('')}</td><td class="grp-attrs">${GROUP_ATTRS.map(([k,l])=>`<label><input type="checkbox" data-grp-attr="${esc(g.id)}:${k}" ${g.attrs[k]?'checked':''}> ${l}</label>`).join('')}</td><td><button type="button" class="outline-btn" data-grp-edit="${esc(g.id)}">Pistes…</button> <button type="button" class="danger-btn" data-grp-delete="${esc(g.id)}">Supprimer</button></td></tr>`).join('');
    d.modal('Groupes de mixage',`<div class="io-setup"><p class="io-note">Comme les Mix Groups de Pro Tools : bouger le fader, Mute ou Solo d’une piste agit sur tout le groupe (les volumes gardent leurs écarts). <b>Alt</b> pendant le geste agit sur la piste seule. Clic sur la lettre : activer / suspendre le groupe.</p><table class="io-table"><thead><tr><th>ID</th><th>Nom</th><th>Pistes</th><th>Attributs</th><th></th></tr></thead><tbody>${list||'<tr><td colspan="5"><small>Aucun groupe.</small></td></tr>'}</tbody></table>
    <form class="grp-new" data-grp-form><h3>Nouveau groupe</h3><label>Nom<input name="name" maxlength="40" placeholder="Batterie, Chœurs…"></label><div class="grp-pick">${project.tracks.map(t=>`<label><input type="checkbox" name="m" value="${esc(t.id)}" ${preselect.includes(t.id)?'checked':''}> <span class="io-chip" style="--chip:${esc(t.color)}">${esc(t.name)}</span></label>`).join('')}</div><div class="grp-attrs">${GROUP_ATTRS.map(([k,l])=>`<label><input type="checkbox" name="a" value="${k}" checked> ${l}</label>`).join('')}</div><div class="io-actions"><button type="submit" class="primary-btn">Créer le groupe</button></div></form></div>`,'WARLIKE / MIX');
    const root=document.querySelector('.io-setup');
    root.querySelectorAll('[data-grp-toggle]').forEach(b=>b.onclick=()=>{const g=projectGroups(p()).find(x=>x.id===b.dataset.grpToggle);if(!g)return;d.checkpoint();g.active=!g.active;d.changed(true);open();});
    root.querySelectorAll('[data-grp-name]').forEach(i=>i.onchange=()=>{const g=projectGroups(p()).find(x=>x.id===i.dataset.grpName);if(!g)return;d.checkpoint();g.name=i.value.trim().slice(0,40)||g.name;d.changed(true);setTimeout(open,0);});
    root.querySelectorAll('[data-grp-attr]').forEach(i=>i.onchange=()=>{const [id,k]=i.dataset.grpAttr.split(':'),g=projectGroups(p()).find(x=>x.id===id);if(!g)return;d.checkpoint();g.attrs[k]=i.checked;d.changed(true);});
    root.querySelectorAll('[data-grp-delete]').forEach(b=>b.onclick=()=>{d.checkpoint();removeGroup(p(),b.dataset.grpDelete);d.changed(true);open();});
    root.querySelectorAll('[data-grp-edit]').forEach(b=>b.onclick=()=>{const g=projectGroups(p()).find(x=>x.id===b.dataset.grpEdit);if(!g)return;const form=root.querySelector('[data-grp-form]');form.querySelector('h3').textContent='Modifier le groupe '+g.letter;form.name.value=g.name;form.querySelectorAll('[name=m]').forEach(c=>c.checked=g.members.includes(c.value));form.querySelectorAll('[name=a]').forEach(c=>c.checked=g.attrs[c.value]);form.dataset.edit=g.id;form.querySelector('[type=submit]').textContent='Enregistrer';form.scrollIntoView({block:'nearest'});});
    root.querySelector('[data-grp-form]').onsubmit=e=>{e.preventDefault();const f=e.target,members=[...f.querySelectorAll('[name=m]:checked')].map(c=>c.value),attrs=Object.fromEntries(GROUP_ATTRS.map(([k])=>[k,!!f.querySelector(`[name=a][value="${k}"]:checked`)]));
      try{d.checkpoint();if(f.dataset.edit){const g=projectGroups(p()).find(x=>x.id===f.dataset.edit);if(members.length<2)throw Error('Choisis au moins deux pistes.');g.name=f.name.value.trim().slice(0,40)||g.name;g.members=members;g.attrs=attrs;}else{const g=createGroup(p(),{id:d.uid(),name:f.name.value.trim(),members,attrs});d.toast('Groupe '+g.letter+' créé · '+g.members.length+' pistes.');}d.changed(true);open();}catch(error){d.toast(error.message);}};
  }
  document.addEventListener('click',e=>{const b=e.target.closest?.('[data-group-open],[data-groups-open]');if(!b)return;open(b.dataset.groupOpen?[b.dataset.groupOpen]:[]);});
  return {open};
}
