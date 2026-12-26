import {noteIgnored} from './ignored-errors.js';
// Studio connections, after Pro Tools' I/O Setup window (Input / Output / Bus pages) and a
// console patchbay:
// - Input: label the interface inputs ("Kick" instead of "IN 1"); the labels show in the
//   track input selectors. Stored in project.io.inputs; absent = default names.
// - Output: the Playback Engine output device (per browser, never in the session).
// - Bus: every bus with its sources (main outputs and sends, pre/post), its own output,
//   rename and "Print" (bounce the bus output to a new audio track).
// - Patchbay: one row per source, one column per destination; OUT sets the main output,
//   SEND adds/removes an aux send. Loops are refused, as in a real console.
import {routeAllowed,addAuxSend} from './studio-model.js';
import {encodeWav} from './wav.js';

export const OUTPUT_DEVICE_KEY='warlike.studio.outputDevice';
const DEFAULT_INPUTS={'1':'IN 1','2':'IN 2'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function inputLabel(project,channel){const v=project?.io?.inputs?.[channel];return typeof v==='string'&&v.trim()?v.trim().slice(0,24):DEFAULT_INPUTS[channel]||'IN '+channel;}
export function setInputLabel(project,channel,name){
  const v=String(name||'').trim().slice(0,24);
  if(!v||v===DEFAULT_INPUTS[channel]){if(project.io?.inputs){delete project.io.inputs[channel];if(!Object.keys(project.io.inputs).length)delete project.io.inputs;if(project.io&&!Object.keys(project.io).length)delete project.io;}return;}
  project.io??={};project.io.inputs??={};project.io.inputs[channel]=v;
}
export function normaliseIo(project){
  if(project.io===undefined)return project;
  if(!project.io||typeof project.io!=='object'){delete project.io;return project;}
  const inputs={};for(const k of ['1','2']){const v=project.io.inputs?.[k];if(typeof v==='string'&&v.trim())inputs[k]=v.trim().slice(0,24);}
  if(Object.keys(inputs).length)project.io={inputs};else delete project.io;
  return project;
}
export const buses=project=>project.tracks.filter(t=>t.type==='bus');
export function busSources(project,busId){
  const out=[];for(const t of project.tracks){if(t.id===busId)continue;if((t.output||'master')===busId)out.push({track:t,kind:'out'});for(const s of t.sends||[])if(s.target===busId)out.push({track:t,kind:'send',send:s});}
  return out;
}
// Patchbay cell: main output and/or send of `track` into `dest` ('master' or a bus id).
export function patchState(project,track,dest){
  const send=(track.sends||[]).findIndex(s=>s.target===dest);
  return {out:(track.output||'master')===dest,send:send>=0?track.sends[send]:null,letter:send>=0?String.fromCharCode(65+send):'',allowed:dest!==track.id&&routeAllowed(project.tracks,track.id,dest)};
}
export function setMainOutput(project,trackId,dest){const t=project.tracks.find(x=>x.id===trackId);if(!t||!routeAllowed(project.tracks,trackId,dest))return false;t.output=dest;return true;}
export function togglePatchSend(project,trackId,dest,idFactory){
  const t=project.tracks.find(x=>x.id===trackId);if(!t||dest==='master')return false;
  if((t.sends||[]).some(s=>s.target===dest)){t.sends=t.sends.filter(s=>s.target!==dest);return true;}
  return addAuxSend(project,trackId,dest,idFactory);
}

const kindName=t=>t.type==='bus'?'AUX':t.type==='audio'?'AUDIO':'INST';
export function installIoSetup(d){
  let tab='bus';
  const p=()=>d.project();
  async function outputs(){try{return (await navigator.mediaDevices?.enumerateDevices?.()||[]).filter(v=>v.kind==='audiooutput');}catch{return [];}}
  async function open(next=tab){
    tab=next;const project=p(),bs=buses(project),sinkSupported=typeof AudioContext!=='undefined'&&'setSinkId' in AudioContext.prototype;
    const current=(()=>{try{return localStorage.getItem(OUTPUT_DEVICE_KEY)||'';}catch{return '';}})();
    const tabs=`<nav class="io-tabs" role="tablist">${[['input','Entrées'],['output','Sorties'],['bus','Bus'],['patch','Patchbay']].map(([k,l])=>`<button type="button" role="tab" aria-selected="${tab===k}" class="${tab===k?'on':''}" data-io-tab="${k}">${l}</button>`).join('')}</nav>`;
    let body='';
    if(tab==='input'){
      const dev=project.audioSetup?.deviceLabel||project.audioSetup?.deviceId||'Entrée par défaut du système';
      body=`<p class="io-note">Interface : <b>${esc(dev)}</b> · réglée dans Enregistrement audio. Nomme tes entrées comme sur la console : le nom apparaît dans le sélecteur d’entrée des pistes.</p><table class="io-table"><thead><tr><th>Chemin</th><th>Nom</th><th>Format</th><th>Pistes</th></tr></thead><tbody>${['1','2'].map(c=>{const used=project.tracks.filter(t=>t.type==='audio'&&(t.recordInput||'1')===c);return `<tr><td class="io-path">${DEFAULT_INPUTS[c]}</td><td><input data-io-input="${c}" value="${esc(inputLabel(project,c))}" maxlength="24" aria-label="Nom de ${DEFAULT_INPUTS[c]}"></td><td>Mono</td><td>${used.map(t=>`<span class="io-chip" style="--chip:${esc(t.color)}">${esc(t.name)}</span>`).join('')||'<small>—</small>'}</td></tr>`;}).join('')}<tr><td class="io-path">IN 1–2</td><td>${esc(inputLabel(project,'1'))} + ${esc(inputLabel(project,'2'))}</td><td>Stéréo</td><td><small>Prise stéréo : Enregistrement audio › Canal Stéréo</small></td></tr></tbody></table>`;
    }else if(tab==='output'){
      const list=sinkSupported?await outputs():[];
      body=`<p class="io-note">Comme le Playback Engine de Pro Tools : la sortie MASTER 1–2 part vers le périphérique choisi. Réglage propre à ce navigateur, jamais enregistré dans le projet.</p><table class="io-table"><thead><tr><th>Chemin</th><th>Périphérique</th><th>Alimenté par</th></tr></thead><tbody><tr><td class="io-path">MASTER 1–2</td><td>${sinkSupported?`<select data-io-output aria-label="Périphérique de sortie"><option value="">Sortie par défaut du système</option>${list.filter(v=>v.deviceId&&v.deviceId!=='default'&&v.deviceId!=='communications').map(v=>`<option value="${esc(v.deviceId)}" ${v.deviceId===current?'selected':''}>${esc(v.label||'Sortie '+v.deviceId.slice(0,6))}</option>`).join('')}</select>`:'<small>Ce navigateur ne permet pas de choisir la sortie (sortie système).</small>'}</td><td>${project.tracks.filter(t=>(t.output||'master')==='master').length} piste(s) · rack Master</td></tr></tbody></table>`;
    }else if(tab==='bus'){
      body=`<p class="io-note">Chaque bus interne : qui l’alimente (sorties principales et envois), où il sort. « Imprimer » enregistre la sortie du bus sur une nouvelle piste audio (bounce to track).</p><table class="io-table"><thead><tr><th></th><th>Bus</th><th>Sources</th><th>Sortie</th><th></th></tr></thead><tbody>${bs.map(b=>{const src=busSources(project,b.id);return `<tr><td><i class="io-swatch" style="background:${esc(b.color)}"></i></td><td><input data-io-bus-name="${esc(b.id)}" value="${esc(b.name)}" maxlength="60" aria-label="Nom du bus"></td><td>${src.map(s=>`<span class="io-chip ${s.kind==='send'?'send':''}" style="--chip:${esc(s.track.color)}" title="${s.kind==='send'?'Envoi '+(s.send.pre?'pré':'post')+'-fader · '+s.send.level.toFixed(1)+' dB':'Sortie principale'}">${esc(s.track.name)}${s.kind==='send'?` <b>${s.send.pre?'PRE':'POST'}${s.send.enabled?'':' · OFF'}</b>`:''}</span>`).join('')||'<small>Aucune source</small>'}</td><td><select data-route-output="${esc(b.id)}" aria-label="Sortie de ${esc(b.name)}"><option value="master">MASTER 1–2</option>${bs.filter(x=>x.id!==b.id&&routeAllowed(project.tracks,b.id,x.id)).map(x=>`<option value="${esc(x.id)}" ${b.output===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></td><td><button type="button" class="outline-btn" data-io-print="${esc(b.id)}" ${src.length?'':'disabled'}>Imprimer</button></td></tr>`;}).join('')||'<tr><td colspan="5"><small>Aucun bus. Crée-en un pour grouper ou envoyer vers un effet.</small></td></tr>'}</tbody></table><div class="io-actions"><button type="button" class="primary-btn" data-io-new-bus>+ Nouveau bus</button></div>`;
    }else{
      const dests=[{id:'master',name:'MASTER',color:'#d1cca1'},...bs];
      body=`<p class="io-note"><b>OUT</b> : sortie principale (une seule par piste). <b>SEND</b> : envoi auxiliaire post-fader à −12 dB, réglable ensuite (A–H, huit maximum). Les cases grisées créeraient une boucle.</p><div class="io-patch-wrap"><table class="io-patch"><thead><tr><th>Source</th>${dests.map(x=>`<th style="--chip:${esc(x.color)}"><span>${esc(x.name)}</span></th>`).join('')}</tr></thead><tbody>${project.tracks.map(t=>`<tr><th style="--chip:${esc(t.color)}"><small>${kindName(t)}</small> ${esc(t.name)}</th>${dests.map(x=>{if(x.id===t.id)return '<td class="io-self">—</td>';const s=patchState(project,t,x.id);return `<td class="${s.allowed?'':'io-blocked'}"><button type="button" class="io-out ${s.out?'on':''}" data-io-patch-out="${esc(t.id)}:${esc(x.id)}" ${s.allowed?'':'disabled'} aria-pressed="${s.out}" title="Sortie principale de ${esc(t.name)} vers ${esc(x.name)}">OUT</button>${x.id==='master'?'':`<button type="button" class="io-send ${s.send?'on':''} ${s.send?.pre?'pre':''}" data-io-patch-send="${esc(t.id)}:${esc(x.id)}" ${s.allowed||s.send?'':'disabled'} aria-pressed="${!!s.send}" title="${s.send?'Envoi '+s.letter+' · '+(s.send.pre?'pré':'post')+'-fader · '+s.send.level.toFixed(1)+' dB — clic pour retirer':'Créer un envoi vers '+esc(x.name)}">${s.send?s.letter:'SEND'}</button>`}</td>`;}).join('')}</tr>`).join('')}</tbody></table></div><div class="io-actions"><button type="button" class="outline-btn" data-io-new-bus>+ Nouveau bus</button></div>`;
    }
    d.modal('Configuration E/S',`<div class="io-setup">${tabs}${body}</div>`,'WARLIKE / CONFIGURATION');
    const root=document.querySelector('.io-setup');
    root.querySelectorAll('[data-io-tab]').forEach(b=>b.onclick=()=>open(b.dataset.ioTab));
    root.querySelectorAll('[data-io-input]').forEach(i=>i.onchange=()=>{d.checkpoint();setInputLabel(p(),i.dataset.ioInput,i.value);d.changed(true);setTimeout(()=>open('input'),0);});
    root.querySelector('[data-io-output]')?.addEventListener('change',e=>{try{if(e.target.value)localStorage.setItem(OUTPUT_DEVICE_KEY,e.target.value);else localStorage.removeItem(OUTPUT_DEVICE_KEY);}catch(ignoredError){noteIgnored(ignoredError,'io-setup · localStorage')}const ctx=d.engine().ctx;if(ctx?.setSinkId)ctx.setSinkId(e.target.value||'').then(()=>d.toast('Sortie MASTER 1–2 changée.')).catch(error=>d.toast('Sortie indisponible : '+error.message));});
    root.querySelectorAll('[data-io-bus-name]').forEach(i=>i.onchange=()=>{const b=p().tracks.find(t=>t.id===i.dataset.ioBusName);if(!b)return;d.checkpoint();b.name=i.value.trim().slice(0,60)||b.name;d.changed(true);setTimeout(()=>open('bus'),0);});
    root.querySelectorAll('[data-route-output]').forEach(s=>s.addEventListener('change',()=>setTimeout(()=>open('bus'),0)));
    root.querySelectorAll('[data-io-new-bus]').forEach(b=>b.onclick=()=>{d.checkpoint();const t=d.addTrack('bus',false);t.name='BUS '+buses(p()).length;d.changed(true);open(tab);});
    root.querySelectorAll('[data-io-patch-out]').forEach(b=>b.onclick=()=>{const [id,dest]=b.dataset.ioPatchOut.split(':');const t=p().tracks.find(x=>x.id===id);if(!t||(t.output||'master')===dest)return;d.checkpoint();if(!setMainOutput(p(),id,dest))return d.toast('Ce routage créerait une boucle audio.');d.changed(true);open('patch');});
    root.querySelectorAll('[data-io-patch-send]').forEach(b=>b.onclick=()=>{const [id,dest]=b.dataset.ioPatchSend.split(':');d.checkpoint();if(!togglePatchSend(p(),id,dest,d.uid))return d.toast('Envoi impossible : huit maximum, sans doublon ni boucle audio.');d.changed(true);open('patch');});
    root.querySelectorAll('[data-io-print]').forEach(b=>b.onclick=()=>print(b.dataset.ioPrint,b));
  }
  async function print(busId,button){
    const bus=p().tracks.find(t=>t.id===busId);if(!bus)return;if(d.busy())return d.toast('Termine la prise avant d’imprimer.');
    button.disabled=true;d.toast('Impression de '+bus.name+' · calcul hors temps réel de toute la session…');
    try{
      const engine=d.engine();await engine.init();
      const buffer=await engine.renderRange({captureId:bus.id,preFader:false,tail:false,sampleRate:engine.ctx?.sampleRate===48000?48000:44100}),audioId=d.uid();
      d.assets().set(audioId,{name:bus.name+' · print',buffer,data:encodeWav(buffer,{bits:32})});
      d.checkpoint();const t=d.addTrack('audio',false);t.name=(bus.name+' PRINT').slice(0,60);t.clips=[{id:d.uid(),name:bus.name+' · print',start:0,length:p().bars,audioId}];
      // The print is a copy of what was heard: mute it so the mix does not double.
      t.mute=true;d.changed(true);d.toast(t.name+' créé (muet) · la source reste en place.');open('bus');
    }catch(error){d.toast('Impression impossible : '+error.message);button.disabled=false;}
  }
  return {open};
}

// Track input selectors in the mixer show the input names.
export function labelInputSelectors(root,project){
  root?.querySelectorAll('select[data-record-input] option').forEach(o=>{if(o.value==='1'||o.value==='2')o.textContent=inputLabel(project,o.value);});
}
