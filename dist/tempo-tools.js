// Tempo tools: Tap Tempo (TAP button beside BPM, or Alt+T) and Detect Tempo on an audio clip
// (clip menu "Détecter le tempo…"), as in FL Studio's tap / Detect tempo and the tempo
// analysis of Ableton Live and Pro Tools. Applying a tempo goes through the normal BPM field,
// so every existing guard (recording, frozen tracks, session length) still applies.
import {analyseHarmony} from './key-detect.js';
export const TAP_RESET_SECONDS=2;
// Average interval of the last taps (up to 8); a pause longer than 2 s starts a new count.
export function tapTempo(taps,now){
  const list=taps.length&&now-taps[taps.length-1]>TAP_RESET_SECONDS?[now]:[...taps,now].slice(-8);
  if(list.length<2)return {taps:list,bpm:null};
  const span=(list[list.length-1]-list[0])/(list.length-1);
  return {taps:list,bpm:Math.round(60/span*10)/10};
}

// Onset-strength envelope (10 ms hops, half-wave rectified log-energy rise), then an
// autocorrelation over 60–200 BPM weighted by a broad log-normal prior centred on 120 BPM
// (the usual tempo-estimation approach). Returns the best tempo plus the half/double
// candidates so the user can pick the musical one (trap at 70 vs 140, etc.).
export function detectTempo(channels,sampleRate,{from=0,to=Infinity,min=60,max=200}={}){
  const n=channels[0]?.length||0,a=Math.max(0,Math.floor(from*sampleRate)),b=Math.min(n,Math.floor(Math.min(to,n/sampleRate)*sampleRate));
  const hop=Math.round(sampleRate*.01),frames=Math.floor((b-a)/hop);if(frames<200)return null;
  const env=new Float32Array(frames);let prev=0;
  for(let f=0;f<frames;f++){let e=0;const s=a+f*hop;for(const c of channels)for(let i=s;i<s+hop;i++)e+=c[i]*c[i];const l=Math.log10(e/hop/channels.length+1e-6);env[f]=Math.max(0,l-prev);prev=l;}
  // Smooth the onset spikes (±30 ms Hann) so tempo periods that fall between frames still correlate.
  {const k=[.25,.5,.75,1,.75,.5,.25],src=env.slice();for(let f=0;f<frames;f++){let s=0;for(let j=-3;j<=3;j++){const g=f+j;if(g>=0&&g<frames)s+=src[g]*k[j+3];}env[f]=s;}}
  let mean=0;for(const v of env)mean+=v;mean/=frames;for(let f=0;f<frames;f++)env[f]=Math.max(0,env[f]-mean);
  const fps=sampleRate/hop,lagMin=Math.floor(60*fps/max),lagMax=Math.ceil(60*fps/min),limit=Math.min(frames-1,4*lagMax+4),ac=new Float64Array(limit+1);
  for(let lag=1;lag<=limit;lag++){let s=0;for(let f=lag;f<frames;f++)s+=env[f]*env[f-lag];ac[lag]=s/(frames-lag);}
  // Metrical summation: a true beat period also lines up at its half (eighths) and at 2 and
  // 4 periods; a dotted lag (1.5 beats, kick→off-beat hat) does not, so it no longer wins.
  const at=x=>{const i=Math.floor(x),t=x-i;return i+1>limit?0:ac[i]*(1-t)+ac[i+1]*t;};
  const score=new Float64Array(lagMax+2);for(let lag=lagMin;lag<=lagMax+1;lag++)score[lag]=(at(lag/2)+at(lag)+at(2*lag)+at(4*lag))/4;
  const weight=lag=>{const bpm=60*fps/lag;return Math.exp(-.5*(Math.log2(bpm/120)/.9)**2);};
  let best=lagMin,bestScore=-1;for(let lag=lagMin;lag<=lagMax;lag++){const s=score[lag]*weight(lag);if(s>bestScore){bestScore=s;best=lag;}}
  // Parabolic refinement of the peak for sub-frame precision.
  const y0=score[best-1]??score[best],y1=score[best],y2=score[best+1]??score[best],den=y0-2*y1+y2,shift=den?Math.max(-.5,Math.min(.5,.5*(y0-y2)/den)):0;
  const bpm=60*fps/(best+shift);
  let total=0;for(let lag=lagMin;lag<=lagMax;lag++)total+=score[lag];const confidence=Math.min(1,score[best]/((total/(lagMax-lagMin+1))||1)/4);
  const round=v=>Math.round(v*10)/10;
  return {bpm:round(bpm),half:round(bpm/2),double:round(bpm*2),confidence:Math.round(confidence*100)/100};
}

