/**
 * Read-only, deliberately conservative REAPER RPP importer.
 * Supports fixed-tempo 4/4 audio items. Unknown or unsupported data is reported.
 * Never evaluates FX chunks, absolute local paths, or embedded script content.
 */
const id=()=>Math.random().toString(36).slice(2,11);
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const words=value=>[...String(value||'').matchAll(/"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`([^`]*)`|([^\s]+)/g)]
 .map(m=>m[1]!==undefined?m[1].replace(/\\"/g,'"'):m[2]!==undefined?m[2]:m[3]!==undefined?m[3]:m[4]);
const props=(node,key)=>node.children.find(x=>x.key===key&&!x.block)?.args||[];
const sections=(node,key)=>node.children.filter(x=>x.key===key&&x.block);
const allSections=(node,key)=>node.children.flatMap(x=>x.block?[(x.key===key?x:null),...allSections(x,key)].filter(Boolean):[]);
const n=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
const db=value=>clamp(20*Math.log10(Math.max(0.000001,value)), -48,12);
export const reaperBasename=path=>String(path||'').replace(/\\/g,'/').split('/').pop().toLowerCase();
export function parseReaperRpp(source,{name='REAPER import'}={}){
 if(typeof source!=='string'||source.length>8_000_000)throw new Error('Fichier RPP absent ou trop volumineux (8 Mo maximum).');
 const root={key:'ROOT',args:[],block:true,children:[]},stack=[root];
 let lines=0;
 for(const raw of source.split(/\r?\n/)){
  if(++lines>400000)throw new Error('Projet REAPER trop volumineux.');
  const line=raw.trim();
  if(!line||line.startsWith('//'))continue;
  if(line==='>'){if(stack.length===1)throw new Error('Bloc RPP mal fermé.');stack.pop();continue;}
  if(line[0]==='<'){
   const value=words(line.slice(1)),node={key:value.shift()||'',args:value,block:true,children:[]};
   stack.at(-1).children.push(node);stack.push(node);
   if(stack.length>80)throw new Error('Structure RPP trop profonde.');
  }else{
   const value=words(line),key=value.shift()||'';
   stack.at(-1).children.push({key,args:value,block:false,children:[]});
  }
 }
 if(stack.length!==1)throw new Error('Projet REAPER incomplet ou mal fermé.');
 const rpp=sections(root,'REAPER_PROJECT')[0];
 if(!rpp)throw new Error('Ce fichier ne contient pas de REAPER_PROJECT.');
 const warnings=[],tempo=props(rpp,'TEMPO'),bpm=n(tempo[0],120),beats=n(tempo[1],4),denominator=n(tempo[2],4);
 if(bpm<40||bpm>240)throw new Error('Tempo en dehors des limites actuelles de WarLike (40–240 BPM).');
 if((beats!==4||denominator!==4)||allSections(rpp,'TEMPOENVEX').length)warnings.push('Mesures et changements de tempo : import basé sur les secondes à tempo constant 4/4, alignement à vérifier.');
 const colors=['#ca909a','#8fa7c4','#b1a584','#ab9bc0','#a7bc93'];
 const assets=new Map(),fxReport=[],tracks=[];
 const secondsPerBar=240/bpm;
 let bars=16,clipCount=0;
 for(const section of sections(rpp,'TRACK').slice(0,64)){
   const rawName=props(section,'NAME')[0]||'Piste REAPER '+(tracks.length+1);
   const fader=props(section,'VOLPAN'),mute=props(section,'MUTESOLO');
   const tr={id:id(),name:rawName.slice(0,60),type:'audio',color:colors[tracks.length%colors.length],
     volume:db(n(fader[0],1)),pan:clamp(n(fader[1],0),-1,1),mute:n(mute[0])!==0,solo:n(mute[1])!==0,clips:[]};
   const names=[];
   for(const fx of allSections(section,'FXCHAIN'))for(const e of fx.children){
     if(e.block&&['VST','AU','CLAP','JS','DX','LV2'].includes(e.key)){
       names.push(e.args[0]||e.key);
     }
   }
   if(names.length)fxReport.push({trackId:tr.id,track:tr.name,plugins:names});
   for(const item of sections(section,'ITEM')){
     const position=n(props(item,'POSITION')[0],0),length=n(props(item,'LENGTH')[0],0);
     const title=props(item,'NAME')[0];
     const take=sections(item,'TAKE')[0]||item;
     const sources=allSections(take,'SOURCE');
     const audio=sources.find(source=>!['MIDI','MIDIPOOL'].includes(source.args[0])&&props(source,'FILE').length);
     const sourcePath=audio&&props(audio,'FILE')[0];
     if(!sourcePath){if(sources.some(s=>['MIDI','MIDIPOOL'].includes(s.args[0])))warnings.push('Item MIDI non importé sur '+tr.name+'.');else warnings.push('Item sans source audio pris en charge sur '+tr.name+'.');continue;}
     if(!Number.isFinite(position)||!Number.isFinite(length)||length<=0||position<0){warnings.push('Item à position ou durée invalide sur '+tr.name+'.');continue;}
     if(clipCount>=32768)throw new Error('Trop de clips dans le projet REAPER.');
     const start=position/secondsPerBar,duration=length/secondsPerBar;
     if(start+duration>2048){warnings.push('Item au-delà de 2048 mesures ignoré : '+(title||sourcePath));continue;}
     const path=sourcePath.replace(/\\/g,'/');
     if(!assets.has(path))assets.set(path,id());
     const playrate=n(props(take,'PLAYRATE')[0],1);
     if(Math.abs(playrate-1)>1e-5)warnings.push('Vitesse de lecture '+playrate+' non reproduite : '+reaperBasename(path));
     const offset=n(props(take,'SOFFS')[0],0),fadeIn=n(props(item,'FADEIN')[1],0),fadeOut=n(props(item,'FADEOUT')[1],0);
     const gain=n(props(item,'VOLPAN')[0],1);
     tr.clips.push({id:id(),name:String(title||reaperBasename(path)||'Audio').slice(0,100),start,length:duration,audioId:assets.get(path),
       sourceOffset:Math.max(0,offset),gainDb:db(gain),fadeIn:Math.max(0,fadeIn),fadeOut:Math.max(0,fadeOut)});
     bars=Math.max(bars,Math.ceil(start+duration));clipCount++;
   }
   tracks.push(tr);
 }
 if(sections(rpp,'TRACK').length>64)warnings.push('Seules les 64 premières pistes sont importées.');
 if(!tracks.length)throw new Error('Aucune piste REAPER exploitable trouvée.');
 if(!clipCount)warnings.push('Aucun clip audio importé ; les MIDI, instruments et données propriétaires restent dans REAPER.');
 if(fxReport.length)warnings.push('Les paramètres VST/AU/CLAP/JSFX ne sont pas convertis ; des équivalents fonctionnels natifs peuvent être appliqués séparément.');
 if(allSections(rpp,'RECMONITEMS').length)warnings.push('Certaines options de monitoring REAPER ne sont pas reproduites.');
 return {project:{version:1,name:String(name).replace(/\.rpp(?:-bak)?$/i,'').slice(0,60),bpm,bars:Math.min(2048,bars),swing:0,masterVolume:0,
   recording:{gainDb:0,autoLevel:true},mastering:{inserts:[]},tracks},assets:[...assets].map(([path,audioId])=>({path,audioId})),warnings:[...new Set(warnings)],fxReport,clipCount};
}
const mediaSegments=path=>String(path||'').replace(/\\/g,'/').toLowerCase().split('/').filter(part=>part&&part!=='.');
const sharedTail=(a,b)=>{let n=0;while(n<a.length&&n<b.length&&a[a.length-1-n]===b[b.length-1-n])n++;return n;};
// files: File objects, or {file,path} when the path comes from a folder scan.
// A source is found by its file name wherever it sits under the chosen folders. When several files carry
// that name, the one whose folders match the .rpp path best wins, then the one nearest to the chosen
// folder; equal candidates of the same size are taken as copies. Anything else stays ambiguous.
export function matchReaperMedia(refs,files){
 const byName=new Map();
 for(const item of files){
  const file=item?.file||item,parts=mediaSegments(item?.path||file?.webkitRelativePath||file?.name);if(!parts.length)continue;
  const name=parts[parts.length-1];if(!byName.has(name))byName.set(name,[]);byName.get(name).push({file,parts});
 }
 const matched=[],missing=[],ambiguous=[],guessed=[];
 for(const ref of refs){
  const parts=mediaSegments(ref.path),choices=byName.get(parts[parts.length-1])||[];
  let file=null;
  if(choices.length===1)file=choices[0].file;
  else if(choices.length>1){
   const scored=choices.map(c=>({...c,score:sharedTail(parts,c.parts)})),best=Math.max(...scored.map(c=>c.score));
   let top=scored.filter(c=>c.score===best);
   if(top.length>1){const shortest=Math.min(...top.map(c=>c.parts.length));top=top.filter(c=>c.parts.length===shortest);}
   const copies=top.every(c=>Number.isFinite(c.file?.size)&&c.file.size===top[0].file.size);
   if(top.length===1||copies){file=top[0].file;if(new Set(choices.map(c=>c.parts.join('/'))).size>1)guessed.push(ref.path);}
   else ambiguous.push(ref.path);
  }
  if(file)matched.push({...ref,file});else if(!ambiguous.includes(ref.path))missing.push(ref.path);
 }
 return {matched,missing,ambiguous,guessed};
}
// Lower-case file names the project still needs: a folder scan only opens these.
export function reaperWantedNames(refs){return new Set(refs.map(ref=>reaperBasename(ref.path)).filter(Boolean));}
// Walks a folder picked with showDirectoryPicker(), sub-folders included, and returns {file,path} for the
// wanted names only. Nothing else in the folder is read.
export async function collectReaperMedia(directory,wanted,{maxDepth=16,maxEntries=200000}={}){
 const found=[];let seen=0,truncated=false;
 async function walk(handle,prefix,depth){
  for await(const [name,entry] of handle.entries()){
   if(++seen>maxEntries){truncated=true;return;}
   if(entry.kind==='file'){if(wanted.has(name.toLowerCase()))found.push({file:await entry.getFile(),path:prefix+name});}
   else if(depth<maxDepth)await walk(entry,prefix+name+'/',depth+1);
   else truncated=true;
   if(truncated&&seen>maxEntries)return;
  }
 }
 await walk(directory,(directory.name||'')+'/',0);
 return {found,seen,truncated};
}

