import {noteIgnored} from './ignored-errors.js';
import {PRESET_SOURCES,presetFolder,presetFolderSearch,renderPresetFolders} from './preset-folders.js';
const groups={voxmix:'Voix',forgekey:'Analyse',forgepunch:'Dynamique',forgebands:'Dynamique',forgecrush:'Dynamique',forgetremor:'Modulation',forgeheat:'Saturation',forgeshards:'Delay',forgeride:'Dynamique',forgelow:'Saturation',forgeclip:'Dynamique',forgeinflate:'Dynamique',forgeclean:'Voix',forgelofi:'Saturation',forgeflange:'Modulation',forgeott:'Dynamique',forgealter:'Voix',forgetune:'Voix',elianaveil:'EQ',elianaembrace:'Dynamique',eliananest:'Réverbération',elianaguard:'Dynamique',hardivoice:'Voix',hardivocalcomp:'Voix',hardideess:'Voix',hardidoubler:'Voix',voxdoubler:'Modulation',voxwarm:'Saturation',voxmicmodel:'EQ',voxambience:'Réverbération',voxaireq:'EQ',tilteq:'EQ',notch:'EQ',slap:'Delay',circuiteq:'EQ',vectoreq:'EQ',circuitbus:'Dynamique',vectorcomp:'Dynamique',vectorlimit:'Dynamique',voxlevel:'Voix',voxclean:'Voix',voxtune:'Voix',circuitcolor:'Saturation',alterdouble:'Modulation',alterecho:'Delay',alterfilter:'Modulation',sculpt:'EQ',prism:'EQ',balance:'EQ',glue:'Dynamique',press:'Dynamique',peak:'Dynamique',hush:'Voix',sibil:'Voix',exofocus:'Voix',color:'Saturation',ember:'Saturation',exoair:'Saturation',echo:'Delay',relay:'Delay',aura:'Réverbération',exospace:'Réverbération',orbit:'Modulation',sway:'Modulation',phase:'Modulation',ring:'Modulation',exostrip:'Channel strip'};
const key='warlike.plugin.favorites.v1',recentKey='warlike.plugin.recent.v1',normal=s=>String(s).toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
export function pluginCategory(id,def){return groups[id]||def?.family||(def?.pack==='wlguitars'?'Guitares':null)||({wlvox:'Voix synthétique',bass:'Basses',keys:'Pianos & claviers',pad:'Nappes',pluck:'Cordes synthétiques',origins:'Vents du monde',sampler:'Sampler',piano:'Pianos & claviers',upright:'Pianos & claviers',epiano:'Pianos & claviers',harp:'Cordes pincées',strum:'Cordes pincées',violin:'Cordes frottées',cello:'Cordes frottées',flute:'Vents',trumpet:'Vents',marimba:'Percussions mélodiques',vibes:'Percussions mélodiques',kalimba:'Percussions mélodiques',drums:'Batterie'})[id]||'Synthétiseurs';}
// Index the control labels as well as the effect title. Users can discover a
// processor by what they need to change (threshold, feedback, formants, etc.).
// Every query word must match, but words need not be adjacent or ordered.
export function pluginBundle(id,def){
 if(id==='origins')return 'ORIGINS';
 if(def?.pack==='wlexpansion')return 'WL EXPANSION';
 const family=/^(vector|circuit|vox|exo|alter)/.exec(id)?.[1];
 return family?({vox:'VOX LAB',vector:'VECTOR',circuit:'CIRCUIT',exo:'EXO',alter:'ALTER'})[family]:def?.pack?String(def.pack).toUpperCase():'Native Plugins';
}
export function pluginTree(items){
 const bundles=new Map();
 for(const item of items){
  const [id,def]=item,bundle=pluginBundle(id,def),category=pluginCategory(id,def);
  if(!bundles.has(bundle))bundles.set(bundle,new Map());
  const categories=bundles.get(bundle);
  if(!categories.has(category))categories.set(category,[]);
  categories.get(category).push(item);
 }
 return bundles;
}
export function pluginSearchText(id,def){
 const controls=Array.isArray(def?.controls)?def.controls:[];
 return normal([id,def?.name,def?.subtitle,def?.description,def?.pack,
  pluginCategory(id,def),pluginBundle(id,def),...controls.flatMap(c=>[c?.name,c?.key])]
  .filter(x=>typeof x==='string').join(' '));
}
export function filterPluginChoices(registry,{query='',category='all',bundle='all',favorites=[],favoritesOnly=false}={}){
 const terms=normal(query).trim().split(/\s+/).filter(Boolean);
 return Object.entries(registry).filter(([id,def])=>
  (category==='all'||pluginCategory(id,def)===category)
  &&(bundle==='all'||pluginBundle(id,def)===bundle)
  &&(!favoritesOnly||favorites.includes(id))
  &&terms.every(term=>pluginSearchText(id,def).includes(term)));
}
export function filterPresetChoices(registry,banks,{query='',category='all',bundle='all',favorites=[],favoritesOnly=false,source='all',recentIds=null}={}){
 const terms=normal(query).trim().split(/\s+/).filter(Boolean);
 return filterPluginChoices(registry,{category,bundle,favorites,favoritesOnly}).filter(([id])=>!recentIds||recentIds.includes(id)).flatMap(([id,def])=>(banks[id]||[]).filter(p=>(source==='all'||p.source===source)&&terms.every(term=>(pluginSearchText(id,def)+' '+normal(p.name+(presetFolder(p.name)==='Général'?'':' '+presetFolderSearch(p.name)))).includes(term))).map(p=>({id,def,preset:p})));
}
// Recently inserted plug-ins (REAPER's "Recently used" folder), newest first, shared by every picker.
export function rememberRecent(list,id,limit=16){return [id,...list.filter(x=>x!==id)].slice(0,limit);}
export function mountPluginPicker({root,registry,onChoose,selected=null,esc,disabledIds=[],presetBanks=null,onPreset=null}){
 let favorites=[];try{const data=JSON.parse(localStorage.getItem(key));if(Array.isArray(data))favorites=data.filter(x=>typeof x==='string').slice(0,128);}catch(ignoredError){noteIgnored(ignoredError,'plugin-picker · localStorage')}
 let recent=[];try{const data=JSON.parse(localStorage.getItem(recentKey));if(Array.isArray(data))recent=data.filter(x=>typeof x==='string').slice(0,16);}catch(ignoredError){noteIgnored(ignoredError,'plugin-picker · localStorage')}
 const state={query:'',category:'all',bundle:'all',source:'all',mode:'plugins',favorites,favoritesOnly:false,recentOnly:false},host=document.createElement('section');host.className='plugin-picker plugin-browser';
 const categories=[...new Set(Object.entries(registry).map(([id,d])=>pluginCategory(id,d)))];const bundles=[...new Set(Object.entries(registry).map(([id,d])=>pluginBundle(id,d)))];host.innerHTML=`<div class="picker-search"><input id="pluginSearch" aria-label="Rechercher un plugin" placeholder="Rechercher un plugin…" autocomplete="off"><button id="pluginFavoritesOnly" class="outline-btn" aria-pressed="false">★ Favoris</button></div><div class="picker-search"><label>Collection <select id="pickerBundle" aria-label="Collection de plugins"><option value="all">Toutes · WarLike</option>${bundles.map(b=>`<option value="${esc(b)}">${esc(b)}</option>`).join('')}</select></label>${presetBanks&&onPreset?`<label>Afficher <select id="pickerMode" aria-label="Type de contenu"><option value="plugins">Plugins</option><option value="presets">Presets</option></select></label><label id="pickerSourceLabel" hidden>Source <select id="pickerSource" aria-label="Source des presets"><option value="all">Toutes</option><option value="factory">Usine</option><option value="user">Personnels</option></select></label>`:''}</div><div class="picker-browser-body"><nav class="picker-tree" aria-label="Dossiers de plugins"></nav><label class="picker-tree-compact">Dossier <select id="pickerTreeSelect" aria-label="Dossier de plugins"></select></label><div class="picker-list"><div class="picker-list-head" aria-hidden="true"><span>Nom</span><span>Type</span><span>Collection</span></div><div id="pluginPickerResults" class="picker-results"></div><p class="picker-status" aria-live="polite"></p></div></div>`;root.prepend(host);
 function remember(id){recent=rememberRecent(recent,id);try{localStorage.setItem(recentKey,JSON.stringify(recent));}catch(ignoredError){noteIgnored(ignoredError,'plugin-picker · localStorage')}}
 const tree=host.querySelector('.picker-tree'),treeSelect=host.querySelector('#pickerTreeSelect'),status=host.querySelector('.picker-status');
 // Folder tree on the left, as in REAPER's FX browser: All, Favorites, Recently used, by type, by collection.
 function renderTree(){const all=Object.entries(registry),count=f=>all.filter(([id,d])=>f(id,d)).length,node=(attrs,label,n,on)=>`<button type="button" ${attrs} class="picker-node${on?' chosen':''}" aria-pressed="${on}"><span>${esc(label)}</span><small>${n}</small></button>`,plain=!state.favoritesOnly&&!state.recentOnly;
  tree.innerHTML=node('data-picker-category="all" data-picker-node="all"','Tous les plugins',all.length,plain&&state.category==='all'&&state.bundle==='all')+node('data-picker-node="favorites"','★ Favoris',count(id=>state.favorites.includes(id)),state.favoritesOnly)+node('data-picker-node="recent"','Récents',count(id=>recent.includes(id)),state.recentOnly)+'<h4>Types</h4>'+categories.map(c=>node(`data-picker-category="${esc(c)}"`,c,count((id,d)=>pluginCategory(id,d)===c),plain&&state.category===c)).join('')+'<h4>Collections</h4>'+bundles.map(b=>node(`data-picker-bundle-node="${esc(b)}"`,b,count((id,d)=>pluginBundle(id,d)===b),plain&&state.bundle===b&&state.category==='all')).join('');
  // Phones: the same folders as one compact list, so nothing runs off the screen.
  const nodes=[...tree.querySelectorAll('.picker-node')];treeSelect.innerHTML=nodes.map((b,i)=>`<option value="${i}"${b.classList.contains('chosen')?' selected':''}>${esc(b.firstElementChild.textContent)} (${esc(b.lastElementChild.textContent)})</option>`).join('');}
 const result=host.querySelector('#pluginPickerResults'),expanded=new Map();
 result.style.display='block';
 function render(){if(state.mode==='presets'){
 const matches=filterPresetChoices(registry,presetBanks,{...state,recentIds:state.recentOnly?recent:null});
 result.classList.add('preset-folder-results');
 renderPresetFolders(result,matches,{expanded,searching:!!state.query.trim(),
  pathFor:({id,def,preset})=>[PRESET_SOURCES[preset.source]||'Usine',pluginBundle(id,def),pluginCategory(id,def),def.name,presetFolder(preset.name)],
  disabled:({id})=>disabledIds.includes(id),onChoose:({id,preset})=>{remember(id);onPreset(id,preset);}
 });status.textContent=matches.length+' preset'+(matches.length>1?'s':'');renderTree();return;
 }result.classList.remove('preset-folder-results');const items=filterPluginChoices(registry,state);
 let items2=items;if(state.recentOnly)items2=recent.map(id=>items.find(([x])=>x===id)).filter(Boolean);else{const q=normal(state.query).trim(),terms=q.split(/\s+/).filter(Boolean),rank=([id,d])=>{if(!q)return 0;const name=normal(d.name);return name.startsWith(q)?0:name.includes(q)?1:terms.every(t=>name.includes(t))?2:3;};
  // Name matches first (as in REAPER), then the plug-ins found by their description or controls; A→Z within each.
  items2=[...items].sort((a,b)=>rank(a)-rank(b)||String(a[1].name).localeCompare(String(b[1].name),'fr'));}
 const row=([id,d])=>(`<div class="picker-row ${id===selected?'current':''}"><button data-picker-load="${id}" class="picker-choice" title="${esc(d.description||d.subtitle||'')}" ${disabledIds.includes(id)?'disabled title="Déjà inséré sur le Master"':''}><strong>${esc(d.name)}</strong><span>${esc(d.subtitle)}</span><small>${esc(pluginCategory(id,d))}</small><em>${esc(pluginBundle(id,d))}</em></button><button data-picker-favorite="${id}" class="picker-star" aria-label="Favori ${esc(d.name)}" aria-pressed="${state.favorites.includes(id)}">${state.favorites.includes(id)?'★':'☆'}</button></div>`) ;
 const folder=(name,path,body)=>`<details data-picker-folder="${esc(path)}" ${state.query||expanded.get(path)!==false?'open':''}><summary style="cursor:pointer;padding:7px 8px;font-weight:600">${esc(name)}</summary><div style="padding-inline-start:12px">${body}</div></details>`;
 result.innerHTML=items2.map(row).join('')||'<p class="picker-empty">'+(state.recentOnly?'Aucun plugin inséré récemment.':'Aucun plugin trouvé.')+'</p>';
 status.textContent=items2.length+' plugin'+(items2.length>1?'s':'')+' · clic ou Entrée : insérer · ↑ ↓ : parcourir · ★ : favori';renderTree();
 }
 host.querySelector('#pickerBundle').onchange=e=>{state.bundle=e.target.value;render();};if(presetBanks&&onPreset){host.querySelector('#pickerMode').onchange=e=>{state.mode=e.target.value;host.querySelector('#pickerSourceLabel').hidden=state.mode!=='presets';render();};host.querySelector('#pickerSource').onchange=e=>{state.source=e.target.value;render();};}
 treeSelect.onchange=()=>tree.querySelectorAll('.picker-node')[+treeSelect.value]?.click();host.querySelector('input').oninput=e=>{state.query=e.target.value;render();};host.querySelector('#pluginFavoritesOnly').onclick=e=>{state.favoritesOnly=!state.favoritesOnly;state.recentOnly=false;e.currentTarget.setAttribute('aria-pressed',state.favoritesOnly);render();};
 const bundleSelect=host.querySelector('#pickerBundle'),favButton=host.querySelector('#pluginFavoritesOnly');
 const choose=id=>{remember(id);onChoose(id);};
 host.onclick=e=>{const node=e.target.closest('[data-picker-node],[data-picker-category],[data-picker-bundle-node]');if(node&&tree.contains(node)){const kind=node.dataset.pickerNode;
   state.favoritesOnly=kind==='favorites';state.recentOnly=kind==='recent';state.category=node.dataset.pickerCategory&&kind!=='all'?node.dataset.pickerCategory:'all';state.bundle=node.dataset.pickerBundleNode||'all';
   bundleSelect.value=state.bundle;favButton.setAttribute('aria-pressed',String(state.favoritesOnly));render();return;}const star=e.target.closest('[data-picker-favorite]');if(star){const id=star.dataset.pickerFavorite;state.favorites=state.favorites.includes(id)?state.favorites.filter(x=>x!==id):[...state.favorites,id];try{localStorage.setItem(key,JSON.stringify(state.favorites));}catch(ignoredError){noteIgnored(ignoredError,'plugin-picker · localStorage')}render();return;}const choice=e.target.closest('[data-picker-load]');if(choice&&!choice.disabled)choose(choice.dataset.pickerLoad);};
 host.onkeydown=e=>{const buttons=[...result.querySelectorAll('[data-picker-load]:not(:disabled),[data-picker-preset]:not(:disabled)')].filter(b=>b.getClientRects().length);if(!buttons.length)return;const i=buttons.indexOf(document.activeElement);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();buttons[i<0?(e.key==='ArrowDown'?0:buttons.length-1):(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();}else if(e.key==='Enter'&&e.target.matches('input')&&state.query.trim()){e.preventDefault();buttons[0]?.click();}};render();requestAnimationFrame(()=>host.querySelector('input').focus());return host;
}
