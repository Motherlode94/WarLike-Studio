// Markers / Memory Locations, after Pro Tools:
// - numeric keypad Enter (or M) adds a numbered
//   marker at the playhead, during playback or stopped;
// - ". number ." on the keyboard recalls marker <number> (Pro Tools numeric-keypad
//   recall); clicking a flag on the timeline jumps to it;
// - Memory Locations window: number, name, position (bar | beat), comment; go to,
//   rename, comment, delete.
// Projects without `markers` are unchanged.
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const MAX_MARKERS=999;
export const projectMarkers=p=>Array.isArray(p?.markers)?p.markers:[];
export function normaliseMarkers(project){
  if(project.markers===undefined)return project;
  if(!Array.isArray(project.markers)){delete project.markers;return project;}
  const used=new Set();
  project.markers=project.markers.filter(m=>m&&typeof m.id==='string'&&Number.isFinite(m.bar)).slice(0,MAX_MARKERS).map(m=>{let n=Number.isInteger(m.number)&&m.number>0&&!used.has(m.number)?m.number:nextNumber([...used]);used.add(n);return {id:m.id,number:n,name:String(m.name||'Marqueur '+n).slice(0,40),bar:Math.max(0,Math.min(project.bars,m.bar)),...(m.comment?{comment:String(m.comment).slice(0,200)}:{})};}).sort((a,b)=>a.bar-b.bar);
  if(!project.markers.length)delete project.markers;return project;
}
export function nextNumber(used){let n=1;while(used.includes(n))n++;return n;}
export function addMarker(project,id,bar,name){
  project.markers??=[];if(project.markers.length>=MAX_MARKERS)throw Error('999 marqueurs maximum.');
  const at=Math.round(Math.max(0,Math.min(project.bars,bar))*960)/960;
  if(project.markers.some(m=>Math.abs(m.bar-at)<1/960))throw Error('Un marqueur existe déjà à cette position.');
  const number=nextNumber(project.markers.map(m=>m.number)),m={id,number,name:String(name||'Marqueur '+number).slice(0,40),bar:at};
  project.markers.push(m);project.markers.sort((a,b)=>a.bar-b.bar);return m;
}
export function removeMarker(project,id){project.markers=projectMarkers(project).filter(m=>m.id!==id);if(!project.markers.length)delete project.markers;}
export const markerByNumber=(project,n)=>projectMarkers(project).find(m=>m.number===n)||null;
export const barBeat=bar=>{const whole=Math.floor(bar+1e-9),beat=Math.floor((bar-whole)*4+1e-9);return (whole+1)+' | '+(beat+1);};

export function renderMarkerFlags(container,project){
  container.querySelectorAll('.marker-flag').forEach(n=>n.remove());
  for(const m of projectMarkers(project))container.insertAdjacentHTML('beforeend',`<button type="button" class="marker-flag" data-marker-go="${esc(m.id)}" style="left:${m.bar/project.bars*100}%" title="${esc(m.number+' · '+m.name+' · mesure '+barBeat(m.bar)+(m.comment?' — '+m.comment:''))}"><b>${m.number}</b>${esc(m.name)}</button>`);
}

export function installMarkers(d){
  const p=()=>d.project();
  const go=m=>{if(!m)return d.toast('Marqueur introuvable.');d.seek(m.bar*16);d.toast('◆ '+m.number+' · '+m.name);};
  const typing=t=>t?.closest?.('input,textarea,select,[contenteditable=true],dialog[open]');
  function add(){try{d.checkpoint();const m=addMarker(p(),d.uid(),d.position()/16);d.changed(true);d.toast('Marqueur '+m.number+' ajouté · mesure '+barBeat(m.bar)+'. Fenêtre Marqueurs pour le renommer.');}catch(error){d.toast(error.message);}}
  let recall=null;
  document.addEventListener('keydown',e=>{
    if(typing(e.target)||e.ctrlKey||e.metaKey||e.altKey)return;
    if(recall!==null){if(/^\d$/.test(e.key)){recall+=e.key;e.preventDefault();return;}if(e.key==='.'||e.code==='NumpadDecimal'){e.preventDefault();const n=Number(recall);recall=null;if(n)go(markerByNumber(p(),n));return;}recall=null;}
    if(e.key==='.'||e.code==='NumpadDecimal'){recall='';e.preventDefault();return;}
    // Numeric-keypad Enter adds a marker (main Enter stays Stop); M does the same on laptops.
    if(e.code==='NumpadEnter'||(e.key==='m'||e.key==='M')&&!e.shiftKey&&!e.repeat){e.preventDefault();add();}
  });
  document.addEventListener('click',e=>{const f=e.target.closest?.('[data-marker-go]');if(!f)return;e.stopPropagation();go(projectMarkers(p()).find(m=>m.id===f.dataset.markerGo));},true);
  document.addEventListener('dblclick',e=>{if(e.target.closest?.('[data-marker-go]')){e.preventDefault();e.stopPropagation();open();}},true);
  function open(){
    const list=projectMarkers(p());
    d.modal('Marqueurs',`<div class="io-setup"><p class="io-note">Comme les Memory Locations de Pro Tools : <b>Entrée du pavé numérique</b> (ou <b>M</b>) ajoute un marqueur à la tête de lecture, <b>. numéro .</b> (point, chiffres, point) y retourne, clic sur un drapeau de la timeline pour s’y rendre.</p><table class="io-table"><thead><tr><th>N°</th><th>Nom</th><th>Position</th><th>Commentaire</th><th></th></tr></thead><tbody>${list.map(m=>`<tr><td class="io-path">${m.number}</td><td><input data-mk-name="${esc(m.id)}" value="${esc(m.name)}" maxlength="40" aria-label="Nom du marqueur ${m.number}"></td><td class="io-path">${barBeat(m.bar)}</td><td><input data-mk-comment="${esc(m.id)}" value="${esc(m.comment||'')}" maxlength="200" placeholder="—" aria-label="Commentaire"></td><td><button type="button" class="outline-btn" data-mk-go="${esc(m.id)}">Aller</button> <button type="button" class="danger-btn" data-mk-del="${esc(m.id)}">Supprimer</button></td></tr>`).join('')||'<tr><td colspan="5"><small>Aucun marqueur. Appuie sur M (ou Entrée du pavé numérique) pendant la lecture pour en poser.</small></td></tr>'}</tbody></table><div class="io-actions"><button type="button" class="primary-btn" data-mk-add>+ Marqueur à la tête de lecture</button></div></div>`,'WARLIKE / SESSION');
    const root=document.querySelector('.io-setup'),find=id=>projectMarkers(p()).find(m=>m.id===id);
    root.querySelector('[data-mk-add]').onclick=()=>{add();open();};
    root.querySelectorAll('[data-mk-go]').forEach(b=>b.onclick=()=>go(find(b.dataset.mkGo)));
    root.querySelectorAll('[data-mk-del]').forEach(b=>b.onclick=()=>{d.checkpoint();removeMarker(p(),b.dataset.mkDel);d.changed(true);open();});
    root.querySelectorAll('[data-mk-name]').forEach(i=>i.onchange=()=>{const m=find(i.dataset.mkName);if(!m)return;d.checkpoint();m.name=i.value.trim().slice(0,40)||m.name;d.changed(true);});
    root.querySelectorAll('[data-mk-comment]').forEach(i=>i.onchange=()=>{const m=find(i.dataset.mkComment);if(!m)return;d.checkpoint();const v=i.value.trim().slice(0,200);if(v)m.comment=v;else delete m.comment;d.changed(true);});
  }
  return {open,add};
}
