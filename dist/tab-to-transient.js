// Tab to Transient, after Pro Tools: with an audio clip selected, Tab moves the playhead
// to the next transient (attack) in the clip, Alt+Tab (or Shift+Tab) to the previous one.
// The toggle beside NUDGE switches between transients and clip boundaries (Pro Tools'
// "Tab to Transients" button). Display / navigation only: the project is never changed.
export const TRANSIENT_DEFAULTS={hopMs:5,windowMs:20,riseDb:7,floorDb:-50,holdMs:60};

// Onset times (seconds, in the source file) between from and to: a 5 ms energy envelope;
// an onset is where the level rises by riseDb over windowMs above floorDb, then a hold
// time suppresses re-triggers on the same attack. The time is refined back to the start
// of the rise (first frame within 3 dB of the pre-attack floor + rise/3).
export function detectTransients(channels,sampleRate,{hopMs=5,windowMs=20,riseDb=7,floorDb=-50,holdMs=60}={},from=0,to=Infinity){
  const n=channels[0]?.length||0,a=Math.max(0,Math.floor(from*sampleRate)),b=Math.min(n,Math.ceil(Math.min(to,n/sampleRate)*sampleRate));if(b<=a)return [];
  const hop=Math.max(1,Math.round(sampleRate*hopMs/1000)),env=[];
  for(let i=a;i<b;i+=hop){let sum=0,count=0;const end=Math.min(b,i+hop);for(const c of channels)for(let j=i;j<end;j++){sum+=c[j]*c[j];count++;}env.push(10*Math.log10(sum/Math.max(1,count)+1e-12));}
  const back=Math.max(1,Math.round(windowMs/hopMs)),hold=Math.round(holdMs/hopMs),out=[];let last=-Infinity;
  for(let k=back;k<env.length;k++){
    if(env[k]<floorDb||k-last<hold)continue;
    let base=Infinity;for(let j=k-back;j<k;j++)base=Math.min(base,env[j]);
    if(env[k]-base<riseDb)continue;
    let s=k;while(s>k-back&&env[s-1]>base+riseDb/3)s--;
    out.push((a+s*hop)/sampleRate);last=k;
    // Skip to the peak of this attack before looking for the next one.
    while(k+1<env.length&&env[k+1]>=env[k])k++;
  }
  return out;
}

// Map source seconds to song bars for a clip (same mapping as Strip Silence).
export const sourceToBar=(clip,seconds,barSeconds,stretch=1)=>clip.start+(seconds-(clip.sourceOffset||0))*stretch/barSeconds;

export function nextStop(stops,position,direction,epsilon=1e-6){
  if(direction>0)return stops.find(s=>s>position+epsilon)??null;
  for(let i=stops.length-1;i>=0;i--)if(stops[i]<position-epsilon)return stops[i];return null;
}

export function installTabToTransient(d){
  let enabled=true;const cache=new WeakMap();
  const button=document.createElement('button');button.type='button';button.className='tab-transient-toggle';
  const paint=()=>{button.setAttribute('aria-pressed',String(enabled));button.textContent=enabled?'TAB ⟶ ▲':'TAB ⟶ ▮';button.title=enabled?'Tab : transitoire suivante (Alt/Maj+Tab : précédente). Clic : basculer vers les bords de clip.':'Tab : bord de clip suivant (Alt/Maj+Tab : précédent). Clic : basculer vers les transitoires.';};
  button.onclick=()=>{enabled=!enabled;paint();d.toast(enabled?'Tab vers les transitoires.':'Tab vers les bords de clip.');};paint();
  const mount=()=>{const host=document.querySelector('.nudge-controls');if(host&&!host.contains(button))host.append(button);};mount();
  function stopsFor(tr,clip){
    const barSeconds=240/d.project().bpm,stretch=d.stretch(tr,clip),end=clip.start+clip.length;
    const edges=[clip.start,end];if(!enabled||!clip.audioId)return edges;
    const asset=d.assets().get(clip.audioId);if(!asset?.buffer)return edges;
    let onsets=cache.get(asset.buffer);if(!onsets){const buf=asset.buffer;onsets=detectTransients(Array.from({length:buf.numberOfChannels},(_,i)=>buf.getChannelData(i)),buf.sampleRate,TRANSIENT_DEFAULTS);cache.set(asset.buffer,onsets);}
    const from=clip.sourceOffset||0,to=from+clip.length*barSeconds/stretch;
    return [...onsets.filter(t=>t>=from&&t<to).map(t=>sourceToBar(clip,t,barSeconds,stretch)),end].sort((x,y)=>x-y);
  }
  function tab(direction){
    const tr=d.track(),clip=d.clip();if(!tr||!clip)return false;
    const stops=stopsFor(tr,clip),pos=d.position()/16,target=nextStop(stops,pos,direction);
    if(target===null){d.toast(direction>0?'Plus de transitoire après la tête de lecture dans ce clip.':'Aucune transitoire avant la tête de lecture dans ce clip.');return true;}
    d.seek(target*16);return true;
  }
  const typing=t=>t?.closest?.('input,textarea,select,[contenteditable=true],dialog[open],[role=menu]');
  document.addEventListener('keydown',e=>{
    if(e.key!=='Tab'||e.ctrlKey||e.metaKey||typing(e.target)||!d.clip())return;
    // Only when the edit window has the focus context (no modal) and an arrangement view is active.
    if(!d.active())return;
    if(tab(e.altKey||e.shiftKey?-1:1))e.preventDefault();
  });
  return {tab,mount,get enabled(){return enabled;},set enabled(v){enabled=!!v;paint();}};
}
