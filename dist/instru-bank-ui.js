import {INSTRU_PRESETS} from './instru-presets.js';
import {INSTRUMENTS} from './plugins.js';
import {PRODUCER_BANKS,PRODUCER_ROLES,findProducerBank,producerMixId,producerMasterId} from './producer-banks.js';
import {EFFECTS} from './plugins.js';
import {producerGroove} from './producer-grooves.js';
import {PRODUCER_VOCAL_ROLES,producerVocalChain,producerVocalId,producerVocalInfo} from './producer-vocals.js';
const pages=new WeakMap();
const normal=s=>String(s).toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
export function filterInstruPresets(search='',category='all',bank='all'){
 const words=normal(search).trim().split(/\s+/).filter(Boolean);
 return INSTRU_PRESETS.filter(p=>(category==='all'||p.category===category)&&(bank==='all'||p.bank===bank)&&words.every(w=>normal([p.name,p.category,p.description,p.tags,INSTRUMENTS[p.type].name,INSTRUMENTS[p.type].subtitle,p.type].join(' ')).includes(w)));
}
const node=(tag,text,className)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(className)n.className=className;return n;};
export function renderInstruBank({root,results,search,category,bank='all',track,onPreview,onStop,onAdd,onApply,onBank,onAddMixed,onMix,onMaster,onKit,onTempo,onDemo,bpm}){
 const chosen=findProducerBank(bank);if(!chosen)bank='all';
 const signature=JSON.stringify([search,category,bank]),previous=pages.get(root),matches=filterInstruPresets(search,category,bank),total=Math.max(1,Math.ceil(matches.length/12));
 const state={signature,page:previous?.signature===signature?Math.min(previous.page,total-1):0};pages.set(root,state);
 const button=(text,action,kind='outline-btn')=>{const b=node('button',text,kind);b.type='button';b.onclick=()=>Promise.resolve().then(action).catch(error=>{status.textContent=error.message;});return b;};
 root.replaceChildren();root.classList.remove('pack-grid');root.classList.add('instru-bank-grid');let audition=0;
 results.textContent=matches.length+' / '+INSTRU_PRESETS.length+' sons';
 const intro=node('section',null,'instru-bank-intro');intro.append(node('h3','Banque Instru · sons WarLike'),node('p',INSTRU_PRESETS.length+' presets · '+new Set(INSTRU_PRESETS.map(p=>p.type)).size+' instruments · 8 harpes, 8 flûtes, 12 sons analogiques WL VANGUARD, 42 presets de guitares et '+PRODUCER_BANKS.length+' banques producteurs. Écoute le son, ajoute une piste avec une phrase de 2 mesures ou applique-le à une piste du même instrument.'));
 const status=node('output','Prêt à écouter · piste sélectionnée : '+(track?.name||'aucune'),'instru-bank-status');status.setAttribute('role','status');
 intro.append(status,button('■ Arrêter l’écoute',()=>{audition++;onStop();status.textContent='Écoute arrêtée.';}));
 if(onBank){
  // Producer-style banks: one toggle per bank; the chosen bank narrows the list, search and category still apply.
  const group=node('div',null,'instru-producer-banks');group.setAttribute('role','group');group.setAttribute('aria-label','Banques producteurs');
  group.append(node('strong','Banques producteurs · '+PRODUCER_BANKS.length+' banques, '+INSTRU_PRESETS.filter(p=>p.bank).length+' sons'));
  const chips=node('div',null,'instru-producer-chips');
  const chip=(label,code,title)=>{const b=button(label,()=>onBank(code),'instru-producer-chip');b.dataset.producerBank=code;b.setAttribute('aria-pressed',String(bank===code));if(title)b.title=title;return b;};
  chips.append(chip('Toutes','all'));for(const item of PRODUCER_BANKS)chips.append(chip(item.name,item.code,'Dans l’esprit de '+item.model));
  group.append(chips);
  if(chosen)group.append(node('p',chosen.name+' — dans l’esprit de '+chosen.model+'. '+chosen.style+' Réglages originaux des moteurs WarLike, sans sample ni preset d’un tiers.','instru-producer-note'));
  if(chosen&&onMix&&onMaster){
   // The bank's mix: one insert chain per role for the selected track, and a master chain for the session.
   const mix=node('div',null,'instru-producer-mix');mix.append(node('strong','Mix '+chosen.name+' · plugins de mix réglés pour la banque'));
   const list=node('ul');
   const row=(label,stages,code,action,enabled,why)=>{
    const item=node('li'),apply=button('Appliquer',action,'outline-btn');apply.dataset.producerMix=code;apply.disabled=!enabled;apply.title=why;
    apply.setAttribute('aria-label','Appliquer la chaîne '+label+' — '+why);
    item.append(node('b',label),node('span',stages.map(s=>EFFECTS[s.id].name).join(' → ')),apply);list.append(item);
   };
   for(const [role,info] of Object.entries(PRODUCER_ROLES))row(info.label,chosen.mix[role],role,()=>onMix(producerMixId(chosen.code,role)),!!track,track?'Remplace les inserts de '+track.name:'Sélectionne d’abord une piste.');
   // vocal chains go on audio tracks only: VOX TUNE corrects a recorded or monitored voice
   const audio=track?.type==='audio',vocal=producerVocalInfo(chosen.code);
   for(const [role,info] of Object.entries(PRODUCER_VOCAL_ROLES))row(info.label,producerVocalChain(chosen.code,role),'vox-'+role,()=>onMix(producerVocalId(chosen.code,role)),audio,audio?'Remplace les inserts de '+track.name+' · VOX TUNE : '+vocal.tune:'Sélectionne d’abord une piste audio.');
   row('Master',chosen.master,'master',()=>onMaster(producerMasterId(chosen.code)),true,'Remplace la chaîne Master de la session');
   if(onKit&&onTempo){
    // The whole bank at once, and the tempo its phrases were written for.
    const groove=producerGroove(chosen.code),start=node('div',null,'instru-producer-start');
    const kit=button('+ Charger le kit · '+chosen.patches.length+' pistes mixées',()=>onKit(chosen.code),'content-add');kit.dataset.producerKit=chosen.code;kit.title='Ajoute tous les sons de la banque, chacun avec sa phrase et sa chaîne de mix, en une seule annulation';
    const tempo=button('Régler le tempo à '+groove.bpm+' BPM',()=>onTempo(groove.bpm),'outline-btn');tempo.dataset.producerTempo=String(groove.bpm);tempo.disabled=bpm===groove.bpm;
    if(onDemo){const demo=button('▶ Ouvrir la prod démo',()=>{},'outline-btn');demo.dataset.producerDemo=chosen.code;demo.title='Ouvre un instrumental complet de la banque dans un nouveau projet ; le projet en cours reste dans Mes projets';start.append(demo);}
    start.prepend(kit,tempo);start.append(node('span','Phrases en '+groove.key+', écrites pour '+groove.bpm+' BPM'+(bpm===groove.bpm?' (tempo actuel).':' — session à '+bpm+' BPM.')));
    mix.append(start);
   }
   mix.append(list,node('p','« + Piste mixée » ajoute un son avec la chaîne de son rôle. Les réglages des chaînes d’instruments et du master sont aussi des presets « '+chosen.code+' / … » dans chaque plugin. Les chaînes vocales s’appliquent à une piste audio ; VOX TUNE y est réglé sur '+vocal.tune+' ('+vocal.character+').','instru-producer-note'));
   group.append(mix);
  }
  intro.append(group);
 }
 root.append(intro);
 for(const patch of matches.slice(state.page*12,state.page*12+12)){
  const def=INSTRUMENTS[patch.type],card=node('article',null,'content-card instru-sound-card');card.dataset.instruSound=patch.id;card.style.setProperty('--card-color',def.color);
  card.append(node('div',patch.category+' · '+def.name,'content-card-type'),node('h3',patch.name),node('p',patch.description),node('small',patch.tags,'instru-sound-tags'));
  const actions=node('div',null,'content-card-actions');
  const preview=button('▶ Écouter',async()=>{const token=++audition;status.textContent='Chargement · '+patch.name;await onPreview(patch.id);if(status.isConnected&&token===audition)status.textContent='Écoute · '+patch.name+' · '+def.name;});preview.dataset.instruPreview=patch.id;
  const add=button('+ Ajouter piste',()=>onAdd(patch.id),'content-add');add.dataset.instruAdd=patch.id;
  const apply=button('Appliquer',()=>onApply(patch.id));apply.dataset.instruApply=patch.id;apply.disabled=track?.type!==patch.type;apply.title=apply.disabled?'Sélectionne une piste '+def.name+' ou ajoute une piste.':'Appliquer à '+track.name;
  actions.append(preview,add,apply);
  if(patch.bank&&onAddMixed){const mixed=button('+ Piste mixée',()=>onAddMixed(patch.id),'content-add');mixed.dataset.instruAddMixed=patch.id;mixed.title='Ajoute la piste avec la chaîne de mix « '+PRODUCER_ROLES[patch.role].label+' » de la banque';actions.append(mixed);}
  card.append(actions);root.append(card);
 }
 if(!matches.length)root.append(node('p','Aucun son trouvé. Essaie « harpe », « flûte », « supersaw », « pluck », « 808 » ou « WL VANGUARD ».','bank-empty'));
 const pager=node('nav',null,'instru-bank-pager');pager.setAttribute('aria-label','Pages de la banque Instru');
 const move=delta=>{onStop();state.page+=delta;renderInstruBank({root,results,search,category,bank,track,onPreview,onStop,onAdd,onApply,onBank,onAddMixed,onMix,onMaster,onKit,onTempo,onDemo,bpm});root.scrollTop=0;};
 const back=button('Précédent',()=>move(-1)),next=button('Suivant',()=>move(1));back.disabled=state.page===0;next.disabled=state.page===total-1;back.dataset.instruPage='previous';next.dataset.instruPage='next';
 pager.append(back,node('span','Page '+(state.page+1)+' / '+total),next);root.append(pager);
}
