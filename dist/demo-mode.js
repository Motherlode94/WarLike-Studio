import {noteIgnored} from './ignored-errors.js';
// Mode démo (vidéo) — for screen recordings and live demos, like the keystroke overlays
// screencast tools add: every shortcut and every clicked control is shown as a short
// caption at the bottom of the screen, and floating notices are hidden. Ctrl+Maj+D or
// Configuration > Mode démo. Display preference only (warlike.studio.demoMode.v1): it never
// touches the session, the audio or the saved projects.
const KEY='warlike.studio.demoMode.v1';
const KEY_NAMES={' ':'Espace',Enter:'Entrée',Escape:'Échap',Tab:'Tab',Backspace:'Retour',Delete:'Suppr',ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Home:'Début',End:'Fin',PageUp:'Pg↑',PageDown:'Pg↓'};
// What the main Studio shortcuts do (captions only; the shortcuts themselves are unchanged).
const ACTIONS={
 'Espace':'Lecture / Pause','Entrée':'Stop','R':'Enregistrer','M':'Marqueur','Tab':'Transitoire suivante','Maj+Tab':'Transitoire précédente','Alt+Tab':'Transitoire précédente',
 'Ctrl+Z':'Annuler','Ctrl+Maj+Z':'Rétablir','Ctrl+Y':'Rétablir','Ctrl+S':'Enregistrer le projet','Ctrl+C':'Copier le clip','Ctrl+V':'Coller le clip','Ctrl+X':'Couper le clip','Ctrl+D':'Dupliquer',
 'Suppr':'Supprimer','Retour':'Supprimer','←':'Nudge ←','→':'Nudge →','Ctrl+N':'Nouvelle session','Ctrl+O':'Ouvrir','Ctrl+Maj+D':'Mode démo','.':'Rappel de marqueur'
};
export function comboLabel(e){
 if(['Control','Shift','Alt','Meta','AltGraph','CapsLock'].includes(e.key))return null;
 const base=KEY_NAMES[e.key]??(e.key.length===1?e.key.toUpperCase():e.key);
 return [(e.ctrlKey||e.metaKey)&&'Ctrl',e.altKey&&'Alt',e.shiftKey&&e.key.length!==1&&'Maj',e.shiftKey&&e.key.length===1&&/[a-z]/i.test(e.key)&&'Maj',base].filter(Boolean).join('+');
}
export const actionFor=combo=>ACTIONS[combo]||ACTIONS[combo.replace(/^Maj\+(.)$/,'$1')]||'';
const controlLabel=el=>{const t=(el.getAttribute('aria-label')||el.title||el.textContent||'').replace(/\s+/g,' ').trim();return t.length>42?t.slice(0,40)+'…':t;};

export function installDemoMode({toast=()=>{}}={}){
 let on=false;try{on=localStorage.getItem(KEY)==='1';}catch(ignoredError){noteIgnored(ignoredError,'demo-mode · localStorage')}
 const tray=document.createElement('div');tray.className='demo-keys';tray.setAttribute('aria-hidden','true');document.body.append(tray);
 const badge=document.createElement('div');badge.className='demo-badge';badge.textContent='● DÉMO';badge.title='Mode démo actif · Ctrl+Maj+D pour quitter';badge.setAttribute('aria-hidden','true');document.body.append(badge);
 const apply=()=>{document.body.classList.toggle('demo-mode',on);tray.hidden=!on;badge.hidden=!on;};
 const show=(keys,action)=>{if(!on)return;const chip=document.createElement('div');chip.className='demo-key';chip.innerHTML='<b></b><span></span>';chip.querySelector('b').textContent=keys;chip.querySelector('span').textContent=action;tray.append(chip);while(tray.children.length>3)tray.firstElementChild.remove();setTimeout(()=>chip.classList.add('out'),1400);setTimeout(()=>chip.remove(),1800);};
 const set=value=>{on=!!value;try{localStorage.setItem(KEY,on?'1':'0');}catch(ignoredError){noteIgnored(ignoredError,'demo-mode · localStorage')}apply();toast(on?'Mode démo : raccourcis et clics affichés à l’écran, notices masquées. Ctrl+Maj+D pour quitter.':'Mode démo désactivé.');};
 document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.shiftKey&&(e.key==='D'||e.key==='d')){e.preventDefault();set(!on);if(on)show('Ctrl+Maj+D','Mode démo');return;}
  if(!on||e.repeat)return;
  const typing=e.target?.closest?.('input,textarea,[contenteditable=true]');if(typing&&!(e.ctrlKey||e.metaKey))return;
  const combo=comboLabel(e);if(combo)show(combo,actionFor(combo));
 },true);
 document.addEventListener('click',e=>{if(!on||e.detail===0)return;const el=e.target.closest?.('button,summary,[role=button],[data-view],[data-insert-slot],a');if(!el||el.closest('.demo-keys'))return;const label=controlLabel(el);if(label)show('🖱',label);},true);
 apply();
 return {toggle:()=>set(!on),set,get enabled(){return on;}};
}
