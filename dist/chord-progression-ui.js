// Chord Progression tool window, laid out like FL Studio's (piano roll > Tools):
// top panel (Play, Generate: Rework / Start over, Count, Octave, Length,
// Conventional ↔ Adventurous), chord viewer (blocks with name + inversion dots,
// letters / Roman numerals, right-click menu), presets panel (by feeling, Random,
// Type in progression) and Performance panel (Arp, Chop, Humanize, Bassline). Accept
// writes the result as normal notes; nothing is changed until then.
import {FEELINGS,VOICINGS,QUALITIES,generateProgression,parseProgression,chordLabel,chordPitches,progressionNotes,alternatives,diatonicChord,makeChord} from './chord-progression.js';
import {openContextMenu,action,group} from './context-menus.js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEYS=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
let dialog=null,state=null;

export function openChordTool(o){
  // o: {track, clip, key, scale, engine, bpm, maxBars, onAccept(notes,{replace,bars}), toast}
  const scale=o.scale==='major'?'major':'minor';
  state={...(state||{count:4,octave:4,length:16,adventure:.3,names:'letters',perf:'none',arpDir:'up',arpRate:2,chopRate:4,humanize:0,bassline:false,replace:true,selected:0,feeling:'Sombre / trap'}),o,key:o.key,scale};
  if(!state.chords||state.chordsKey!==o.key+scale){state.chords=generateProgression({key:o.key,scale,count:state.count,adventure:state.adventure});state.chordsKey=o.key+scale;}
  if(!dialog){dialog=document.createElement('dialog');dialog.className='chord-tool';document.body.append(dialog);dialog.addEventListener('close',()=>stopPlay());}
  render();if(!dialog.open)dialog.show();
}

let playTimers=[];
function stopPlay(){playTimers.forEach(clearTimeout);playTimers=[];dialog?.querySelector('[data-ct-play]')?.classList.remove('on');}
function previewChord(chord){const o=state.o;for(const m of chordPitches(chord,state.octave))o.engine.preview(o.track.type,m,o.track.id,.7);}
function play(){
  if(playTimers.length){stopPlay();return;}
  const o=state.o,stepMs=60000/o.bpm/4,notes=progressionNotes(state.chords,options());
  dialog.querySelector('[data-ct-play]')?.classList.add('on');
  for(const n of notes)playTimers.push(setTimeout(()=>o.engine.preview(o.track.type,n.midi,o.track.id,n.velocity),n.step*stepMs));
  state.chords.forEach((_,i)=>playTimers.push(setTimeout(()=>highlight(i),i*state.length*stepMs)));
  playTimers.push(setTimeout(()=>{stopPlay();highlight(-1);},state.chords.length*state.length*stepMs+200));
}
function highlight(i){dialog.querySelectorAll('.ct-chord').forEach((b,k)=>b.classList.toggle('playing',k===i));}
function options(){return {octave:state.octave,length:state.length,bassline:state.bassline,humanize:state.humanize,arp:state.perf==='arp'?{dir:state.arpDir,rate:state.arpRate}:null,chop:state.perf==='chop'?{rate:state.chopRate}:null};}

