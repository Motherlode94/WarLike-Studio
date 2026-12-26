import {noteIgnored} from './ignored-errors.js';

export const OUTPUT_DEVICE_KEY='warlike.studio.outputDevice';
export const normalizeOutput=id=>id==='default'?'':typeof id==='string'?id:'';
export function savedOutput(){
  try{return normalizeOutput(localStorage.getItem(OUTPUT_DEVICE_KEY));}
  catch(error){noteIgnored(error,'output-device · read preference');return '';}
}
export function saveOutput(id){
  try{if(id)localStorage.setItem(OUTPUT_DEVICE_KEY,id);else localStorage.removeItem(OUTPUT_DEVICE_KEY);}
  catch(error){noteIgnored(error,'output-device · save preference');}
}
export function activeOutput(ctx){return normalizeOutput(ctx?.sinkId);}
export async function routeOutput(ctx,id){
  id=normalizeOutput(id);
  if(!ctx||ctx.state==='closed')throw Error('Moteur audio indisponible.');
  if(typeof ctx.setSinkId!=='function'){
    if(id)throw Error('Le navigateur ne permet pas de choisir la sortie audio.');
    return '';
  }
  await ctx.setSinkId(id);
  if(typeof ctx.sinkId==='string'&&activeOutput(ctx)!==id)throw Error('Le navigateur n’a pas appliqué cette sortie.');
  return id;
}
