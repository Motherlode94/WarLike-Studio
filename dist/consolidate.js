// Consolidate Clip, after Pro Tools (Edit > Consolidate Clip, Alt+Maj+3): the selected audio
// clips of one track — with their gaps, clip gain, fades, Elastic stretch and comp edits —
// are rendered into one new audio file and replace the selection by a single clip.
// Inserts, plug-ins, fader, pan and automation are NOT printed (like Pro Tools, it is the
// clip audio only). Undo restores the original clips; the source files are kept.
export function consolidationRange(clips){
  if(!clips.length)return null;
  const start=Math.min(...clips.map(c=>c.start)),end=Math.max(...clips.map(c=>c.start+c.length));
  return end>start?{start,end}:null;
}
// Project copy that renders only these clips, dry: other tracks silent, no plug-ins / inserts
// / automation on the source track, unity gain, centre pan.
export function consolidationProject(project,trackId,clipIds){
  const copy=structuredClone(project);
  for(const t of copy.tracks){
    if(t.id!==trackId){t.clips=[];continue;}
    t.clips=t.clips.filter(c=>clipIds.includes(c.id));t.inserts=[];t.volume=0;t.pan=0;t.mute=false;t.solo=false;
    for(const e of Object.values(t.effects||{}))if(e&&typeof e==='object')e.enabled=false;
    if(t.automation)t.automation.curves={};
  }
  return copy;
}
export function installConsolidate(d){
  async function run(){
    const picked=d.selected();if(!picked.length)return d.toast('Sélectionne un ou plusieurs clips audio d’une même piste.');
    const track=picked[0].track;if(picked.some(x=>x.track!==track))return d.toast('Consolider : les clips doivent être sur la même piste.');
    if(d.busy())return d.toast('Termine la prise avant de consolider.');
    const clips=picked.map(x=>x.clip),range=consolidationRange(clips);if(!range)return;
    d.toast('Consolidation…');
    try{
      const engine=d.engine();await engine.init();
      const sampleRate=engine.ctx?.sampleRate===48000?48000:44100;
      const buffer=await engine.renderRange({project:consolidationProject(d.project(),track.id,clips.map(c=>c.id)),assets:d.assets(),captureId:track.id,preFader:true,tail:false,clean:true,startBar:range.start,endBar:range.end,sampleRate});
      const audioId=d.uid(),name=(clips.length>1?track.name:clips[0].name)+' · consolidé';
      d.assets().set(audioId,{name,buffer,data:d.encodeWav(buffer,{bits:32})});
      d.checkpoint();
      const first=track.clips.findIndex(c=>clips.includes(c)),clip={id:d.uid(),name,start:range.start,length:range.end-range.start,audioId};
      track.clips=track.clips.filter(c=>!clips.includes(c));track.clips.splice(Math.min(first,track.clips.length),0,clip);
      d.select(track.id,clip.id);d.changed(true);
      d.toast('Clip consolidé · '+clips.length+' clip(s) → 1 fichier ('+(range.end-range.start).toFixed(2)+' mes.). Annuler revient aux clips d’origine.');
      return clip;
    }catch(error){d.toast('Consolidation impossible : '+error.message);}
  }
  document.addEventListener('keydown',e=>{if(e.altKey&&e.shiftKey&&!e.ctrlKey&&!e.metaKey&&(e.code==='Digit3'||e.code==='Numpad3')&&!e.target?.closest?.('input,textarea,select,[contenteditable=true],dialog[open]')){e.preventDefault();run();}});
  return {run};
}
