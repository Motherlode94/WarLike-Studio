import {audibleIds} from './studio-model.js';
import {trackOffsetGain} from './trim-vca.js';
const db=value=>10**(value/20);
// Dedicated microphone return, after the compensated/mastered session mix.
export function createDirectMonitor(ctx,destination,getProject){
 const routes=new Map();let disposed=false;
 const sync=()=>{
  const project=getProject(),audible=audibleIds(project.tracks),now=ctx.currentTime;
  for(const [id,route] of routes){const track=project.tracks.find(t=>t.id===id);
   const gain=track&&!track.mute&&audible.has(id)?db(track.volume??0)*trackOffsetGain(project,track)*db(project.masterVolume??0):0;
   route.level.gain.setTargetAtTime(gain,now,.01);
   route.pan.pan.setTargetAtTime(track?.pan??0,now,.01);
   route.input.gain.setTargetAtTime(track?.polarity===true?-1:1,now,.005);
  }
 };
 return {sync,
  target(id){if(disposed)throw Error('Retour casque terminé.');if(!getProject().tracks.some(t=>t.id===id))throw Error('Piste de retour introuvable.');
   if(!routes.has(id)){const input=ctx.createGain(),pan=ctx.createStereoPanner(),level=ctx.createGain();level.gain.value=0;input.connect(pan);pan.connect(level);level.connect(destination);routes.set(id,{input,pan,level});}
   sync();return routes.get(id).input;
  },
  dispose(){if(disposed)return;disposed=true;for(const route of routes.values())for(const node of Object.values(route))node.disconnect();routes.clear();}
 };
}
