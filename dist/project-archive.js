// Bounded ZIP reader for local session archives (stored or raw deflate).
// A session embeds its recordings, so it can be large: the bound is what one browser string can hold
// (a .chayah is read with file.text()), and the same budget caps what a ZIP may decompress to.
export const MAX_PROJECT_BYTES=500*1024*1024, MAX_PROJECT_FILES=32;
const MAX=MAX_PROJECT_BYTES, COUNT=MAX_PROJECT_FILES, mib=n=>Math.ceil(n/1048576)+' Mio';
export async function expandProjectFiles(files){
 const out=[];let total=0;
 const add=file=>{
  if(out.length>=COUNT)throw Error('Maximum '+COUNT+' projets par import.');
  if(file.size>MAX)throw Error(file.name+' pèse '+mib(file.size)+' : une session est limitée à '+mib(MAX)+'.');
  total+=file.size;if(total>MAX)throw Error('Cet import dépasse '+mib(MAX)+' au total : importe les projets en plusieurs fois.');
  out.push(file);};
 for(const file of files){
  if(!/\.zip$/i.test(file.name)){add(file);continue;}
  if(file.size>MAX)throw Error(file.name+' pèse '+mib(file.size)+' : une archive est limitée à '+mib(MAX)+'.');
  const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer);
  const u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
  let e=bytes.length-22;for(;e>=Math.max(0,bytes.length-65557);e--)if(u32(e)===0x06054b50&&e+22+u16(e+20)===bytes.length)break;
  if(e<Math.max(0,bytes.length-65557)||u16(e+4)||u16(e+6)||u16(e+8)!==u16(e+10))throw Error('ZIP invalide ou multivolume.');
  const count=u16(e+10),end=u32(e+16)+u32(e+12);let p=u32(e+16);
  if(count>512||end>e)throw Error('Répertoire ZIP invalide.');
  for(let n=0;n<count;n++){
   if(p+46>end||u32(p)!==0x02014b50)throw Error('Entrée ZIP invalide.');
   const flags=u16(p+8),method=u16(p+10),compressed=u32(p+20),size=u32(p+24),nl=u16(p+28),xl=u16(p+30),cl=u16(p+32),offset=u32(p+42);
   if(p+46+nl+xl+cl>end)throw Error('Nom ZIP invalide.');
   const name=new TextDecoder().decode(bytes.subarray(p+46,p+46+nl)).split('/').pop();p+=46+nl+xl+cl;
   if(!/\.chayah$/i.test(name))continue;
   if(flags&1||![0,8].includes(method)||size>MAX-total||out.length>=COUNT||offset+30>bytes.length||u32(offset)!==0x04034b50)throw Error('Projet ZIP non pris en charge ou limite dépassée.');
   const start=offset+30+u16(offset+26)+u16(offset+28);
   if(start+compressed>bytes.length)throw Error('Données ZIP tronquées.');
   let data=bytes.subarray(start,start+compressed);
   if(method===8){const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();const parts=[];let length=0;try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>size||length>MAX-total)throw Error('Limite de décompression dépassée.');parts.push(value);}}finally{await reader.cancel();}data=new Blob(parts);}
   if((data.size??data.length)!==size)throw Error('Taille ZIP incohérente.');
   add(new File([data],name,{type:'application/json'}));
  }
 }
 if(!out.length)throw Error('Aucun projet .chayah dans la sélection.');
 return out;
}
