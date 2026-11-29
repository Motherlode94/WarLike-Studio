// Drag and drop across Studio, modelled on the reference manuals.
// FL Studio Browser: drop instruments on a Channel to load them, effects on Mixer tracks or FX slots,
// and dragging over a window button brings that window to the front.
// Pro Tools: drop items on a compatible track to place them at the drop point, on the empty space
// below the tracks to create a new track, and drag inserts between slots (Alt/Option copies).
// planDrop is pure and tested; installDragDrop wires it to the DOM through Studio callbacks.
const isInstrumentTrack=t=>t&&t.type!=='audio'&&t.type!=='bus';
const no=message=>({ok:false,message});
const firstFree=track=>(track.inserts||[]).indexOf(null);
export function clipFitsTrack(sourceType,clip,target){
 if(!target||target.frozenTrack||target.type==='bus')return false;
 if(clip.audioId||sourceType==='audio')return !!clip.audioId&&sourceType==='audio'&&target.type==='audio';
 if(target.type==='audio')return false;
 return (sourceType==='drums')===(target.type==='drums');
}
// payload: {kind:'instrument'|'effect',id} | {kind:'clip',trackId,clipId} | {kind:'insert',trackId,index}
// target:  {type:'slot',trackId,index,master} | {type:'track',trackId,bar} | {type:'empty',bar} | null
export function planDrop(payload,target,tracks,{copy=false,names={}}={}){
 if(!payload||!target)return no('');
 const find=id=>tracks.find(t=>t.id===id),track=target.trackId?find(target.trackId):null,label=names[payload.id]||payload.id;
 if(target.master)return no('Le Master se règle dans le Master Rack.');
 if(target.type!=='empty'&&!track)return no('');
 if(track?.frozenTrack)return no('Piste gelée : dégèle-la avant de la modifier.');
 if(payload.kind==='effect'){
  if(target.type==='empty')return no('Dépose l’effet sur une piste ou sur un insert.');
  if(target.type==='slot')return {ok:true,action:'placeEffect',trackId:track.id,index:target.index,id:payload.id,message:(track.inserts?.[target.index]?'Remplacer l’insert ':'Insérer en ')+String.fromCharCode(65+target.index)+' · '+track.name};
  const index=firstFree(track);
  if(index<0)return no('Tous les inserts de '+track.name+' sont occupés.');
  return {ok:true,action:'placeEffect',trackId:track.id,index,id:payload.id,message:'Insérer '+label+' en '+String.fromCharCode(65+index)+' · '+track.name};
 }
 if(payload.kind==='instrument'){
  if(target.type==='empty')return {ok:true,action:'newInstrumentTrack',id:payload.id,message:'Créer une piste '+label};
  if(!isInstrumentTrack(track))return no('Un instrument se dépose sur une piste instrument, ou dans l’espace vide pour créer sa piste.');
  if(track.type===payload.id)return no(label+' joue déjà sur cette piste.');
  if(track.type==='drums'||payload.id==='drums')return no('Batterie et instruments mélodiques ne s’échangent pas : dépose dans l’espace vide pour créer une piste.');
  return {ok:true,action:'changeInstrument',trackId:track.id,id:payload.id,message:'Remplacer l’instrument de '+track.name+' par '+label+' · notes conservées'};
 }
 if(payload.kind==='clip'){
  const source=find(payload.trackId),clip=source?.clips.find(c=>c.id===payload.clipId);
  if(!clip)return no('');
  const bar=Math.max(0,Number.isFinite(target.bar)?target.bar:0);
  if(target.type==='empty')return source.type==='bus'?no(''):{ok:true,action:'copyClipNewTrack',sourceId:source.id,clipId:clip.id,bar,message:'Créer une piste avec « '+clip.name+' »'};
  if(target.type==='slot')return no('Dépose le clip sur la timeline.');
  if(!clipFitsTrack(source.type,clip,track))return no(clip.audioId?'Un clip audio se dépose sur une piste audio.':source.type==='drums'?'Un clip de batterie se dépose sur une piste de batterie.':'Ce clip de notes se dépose sur une piste instrument.');
  return {ok:true,action:'copyClip',sourceId:source.id,clipId:clip.id,trackId:track.id,bar,message:'Placer « '+clip.name+' » sur '+track.name};
 }
 if(payload.kind==='insert'){
  const source=find(payload.trackId),id=source?.inserts?.[payload.index];
  if(!id||target.type==='empty')return no(target.type==='empty'?'Dépose l’insert sur une piste ou sur un autre insert.':'');
  let index=target.type==='slot'?target.index:firstFree(track);
  if(track===source){
   if(target.type!=='slot')return no('');
   if(index===payload.index)return no('');
   if(copy)return track.inserts[index]?no('Alt copie vers un insert vide.'):{ok:true,action:'copyInsert',trackId:track.id,from:payload.index,to:index,message:'Copier vers l’insert '+String.fromCharCode(65+index)};
   return {ok:true,action:'moveInsert',trackId:track.id,from:payload.index,to:index,message:(track.inserts[index]?'Échanger avec l’insert ':'Déplacer vers l’insert ')+String.fromCharCode(65+index)};
  }
  if(index<0)return no('Tous les inserts de '+track.name+' sont occupés.');
  return {ok:true,action:'sendInsert',sourceId:source.id,from:payload.index,trackId:track.id,to:index,copy,message:(copy?'Copier vers ':'Déplacer vers ')+track.name+' · insert '+String.fromCharCode(65+index)+(copy?'':' · Alt pour copier')};
 }
 return no('');
}
// Resolve what is under the pointer into a planDrop target.
export function resolveTarget(element,clientX,barAt){
 if(!element?.closest)return null;
 const slot=element.closest('.insert-slot')?.querySelector('[data-insert-slot]');
 if(slot)return {type:'slot',trackId:slot.dataset.insertTrack,index:Number(slot.dataset.insertSlot),master:slot.dataset.insertMaster==='true',node:slot.closest('.insert-slot')};
 const lane=element.closest('[data-lane]');
 if(lane)return {type:'track',trackId:lane.dataset.lane,bar:barAt(lane,clientX),node:lane,lane};
 const row=element.closest('#trackRows [data-track]');
 if(row)return {type:'track',trackId:row.dataset.track,node:row};
 const strip=element.closest('[data-mixer-track]');
 if(strip)return {type:'track',trackId:strip.dataset.mixerTrack,node:strip};
 if(element.closest('.mixer-master'))return {type:'track',master:true,node:element.closest('.mixer-master')};
 const listed=element.closest('#sessionTrackList [data-select-track]');
 if(listed)return {type:'track',trackId:listed.dataset.selectTrack,node:listed};
 const empty=element.closest('.timeline-empty,#timelineScroll,#mixerView');
 if(empty){const ruler=document.getElementById('ruler');return {type:'empty',bar:ruler&&empty.id!=='mixerView'?barAt(ruler,clientX):0,node:element.closest('.timeline-empty')||empty};}
 return null;
}
const SOURCES='[data-instrument],[data-open-fx],[data-sidebar-clip],[data-insert-open]';
export function installDragDrop(d){
 let payload=null,marked=null,spring=null,springTimer=0,lastPlan=null;
 const hint=document.createElement('div');hint.className='dnd-hint';hint.hidden=true;hint.setAttribute('role','status');document.body.append(hint);
 const marker=document.createElement('div');marker.className='dnd-marker';marker.hidden=true;document.body.append(marker);
 const barAt=(lane,x)=>{const r=lane.getBoundingClientRect();return d.snap(Math.max(0,(x-r.left)/r.width*d.project().bars));};
 const clear=()=>{marked?.classList.remove('dnd-target','dnd-refused');marked=null;marker.hidden=true;};
 const end=()=>{payload=null;lastPlan=null;clear();hint.hidden=true;clearTimeout(springTimer);spring=null;delete document.body.dataset.dnd;};
 const describe=source=>{
  if(source.dataset.instrument)return {kind:'instrument',id:source.dataset.instrument};
  if(source.dataset.openFx)return {kind:'effect',id:source.dataset.openFx};
  if(source.dataset.sidebarClip)return {kind:'clip',trackId:source.dataset.sidebarTrack,clipId:source.dataset.sidebarClip};
  if(source.dataset.insertOpen&&source.dataset.insertMaster!=='true'){const slot=source.closest('.insert-slot')?.querySelector('[data-insert-slot]');if(slot)return {kind:'insert',trackId:source.dataset.insertTrack,index:Number(slot.dataset.insertSlot)};}
  return null;
 };
 // The lists are re-rendered often, so sources become draggable at the moment the button is pressed.
 document.addEventListener('pointerdown',e=>{const source=e.target.closest?.(SOURCES);if(source&&e.button===0&&e.pointerType!=='touch')source.draggable=true;},true);
 document.addEventListener('dragstart',e=>{
  const source=e.target.closest?.(SOURCES);if(!source)return;
  const next=describe(source);
  if(!next||d.busy()||document.getElementById('modal')?.open){e.preventDefault();return;}
  payload=next;document.body.dataset.dnd=next.kind;
  e.dataTransfer.effectAllowed='copyMove';
  try{e.dataTransfer.setData('text/plain',source.textContent.trim().replace(/\s+/g,' ').slice(0,80));}catch{}
  hint.textContent={instrument:'Dépose sur une piste instrument pour changer le son · dans l’espace vide pour créer une piste',effect:'Dépose sur une piste, une tranche du mixeur ou un insert précis',clip:'Dépose sur une piste compatible, à la mesure voulue · espace vide : nouvelle piste',insert:'Dépose sur un autre insert ou une autre piste · Alt copie'}[next.kind];
  hint.hidden=false;
 });
 document.addEventListener('dragover',e=>{
  if(!payload)return;
  // FL Studio: holding the drag over a window button brings that window to the front.
  const tab=e.target.closest?.('[data-view]');
  if(tab){
   if(spring!==tab){spring=tab;clearTimeout(springTimer);springTimer=setTimeout(()=>{if(spring===tab&&payload)d.setView(tab.dataset.view);},550);}
   e.preventDefault();e.dataTransfer.dropEffect='none';clear();return;
  }
  spring=null;clearTimeout(springTimer);
  const target=resolveTarget(e.target,e.clientX,barAt),plan=planDrop(payload,target,d.project().tracks,{copy:e.altKey,names:d.names()});
  lastPlan=plan.ok?plan:null;
  if(marked!==target?.node){clear();marked=target?.node||null;}
  marked?.classList.toggle('dnd-target',plan.ok);marked?.classList.toggle('dnd-refused',!plan.ok&&!!plan.message);
  if(plan.message)hint.textContent=plan.message;
  marker.hidden=true;
  if(plan.ok&&payload.kind==='clip'&&target.lane){
   const r=target.lane.getBoundingClientRect(),x=r.left+plan.bar/d.project().bars*r.width;
   Object.assign(marker.style,{left:x+'px',top:r.top+'px',height:r.height+'px'});marker.hidden=false;
  }
  e.preventDefault();e.stopPropagation();
  e.dataTransfer.dropEffect=plan.ok?(payload.kind==='insert'&&!e.altKey?'move':'copy'):'none';
 },true);
 document.addEventListener('drop',e=>{
  if(!payload)return;
  e.preventDefault();e.stopPropagation();
  const target=resolveTarget(e.target,e.clientX,barAt),plan=planDrop(payload,target,d.project().tracks,{copy:e.altKey,names:d.names()});
  end();
  if(!plan.ok){if(plan.message)d.toast(plan.message);return;}
  Promise.resolve(d.run(plan)).catch(error=>d.toast(error.message));
 },true);
 document.addEventListener('dragend',end,true);
 return {get active(){return !!payload;},cancel:end};
}
