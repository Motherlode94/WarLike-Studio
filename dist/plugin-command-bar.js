import {findPluginControl} from './plugin-window-dom.js';
import {groupFactoryPresetOptions,mountPluginPresetBrowser} from './plugin-preset-browser.js';

// Move the existing functional controls; listeners and per-window IDs survive.
export function mountPluginCommandBar({root,body,panel,trackName,slot,canUndo,canRedo,undo,redo,canEdit,levelMatch=null}){
  const element=(tag,className,text)=>{const node=document.createElement(tag);node.className=className;if(text)node.textContent=text;return node;};
  const bar=element('section','plugin-command-bar');bar.setAttribute('aria-label','Commandes du plugin');
  const owner=element('span','plugin-command-owner',trackName+' · '+slot);owner.title=owner.textContent;
  const primary=element('div','plugin-command-primary'),actions=element('div','plugin-command-actions');
  const presets=panel.querySelector('.suite-preset-bar');
  groupFactoryPresetOptions(findPluginControl(panel,'suitePreset'));
  primary.append(owner,presets);bar.append(primary,actions);
  // Réglage studio (type / genre presets measured on the track) stays in view, right under the transport of the plug-in.
  const studio=panel.querySelector('.studio-setting-bar');if(studio)bar.append(studio);
  const control=name=>findPluginControl(panel,name);
  for(const name of ['pluginPresetPrevious','pluginPresetNext']){
    const button=control(name);button.setAttribute('aria-label',button.textContent.trim());button.title=button.textContent.trim();button.textContent=name==='pluginPresetPrevious'?'←':'→';actions.append(button);
  }
  panel.querySelector('[aria-label="Parcourir les presets d’usine"]')?.remove();
  const bypass=panel.querySelector('.float-bypass');if(bypass)actions.append(bypass);
  for(const name of ['pluginCompareA','pluginCompareB']){const button=control(name);if(button){button.title='Réglage '+name.at(-1)+' de cet insert';actions.append(button);}}
  // Écoute à niveau égal : compare l'effet actif/contourné sans l'avantage du volume.
  if(levelMatch){
    const match=element('button','outline-btn plugin-level-match','= Niveau');match.type='button';match.dataset.pluginLevelMatch='';
    match.title='Écoute à niveau égal : compense automatiquement le gain de cet effet pour comparer le son et non le volume (écoute seulement, rien n’est enregistré ni exporté)';
    const paint=state=>{match.setAttribute('aria-pressed',String(state.on));match.textContent=state.on?'= Niveau '+(state.db>=0?'+':'')+state.db.toFixed(1)+' dB':'= Niveau';};
    paint(levelMatch.get());match.onclick=()=>paint(levelMatch.set(match.getAttribute('aria-pressed')!=='true'));
    const timer=setInterval(()=>{if(!match.isConnected){clearInterval(timer);return;}if(match.getAttribute('aria-pressed')==='true')paint(levelMatch.get());},300);
    actions.append(match);
  }
  const more=element('details','plugin-command-more'),summary=element('summary','','Plus'),menu=element('div','plugin-command-menu');
  more.append(summary,menu);
  const comparisonCopy=control('pluginCompareCopy');if(comparisonCopy)menu.append(comparisonCopy);
  panel.querySelector('[aria-label="Comparaison des réglages de ce plugin"]')?.remove();
  const historyButton=(direction,label,callback,enabled)=>{
    const button=element('button','outline-btn',label);button.type='button';button.dataset.pluginHistory=direction;
    button.title=label+' la dernière modification de ce plugin uniquement';button.setAttribute('aria-label',button.title);button.disabled=!enabled;button.onclick=callback;actions.append(button);
  };
  historyButton('undo','Annuler',undo,canUndo);historyButton('redo','Rétablir',redo,canRedo);
  // Compact host bar: arrows for undo / redo, the full wording stays in the tooltip and for screen readers.
  for(const [direction,symbol] of [['undo','↶'],['redo','↷']]){const b=actions.querySelector('[data-plugin-history="'+direction+'"]');if(b)b.textContent=symbol;}
  menu.append(control('resetPlugin'));
  const library=element('details','plugin-preset-library'),libraryTitle=element('summary','','Mes presets et racks');library.append(libraryTitle);
  for(const section of [...panel.querySelectorAll(':scope > .suite-ab-controls,:scope > .suite-rack-actions')])library.append(section);
  panel.append(library);
  const libraryButton=element('button','outline-btn','Mes presets et racks');libraryButton.type='button';
  libraryButton.onclick=()=>{more.open=false;library.open=true;library.scrollIntoView({block:'nearest'});libraryTitle.focus();};menu.append(libraryButton);actions.append(more);
  mountPluginPresetBrowser({root,bar,panel:body});
  // The visible controls cannot change parameters during capture or finalization.
  for(const type of ['click','change'])bar.addEventListener(type,event=>{if(event.target.closest('button,select')&&!canEdit()){event.preventDefault();event.stopImmediatePropagation();}},true);
  bar.addEventListener('keydown',event=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','Enter',' '].includes(event.key)&&event.target.matches('button,select')&&!canEdit()){event.preventDefault();event.stopImmediatePropagation();}},true);
  more.addEventListener('keydown',event=>{if(event.key==='Escape'&&more.open){more.open=false;summary.focus();event.preventDefault();event.stopPropagation();}});
  panel.querySelector('.plugin-window-meta > strong')?.remove();
  // Dedicated plugin editor: never embed another plugin, channel rack,
  // or insert browser inside this floating window. The mixer and track
  // inspector remain the owners of the full insert chain.
  const surface=element('div','plugin-command-surface');
  surface.append(panel);
  body.replaceChildren(bar,surface);
  root.dataset.commandBar='common';
}
