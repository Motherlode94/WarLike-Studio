import {SESSION_TEMPLATES} from './content.js';
import {fullSongBars} from './full-song.js';
import {mountSessionPreview} from './session-preview-ui.js';
const node=(tag,text,className)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(className)n.className=className;return n;};
const button=(text)=>{const n=node('button',text,'outline-btn');n.type='button';return n;};
// Genre of a full composition, from its style line (used for the filter chips).
export function compositionGenre(style=''){
 const s=String(style).toLocaleLowerCase('fr');
 if(s.startsWith('trap'))return 'Trap';
 if(s.startsWith('r&b'))return 'R&B';
 if(s.startsWith('pop'))return 'Pop';
 if(/afro|amapiano|rumba/.test(s))return 'Afro · Rumba';
 if(s.startsWith('rock'))return 'Rock';
 return 'Autres';
}
export const COMPOSITION_GENRES=['Trap','R&B','Pop','Afro · Rumba','Rock','Autres'];
const DEMO_GROUPS=[['voices','🎙 Avec voix','Morceaux complets avec voix humaines enregistrées, chaîne vocale WarLike modifiable.'],['beats','Beats','Instrumentaux complets, de l’intro à la fin, prêts à poser une voix.'],['short','Morceaux par genre','Un morceau complet par style, à ouvrir et à modifier.']];

export function mountProjectCompositions(root,{stop,sync,publicDemos=[],producerDemos=[]}){
 // One place for every demo: vocal demos and beats first, then the full compositions by genre.
 const sections=[];
 for(const [group,heading,hint] of DEMO_GROUPS){
  const items=publicDemos.filter(d=>d.group===group);if(!items.length)continue;
  const section=node('section',null,'project-demo-group');section.dataset.demoGroup=group;
  const head=node('div',null,'project-demo-group-head');head.append(node('h3',heading),node('small',hint));
  const grid=node('div',null,'project-demo-grid');
  for(const d of items){
   const b=node('button',null,'project-demo-tile');b.type='button';b.dataset.publicDemo=d.id;b.setAttribute('aria-label','Ouvrir la démo '+d.label);
   b.append(node('strong',d.label),node('small',[d.bpm?d.bpm+' BPM':'',d.description||d.name||''].filter(Boolean).join(' · ')));
   grid.append(b);
  }
  section.append(head,grid);sections.push(section);
 }
 if(producerDemos.length){
  // Producer banks: one finished instrumental per bank, built from its sounds, mix chains and master.
  const section=node('section',null,'project-demo-group');section.dataset.demoGroup='producers';
  const head=node('div',null,'project-demo-group-head');head.append(node('h3','Prods par banque · '+producerDemos.length),node('small','Un instrumental complet par banque producteur : ses sons, ses chaînes de mix et son master, de l’intro à l’outro.'));
  const grid=node('div',null,'project-demo-grid');
  for(const d of producerDemos){
   const b=node('button',null,'project-demo-tile');b.type='button';b.dataset.producerDemo=d.id;b.setAttribute('aria-label','Ouvrir la prod '+d.label);
   b.append(node('strong',d.label),node('small',d.bpm+' BPM · '+Math.floor(d.seconds/60)+':'+String(d.seconds%60).padStart(2,'0')+' · '+d.description));
   grid.append(b);
  }
  section.append(head,grid);sections.push(section);
 }
 const complete=node('section',null,'project-home-compositions');
 const title=node('h3','Compositions complètes · '+SESSION_TEMPLATES.length+' morceaux');
 const copy=node('p','Écoute un extrait de 4 mesures, puis ouvre une copie indépendante avec toutes ses pistes et sa structure complète.');
 const chips=node('div',null,'project-genre-chips');chips.setAttribute('role','group');chips.setAttribute('aria-label','Filtrer par genre');
 const list=node('div',null,'project-composition-list'),pager=node('nav',null,'session-dashboard-pager');pager.setAttribute('aria-label','Pages des compositions');
 const previous=button('Précédent'),next=button('Suivant'),position=node('span');position.setAttribute('role','status');
 previous.dataset.compositionPage='previous';next.dataset.compositionPage='next';position.dataset.compositionPageStatus='';
 pager.append(previous,position,next);complete.append(title,copy,chips,list,pager);
 const pageSize=6;let page=0,genre='Tous';
 const counts=new Map();for(const item of SESSION_TEMPLATES){const g=compositionGenre(item.style);counts.set(g,(counts.get(g)||0)+1);}
 const chipFor=(label,count)=>{const c=button(label+' · '+count);c.dataset.genre=label;c.setAttribute('aria-pressed',String(label===genre));c.onclick=()=>{stop();genre=label;page=0;for(const x of chips.children)x.setAttribute('aria-pressed',String(x.dataset.genre===genre));render();};return c;};
 chips.append(chipFor('Tous',SESSION_TEMPLATES.length),...COMPOSITION_GENRES.filter(g=>counts.has(g)).map(g=>chipFor(g,counts.get(g))));
 function render(){
  const items=genre==='Tous'?SESSION_TEMPLATES:SESSION_TEMPLATES.filter(t=>compositionGenre(t.style)===genre);
  const pages=Math.max(1,Math.ceil(items.length/pageSize));page=Math.min(page,pages-1);
  list.replaceChildren();
  for(const item of items.slice(page*pageSize,(page+1)*pageSize)){
   const bars=item.bars||fullSongBars(item.bpm),seconds=Math.round(bars*240/item.bpm);
   const row=node('article',null,'project-composition-row');row.dataset.composition=item.id;
   const info=node('div'),name=node('strong',item.name),meta=node('small',item.style+' · '+item.bpm+' BPM · '+bars+' mesures · '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'));
   info.append(name,meta);
   const actions=node('div',null,'project-composition-actions'),listen=button('▶ Écouter'),open=button('Ouvrir');
   listen.dataset.sessionPreview=item.id;listen.dataset.previewName=item.name;listen.setAttribute('aria-pressed','false');listen.setAttribute('aria-label','Écouter un extrait de '+item.name);
   open.dataset.factoryProjectOpen=item.id;open.setAttribute('aria-label','Ouvrir une copie de '+item.name);open.className='primary-btn';
   actions.append(listen,open);row.append(info,actions);list.append(row);
  }
  pager.hidden=pages<2;previous.disabled=page===0;next.disabled=page===pages-1;position.textContent='Page '+(page+1)+' / '+pages;sync();
 }
 previous.onclick=()=>{stop();page--;render();};next.onclick=()=>{stop();page++;render();};
 root.replaceChildren(...sections,complete);mountSessionPreview(complete,stop);render();sync();
}
