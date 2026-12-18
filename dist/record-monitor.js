import {noteIgnored} from './ignored-errors.js';
// What you see and hear while recording: an input meter, a live spectrum, the waveform of the take growing on its
// track, and the microphone return (retour micro) as one visible switch instead of a box in a settings dialog.
// Pure helpers first; installRecordMonitor wires them to the page.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
// Peak and RMS of a block of samples, in dBFS.
export function inputLevel(samples){
 let peak=0,sum=0;for(let i=0;i<samples.length;i++){const a=Math.abs(samples[i]);if(a>peak)peak=a;sum+=samples[i]*samples[i];}
 const rms=Math.sqrt(sum/Math.max(1,samples.length));
 return {peak,rms,peakDb:peak>0?20*Math.log10(peak):-Infinity,rmsDb:rms>0?20*Math.log10(rms):-Infinity,clipped:peak>=.999};
}
// Analyser bins (dB) gathered into bars spaced like the ear hears, 40 Hz to 16 kHz. Each bar is 0..1 over -90..-10 dB.
export function spectrumBars(decibels,sampleRate,count=48,{low=40,high=16000,floor=-90,ceiling=-10}={}){
 const bins=decibels.length,binHz=sampleRate/2/bins,bars=new Array(count);
 for(let i=0;i<count;i++){
  const from=low*(high/low)**(i/count),to=low*(high/low)**((i+1)/count),a=clamp(Math.floor(from/binHz),0,bins-1),b=clamp(Math.ceil(to/binHz),a+1,bins);
  let best=-Infinity;for(let k=a;k<b;k++)if(decibels[k]>best)best=decibels[k];
  bars[i]=clamp((best-floor)/(ceiling-floor),0,1);
 }
 return bars;
}
// Meter position 0..1 for a level in dB (-60 at the left, 0 at the right).
export const meterPosition=db=>Number.isFinite(db)?clamp((db+60)/60,0,1):0;
export const formatDb=db=>Number.isFinite(db)?(db<=-59.5?'−∞':db.toFixed(1).replace('-','−').replace('.',','))+' dB':'−∞ dB';
// Monitor level kept inside the safe range of the recording graph.
export const safeMonitorDb=value=>clamp(Number.isFinite(Number(value))?Number(value):-18,-36,-6);