function render(){
  const s=state,o=s.o,total=s.chords.length*s.length,bars=Math.ceil(total/16);
  const lengths=[[4,'1 temps'],[8,'2 temps'],[16,'1 mesure'],[32,'2 mesures'],[64,'4 mesures']];
  const viewer=s.chords.map((c,i)=>`<button type="button" class="ct-chord ${i===s.selected?'selected':''} ${c.locked?'locked':''}" data-ct-chord="${i}" style="flex:${s.length}" title="Clic : écouter · clic droit : options"><strong>${esc(chordLabel(c,s.key,s.scale,s.names))}</strong><small>${esc(s.names==='roman'?chordLabel(c,s.key,s.scale,'letters'):chordLabel(c,s.key,s.scale,'roman'))}</small><span class="ct-inv" aria-label="Renversement ${c.inversion||0}">${[0,1,2].map(k=>`<i class="${k<(c.inversion||0)?'on':''}"></i>`).join('')}</span>${c.locked?'<em class="ct-lock" aria-label="Verrouillé">🔒</em>':''}${c.voicing&&c.voicing!=='block'?`<em class="ct-voicing">${esc(VOICINGS.find(v=>v[0]===c.voicing)?.[1]||'')}</em>`:''}</button>`).join('');
  dialog.innerHTML=`<header class="ct-head"><div><span class="ct-eyebrow">PIANO ROLL › OUTILS</span><h2>Progression d’accords</h2><small>${esc(o.track.name)} · ${KEYS[s.key]} ${s.scale==='major'?'majeur':'mineur'} (tonalité du piano roll)</small></div><button type="button" class="ct-close" data-ct-close aria-label="Fermer">×</button></header>
  <section class="ct-top" aria-label="Génération">
   <button type="button" class="ct-play" data-ct-play aria-label="Écouter la progression">▶</button>
   <div class="ct-gen"><span>GÉNÉRER</span><button type="button" data-ct-rework title="Rework : régénère les accords non verrouillés">Retravailler</button><button type="button" data-ct-restart title="Start over : nouvelle progression (verrous conservés)">Recommencer</button></div>
   <label>Nombre<input type="number" min="1" max="16" value="${s.count}" data-ct-count></label>
   <label>Octave<input type="number" min="1" max="7" value="${s.octave}" data-ct-octave></label>
   <label>Longueur<select data-ct-length>${lengths.map(([v,l])=>`<option value="${v}" ${v===s.length?'selected':''}>${l}</option>`).join('')}</select></label>
   <label class="ct-slider"><span>Conventionnel</span><input type="range" min="0" max="1" step=".05" value="${s.adventure}" data-ct-adventure aria-label="Conventionnel à aventureux"><span>Aventureux</span></label>
  </section>
  <section class="ct-viewer-wrap"><div class="ct-viewer-bar"><span>${s.chords.length} accords · ${bars} mesure${bars>1?'s':''}</span><div class="ct-names" role="group" aria-label="Noms"><button type="button" class="${s.names==='letters'?'on':''}" data-ct-names="letters">Lettres</button><button type="button" class="${s.names==='roman'?'on':''}" data-ct-names="roman">Chiffres romains</button></div></div><div class="ct-viewer">${viewer}</div></section>
  <div class="ct-panels">
   <section class="ct-presets"><h3>Préréglages</h3><div class="ct-feelings">${Object.keys(FEELINGS).map(f=>`<button type="button" class="${f===s.feeling?'on':''}" data-ct-feeling="${esc(f)}">${esc(f)}</button>`).join('')}</div><div class="ct-preset-list">${FEELINGS[s.feeling].map((p,i)=>`<button type="button" data-ct-preset="${i}">${esc(p.join(' – '))}</button>`).join('')}<button type="button" data-ct-random>🎲 Aléatoire</button></div>
    <form class="ct-type" data-ct-type><label for="ctTyped">Taper une progression</label><div><input id="ctTyped" placeholder="vi IV I V  ou  Am | F | C | G" autocomplete="off"><button type="submit">OK</button></div><small>Lettres (Am7, F#m7b5, C/E) ou chiffres romains (i, bVII, V7, ii9). Séparateurs : | - , espace.</small></form></section>
   <section class="ct-perf"><h3>Performance</h3><div class="ct-perf-modes">${[['none','Accords tenus'],['arp','Arp'],['chop','Chop']].map(([v,l])=>`<button type="button" class="${s.perf===v?'on':''}" data-ct-perf="${v}">${l}</button>`).join('')}</div>
    ${s.perf==='arp'?`<label>Sens<select data-ct-arpdir><option value="up" ${s.arpDir==='up'?'selected':''}>Montant</option><option value="down" ${s.arpDir==='down'?'selected':''}>Descendant</option><option value="updown" ${s.arpDir==='updown'?'selected':''}>Montant-descendant</option></select></label><label>Vitesse<select data-ct-arprate>${[[1,'1/16'],[2,'1/8'],[4,'1/4']].map(([v,l])=>`<option value="${v}" ${v===s.arpRate?'selected':''}>${l}</option>`).join('')}</select></label>`:''}
    ${s.perf==='chop'?`<label>Découpe<select data-ct-choprate>${[[2,'1/8'],[4,'1/4'],[8,'1/2']].map(([v,l])=>`<option value="${v}" ${v===s.chopRate?'selected':''}>${l}</option>`).join('')}</select></label>`:''}
    <label>Humaniser (vélocité)<input type="range" min="0" max="1" step=".1" value="${s.humanize}" data-ct-humanize></label>
    <label class="ct-check"><input type="checkbox" ${s.bassline?'checked':''} data-ct-bass> Basse : fondamentale une octave en dessous</label></section>
  </div>
  <footer class="ct-foot"><label class="ct-check"><input type="checkbox" ${s.replace?'checked':''} data-ct-replace> Remplacer les notes du clip</label><span>${total>(o.clip.patternSteps||32)?'Le pattern passera à '+bars+' mesure'+(bars>1?'s':'')+'.':''}</span><button type="button" class="outline-btn" data-ct-close>Annuler</button><button type="button" class="primary-btn" data-ct-accept>Accepter</button></footer>`;
  bind();
}