export function installTempoTools(d){
  let taps=[];
  const input=document.getElementById('bpm'),host=input?.closest('.tempo-control');
  const apply=bpm=>{if(!input)return;input.value=String(Math.round(Math.max(40,Math.min(240,bpm))));input.dispatchEvent(new Event('change'));};
  const button=document.createElement('button');button.type='button';button.className='tap-tempo';button.textContent='TAP';button.title='Tap tempo : clique en rythme (ou Alt+T). 2 s de pause recommencent le comptage.';
  const tap=()=>{const r=tapTempo(taps,performance.now()/1000);taps=r.taps;button.classList.remove('flash');void button.offsetWidth;button.classList.add('flash');
    if(r.bpm===null){d.toast('Tap tempo : continue à taper en rythme…');return;}
    if(r.bpm<40||r.bpm>240){d.toast('Tap tempo : '+r.bpm+' BPM hors limites (40–240).');return;}
    d.toast('Tap tempo : '+r.bpm.toFixed(1)+' BPM ('+r.taps.length+' frappes)');if(r.taps.length>=4)apply(r.bpm);};
  button.onclick=e=>{e.preventDefault();tap();};
  if(host)host.after(button);
  document.addEventListener('keydown',e=>{if(e.altKey&&!e.ctrlKey&&!e.metaKey&&(e.code==='KeyT')&&!e.repeat&&!e.target?.closest?.('input,textarea,select,[contenteditable=true]')){e.preventDefault();tap();}});
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function detect(){
    const clip=d.clip(),asset=clip?.audioId&&d.assets().get(clip.audioId);if(!asset?.buffer)return d.toast('Sélectionne un clip audio (boucle, beat, instrumental).');
    const buf=asset.buffer,tr=d.track(),stretch=d.stretch(tr,clip),barSeconds=240/d.project().bpm,from=clip.sourceOffset||0,to=from+clip.length*barSeconds/stretch;
    const r=detectTempo(Array.from({length:buf.numberOfChannels},(_,i)=>buf.getChannelData(i)),buf.sampleRate,{from,to});
    if(!r)return d.toast('Clip trop court pour détecter un tempo (2 s minimum).');
    const options=[[r.bpm,'Détecté'],[r.half,'Moitié'],[r.double,'Double']].filter(([v])=>v>=40&&v<=240);
    d.modal('Tempo · '+clip.name,`<div class="io-setup tempo-detect"><p class="io-note">Analyse des attaques du clip : <b>${r.bpm.toFixed(1)} BPM</b> (fiabilité ${Math.round(r.confidence*100)} %). Choisis la valeur musicale : un beat trap peut se lire à 70 ou 140.</p><div class="io-actions">${options.map(([v,l])=>`<button type="button" class="${l==='Détecté'?'primary-btn':'outline-btn'}" data-tempo-apply="${v}">${esc(l)} · ${v.toFixed(1)} BPM</button>`).join('')}</div><p class="io-note">Appliquer règle le tempo de la session (arrondi au BPM entier) ; les clips audio suivent la règle habituelle du studio.</p></div>`,'WARLIKE / TEMPO');
    document.querySelectorAll('[data-tempo-apply]').forEach(b=>b.onclick=()=>{d.close();apply(Number(b.dataset.tempoApply));});
    return r;
  }
  // Beat analysis: tempo, key and chords of an audio clip in one window (key-detect.js for the harmony).
  function analyse(){
    const clip=d.clip(),asset=clip?.audioId&&d.assets().get(clip.audioId);if(!asset?.buffer)return d.toast('Sélectionne un clip audio (prod, beat, instrumental) à analyser.');
    const buf=asset.buffer,tr=d.track(),stretch=d.stretch(tr,clip),barSeconds=240/d.project().bpm,from=clip.sourceOffset||0,to=from+clip.length*barSeconds/stretch;
    const channels=Array.from({length:buf.numberOfChannels},(_,i)=>buf.getChannelData(i)),tempo=detectTempo(channels,buf.sampleRate,{from,to});
    const candidates=tempo?[[tempo.bpm,'Détecté'],[tempo.half,'Moitié'],[tempo.double,'Double']].filter(([v])=>v>=40&&v<=240):[];
    // The bar grid for the chords: the detected tempo when there is one, otherwise the session tempo.
    let grid=tempo?.bpm>=40&&tempo?.bpm<=240?tempo.bpm:d.project().bpm;
    const read=bpm=>analyseHarmony(channels,buf.sampleRate,{from,to,bpm});
    let harmony=read(grid);
    if(!harmony)return d.toast('Clip trop court pour l’analyse (une seconde de son au minimum).');
    const clock=bar=>{const s=bar*240/grid;return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');};
    const draw=()=>{
      const key=harmony.key,shown=harmony.chords.slice(0,64);
      d.modal('Analyse · '+clip.name,`<div class="io-setup beat-analysis">
<section><h3>Tempo</h3>${tempo?`<p class="io-note"><b>${tempo.bpm.toFixed(1)} BPM</b> · fiabilité ${Math.round(tempo.confidence*100)} %. Un beat trap peut se lire à 70 ou 140 : choisis la valeur musicale.</p><div class="io-actions">${candidates.map(([v,l])=>`<button type="button" class="${l==='Détecté'?'primary-btn':'outline-btn'}" data-tempo-apply="${v}">${esc(l)} · ${v.toFixed(1)} BPM</button>`).join('')}</div>`:'<p class="io-note">Extrait trop court pour le tempo (2 s minimum).</p>'}</section>
<section><h3>Tonalité</h3>${harmony.sure?'':'<p class="io-note analysis-warning" data-analysis-unsure>Lecture incertaine : mix dense, saturé ou dominé par la batterie. Prends la tonalité et les accords comme une piste à vérifier à l’oreille ou sur un passage plus dépouillé.</p>'}${key?`<p class="io-note"><b data-analysis-key>${esc(key.name)}</b> · fiabilité ${Math.round(key.confidence*100)} % · relative : ${esc(key.relative.name)} (mêmes notes).</p><div class="io-actions"><button type="button" class="primary-btn" data-key-apply="${key.root}:${key.scale}">Appliquer ${esc(key.name)} à la session</button><button type="button" class="outline-btn" data-key-apply="${key.relative.root}:${key.relative.scale}">Appliquer ${esc(key.relative.name)}</button></div>`:'<p class="io-note">Pas de hauteur détectée (batterie seule ?).</p>'}</section>
<section><h3>Accords · une mesure par case à ${grid.toFixed(1)} BPM</h3>${candidates.length>1?`<div class="io-actions">Grille : ${candidates.map(([v,l])=>`<button type="button" class="${Math.abs(v-grid)<.05?'primary-btn':'outline-btn'}" data-chord-grid="${v}">${v.toFixed(1)}</button>`).join('')}</div>`:''}
<div class="chord-grid" data-analysis-chords>${shown.map(c=>`<span class="${c.name?'':'empty'}" title="mesure ${c.bar+1} · ${clock(c.bar)}${c.name?' · netteté '+Math.round(c.strength*100)+' %':''}"><small>${c.bar+1}</small>${c.name?esc(c.name):'—'}</span>`).join('')}</div>
<p class="io-note">Progression : ${harmony.progression.filter(p=>p.name).slice(0,24).map(p=>esc(p.name)+(p.bars>1?' ×'+p.bars:'')).join(' → ')||'aucun accord net'}${harmony.chords.length>shown.length?' …':''}</p>
<div class="io-actions"><button type="button" class="outline-btn" data-chord-markers ${harmony.progression.some(p=>p.name)?'':'disabled'}>Poser les accords en marqueurs</button></div>
<p class="io-note">Lecture de l’harmonie (accords majeurs et mineurs), à confirmer à l’oreille : les accords enrichis sont ramenés à leur triade.</p></section></div>`,'WARLIKE / ANALYSE');
      document.querySelectorAll('[data-tempo-apply]').forEach(b=>b.onclick=()=>{d.close();apply(Number(b.dataset.tempoApply));});
      document.querySelectorAll('[data-key-apply]').forEach(b=>b.onclick=()=>{const [root,scale]=b.dataset.keyApply.split(':');d.close();d.applyKey(Number(root),scale);});
      document.querySelectorAll('[data-chord-grid]').forEach(b=>b.onclick=()=>{grid=Number(b.dataset.chordGrid);harmony=read(grid)||harmony;draw();});
      const markers=document.querySelector('[data-chord-markers]');
      // A chord lasts bars of `grid` BPM in the audio; on the timeline that is stretched like the clip itself.
      if(markers)markers.onclick=()=>{d.close();d.addChordMarkers(harmony.progression.filter(p=>p.name).map(p=>({name:p.name,bar:clip.start+p.bar*(240/grid)*stretch/barSeconds})).filter(m=>m.bar<clip.start+clip.length-1e-6));};
    };
    draw();return {tempo,harmony};
  }
  return {tap,detect,analyse,reset(){taps=[];}};
}
