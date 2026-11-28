// Strip Silence, after Pro Tools (Edit > Strip Silence): Strip Threshold, Minimum
// Strip Duration, Clip Start Pad and Clip End Pad; the window previews the regions
// that will be kept, then "Strip" replaces the clip with one clip per sound region
// (the audio file itself is never modified). Elastic stretch and clip gain are kept.
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const STRIP_DEFAULTS={thresholdDb:-48,minStripMs:250,startPadMs:10,endPadMs:60};

// Sound regions [start,end] in seconds inside [from,to] of the source.
export function detectRegions(channels,sampleRate,{thresholdDb=-48,minStripMs=250,startPadMs=10,endPadMs=60}={},from=0,to=Infinity){
  const n=channels[0]?.length||0,a=Math.max(0,Math.floor(from*sampleRate)),b=Math.min(n,Math.ceil(Math.min(to,n/sampleRate)*sampleRate));if(b<=a)return [];
  const hop=Math.max(1,Math.round(sampleRate*.005)),limit=10**(thresholdDb/20),loud=[];
  for(let i=a;i<b;i+=hop){let peak=0;const end=Math.min(b,i+hop);for(const c of channels)for(let j=i;j<end;j++){const v=Math.abs(c[j]);if(v>peak)peak=v;}loud.push(peak>=limit);}
  // Runs of sound, then bridge silences shorter than the Minimum Strip Duration.
  let runs=[];for(let k=0;k<loud.length;k++)if(loud[k]){const s=k;while(k<loud.length&&loud[k])k++;runs.push([s,k]);}
  const minGap=minStripMs/1000*sampleRate/hop,merged=[];for(const r of runs){const last=merged[merged.length-1];if(last&&r[0]-last[1]<minGap)last[1]=r[1];else merged.push([...r]);}
  const t=k=>(a+k*hop)/sampleRate,lo=a/sampleRate,hi=b/sampleRate,out=[];
  for(const [s,e] of merged){const r=[Math.max(lo,t(s)-startPadMs/1000),Math.min(hi,t(e)+endPadMs/1000)];const last=out[out.length-1];if(last&&r[0]<=last[1])last[1]=Math.max(last[1],r[1]);else out.push(r);}
  return out;
}

// Replace `clip` by one clip per region. barSeconds = output seconds per bar; stretch = Elastic ratio.
export function stripClip(clip,regions,{barSeconds,stretch=1,newId}){
  const src0=clip.sourceOffset||0,fade=.005;
  return regions.map(([s,e],i)=>{const length=(e-s)*stretch/barSeconds;return {...structuredClone(clip),id:i?newId():clip.id,name:clip.name+(regions.length>1?' · '+(i+1):''),start:clip.start+(s-src0)*stretch/barSeconds,length,sourceOffset:s,fadeIn:Math.min(fade,(e-s)*stretch/2),fadeOut:Math.min(fade,(e-s)*stretch/2)};}).filter(c=>c.length>1e-4);
}

export function installStripSilence(d){
  let settings={...STRIP_DEFAULTS};
  function open(){
    const tr=d.track(),clip=d.clip(),asset=clip?.audioId&&d.assets().get(clip.audioId);
    if(!asset?.buffer)return d.toast('Sélectionne un clip audio.');
    const buffer=asset.buffer,channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)),stretch=d.stretch(tr,clip),barSeconds=240/d.project().bpm;
    const from=clip.sourceOffset||0,to=from+clip.length*barSeconds/stretch;
    const field=(k,label,min,max,step,unit)=>`<label>${label}<span><input type="range" min="${min}" max="${max}" step="${step}" value="${settings[k]}" data-ss="${k}"><output data-ss-out="${k}">${settings[k]} ${unit}</output></span></label>`;
    d.modal('Strip Silence · '+clip.name,`<div class="io-setup strip-silence"><p class="io-note">Comme Strip Silence de Pro Tools : les zones sous le seuil sont retirées, le clip est découpé en régions sonores. Le fichier audio n’est pas modifié (Annuler revient en arrière).</p><canvas class="ss-wave" width="900" height="120" aria-label="Aperçu des régions conservées"></canvas><div class="ss-fields">${field('thresholdDb','Seuil (Strip Threshold)',-96,0,1,'dB')}${field('minStripMs','Durée minimale du silence',0,2000,10,'ms')}${field('startPadMs','Marge de début (Start Pad)',0,500,1,'ms')}${field('endPadMs','Marge de fin (End Pad)',0,1000,5,'ms')}</div><div class="io-actions"><span class="ss-count" data-ss-count></span><button type="button" class="outline-btn" data-ss-reset>Valeurs par défaut</button><button type="button" class="primary-btn" data-ss-apply>Strip</button></div></div>`,'WARLIKE / ÉDITION');
    const root=document.querySelector('.strip-silence'),canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d');
    let regions=[];
    const draw=()=>{regions=detectRegions(channels,buffer.sampleRate,settings,from,to);const w=canvas.width,h=canvas.height,span=to-from,x=s=>(s-from)/span*w;ctx.fillStyle='#141a12';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#5f87ad55';for(const [s,e] of regions)ctx.fillRect(x(s),0,Math.max(1,x(e)-x(s)),h);
      const data=channels[0],a=Math.floor(from*buffer.sampleRate),len=Math.max(1,Math.floor(span*buffer.sampleRate));ctx.fillStyle='#b9cf9c';for(let px=0;px<w;px++){let peak=0;const i0=a+Math.floor(px/w*len),i1=a+Math.floor((px+1)/w*len);for(let i=i0;i<i1&&i<data.length;i+=4)peak=Math.max(peak,Math.abs(data[i]));const y=peak*h/2;ctx.fillRect(px,h/2-y,1,Math.max(1,y*2));}
      const lim=10**(settings.thresholdDb/20)*h/2;ctx.fillStyle='#f0c85a';ctx.fillRect(0,h/2-lim,w,1);ctx.fillRect(0,h/2+lim,w,1);
      root.querySelector('[data-ss-count]').textContent=regions.length+' région'+(regions.length>1?'s':'')+' conservée'+(regions.length>1?'s':'');};
    root.querySelectorAll('[data-ss]').forEach(i=>i.oninput=()=>{settings[i.dataset.ss]=Number(i.value);root.querySelector(`[data-ss-out="${i.dataset.ss}"]`).textContent=i.value+' '+(i.dataset.ss==='thresholdDb'?'dB':'ms');draw();});
    root.querySelector('[data-ss-reset]').onclick=()=>{settings={...STRIP_DEFAULTS};open();};
    root.querySelector('[data-ss-apply]').onclick=()=>{if(!regions.length)return d.toast('Aucune région au-dessus du seuil : baisse le seuil.');d.checkpoint();const pieces=stripClip(clip,regions,{barSeconds,stretch,newId:d.uid});const index=tr.clips.indexOf(clip);tr.clips.splice(index,1,...pieces);d.changed(true);d.close();d.toast('Strip Silence · '+pieces.length+' clip(s).');};
    draw();
  }
  return {open};
}