// Start over: a new progression, locked chords stay. Rework: keep the progression and
// rewrite about half of the unlocked chords, so the result stays close to the original.
function regenerate(restart){const s=state;const fresh=generateProgression({key:s.key,scale:s.scale,count:s.count,adventure:s.adventure,previous:s.chords});
  s.chords=restart?fresh:s.chords.map((c,i)=>c.locked||Math.random()<.5?c:fresh[i]);s.selected=Math.min(s.selected,s.chords.length-1);render();}
function setCount(n){const s=state;n=Math.max(1,Math.min(16,n));if(n<s.chords.length)s.chords=s.chords.slice(0,n);else{const more=generateProgression({key:s.key,scale:s.scale,count:n,adventure:s.adventure,previous:s.chords});s.chords=[...s.chords,...more.slice(s.chords.length)];}s.count=n;render();}

function bind(){
  const s=state,q=sel=>dialog.querySelector(sel),all=sel=>dialog.querySelectorAll(sel);
  all('[data-ct-close]').forEach(b=>b.onclick=()=>dialog.close());
  q('[data-ct-play]').onclick=play;
  q('[data-ct-rework]').onclick=()=>regenerate(false);
  q('[data-ct-restart]').onclick=()=>regenerate(true);
  q('[data-ct-count]').onchange=e=>setCount(Number(e.target.value)||4);
  q('[data-ct-octave]').onchange=e=>{s.octave=Math.max(1,Math.min(7,Number(e.target.value)||4));render();};
  q('[data-ct-length]').onchange=e=>{s.length=Number(e.target.value);render();};
  q('[data-ct-adventure]').onchange=e=>{s.adventure=Number(e.target.value);};
  all('[data-ct-names]').forEach(b=>b.onclick=()=>{s.names=b.dataset.ctNames;render();});
  all('[data-ct-feeling]').forEach(b=>b.onclick=()=>{s.feeling=b.dataset.ctFeeling;render();});
  all('[data-ct-preset]').forEach(b=>b.onclick=()=>{s.chords=parseProgression(FEELINGS[s.feeling][Number(b.dataset.ctPreset)].join(' '),s.key,s.scale);s.count=s.chords.length;s.selected=0;render();});
  q('[data-ct-random]').onclick=()=>{const list=Object.values(FEELINGS).flat(),p=list[Math.floor(Math.random()*list.length)];s.chords=parseProgression(p.join(' '),s.key,s.scale);s.count=s.chords.length;render();};
  q('[data-ct-type]').onsubmit=e=>{e.preventDefault();try{s.chords=parseProgression(q('#ctTyped').value,s.key,s.scale);s.count=s.chords.length;s.selected=0;render();}catch(error){s.o.toast?.(error.message);}};
  all('[data-ct-perf]').forEach(b=>b.onclick=()=>{s.perf=b.dataset.ctPerf;render();});
  q('[data-ct-arpdir]')?.addEventListener('change',e=>{s.arpDir=e.target.value;});
  q('[data-ct-arprate]')?.addEventListener('change',e=>{s.arpRate=Number(e.target.value);});
  q('[data-ct-choprate]')?.addEventListener('change',e=>{s.chopRate=Number(e.target.value);});
  q('[data-ct-humanize]').onchange=e=>{s.humanize=Number(e.target.value);};
  q('[data-ct-bass]').onchange=e=>{s.bassline=e.target.checked;};
  q('[data-ct-replace]').onchange=e=>{s.replace=e.target.checked;render();};
  q('[data-ct-accept]').onclick=()=>{const notes=progressionNotes(s.chords,options()),total=s.chords.length*s.length;s.o.onAccept(notes,{replace:s.replace,bars:Math.min(s.o.maxBars||64,Math.ceil(total/16))});dialog.close();};
  all('[data-ct-chord]').forEach(b=>{
    const i=Number(b.dataset.ctChord);
    b.onclick=()=>{s.selected=i;all('.ct-chord').forEach((x,k)=>x.classList.toggle('selected',k===i));previewChord(s.chords[i]);};
    b.oncontextmenu=e=>{e.preventDefault();s.selected=i;menu(e,i);};
  });
}