export function installRecordMonitor(d){
 const $=id=>document.getElementById(id);
 // 1. The switch next to the record button: works before the take (it will start with the return on) and during it.
 const settings=$('recordSettings'),toggle=document.createElement('button');
 toggle.id='micMonitorToggle';toggle.type='button';toggle.className='icon-btn mic-monitor-toggle';toggle.textContent='RETOUR';
 toggle.title='Retour micro : entendre ta voix dans le casque pendant la prise';toggle.setAttribute('aria-label','Retour micro');
 settings?.after(toggle);
 // 2. The panel shown for the whole take.
 const hud=document.createElement('section');hud.id='recordMonitor';hud.className='record-monitor';hud.hidden=true;hud.setAttribute('aria-label','Entrée micro pendant l’enregistrement');
 hud.innerHTML='<header><strong><i></i>ENREGISTREMENT</strong><span data-rm-track></span><output data-rm-time>0:00</output></header>'
  +'<div class="rm-meter" role="meter" aria-label="Niveau d’entrée" aria-valuemin="-60" aria-valuemax="0"><i data-rm-rms></i><b data-rm-peak></b><em data-rm-hold></em></div>'
  +'<div class="rm-readout"><span>ENTRÉE</span><output data-rm-db>−∞ dB</output><span data-rm-state></span></div>'
  +'<canvas data-rm-spectrum width="520" height="110" aria-label="Spectre du micro"></canvas><div class="rm-scale"><span>40 Hz</span><span>200</span><span>1 k</span><span>5 k</span><span>16 k</span></div>'
  +'<canvas data-rm-wave width="520" height="46" aria-label="Forme d’onde de la prise"></canvas>'
  +'<div class="rm-monitor"><button type="button" data-rm-monitor aria-pressed="false">Retour micro</button><label>Niveau du retour<input type="range" data-rm-level min="-36" max="-6" step="1" value="-18"></label><output data-rm-level-db>−18 dB</output></div>';
 document.body.append(hud);
 const q=name=>hud.querySelector('[data-rm-'+name+']'),spectrum=q('spectrum'),wave=q('wave');
 // The panel can be moved out of the way by its title; the place is remembered.
 {const header=hud.querySelector('header');header.style.cursor='grab';header.title='Glisse pour déplacer le panneau';
  const place=(left,top)=>{const w=hud.offsetWidth||560,h=hud.offsetHeight||300;hud.style.left=Math.max(4,Math.min(innerWidth-w-4,left))+'px';hud.style.top=Math.max(4,Math.min(innerHeight-h-4,top))+'px';hud.style.right='auto';hud.style.bottom='auto';};
  try{const saved=JSON.parse(localStorage.getItem('warlike.recordMonitor.position')||'null');if(saved&&Number.isFinite(saved.left)&&Number.isFinite(saved.top))hud.dataset.place=JSON.stringify(saved);}catch(ignoredError){noteIgnored(ignoredError,'record-monitor · localStorage')}
  hud.restorePlace=()=>{if(hud.dataset.place){const s=JSON.parse(hud.dataset.place);place(s.left,s.top);}};
  let grab=null;
  header.addEventListener('pointerdown',e=>{const r=hud.getBoundingClientRect();grab={x:e.clientX-r.left,y:e.clientY-r.top,id:e.pointerId};try{header.setPointerCapture(e.pointerId);}catch(ignoredError){noteIgnored(ignoredError,'record-monitor · pointer-capture')}e.preventDefault();});
  header.addEventListener('pointermove',e=>{if(grab&&e.pointerId===grab.id)place(e.clientX-grab.x,e.clientY-grab.y);});
  const drop=e=>{if(!grab||e.pointerId!==grab.id)return;grab=null;const r=hud.getBoundingClientRect(),saved={left:Math.round(r.left),top:Math.round(r.top)};hud.dataset.place=JSON.stringify(saved);try{localStorage.setItem('warlike.recordMonitor.position',JSON.stringify(saved));}catch(ignoredError){noteIgnored(ignoredError,'record-monitor · localStorage')}};
  header.addEventListener('pointerup',drop);header.addEventListener('pointercancel',drop);}
 let time=null,freq=null,history=[],lanePeaks=[],hold=-Infinity,holdUntil=0,active=null,silentSince=0;
 const setup=()=>d.getProject().audioSetup||(d.getProject().audioSetup={});
 // Called every frame: touch the page only when the choice actually changed.
 let painted='',routedState='';
 const paint=()=>{const on=setup().monitor===true,state=on+':'+safeMonitorDb(setup().monitorLevelDb);if(state===painted)return;painted=state;toggle.setAttribute('aria-pressed',String(on));toggle.classList.toggle('on',on);q('monitor').setAttribute('aria-pressed',String(on));q('monitor').textContent=on?'Retour direct · ACTIF':'Retour direct · coupé';const level=safeMonitorDb(setup().monitorLevelDb);q('level').value=level;q('level-db').textContent=(level+' dB').replace('-','−');};
 // Applies the return to the take in progress, or only stores the choice when nothing is being recorded.
 const route=()=>{
  const rec=d.getRecording();if(!rec?.graph)return;
  const a=setup(),engine=d.getEngine();
  if(!a.monitor){rec.graph.stopMonitor();engine.clearDirectMonitoring();return;}
  const routes=(rec.assignments||[{track:rec.track,channel:'1'}]).map(({track,channel})=>({target:engine.directMonitorTarget(track.id),channel:channel==='2'?'2':'1',levelDb:safeMonitorDb(channel==='2'?(a.monitorLevel2Db??a.monitorLevelDb):a.monitorLevelDb)})).filter(r=>r.target);
  if(routes.length)rec.graph.monitorMany(routes.slice(0,2));
 };
 const switchMonitor=()=>{const a=setup();a.monitor=a.monitor!==true;a.monitorLevelDb=safeMonitorDb(a.monitorLevelDb);try{route();}catch(error){a.monitor=false;d.toast('Retour micro indisponible : '+error.message);}paint();d.save?.();
  d.toast(a.monitor?'Retour casque direct actif'+(d.getRecording()?'':' pour la prochaine prise')+' : utilise un casque, sinon le micro reprend les enceintes (larsen).':'Retour micro coupé.');};
 toggle.onclick=switchMonitor;q('monitor').onclick=switchMonitor;
 q('level').oninput=e=>{const a=setup();a.monitorLevelDb=a.monitorLevel2Db=safeMonitorDb(e.target.value);paint();if(a.monitor)try{route();}catch(ignoredError){noteIgnored(ignoredError,'record-monitor · cleanup')}};
 q('level').onchange=()=>d.save?.();
 // The take drawn on its track while it is being recorded.
 const laneClip=rec=>{
  const lane=document.querySelector('[data-lane="'+rec.track.id+'"]');if(!lane)return null;
  let node=lane.querySelector('.recording-live-clip');
  if(!node){node=document.createElement('div');node.className='recording-live-clip';node.innerHTML='<canvas height="56"></canvas><span>● REC</span>';lane.append(node);}
  return node;
 };
 const draw=()=>{
  requestAnimationFrame(draw);
  const rec=d.getRecording();
  if(!rec?.graph?.analyser){if(active){active=null;routedState='';hud.hidden=true;document.querySelectorAll('.recording-live-clip').forEach(n=>n.remove());}paint();return;}
  const analyser=rec.graph.analyser,engine=d.getEngine(),project=d.getProject();
  if(active!==rec){active=rec;history=[];lanePeaks=[];hold=-Infinity;silentSince=performance.now();hud.hidden=false;hud.restorePlace();time=new Float32Array(analyser.fftSize);freq=new Float32Array(analyser.frequencyBinCount);q('track').textContent=(rec.assignments||[{track:rec.track}]).map(x=>x.track.name).join(' + ');paint();}
  const routeState=JSON.stringify([setup().monitor,setup().monitorLevelDb,setup().monitorLevel2Db]);if(routeState!==routedState){try{route();routedState=routeState;}catch(error){setup().monitor=false;d.toast('Retour casque : '+error.message);}}
  analyser.getFloatTimeDomainData(time);analyser.getFloatFrequencyData(freq);
  const level=inputLevel(time),now=performance.now();
  if(level.peakDb>hold||now>holdUntil){hold=level.peakDb;holdUntil=now+1200;}
  if(level.peakDb>-55)silentSince=now;
  q('rms').style.width=meterPosition(level.rmsDb)*100+'%';q('peak').style.left=meterPosition(level.peakDb)*100+'%';q('hold').style.left=meterPosition(hold)*100+'%';
  hud.querySelector('.rm-meter').setAttribute('aria-valuenow',String(Math.round(Number.isFinite(level.peakDb)?Math.max(-60,level.peakDb):-60)));
  q('db').textContent=formatDb(hold);
  const state=q('state'),counting=!!rec.countIn?.active||!!rec.preRoll?.active;
  state.textContent=level.clipped||hold>-1?'SATURE · baisse le gain':now-silentSince>2500?'AUCUN SIGNAL · vérifie le micro':hold<-30?'faible · rapproche-toi ou monte le gain':counting?'décompte…':'bon niveau';
  state.dataset.level=level.clipped||hold>-1?'clip':now-silentSince>2500?'silent':hold<-30?'low':'ok';
  // Spectrum.
  {const c=spectrum.getContext('2d'),w=spectrum.width,h=spectrum.height,bars=spectrumBars(freq,engine.ctx.sampleRate,48),step=w/bars.length;c.clearRect(0,0,w,h);
   for(let i=0;i<bars.length;i++){const v=bars[i]*h;c.fillStyle=bars[i]>.92?'#ef6b5b':'hsl('+(150-bars[i]*110)+' 62% 58%)';c.fillRect(i*step+1,h-v,step-2,v);}}
  // Scrolling waveform: one peak per frame, about nine seconds across.
  history.push(level.peak);if(history.length>wave.width)history.shift();
  {const c=wave.getContext('2d'),w=wave.width,h=wave.height;c.clearRect(0,0,w,h);c.fillStyle='#e9d9a8';for(let i=0;i<history.length;i++){const v=Math.max(1,Math.min(1,history[i])*h);c.fillRect(w-history.length+i,(h-v)/2,1,v);}}
  // Elapsed time and the take on its track.
  const position=engine.getPosition(),elapsed=Math.max(0,(position-rec.start)*engine.stepDuration);
  q('time').textContent=Math.floor(elapsed/60)+':'+String(Math.floor(elapsed%60)).padStart(2,'0');
  const node=laneClip(rec);
  if(node&&position>=rec.start){
   const bars=project.bars,startBar=rec.start/16,lengthBars=Math.max(0,position/16-startBar);
   node.style.left=startBar/bars*100+'%';node.style.width=lengthBars/bars*100+'%';
   lanePeaks.push([lengthBars,level.peak]);
   const canvas=node.firstChild,width=Math.max(1,Math.min(4000,Math.round(node.getBoundingClientRect().width)));
   if(canvas.width!==width)canvas.width=width;
   const c=canvas.getContext('2d'),h=canvas.height;c.clearRect(0,0,width,h);c.fillStyle='rgba(255,255,255,.9)';
   for(const [at,peak] of lanePeaks){if(at>lengthBars)continue;const x=lengthBars>0?at/lengthBars*width:0,v=Math.max(1,Math.min(1,peak*1.4)*h);c.fillRect(x,(h-v)/2,1.5,v);}
  }else if(node){node.style.width='0';if(position<rec.start)lanePeaks=[];}
 };
 paint();requestAnimationFrame(draw);
 return {paint,hud,toggle};
}
