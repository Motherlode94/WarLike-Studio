import {noteIgnored} from './ignored-errors.js';
import {savedOutput} from './output-device.js';
// Sound card shortcut (F4 or the CARTE SON button of the transport).
// The browser lists every input and every output separately, with the system aliases
// ("Default - …", "Communications - …") repeated on top. Here they are folded back into
// sound cards: one row per card, its inputs and its outputs together. Choosing a row sets
// the recording input (project.audioSetup.deviceId) and the MASTER 1–2 output (per browser).
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ALIASES=new Set(['default','communications']);

// "Default - Microphone (2- Scarlett 2i2 USB) (1235:8210)" -> "Microphone (2- Scarlett 2i2 USB)"
export function cleanDeviceLabel(label){
  return String(label||'').replace(/^(default|par défaut|communications?)\s*[-–]\s*/i,'').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i,'').trim();
}
// "Microphone (2- Scarlett 2i2 USB)" -> "Scarlett 2i2 USB"; a label without brackets is already the card.
export function cardName(label){
  const clean=cleanDeviceLabel(label),open=clean.indexOf(' (');
  const inner=open>0&&clean.endsWith(')')?clean.slice(open+2,-1):clean;
  return inner.replace(/^\d+\s*-\s*/,'').trim()||clean;
}
const key=name=>name.toLowerCase().replace(/\s+/g,' ');

// devices: the result of enumerateDevices(). Returns {cards,needsPermission}.
// A card: {id,name,inputs:[{id,label}],outputs:[{id,label}],systemInput,systemOutput}.
export function groupSoundCards(devices){
  const audio=(devices||[]).filter(v=>v&&(v.kind==='audioinput'||v.kind==='audiooutput'));
  const real=audio.filter(v=>v.deviceId&&!ALIASES.has(v.deviceId) );
  const needsPermission=!real.some(v=>v.kind==='audioinput'&&v.label);
  // The "default" alias names the device the system currently uses.
  const system={audioinput:'',audiooutput:''};
  for(const v of audio)if(v.deviceId==='default'&&v.label)system[v.kind]=key(cleanDeviceLabel(v.label));
  const groups=new Map();
  for(const v of real){
    const name=cardName(v.label)||('Périphérique '+(v.kind==='audioinput'?'d’entrée':'de sortie')+' '+v.deviceId.slice(0,6)),id=v.groupId||(v.label?'name:'+key(name):v.deviceId);
    if(!groups.has(id))groups.set(id,{id,name,inputs:[],outputs:[],systemInput:false,systemOutput:false});
    const card=groups.get(id),list=v.kind==='audioinput'?card.inputs:card.outputs,label=cleanDeviceLabel(v.label)||name;
    if(list.some(x=>x.id===v.deviceId))continue;
    list.push({id:v.deviceId,label});
    if(system[v.kind]===key(label)){if(v.kind==='audioinput')card.systemInput=true;else card.systemOutput=true;}
  }
  // Some drivers give the inputs and the outputs of one interface two different groups:
  // join an input-only group and an output-only group that carry the same card name.
  const cards=[];
  for(const card of groups.values()){
    const twin=cards.find(c=>key(c.name)===key(card.name)&&((!c.inputs.length&&!card.outputs.length)||(!c.outputs.length&&!card.inputs.length)));
    if(twin){twin.inputs.push(...card.inputs);twin.outputs.push(...card.outputs);twin.systemInput||=card.systemInput;twin.systemOutput||=card.systemOutput;}
    else cards.push(card);
  }
  const full=c=>c.inputs.length&&c.outputs.length?0:1;
  cards.sort((a,b)=>full(a)-full(b)||a.name.localeCompare(b.name,'fr'));
  return {cards,needsPermission};
}
// Which card carries the current input (first) or, failing that, the current output.
export function currentCard(cards,{inputId='',outputId=''}={}){
  return cards.find(c=>inputId&&c.inputs.some(x=>x.id===inputId))||cards.find(c=>outputId&&c.outputs.some(x=>x.id===outputId))||null;
}
// What choosing `card` sets. A side the card does not have is left as it is (null).
export function cardSelection(card,{inputId='',outputId=''}={}){
  const pick=(list,current)=>list.length?(list.some(x=>x.id===current)?current:list[0].id):null;
  return {inputId:pick(card.inputs,inputId),outputId:pick(card.outputs,outputId)};
}
// True when the chosen input is no longer plugged in (only knowable once labels are visible).
export function inputMissing(cards,needsPermission,inputId){
  return !!inputId&&!needsPermission&&cards.length>0&&!cards.some(c=>c.inputs.some(x=>x.id===inputId));
}