function menu(e,i){
  const s=state,c=s.chords[i],set=patch=>{s.chords[i]={...c,...patch};render();previewChord(s.chords[i]);};
  const alts=alternatives(c,s.key,s.scale).map((a,k)=>action('alt'+k,chordLabel(a,s.key,s.scale,s.names),()=>set({root:a.root,quality:a.quality,degree:a.degree,accidental:a.accidental,letter:undefined})));
  openContextMenu(e,chordLabel(c,s.key,s.scale,s.names),[
    action('lock',c.locked?'Déverrouiller':'Verrouiller',()=>set({locked:!c.locked})),
    action('regen','Régénérer',()=>{const one=generateProgression({key:s.key,scale:s.scale,count:i+1,adventure:Math.max(.25,s.adventure),previous:s.chords.slice(0,i).map(x=>({...x,locked:true}))})[i];s.chords[i]={...one,locked:false};render();previewChord(s.chords[i]);},c.locked),
    group('alts','Alternatives',alts),
    action('passing','Ajouter un accord de passage',()=>{const next=s.chords[i+1]||s.chords[0],dom=makeChord((next.root+7)%12,'dom7');s.chords.splice(i+1,0,dom);s.count=s.chords.length;render();},s.chords.length>=16),
    group('inv','Renversement',[0,1,2].map(k=>action('inv'+k,['État fondamental','1er renversement','2e renversement'][k],()=>set({inversion:k}),c.inversion===k))),
    group('tr','Transposer',[action('up','Une octave plus haut',()=>set({transpose:(c.transpose||0)+1}),(c.transpose||0)>=2),action('down','Une octave plus bas',()=>set({transpose:(c.transpose||0)-1}),(c.transpose||0)<=-2)]),
    group('bass','Basse fixe',[action('nobass','Fondamentale',()=>set({bass:undefined}),c.bass===undefined),...(QUALITIES[c.quality]?.iv||[]).slice(1,3).map((iv,k)=>action('b'+k,'Sur '+KEYS[(c.root+iv)%12],()=>set({bass:(c.root+iv)%12})))]),
    group('voice','Voicing',VOICINGS.map(([v,l])=>action('v'+v,l,()=>set({voicing:v}),c.voicing===v))),
    action('del','Supprimer l’accord',()=>{s.chords.splice(i,1);s.count=s.chords.length;s.selected=Math.max(0,i-1);render();},s.chords.length<=1)
  ],{anchor:e.currentTarget});
}
