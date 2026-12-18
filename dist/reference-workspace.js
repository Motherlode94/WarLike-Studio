import {noteIgnored} from './ignored-errors.js';
import {captureWindowGeometry,applyWindowGeometry,focusManagedWindow,openManagedWindows,closeManagedWindows,managedWindowLabel} from './windows.js';
import {readLayouts,saveLayout,deleteLayout} from './workspace-layout-model.js';
// One Edit/Mix navigation. Move existing controls, never recreate their handlers.
export const layoutProfile=value=>value==='fl'?'fl':'pt';
export function installReferenceWorkspace({bar,onView,setDetailOpen,setView,showTrackProperties,busy=()=>false,toast=()=>{}}){
 document.body.classList.add('reference-studio');
 const tabs=document.querySelector('.arrangement .view-tabs');if(tabs)bar.prepend(tabs);
 const menu=document.createElement('details');menu.className='reference-window-menu';
 const summary=document.createElement('summary');summary.textContent='Fenêtres & outils';
 const panel=document.createElement('div');panel.className='reference-window-options';menu.append(summary,panel);
 const layout=document.createElement('label');layout.textContent='Disposition';
 const choice=document.createElement('select');choice.id='studioLayoutProfile';choice.setAttribute('aria-label','Disposition du studio');
 for(const [value,name] of [['pt','Pro Tools'],['fl','FL Studio']]){const option=document.createElement('option');option.value=value;option.textContent=name;choice.append(option);}
 let saved;try{saved=localStorage.getItem('warlike.layoutProfile');}catch(ignoredError){noteIgnored(ignoredError,'reference-workspace · localStorage')}
 const apply=value=>{const profile=layoutProfile(value);document.body.dataset.layoutProfile=profile;choice.value=profile;updateEditLabels(profile);try{localStorage.setItem('warlike.layoutProfile',profile);}catch(ignoredError){noteIgnored(ignoredError,'reference-workspace · localStorage')}};
 const editbar=document.getElementById('studioEditbar');
 const advanced=document.querySelector('.studio-edit-options-content');
 const flAdvanced=document.createElement('div');flAdvanced.className='fl-advanced-edit';flAdvanced.setAttribute('role','group');flAdvanced.setAttribute('aria-label','Montage avancé');if(advanced)advanced.prepend(flAdvanced);
 const secondary=[...editbar.querySelectorAll('[data-edit-mode=shuffle],[data-edit-mode=spot],[data-edit-tool=selector],#ptCrossfade')].map(node=>({node,parent:node.parentNode,next:node.nextSibling}));
 const labels=[...editbar.querySelectorAll('[data-edit-mode],[data-edit-tool]')].map(node=>({node,original:node.textContent,pt:({grid:'Grid',slip:'Slip',select:'Smart',move:'Grabber',trim:'Trim',split:'Split',draw:'Pencil'})[node.dataset.editMode||node.dataset.editTool]}));
 function updateEditLabels(profile){for(const item of labels)item.node.textContent=profile==='pt'&&item.pt?item.pt:({select:'Sélection',draw:'Crayon',split:'Découper'})[item.node.dataset.editTool]||item.original;for(const item of [...secondary].reverse()){if(profile==='fl'&&advanced)flAdvanced.prepend(item.node);else item.parent.insertBefore(item.node,item.next?.parentNode===item.parent?item.next:null);}const sidebar=document.querySelector('.library');if(sidebar)sidebar.classList.toggle('sounds-open',profile==='fl');}
 const sections=[...document.querySelectorAll('.library > .library-section')];
 for(const section of sections){const heading=section.querySelector('.section-label');if(!heading)continue;const toggle=document.createElement('button');toggle.type='button';toggle.className='fl-folder-toggle';toggle.textContent='▾';toggle.setAttribute('aria-label','Replier ou développer '+heading.textContent.trim());toggle.setAttribute('aria-expanded','true');heading.prepend(toggle);toggle.addEventListener('click',()=>{const collapsed=section.classList.toggle('fl-folder-collapsed');toggle.textContent=collapsed?'▸':'▾';toggle.setAttribute('aria-expanded',String(!collapsed));});}
 apply(saved);choice.addEventListener('change',()=>apply(choice.value));layout.append(choice);panel.append(layout);
 const windows=document.querySelector('.warlike-workspaces');if(windows)panel.append(windows);
 const flTools=document.createElement('div');flTools.className='fl-workspace-tools';flTools.setAttribute('role','group');flTools.setAttribute('aria-label','Outils de composition');
 for(const [id,label,key] of [['playlist','Playlist','F5'],['rack','Channel Rack','F6'],['piano','Piano Roll','F7'],['mixer','Mixer','F9']]){const button=document.createElement('button');button.type='button';button.textContent=label;button.title=key;button.dataset.flWindow=id;button.addEventListener('click',()=>windows?.querySelector(`[data-ws="${id}"]`)?.click());flTools.append(button);}
 bar.append(flTools);
 for(const id of ['organiseTracks','openVariants','openLyrics','mixCompare','referenceCompare']){const node=document.getElementById(id);if(node)panel.append(node);}
 const library=document.createElement('button');library.type='button';library.textContent='Bibliothèque de sons';library.onclick=()=>{tabs?.querySelector('[data-view=library]')?.click();menu.open=false;};panel.append(library);
 const mastering=document.createElement('button');mastering.type='button';mastering.textContent='Mastering';mastering.onclick=()=>{document.getElementById('openMastering')?.click();menu.open=false;};panel.append(mastering);
 const editor=document.createElement('button');editor.type='button';editor.textContent='Afficher / masquer l’éditeur inférieur';
 editor.onclick=()=>{document.getElementById('toggleDetail')?.click();menu.open=false;};panel.append(editor);bar.append(menu);
 const demos=document.querySelector('.top-actions .public-demo-links');
 const extras=document.querySelector('.studio-more-panel');if(demos&&extras)extras.prepend(demos);
 bar.addEventListener('click',event=>{
  const view=event.target.closest('[data-view]')?.dataset.view;
  if(event.target.closest('button[data-workspace]'))document.body.dataset.studioSurface='playlist';
  if(view){document.body.dataset.studioSurface='playlist';onView(view);if(view!=='library')setDetailOpen(false);}
 });
 const layouts=document.createElement('section');layouts.className='workspace-layout-controls';
 layouts.innerHTML='<label>Disposition enregistrée<select id="savedWorkspaceLayout" aria-label="Disposition enregistrée"><option value="">Choisir…</option></select></label><label>Nom<input id="workspaceLayoutName" maxlength="60" placeholder="Ex. Composition"></label><div class="workspace-layout-actions"><button type="button" id="saveWorkspaceLayout">Enregistrer</button><button type="button" id="loadWorkspaceLayout">Appliquer</button><button type="button" id="deleteWorkspaceLayout">Supprimer</button></div><label>Fenêtre ouverte<select id="focusWorkspaceWindow" aria-label="Fenêtre ouverte"><option value="">Choisir…</option></select></label><button type="button" id="closeAllWorkspaceWindows">Fermer les fenêtres flottantes</button><button type="button" id="resetWorkspaceWindows">Réinitialiser les positions</button><small>Les dispositions sont locales à ce navigateur. Aucun contenu musical n’est modifié.</small>';
 panel.append(layouts);
 // Keep the original controls and listeners; only reorganize their containers.
 const group=(label,nodes,expanded=false)=>{
  const section=document.createElement('details');
  section.className='workspace-menu-group';section.open=expanded;
  const heading=document.createElement('summary');heading.textContent=label;
  section.append(heading);panel.append(section);
  for(const node of nodes)if(node)section.append(node);
  return section;
 };
 group('Composition et fenêtres',[windows,editor],true);
 group('Outils du projet',['organiseTracks','openVariants','openLyrics','mixCompare','referenceCompare'].map(id=>document.getElementById(id)).concat([library,mastering]));
 group('Dispositions enregistrées',[layouts],true);

 const find=id=>layouts.querySelector('#'+id),list=find('savedWorkspaceLayout'),windowList=find('focusWorkspaceWindow');
 const refresh=()=>{const selected=list.value;list.replaceChildren(new Option('Choisir…',''),...readLayouts(localStorage).map(x=>new Option(x.name,x.name)));list.value=selected;windowList.replaceChildren(new Option('Choisir…',''),...openManagedWindows().map(id=>new Option(managedWindowLabel(id),id)));};
 const guard=fn=>{try{if(busy())return toast('Termine la prise avant de changer de disposition.');fn();}catch(error){toast(error.message);}};
 find('saveWorkspaceLayout').onclick=()=>guard(()=>{const name=find('workspaceLayoutName').value.trim();if(readLayouts(localStorage).some(x=>x.name===name)&&!confirm('Remplacer la disposition '+name+' ?'))return;const detailHeight=parseFloat(document.body.style.getPropertyValue('--detail-height'));const item=saveLayout(localStorage,{name,profile:choice.value,view:document.body.dataset.studioView,detailOpen:!document.body.classList.contains('detail-collapsed'),inspectorOpen:!document.getElementById('trackInspector').hidden,detailHeight,windows:captureWindowGeometry()});refresh();list.value=item.name;toast('Disposition enregistrée.');});
 find('loadWorkspaceLayout').onclick=()=>guard(()=>{const item=readLayouts(localStorage).find(x=>x.name===list.value);if(!item)return toast('Choisis une disposition.');closeManagedWindows();apply(item.profile);applyWindowGeometry(item.windows);setView(item.view);if(item.detailHeight!==null)document.body.style.setProperty('--detail-height',Math.min(item.detailHeight,Math.max(180,innerHeight*.6))+'px');else document.body.style.removeProperty('--detail-height');setDetailOpen(item.detailOpen);showTrackProperties(item.inspectorOpen);toast('Disposition '+item.name+' appliquée.');});
 find('deleteWorkspaceLayout').onclick=()=>guard(()=>{if(!list.value)return;if(!confirm('Supprimer la disposition '+list.value+' ?'))return;deleteLayout(localStorage,list.value);refresh();toast('Disposition supprimée.');});
 find('closeAllWorkspaceWindows').onclick=()=>guard(()=>{closeManagedWindows();menu.open=false;});
 find('resetWorkspaceWindows').onclick=()=>guard(()=>{applyWindowGeometry({});toast('Positions réinitialisées pour cette disposition.');});
 windowList.onchange=()=>{if(focusManagedWindow(windowList.value))menu.open=false;};
 menu.addEventListener('toggle',()=>{if(menu.open)refresh();});refresh();
 panel.addEventListener('click',event=>{if(event.target.closest('button')&&!layouts.contains(event.target))menu.open=false;});
 document.addEventListener('pointerdown',event=>{if(!menu.contains(event.target))menu.open=false;});
 document.addEventListener('keydown',event=>{if(event.key==='Escape')menu.open=false;});
}