export function installSoundCard(d){
  const $=id=>document.getElementById(id),button=$('soundCard'),media=()=>navigator.mediaDevices;
  const sinkSupported=()=>typeof AudioContext!=='undefined'&&'setSinkId' in AudioContext.prototype;
  const state=()=>({inputId:d.project()?.audioSetup?.deviceId||'',outputId:sinkSupported()?(d.engine().activeOutputDevice??savedOutput()):''});
  d.engine().onOutputStatus=message=>d.toast(message);
  async function scan(){
    if(!media()?.enumerateDevices)return {cards:[],needsPermission:false,unsupported:true};
    try{return groupSoundCards(await media().enumerateDevices());}catch(error){noteIgnored(error,'sound-card · enumerateDevices');return {cards:[],needsPermission:false,unsupported:true};}
  }
  function setInput(id){
    const project=d.project();if((project.audioSetup?.deviceId||'')===id)return;
    d.checkpoint();project.audioSetup={channel:'1',monitor:false,latencyMs:0,keepTakes:true,...project.audioSetup,deviceId:id};d.changed();
  }
  async function setOutput(id){
    if(!sinkSupported())return false;
    try{await d.engine().selectOutputDevice(id);return true;}
    catch(error){d.toast('Sortie indisponible : '+error.message);return false;}
  }
  async function refreshButton(found){
    if(!button)return;
    const {cards,needsPermission}=found||await scan(),now=state(),card=currentCard(cards,now),missing=inputMissing(cards,needsPermission,now.inputId);
    const name=missing?'Carte absente':card?card.name:'Système';
    button.querySelector('[data-sc-name]').textContent=name;button.classList.toggle('missing',missing);button.classList.toggle('named',missing||!!card);
    button.title=(missing?'La carte son choisie n’est plus branchée':'Carte son : '+(card?card.name:'celle du système'))+' — changer (F4)';
  }
  const isOpen=()=>$('modal').open&&!!document.querySelector('.sound-card');
  async function open(){
    if(d.busy())return d.toast('Termine la prise avant de changer de carte son.');
    const found=await scan(),{cards,needsPermission,unsupported}=found,now=state(),card=currentCard(cards,now),missing=inputMissing(cards,needsPermission,now.inputId);
    const count=(n,one,many)=>n+' '+(n>1?many:one);
    const row=(index,name,detail,on,badge)=>`<button type="button" class="sc-card ${on?'on':''}" data-sc-card="${index}" aria-pressed="${on}"><span class="sc-dot" aria-hidden="true"></span><span class="sc-text"><strong>${esc(name)}</strong><small>${detail}</small></span>${badge?`<em>${badge}</em>`:''}</button>`;
    const systemOn=!card&&!missing;
    const rows=row('system','Carte son du système','Entrée et sortie choisies dans les réglages son de l’ordinateur',systemOn,'')+cards.map((c,i)=>{
      const parts=[c.inputs.length?count(c.inputs.length,'entrée','entrées'):'pas d’entrée',c.outputs.length?count(c.outputs.length,'sortie','sorties'):'pas de sortie'];
      return row(i,c.name,parts.join(' · '),c===card,c.systemInput&&c.systemOutput?'entrée et sortie du système':c.systemInput?'entrée du système':c.systemOutput?'sortie du système':'');
    }).join('');
    const pickers=card?[['input','Entrée',card.inputs,now.inputId],['output','Sortie',card.outputs,now.outputId]].filter(([kind,,list])=>list.length>1&&(kind==='input'||sinkSupported())).map(([kind,label,list,current])=>`<label>${label} de ${esc(card.name)}<select data-sc-${kind}>${list.map(x=>`<option value="${esc(x.id)}" ${x.id===current?'selected':''}>${esc(x.label)}</option>`).join('')}</select></label>`).join(''):'';
    const notes=[
      unsupported?'<p class="sc-note warn">Ce navigateur ne donne pas la liste des périphériques audio.</p>':'',
      needsPermission?'<p class="sc-note warn">Le navigateur cache le nom des cartes son tant que le micro n’est pas autorisé.</p><button type="button" class="primary-btn" data-sc-allow>Autoriser le micro et afficher les cartes son</button>':'',
      savedOutput()!==now.outputId?'<p class="sc-note warn">La sortie préférée est indisponible : la sortie active est celle indiquée ci-dessous.</p>':'',
      missing?'<p class="sc-note warn">La carte son choisie pour cette session n’est plus branchée. Rebranche-la ou choisis-en une autre.</p>':'',
      !unsupported&&!sinkSupported()?'<p class="sc-note">Ce navigateur ne permet pas de choisir la sortie : le son part vers la sortie du système. Le choix règle l’entrée.</p>':''
    ].join('');
    d.modal('Carte son',`<div class="sound-card"><p class="sc-note">Un clic règle l’entrée d’enregistrement et la sortie d’écoute sur la même carte. Raccourci : <kbd>F4</kbd>.</p>${notes}<p class="sc-note">Sortie MASTER 1–2 : <strong>${esc(cards.flatMap(c=>c.outputs).find(x=>x.id===now.outputId)?.label||(now.outputId?'Périphérique sélectionné':'Système'))}</strong>${d.engine().ctx?'':' (à activer)'}</p><div class="sc-list" role="group" aria-label="Cartes son">${rows}</div>${pickers?`<div class="sc-pickers">${pickers}</div>`:''}<div class="sc-actions"><button type="button" class="outline-btn" data-sc-test>Tester la sortie</button><button type="button" class="outline-btn" data-sc-refresh>Actualiser</button><button type="button" class="outline-btn" data-sc-mic>Réglages micro…</button><button type="button" class="outline-btn" data-sc-io>Configuration E/S…</button></div></div>`,'WARLIKE / AUDIO');
    const root=document.querySelector('.sound-card');
    root.querySelectorAll('[data-sc-card]').forEach(b=>b.onclick=async()=>{
      root.querySelectorAll('button').forEach(button=>button.disabled=true);
      if(b.dataset.scCard==='system'){if(!sinkSupported()||await setOutput('')){setInput('');d.toast('Carte son du système.');}}
      else{
        const chosen=cards[Number(b.dataset.scCard)],pick=cardSelection(chosen,state());
        const outputOk=pick.outputId===null||!sinkSupported()||await setOutput(pick.outputId);
        if(!outputOk){await open();return;}
        if(pick.inputId!==null)setInput(pick.inputId);
        const done=[pick.inputId!==null?'entrée':'',pick.outputId!==null&&outputOk&&sinkSupported()?'sortie':''].filter(Boolean).join(' et ');
        d.toast(chosen.name+(done?' · '+done+' réglée'+(done.includes(' et ')?'s':''):'')+(pick.inputId===null?' · l’entrée ne change pas':''));
      }
      await open();
    });
    root.querySelector('[data-sc-input]')?.addEventListener('change',e=>{setInput(e.target.value);refreshButton();});
    root.querySelector('[data-sc-output]')?.addEventListener('change',async e=>{if(await setOutput(e.target.value))d.toast('Sortie MASTER 1–2 changée.');await open();});
    root.querySelector('[data-sc-allow]')?.addEventListener('click',async()=>{
      try{const stream=await media().getUserMedia({audio:true});stream.getTracks().forEach(t=>t.stop());await open();}
      catch(error){d.toast('Micro refusé : '+error.message);}
    });
    root.querySelector('[data-sc-test]').onclick=async()=>{try{await d.engine().testOutputDevice();d.toast('Signal de test envoyé à la sortie active.');}catch(error){d.toast('Test impossible : '+error.message);}};
    root.querySelector('[data-sc-refresh]').onclick=()=>open();
    root.querySelector('[data-sc-mic]').onclick=()=>d.openRecordingSettings();
    root.querySelector('[data-sc-io]').onclick=()=>d.openIoSetup();
    (root.querySelector('.sc-card.on')||root.querySelector('.sc-card'))?.focus();
    refreshButton(found);
  }
  button?.addEventListener('click',()=>open());button?.addEventListener('pointerenter',()=>refreshButton());
  document.addEventListener('keydown',e=>{
    if(e.key!=='F4'||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.defaultPrevented)return;
    e.preventDefault();if(e.repeat)return;
    if(isOpen())$('modal').close();else if(!$('modal').open)open();
  });
  // A card plugged in or removed: keep the button and the open list true.
  media()?.addEventListener?.('devicechange',async()=>{await d.engine().refreshOutputDevice();if(isOpen())open();else refreshButton();});
  return {open,refresh:()=>refreshButton()};
}
