import {noteIgnored} from './ignored-errors.js';
// Edit-window view options.
// Track heights and Page / Continuous scrolling follow Pro Tools (Options > Edit Window Scrolling,
// track height presets); auto-scroll and Ctrl+wheel zoom follow the FL Studio Playlist.
// Pure helpers are exported for tests; installViewOptions wires them to the arrangement.
export const TRACK_HEIGHTS=[['micro','Micro'],['small','Petite'],['medium','Moyenne'],['default','Standard'],['jumbo','Jumbo']];
export const SCROLL_MODES=[['none','Aucun'],['page','Page'],['continuous','Continu']];
const heightIds=TRACK_HEIGHTS.map(x=>x[0]),scrollIds=SCROLL_MODES.map(x=>x[0]);
export const validTrackHeight=v=>heightIds.includes(v)?v:'default';
export const validScrollMode=v=>scrollIds.includes(v)?v:'page';
export function stepTrackHeight(current,direction){
 const at=heightIds.indexOf(validTrackHeight(current));
 return heightIds[Math.max(0,Math.min(heightIds.length-1,at+(direction>0?1:-1)))];
}
// x is the playhead in scroll-content pixels; label is the fixed track column that covers the left of the viewport.
// Returns the new scrollLeft, or null when the view must not move.
export function followTarget({mode,x,scrollLeft,clientWidth,label,scrollWidth}){
 const visible=clientWidth-label;
 if(mode==='none'||!(visible>40)||!Number.isFinite(x))return null;
 const max=Math.max(0,scrollWidth-clientWidth);let target=null;
 if(mode==='continuous')target=x-label-visible/2;
 else if(x<scrollLeft+label||x>scrollLeft+clientWidth)target=x-label;
 if(target===null)return null;
 target=Math.round(Math.max(0,Math.min(max,target)));
 return Math.abs(target-scrollLeft)<1?null:target;
}
// Keep the time under the pointer at the same screen position when the timeline width changes.
export function zoomAnchorScroll({pointer,scrollLeft,label,oldWidth,newWidth}){
 if(!(oldWidth>0)||!(newWidth>0))return scrollLeft;
 const anchor=Math.max(label,pointer),fraction=Math.max(0,Math.min(1,(scrollLeft+anchor-label)/oldWidth));
 return Math.max(0,Math.round(label+fraction*newWidth-anchor));
}
export function wheelZoom(zoom,deltaY,min=.5,max=128){
 const next=zoom*Math.pow(1.0015,-Math.max(-400,Math.min(400,deltaY)));
 return Math.max(min,Math.min(max,Math.round(next*100)/100));
}
const read=(key,fallback)=>{try{return localStorage.getItem(key)||fallback;}catch{return fallback;}};
const write=(key,value)=>{try{localStorage.setItem(key,value);}catch(ignoredError){noteIgnored(ignoredError,'view-options · localStorage')}};
export function installViewOptions(d){
 const scroller=document.getElementById('timelineScroll'),lane=()=>document.getElementById('ruler');
 let height=validTrackHeight(read('warlike.trackHeight','default')),mode=validScrollMode(read('warlike.scrollMode','page')),holdUntil=0,pointerDown=false;
 const applyHeight=()=>{if(height==='default')delete document.body.dataset.trackHeight;else document.body.dataset.trackHeight=height;};
 applyHeight();
 const field=(label,id,options,value,title)=>{
  const wrap=document.createElement('label');wrap.className='view-option';wrap.title=title;
  const text=document.createElement('span');text.textContent=label;
  const select=document.createElement('select');select.id=id;
  for(const [v,name] of options){const o=document.createElement('option');o.value=v;o.textContent=name;select.append(o);}
  select.value=value;wrap.append(text,select);return {wrap,select};
 };
 const h=field('Hauteur des pistes','trackHeightSelect',TRACK_HEIGHTS,height,'Hauteur des pistes · Ctrl+↑ / Ctrl+↓');
 const s=field('Défilement','scrollModeSelect',SCROLL_MODES,mode,'Suivi de la lecture : Page tourne la page quand le curseur sort de l’écran, Continu garde le curseur au centre');
 const setHeight=value=>{height=validTrackHeight(value);h.select.value=height;write('warlike.trackHeight',height);applyHeight();d.render();};
 const setMode=value=>{mode=validScrollMode(value);s.select.value=mode;write('warlike.scrollMode',mode);};
 h.select.onchange=()=>setHeight(h.select.value);s.select.onchange=()=>setMode(s.select.value);
 let tries=0;
 (function mount(){
  const host=document.querySelector('.studio-arrange-options-content')||(tries>20?document.querySelector('.arrangement-actions'):null);
  if(host)host.append(h.wrap,s.wrap);else if(tries++<40)requestAnimationFrame(mount);
 })();
 if(scroller){
  // A manual scroll or an edit gesture pauses the follow so the view never fights the user.
  scroller.addEventListener('pointerdown',()=>{pointerDown=true;},true);
  window.addEventListener('pointerup',()=>{pointerDown=false;holdUntil=performance.now()+600;},true);
  window.addEventListener('pointercancel',()=>{pointerDown=false;},true);
  scroller.addEventListener('wheel',e=>{
   if(e.ctrlKey||e.metaKey||e.altKey){
    // Ctrl+wheel (FL Studio) or Alt+wheel (Pro Tools): horizontal zoom around the pointer.
    e.preventDefault();d.zoomAt(wheelZoom(d.getZoom(),e.deltaY),e.clientX);return;
   }
   holdUntil=performance.now()+2500;
  },{passive:false});
 }
 return {
  get trackHeight(){return height;},get scrollMode(){return mode;},setHeight,setMode,
  stepHeight:direction=>setHeight(stepTrackHeight(height,direction)),
  // Called from the animation frame while the transport runs.
  follow(x){
   if(!scroller||mode==='none'||pointerDown||performance.now()<holdUntil)return;
   const l=lane();if(!l)return;
   const target=followTarget({mode,x,scrollLeft:scroller.scrollLeft,clientWidth:scroller.clientWidth,label:l.offsetLeft,scrollWidth:scroller.scrollWidth});
   if(target!==null)scroller.scrollLeft=target;
  },
  // Run a zoom change and keep the time under clientX (or the centre of the timeline) in place.
  anchored(clientX,change){
   const l=lane();if(!scroller||!l){change();return;}
   const rect=scroller.getBoundingClientRect(),label=l.offsetLeft,oldWidth=l.clientWidth,before=scroller.scrollLeft;
   const pointer=Number.isFinite(clientX)?clientX-rect.left:label+(scroller.clientWidth-label)/2;
   change();
   scroller.scrollLeft=zoomAnchorScroll({pointer,scrollLeft:before,label,oldWidth,newWidth:lane().clientWidth});
  }
 };
}
