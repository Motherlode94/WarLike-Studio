// FORGE AUTOKEY window: tempo (tempo-tools.js) and key (key-detect.js) of the instrumental, on the device.
import {detectTempo} from './tempo-tools.js';
import {analyseHarmony} from './key-detect.js';
export function analyseInstrumental(channels,sampleRate,{from=0,seconds=75}={}){
 const to=from+seconds,tempo=detectTempo(channels,sampleRate,{from,to});
 const harmony=analyseHarmony(channels,sampleRate,{from,to,bpm:tempo?.bpm>=40&&tempo.bpm<=240?tempo.bpm:120});
 return {tempo,key:harmony?.key||null,sure:!!harmony?.sure};
}
const readings=new Map();
export function mountAutoKey(root,d){
 const box=document.createElement('div');box.className='studio-setting-bar autokey-bar';box.setAttribute('role','group');box.setAttribute('aria-label','Détection de la tonalité et du BPM');
 const draw=()=>{
  const r=readings.get(d.key),tempo=r?.tempo,key=r?.key;
  const values=tempo?[[tempo.bpm,''],[tempo.half,'÷2'],[tempo.double,'×2']].filter(([v])=>v/r.stretch>=40&&v/r.stretch<=240):[];
  box.innerHTML='<button type="button" class="primary-btn" data-autokey-run>'+(r?'Analyser de nouveau':'Détecter tonalité et BPM')+'</button>'
   +(r?'<p data-autokey-source>Source : '+d.esc(r.name)+'</p>'
    +'<p><strong data-autokey-bpm>'+(tempo?(tempo.bpm/r.stretch).toFixed(1)+' BPM':'BPM illisible')+'</strong>'+(tempo?' · fiabilité '+Math.round(tempo.confidence*100)+' %':'')+'</p>'
    +values.map(([v,label])=>'<button type="button" class="outline-btn" data-autokey-tempo="'+(v/r.stretch)+'">Appliquer '+Math.round(v/r.stretch)+' BPM '+label+'</button>').join('')
    +'<p><strong data-autokey-key>'+(key?d.esc(key.name):'Tonalité illisible')+'</strong>'+(key?.relative?' · relative : '+d.esc(key.relative.name):'')+(key&&!r.sure?' · lecture incertaine, vérifie à l’oreille':'')+'</p>'
    +(key?'<button type="button" class="outline-btn" data-autokey-apply>Appliquer la tonalité à la session</button>':'')
    :'<small>Analyse l’audio d’origine du clip de cette piste (ou la prod de la session). Le son n’est pas modifié.</small>');
  box.querySelector('[data-autokey-run]').onclick=async e=>{
   const source=d.source();if(!source)return d.toast('Aucune instru trouvée : importe un fichier audio sur cette piste, puis relance.');
   e.target.disabled=true;e.target.textContent='Analyse…';await new Promise(done=>setTimeout(done,30));
   try{
    const buffer=source.buffer,channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
    readings.set(d.key,{...analyseInstrumental(channels,buffer.sampleRate,{from:source.from,seconds:d.length()}),name:source.name,stretch:source.stretch||1});
   }catch(error){d.toast('Analyse impossible : '+error.message);}
   draw();
  };
  for(const b of box.querySelectorAll('[data-autokey-tempo]'))b.onclick=()=>d.applyBpm(Number(b.dataset.autokeyTempo));
  const apply=box.querySelector('[data-autokey-apply]');if(apply)apply.onclick=()=>d.applyKey(key.root,key.scale);
 };
 draw();root.prepend(box);
}
