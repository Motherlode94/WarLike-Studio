// Device + channel + pitch identify a played key. Pedal-held duration is baked
// into recorded notes so playback and MIDI export preserve the performance.
export function createLiveMidi({noteOn,noteOff,recordOn=()=>{},recordOff=()=>{},onError=()=>{}}){
 const keys=new Map(),pedals=new Set();let serial=0;
 const channelKey=(device,channel)=>JSON.stringify([device,channel]);
 const release=(key,entry)=>{keys.delete(key);recordOff(entry.token);noteOff(entry.token);};
 const allOff=(device=null,channel=null)=>{
  for(const [key,entry] of keys)if((device===null||entry.device===device)&&(channel===null||entry.channel===channel)){
   keys.delete(key);recordOff(entry.token);noteOff(entry.token);
  }
  if(device===null)pedals.clear();else for(let c=0;c<16;c++)if(channel===null||channel===c)pedals.delete(channelKey(device,c));
 };
 return {allOff,
  message(device,data){
   const [status,pitch,value=0]=data,kind=status&240,channel=status&15;
   if(!Number.isInteger(status)||status<128||status>=240)return;
   const group=channelKey(device,channel),key=JSON.stringify([device,channel,pitch]);
   if(kind===176){
    if(pitch===64){if(value>=64)pedals.add(group);else{pedals.delete(group);for(const [k,e] of keys)if(e.device===device&&e.channel===channel&&!e.down)release(k,e);}}
    else if(pitch===120||pitch===123)allOff(device,channel);
    else if(pitch===121){pedals.delete(group);for(const [k,e] of keys)if(e.device===device&&e.channel===channel&&!e.down)release(k,e);}
    return;
   }
   if(!Number.isInteger(pitch)||pitch<0||pitch>127||!Number.isInteger(value)||value<0||value>127)return;
   if(kind===144&&value>0){
    const previous=keys.get(key);if(previous)release(key,previous);
    const token='midi:'+ ++serial,entry={token,device,channel,down:true};keys.set(key,entry);
    recordOn(token,pitch,value/127);
    Promise.resolve().then(()=>keys.get(key)===entry?noteOn(token,pitch,value/127):null).catch(error=>{if(keys.get(key)===entry)release(key,entry);onError(error);});
   }else if(kind===128||kind===144){
    const entry=keys.get(key);if(!entry||!entry.down)return;entry.down=false;
    if(!pedals.has(group))release(key,entry);
   }
  }
 };
}
