// Standard MIDI Files (.mid): export a session, import a file as tracks.
// Pure functions, no DOM. One Studio step is a sixteenth note; a bar is 16 steps.
// Export writes format 1 at 480 ticks per quarter: a conductor track (tempo, 4/4, markers) and one track per
// Studio track. Drums go to channel 10 with General MIDI notes. Import reads format 0 and 1.
export const PPQ=480,STEP_TICKS=PPQ/4;
// Studio drum voice -> General MIDI percussion note, and the reverse map for import.
export const GM_DRUMS={kick:36,clap:39,hat:42,open:46,rim:37,tom:45,shaker:70,perc:56};
const GM_TO_VOICE={35:'kick',36:'kick',37:'rim',38:'clap',39:'clap',40:'clap',41:'tom',42:'hat',43:'tom',44:'hat',45:'tom',46:'open',47:'tom',48:'tom',49:'open',50:'tom',51:'open',52:'open',53:'open',54:'shaker',55:'open',56:'perc',57:'open',59:'open',69:'shaker',70:'shaker',82:'shaker'};
export const drumVoiceFor=note=>GM_TO_VOICE[note]||'perc';

const varLen=value=>{let v=Math.max(0,Math.round(value));const out=[v&0x7f];while(v>>=7)out.unshift(v&0x7f|0x80);return out;};
const text=s=>[...new TextEncoder().encode(String(s||'').slice(0,120))];
const meta=(type,data)=>[0xff,type,...varLen(data.length),...data];
const chunk=(id,body)=>[...id.split('').map(c=>c.charCodeAt(0)),body.length>>>24&255,body.length>>>16&255,body.length>>>8&255,body.length&255,...body];
function trackChunk(events){
 // Stable order at the same tick: note-offs first so repeated notes are not cut by their own release.
 events.sort((a,b)=>a.tick-b.tick||a.order-b.order);
 const body=[];let last=0;
 for(const e of events){body.push(...varLen(e.tick-last),...e.bytes);last=e.tick;}
 body.push(0,0xff,0x2f,0);return chunk('MTrk',body);
}
const resolve=(project,track,clip)=>{const pattern=project.patterns?.find(p=>p.id===clip.patternId),channel=pattern?.channels?.[track.id];return channel?{...clip,...channel,patternSteps:pattern.bars*16}:clip;};
// Every note a track plays, in absolute steps, with pattern loops unrolled the way the engine plays them.
export function trackEvents(project,track){
 const out=[];
 for(const original of track.clips||[]){
  const clip=resolve(project,track,original);if(clip.audioId||clip.muted)continue;
  const length=clip.length*16,start=clip.start*16,phase=clip.patternOffset||0,drums=track.type==='drums',period=clip.patternSteps||(drums?16:32);
  if(!(period>0)||!(length>0))continue;
  const each=(step,span,emit)=>{for(let local=step-phase-Math.ceil((step-phase)/period)*period;local<length;local+=period){if(local<-1e-9)continue;emit(local,Math.min(span,length-local));}};
  if(drums){
   for(const [voice,row] of Object.entries(clip.pattern||{}))row.forEach((velocity,i)=>{if(velocity&&i<period)each(i,1,local=>out.push({step:start+local,len:.5,midi:GM_DRUMS[voice]??GM_DRUMS.perc,velocity:Number(velocity)||1}));});
   for(const h of clip.hits||[])if(h.velocity&&Number(h.step)<period)each(Number(h.step),1,local=>out.push({step:start+local,len:.25,midi:GM_DRUMS[h.voice]??GM_DRUMS.perc,velocity:Number(h.velocity)||1}));
  }else for(const n of clip.notes||[]){
   if(n.muted||n.velocity===0||!Number.isFinite(n.step)||!Number.isFinite(n.midi))continue;
   each(n.step,n.len||1,(local,len)=>out.push({step:start+local,len,midi:Math.round(n.midi),velocity:n.velocity??1}));
  }
 }
 // The same note twice on the same tick (a grid step under a programmed hit) is written once, at the louder velocity.
 const unique=new Map();for(const e of out){const key=e.midi+':'+Math.round(e.step*STEP_TICKS),held=unique.get(key);if(!held||e.velocity>held.velocity)unique.set(key,e);}
 return [...unique.values()].sort((a,b)=>a.step-b.step||a.midi-b.midi);
}
export function encodeMidi(project){
 const bpm=Math.max(20,Math.min(400,Number(project.bpm)||120)),us=Math.round(60000000/bpm);
 const conductor=[{tick:0,order:0,bytes:meta(0x03,text(project.name||'Warlike Studio'))},{tick:0,order:1,bytes:meta(0x58,[4,2,24,8])},{tick:0,order:2,bytes:meta(0x51,[us>>>16&255,us>>>8&255,us&255])}];
 // Later tempo and meter changes (tempo-map.js); a meter at the start replaces the 4/4 written above.
 const tempoBytes=value=>{const t=Math.round(60000000/Math.max(20,Math.min(400,value)));return [t>>>16&255,t>>>8&255,t&255];};
 for(const e of project.tempoMap||[])if(e.bar>0&&Number.isFinite(e.bpm))conductor.push({tick:Math.round(e.bar*16*STEP_TICKS),order:2,bytes:meta(0x51,tempoBytes(e.bpm))});
 for(const e of project.meterMap||[]){if(!(e.numerator>=1)||![2,4,8,16].includes(e.denominator))continue;const bytes=meta(0x58,[e.numerator,Math.log2(e.denominator),24,8]);if(e.bar>0)conductor.push({tick:Math.round(e.bar*16*STEP_TICKS),order:1,bytes});else conductor[1].bytes=bytes;}
 for(const m of project.markers||[])if(Number.isFinite(m.bar))conductor.push({tick:Math.round(m.bar*16*STEP_TICKS),order:3,bytes:meta(0x06,text(m.name||'Marqueur'))});
 const chunks=[trackChunk(conductor)];let melodic=0,count=0;
 for(const track of project.tracks||[]){
  if(track.type==='audio'||track.type==='bus')continue;
  const notes=trackEvents(project,track);if(!notes.length)continue;
  const drums=track.type==='drums',channel=drums?9:[0,1,2,3,4,5,6,7,8,10,11,12,13,14,15][melodic++%15];
  const events=[{tick:0,order:0,bytes:meta(0x03,text(track.name))}];
  for(const n of notes){
   const on=Math.round(n.step*STEP_TICKS),off=Math.max(on+1,Math.round((n.step+n.len)*STEP_TICKS)),velocity=Math.max(1,Math.min(127,Math.round(n.velocity*100))),note=Math.max(0,Math.min(127,n.midi));
   events.push({tick:on,order:2,bytes:[0x90|channel,note,velocity]},{tick:off,order:1,bytes:[0x80|channel,note,0]});
  }
  chunks.push(trackChunk(events));count++;
 }
 const tracks=chunks.length;
 return {bytes:new Uint8Array([...chunk('MThd',[0,1,tracks>>8&255,tracks&255,PPQ>>8&255,PPQ&255]),...chunks.flat()]),tracks:count};
}
// Parse a Standard MIDI File into note lists in Studio steps.
export function decodeMidi(buffer){
 const data=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer);let at=0;
 const need=n=>{if(at+n>data.length)throw Error('Fichier MIDI tronqué.');};
 const u8=()=>{need(1);return data[at++];},u16=()=>{need(2);return data[at++]<<8|data[at++];},u32=()=>{need(4);return (data[at++]<<24|data[at++]<<16|data[at++]<<8|data[at++])>>>0;};
 const tag=()=>{need(4);return String.fromCharCode(data[at++],data[at++],data[at++],data[at++]);};
 if(data.length<14||tag()!=='MThd')throw Error('Ce fichier n’est pas un fichier MIDI standard (.mid).');
 const headerLength=u32(),format=u16(),declared=u16(),division=u16();at=8+headerLength;
 if(format>1)throw Error('Format MIDI '+format+' non pris en charge : exporte en format 0 ou 1.');
 if(division&0x8000)throw Error('Les fichiers MIDI en timecode SMPTE ne sont pas pris en charge.');
 if(!division)throw Error('Fichier MIDI invalide (résolution nulle).');
 const toStep=tick=>tick/division*4,decoder=new TextDecoder('utf-8',{fatal:false});
 let bpm=null,numerator=4,denominator=4;const tracks=[],markers=[],tempos=[],meters=[];
 for(let t=0;t<declared&&at<data.length;t++){
  const id=tag(),length=u32(),end=at+length;if(id!=='MTrk'){at=end;t--;if(at>=data.length)break;continue;}
  if(end>data.length)throw Error('Fichier MIDI tronqué.');
  let tick=0,status=0,name='';const open=new Map(),byChannel=new Map();
  const list=channel=>{if(!byChannel.has(channel))byChannel.set(channel,[]);return byChannel.get(channel);};
  const close=(channel,note)=>{const key=channel*128+note,stack=open.get(key);if(!stack?.length)return;const o=stack.shift();list(channel).push({midi:note,step:toStep(o.tick),len:Math.max(.125,toStep(tick-o.tick)),velocity:Math.max(.05,Math.min(1,o.velocity/100))});};
  while(at<end){
   let delta=0,b;do{b=u8();delta=delta<<7|b&0x7f;}while(b&0x80);tick+=delta;
   let first=u8();
   if(first===0xff){const type=u8();let n=0;do{b=u8();n=n<<7|b&0x7f;}while(b&0x80);need(n);const body=data.subarray(at,at+n);at+=n;
    if(type===0x03&&!name)name=decoder.decode(body).trim();
    else if(type===0x51&&n===3){const value=60000000/(body[0]<<16|body[1]<<8|body[2]);if(bpm===null&&tick===0)bpm=value;if(tick>0)tempos.push({bar:toStep(tick)/16,bpm:Math.round(value*100)/100});else if(bpm===null)bpm=value;}
    else if(type===0x58&&n>=2){if(tick===0){numerator=body[0];denominator=2**body[1];}else meters.push({bar:toStep(tick)/16,numerator:body[0],denominator:2**body[1]});}
    else if(type===0x06)markers.push({bar:toStep(tick)/16,name:decoder.decode(body).trim()});
    else if(type===0x2f)break;
    continue;}
   if(first===0xf0||first===0xf7){let n=0;do{b=u8();n=n<<7|b&0x7f;}while(b&0x80);need(n);at+=n;continue;}
   let d1;if(first&0x80){status=first;d1=u8();}else{if(!status)throw Error('Fichier MIDI invalide (running status).');d1=first;}
   const kind=status&0xf0,channel=status&0x0f,d2=kind===0xc0||kind===0xd0?0:u8();
   if(kind===0x90&&d2>0){const key=channel*128+d1;if(!open.has(key))open.set(key,[]);open.get(key).push({tick,velocity:d2});}
   else if(kind===0x80||kind===0x90)close(channel,d1);
  }
  // Notes still held at the end of the track are released there.
  for(const [key,stack] of open)while(stack.length)close(Math.floor(key/128),key%128);
  at=end;
  for(const [channel,notes] of [...byChannel].sort((a,b)=>a[0]-b[0]))if(notes.length)tracks.push({name:name||(channel===9?'Batterie':'MIDI '+(tracks.length+1)),channel,drums:channel===9,notes:notes.sort((a,b)=>a.step-b.step||a.midi-b.midi)});
 }
 return {format,division,bpm:bpm?Math.round(bpm*100)/100:null,numerator,denominator,tracks,markers,tempos,meters};
}
// Positions keep the file's resolution to a thousandth of a step; quantising is the Piano Roll's job.
const snap=value=>Math.round(value*1000)/1000;
// Turn one decoded MIDI track into a Studio clip. Returns null when there is nothing to place.
export function midiTrackClip(track,{id,startBar=0,maxBars=2048}={}){
 if(!track?.notes?.length)return null;
 const first=Math.floor(Math.min(...track.notes.map(n=>n.step))/16),last=Math.max(...track.notes.map(n=>n.step+(track.drums?.01:n.len)));
 const start=Math.max(0,startBar+first),length=Math.max(1,Math.min(maxBars-start,Math.ceil(last/16)-first));
 if(!(length>0))return null;
 const steps=length*16,clip={id,name:track.name,start,length,patternSteps:steps};
 if(track.drums){
  const voices=['kick','clap','hat','open','rim','tom','shaker','perc'];clip.pattern=Object.fromEntries(voices.map(v=>[v,Array(steps).fill(0)]));clip.hits=[];
  for(const n of track.notes){const voice=drumVoiceFor(n.midi),local=n.step-first*16;if(local<0||local>=steps)continue;
   const grid=Math.round(local);if(Math.abs(local-grid)<.06&&grid<steps)clip.pattern[voice][grid]=Math.max(clip.pattern[voice][grid],Math.round(n.velocity*100)/100);
   else clip.hits.push({voice,step:Math.round(local*1000)/1000,velocity:Math.round(n.velocity*100)/100});}
  if(!clip.hits.length)delete clip.hits;
 }else clip.notes=track.notes.map(n=>({midi:n.midi,step:snap(n.step-first*16),len:Math.max(.125,snap(n.len)),velocity:Math.round(n.velocity*100)/100})).filter(n=>n.step>=0&&n.step<steps&&n.midi>=0&&n.midi<=127);
 return clip;
}
