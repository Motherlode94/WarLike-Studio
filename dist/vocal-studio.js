// A vocal set-up as it is wired in a mixing studio: the voice chain carries tone and dynamics only, and the space
// comes from shared returns fed by sends. One plate, one slap, one tempo delay and one parallel compressor serve
// every vocal track, so they sit in the same room and each can be balanced with a single fader.
import {ensurePlugins,effectType} from './plugins.js';
import {applyNativeChain} from './native-vocal-chains.js';
export const STUDIO_BUS='VOCAL BUS';
// `ratio` is how far under the dry vocal bus each return should sit (dB). The sends are calibrated on the audio
// to reach it (app.js); `level` is only the starting point.
export const STUDIO_RETURNS=Object.freeze([
 {role:'plate',name:'VOX PLATE',level:-14,ratio:-15,chain:[{id:'sculpt',params:{highpass:220,cutoff:9000,resonance:.5}},{id:'exospace',params:{predelay:60,decay:1.6,damping:6500,width:1,mix:1}}]},
 {role:'slap',name:'VOX SLAP',level:-18,ratio:-20,chain:[{id:'slap',params:{time:110,feedback:.05,mix:1}}]},
 {role:'delay',name:'VOX DELAY',level:-20,ratio:-22,chain:[{id:'alterecho',params:{beats:.5,feedback:.28,tone:3600,duck:.7,mix:1}}]},
 {role:'parallel',name:'VOX PARALLEL',level:-10,ratio:-9,chain:[{id:'vectorcomp',params:{threshold:-32,ratio:8,attack:4,release:90,knee:4,mix:1,output:8}}]}
]);
const SPATIAL=['alterecho','exospace','voxambience','slap','aura','echo'];
const unique=(taken,base)=>{let id=base;for(let n=2;taken.has(id);n++)id=base+n;taken.add(id);return id;};
// Builds (or completes) the studio around one vocal track. Returns what it did; mutates the project.
// Idempotent: a second call reuses the bus and the returns already there.
export function buildVocalStudio(project,trackId){
 const tracks=project?.tracks,track=tracks?.find(t=>t.id===trackId);
 if(!track||track.type==='bus')return null;
 const ids=new Set(tracks.map(t=>t.id)),made={created:[],removed:[]};
 // 1. The vocal bus: the one the track already feeds, an existing one, or a new one.
 let bus=tracks.find(t=>t.type==='bus'&&t.id===track.output)||tracks.find(t=>t.type==='bus'&&t.vocalStudio==='bus');
 if(!bus){bus={id:unique(ids,'voxbus'),name:STUDIO_BUS,type:'bus',color:'#c68ba6',volume:0,pan:0,mute:false,solo:false,clips:[],output:'master',sends:[]};ensurePlugins(bus);tracks.push(bus);made.created.push(bus.name);}
 bus.vocalStudio='bus';bus.sends??=[];
 track.output=bus.id;
 // A send from the track to its own bus would feed it twice.
 track.sends=(track.sends||[]).filter(s=>s.target!==bus.id);
 // 2. The returns, straight to the master so the bus compressor does not pump them.
 made.returns=STUDIO_RETURNS.map(def=>{
  let ret=tracks.find(t=>t.type==='bus'&&t.vocalStudio===def.role);
  if(!ret){ret={id:unique(ids,'vox'+def.role),name:def.name,type:'bus',color:'#9b8bc6',volume:0,pan:0,mute:false,solo:false,clips:[],output:'master',sends:[],vocalStudio:def.role};ensurePlugins(ret);applyNativeChain(ret,def.chain);tracks.push(ret);made.created.push(def.name);}
  if(!bus.sends.some(s=>s.target===ret.id))bus.sends.push({id:unique(new Set(bus.sends.map(s=>s.id)),'send'+ret.id),target:ret.id,level:def.level,pre:false,enabled:true});
  return {role:def.role,id:ret.id,ratio:def.ratio};
 });
 // 3. Space now comes from the returns: reverbs and echoes inserted on the track would double it.
 track.inserts=track.inserts.map(id=>{if(id&&SPATIAL.includes(effectType(id))){if(track.effects[id])track.effects[id].enabled=false;made.removed.push(effectType(id));return null;}return id;});
 made.bus=bus.id;return made;
}
// Send level that puts a return `ratio` dB under the dry bus, from the measured loudness of both.
export function sendLevelFor(current,dryLoudness,returnLoudness,ratio,{min=-40,max=0}={}){
 if(![current,dryLoudness,returnLoudness,ratio].every(Number.isFinite))return current;
 return Math.round(Math.max(min,Math.min(max,current+(dryLoudness+ratio)-returnLoudness))*2)/2;
}
