// VOX MIX rendered by the real engine on the nine recorded voices of the demos: every preset keeps the level of the
// voice, compresses it, never clips, and changes the tone the way its controls say. Then the window itself.
import assert from 'node:assert/strict';import {createServer} from 'node:http';import {readFile,mkdir,writeFile} from 'node:fs/promises';import path from 'node:path';import {chromium} from 'playwright';
const root=path.resolve(import.meta.dirname,'../dist'),folder='artifacts/vox-mix',mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.mp3':'audio/mpeg','.svg':'image/svg+xml','.json':'application/json'};await mkdir(folder,{recursive:true});
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://x').pathname,file=path.resolve(root,'.'+(p==='/'?'/index.html':p));if(!file.startsWith(root+path.sep))throw Error();const data=await readFile(file);res.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');res.end(data);}catch{res.writeHead(404);res.end();}});
await new Promise(done=>server.listen(0,'127.0.0.1',done));const url='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(url+'/mastering.js');
 const report=await page.evaluate(async()=>{
  const {AudioEngine,emptyProject}=await import('/audio.js'),{prepareStudioContext}=await import('/studio-pack-audio.js'),{stemStats}=await import('/real-presets.js').catch(()=>({})),{VOX_MIX_PRESETS,VOX_MIX_LEVEL}=await import('/vox-mix-model.js');
  const RATE=44100,files=['trap','afro','rnb'].flatMap(s=>['verse-a','verse-b','chorus'].map(p=>s+'-'+p)),voices=[];
  const stats=b=>stemStats([b.getChannelData(0),b.getChannelData(b.numberOfChannels>1?1:0)],b.sampleRate);
  for(const f of files){const b=await new OfflineAudioContext(2,1,RATE).decodeAudioData(await (await fetch('/samples/vocals/'+f+'.mp3')).arrayBuffer()),g=10**((VOX_MIX_LEVEL-stats(b).loudness)/20);for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=0;i<d.length;i++)d[i]*=g;}voices.push([f,b,stats(b)]);}
  const render=async(b,values)=>{const ctx=new OfflineAudioContext(2,b.length,RATE);await prepareStudioContext(ctx);const p=emptyProject();p.masterVolume=0;const t=p.tracks[0];t.volume=0;t.exoInputChannels=b.numberOfChannels;t.inserts=['voxmix'];t.effects.voxmix={...t.effects.voxmix,...values,enabled:true};
   const e=new AudioEngine(()=>p,()=>new Map()),g=e.buildGraph(ctx,{captureId:t.id}),s=ctx.createBufferSource();s.buffer=b;s.connect(g.channels.get(t.id).input);s.start();const out=await ctx.startRendering();for(const ch of g.channels.values())e.disposeChannel(ch);return out;};
  const rows=[];for(const [name,values] of [...VOX_MIX_PRESETS,['Réglage par défaut',{}]]){const each=[];for(const [f,b,before] of voices){const out=await render(b,values),after=stats(out);let finite=true;for(const x of out.getChannelData(0))if(!Number.isFinite(x))finite=false;each.push({f,delta:after.loudness-before.loudness,peak:after.peak,crest:(before.peak-before.loudness)-(after.peak-after.loudness),finite,tone:after.tone,ref:before.tone});}
   const mean=k=>each.reduce((s,x)=>s+x[k],0)/each.length;rows.push({name,delta:+mean('delta').toFixed(2),min:+Math.min(...each.map(x=>x.delta)).toFixed(2),max:+Math.max(...each.map(x=>x.delta)).toFixed(2),peak:+Math.max(...each.map(x=>x.peak)).toFixed(2),crest:+mean('crest').toFixed(2),finite:each.every(x=>x.finite),tone:Object.fromEntries(Object.keys(each[0].tone||{}).map(k=>[k,+(each.reduce((s,x)=>s+x.tone[k]-x.ref[k],0)/each.length).toFixed(1)]))});}
  // Everything at rest: the channel is close to a wire.
  const [,b,before]=voices[0],rest=stats(await render(b,{input:0,highpass:40,deess:0,comp:0,character:0,body:0,mud:0,presence:0,air:0,warm:0,double:0,echo:0,space:0,output:0}));
  return {rows,rest:+(rest.loudness-before.loudness).toFixed(2)};
 });
 await writeFile(folder+'/report.json',JSON.stringify(report,null,1));for(const r of report.rows)console.log(JSON.stringify(r));console.log('repos',report.rest);
 if(process.env.MEASURE)process.exit(0);
 for(const r of report.rows){assert.ok(r.finite);assert.ok(Math.abs(r.delta)<=.3,r.name+' keeps the level of the voice: '+r.delta);assert.ok(r.min>-2.5&&r.max<2.5,r.name+' on every voice: '+r.min+' / '+r.max);assert.ok(r.peak<-1,r.name+' peak '+r.peak);assert.ok(r.crest>1,r.name+' evens the voice out: '+r.crest);}
 assert.ok(Math.abs(report.rest)<.5,'everything at rest: '+report.rest);
 const tone=Object.fromEntries(report.rows.map(r=>[r.name,r.tone]));assert.ok(tone['Lead drill'].presence>tone['Lead rumba'].presence+2);assert.ok(tone['Ad-libs loin'].chest<tone['Voix intime'].chest-6);
 // The window, on a real take that arrives 12 dB too low.
 await page.goto(url);await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 await page.locator('#audioInput').setInputFiles({name:'voix.mp3',mimeType:'audio/mpeg',buffer:await readFile(root+'/samples/vocals/trap-verse-a.mp3')});await page.waitForTimeout(1500);
 await page.locator('[data-view="mixer"]').click();const strip=page.locator('#mixerView [data-mixer-track]').filter({hasText:/voix/i}).first();
 await (await strip.count()?strip:page.locator('#mixerView [data-mixer-track]').first()).locator('.insert-slot.empty [data-insert-slot]').first().click();
 await page.locator('#pluginSearch').fill('VOX MIX');await page.locator('[data-picker-load="voxmix"]').click();await page.locator('#modal').waitFor({state:'hidden'});
 const face=page.locator('.floating-plugin .vox-mix-hardware');await face.waitFor();assert.equal(await face.locator('[data-vox-mix-preset]').count(),14);assert.equal(await face.locator('.param').count(),16);
 await page.evaluate(()=>{window.settings=[];addEventListener('warlike:studio-setting',e=>window.settings.push(e.detail));});
 await face.getByRole('button',{name:'Lead afro',exact:true}).click();await page.waitForFunction(()=>window.settings.length===1,null,{timeout:60000});
 const set=await page.evaluate(()=>window.settings[0]);assert.equal(set.plugin,'voxmix');assert.ok(Math.abs(set.values.input-(-18-set.input.loudness))<.6,'the take is brought to the level of the presets');
 await page.waitForFunction(()=>document.querySelector('.vox-mix-hardware [data-vox-mix-preset="2"]')?.getAttribute('aria-pressed')==='true');
 const wide=await face.evaluate(el=>el.scrollWidth<=el.clientWidth+1);assert.ok(wide,'no sideways overflow');
 await page.locator('.floating-plugin').first().screenshot({path:folder+'/window.png'});
 assert.deepEqual(errors,[]);console.log('PASS: VOX MIX, 14 presets level with the voice, window and measured setting');
}finally{await browser.close();server.close();}
