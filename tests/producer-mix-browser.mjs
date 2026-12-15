// Producer banks down to the mix plug-ins: every role chain and master chain is rendered through the
// real engine, then the Instru bank's mix actions are exercised in the application.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {emptyProject} from '../dist/audio.js';
import {createContentTrack,createContentClip} from '../dist/content.js';
import {effectType} from '../dist/plugins.js';
import {INSTRU_PRESETS,instruValues,instruPhrase,applyInstruPreset} from '../dist/instru-presets.js';
import {PRODUCER_BANKS,PRODUCER_ROLES,producerMixId,producerMasterId} from '../dist/producer-banks.js';
import {producerGroove,producerDrumClip,producerPhrase} from '../dist/producer-grooves.js';
import {MIX_TEMPLATES,MASTER_TEMPLATES,applyMixTemplate,applyMasterTemplate} from '../dist/mix-master-templates.js';
const folder='artifacts/producer-mix';await mkdir(folder,{recursive:true});
const fallback={bass:'bass',melody:'lead',space:'pad',drums:'drums'};
// One two-bar track per bank and role: the bank's own sound for that role when it has one, else the stock engine.
function soundTrack(bank,role,id){
 const preset=INSTRU_PRESETS.find(p=>p.bank===bank.code&&p.role===role&&(role!=='drums'||p.type==='drums')),type=preset?.type||fallback[role],track=createContentTrack(type);
 if(preset)applyInstruPreset(track,preset.id);
 track.id=id;track.name=bank.code+' '+role;track.volume=-12;
 const clip=createContentClip(type,'QA',0,2);clip.id=id+'clip';clip.patternSteps=32;
 if(type==='drums'){for(const key of Object.keys(clip.pattern))clip.pattern[key]=[...clip.pattern[key],...clip.pattern[key]];}
 else clip.notes=(preset?instruPhrase(preset.id,{arpeggiate:false}):[{midi:role==='bass'?36:60,step:0,len:12,velocity:.8},{midi:role==='bass'?43:67,step:16,len:12,velocity:.7}]).map((n,i)=>({...n,id:id+'n'+i}));
 track.clips=[clip];return track;
}
const bare=tracks=>{const p=emptyProject();p.name='Producer mix QA';p.bars=2;p.tracks=tracks;p.mastering={bypass:true};return p;};
const jobs=[];
for(const bank of PRODUCER_BANKS){
 for(const role of Object.keys(PRODUCER_ROLES)){
  const dry=soundTrack(bank,role,'t');dry.inserts=dry.inserts.map(()=>null);for(const e of Object.values(dry.effects))e.enabled=false;
  const wet=structuredClone(dry);applyMixTemplate(wet,MIX_TEMPLATES.find(t=>t.id===producerMixId(bank.code,role)),{mode:'replace'});
  jobs.push({id:bank.code+'.'+role,kind:'mix',dry:bare([dry]),wet:bare([wet])});
 }
 const session=bare(['bass','melody','space','drums'].map((role,i)=>{const t=soundTrack(bank,role,'m'+i);applyMixTemplate(t,MIX_TEMPLATES.find(x=>x.id===producerMixId(bank.code,role)),{mode:'replace'});return t;}));
 const mastered=structuredClone(session);delete mastered.mastering;applyMasterTemplate(mastered,MASTER_TEMPLATES.find(t=>t.id===producerMasterId(bank.code)));
 jobs.push({id:bank.code+'.master',kind:'master',dry:session,wet:mastered});
 const seen=new Map(),kit=bare(INSTRU_PRESETS.filter(p=>p.bank===bank.code).map((p,i)=>{
  const t=createContentTrack(p.type);applyInstruPreset(t,p.id);t.id='k'+i;t.name=p.name;
  const clip=createContentClip(p.type,p.name,0,2);clip.id='k'+i+'clip';clip.patternSteps=32;
  if(p.type==='drums')Object.assign(clip,producerDrumClip(bank.code));else clip.notes=instruPhrase(p.id,{arpeggiate:false}).map((n,k)=>({...n,id:'k'+i+'n'+k}));
  t.clips=[clip];t.volume=['Nappes & textures','Chœurs'].includes(p.category)?-18:p.category==='Basses'?-10:-12;
  const n=seen.get(p.role)||0;seen.set(p.role,n+1);if(n)t.volume-=3;
  applyMixTemplate(t,MIX_TEMPLATES.find(x=>x.id===producerMixId(bank.code,p.role)),{mode:'replace'});return t;}));
 const kitMastered=structuredClone(kit);delete kitMastered.mastering;applyMasterTemplate(kitMastered,MASTER_TEMPLATES.find(t=>t.id===producerMasterId(bank.code)));
 jobs.push({id:bank.code+'.kit',kind:'kit',dry:kit,wet:kitMastered});
}
const browser=await chromium.launch({headless:true});const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready="true"]').waitFor({state:'attached'});
 const report=[];
 for(let i=0;i<jobs.length;i+=4){
  report.push(...await page.evaluate(async batch=>{
   const {AudioEngine}=await import('./audio.js');const out=[];
   const measure=b=>{let peak=0,energy=0;for(let c=0;c<b.numberOfChannels;c++)for(const v of b.getChannelData(c)){if(!Number.isFinite(v))throw Error('nonfinite signal');peak=Math.max(peak,Math.abs(v));energy+=v*v;}return {peak,rms:Math.sqrt(energy/(b.length*b.numberOfChannels))};};
   const render=p=>new AudioEngine(()=>p,()=>new Map()).renderRange({project:p,assets:new Map(),sampleRate:44100,startBar:0,endBar:2,tail:false});
   for(const job of batch){
    const dry=await render(job.dry),wet=await render(job.wet);let diff=0;const n=Math.min(dry.length,wet.length),a=dry.getChannelData(0),b=wet.getChannelData(0);for(let k=0;k<n;k++)diff+=(a[k]-b[k])**2;
    out.push({id:job.id,kind:job.kind,dry:measure(dry),wet:measure(wet),difference:Math.sqrt(diff/n)});
   }
   return out;
  },jobs.slice(i,i+4)));
 }
 const db=x=>20*Math.log10(x);
 for(const r of report){r.gainDb=+(db(r.wet.rms)-db(r.dry.rms)).toFixed(2);r.wetPeakDb=+db(r.wet.peak).toFixed(2);r.dryPeakDb=+db(r.dry.peak).toFixed(2);}
 await writeFile(folder+'/render-report.json',JSON.stringify(report.map(({id,kind,gainDb,dryPeakDb,wetPeakDb})=>({id,kind,gainDb,dryPeakDb,wetPeakDb})),null,1)+'\n');
 for(const r of report){
  assert.ok(r.dry.rms>1e-4,r.id+' source is silent');assert.ok(r.wet.rms>1e-4,r.id+' chain is silent');
  assert.ok(r.difference>r.dry.rms*.02,r.id+' chain does not change the sound');
  if(r.kind==='mix'){assert.ok(r.gainDb>-4&&r.gainDb<4,r.id+' changes level by '+r.gainDb+' dB');assert.ok(r.wet.peak<1,r.id+' clips the track at '+r.wetPeakDb+' dBFS');}
  else assert.ok(r.wet.peak<=10**(-.9/20),r.id+' master peaks at '+r.wetPeakDb+' dBFS, above the −1 dB ceiling');
  if(r.kind==='kit')assert.ok(r.dryPeakDb<3,r.id+' reaches the master '+r.dryPeakDb+' dB hot');
 }
 const gains=report.filter(r=>r.kind==='mix').map(r=>r.gainDb);

 // ----- application: the bank panel's mix actions -----
 const project=emptyProject(),lead=createContentTrack('lead');lead.id='leadqa';lead.name='Lead QA';lead.clips=[{id:'leadnotes',name:'Phrase',start:0,length:1,patternSteps:16,notes:[{id:'n1',midi:60,step:0,len:4,velocity:.7,muted:false}]}];project.tracks=[lead];project.name='Producer QA';
 await page.locator('#projectInput').setInputFiles({name:'producer.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:-9,assets:[]}))});
 await page.waitForFunction(()=>document.querySelector('#projectName').value==='Producer QA');await page.locator('#modal').waitFor({state:'hidden'});
 const open=async()=>{await page.locator('#projectMenuBtn').click();await page.locator('#instruBank').click();await page.locator('.instru-bank-intro').waitFor();};
 const save=async()=>{await page.locator('#projectMenuBtn').click();const waiting=page.waitForEvent('download');await page.locator('#saveProject').click();return JSON.parse(await readFile(await(await waiting).path(),'utf8'));};
 const chain=track=>track.inserts.filter(Boolean).map(id=>({id:effectType(id),on:track.effects[id].enabled}));
 const noir=PRODUCER_BANKS.find(b=>b.code==='NOIR'),bass=INSTRU_PRESETS.find(p=>p.bank==='NOIR'&&p.type==='bass');
 await open();assert.equal(await page.locator('.instru-producer-mix').count(),0,'no mix panel before a bank is chosen');
 await page.locator('[data-producer-bank="NOIR"]').click();
 assert.equal(await page.locator('[data-producer-mix]').count(),8);
 assert.deepEqual(await page.locator('.instru-producer-mix li b').allTextContents(),[...Object.values(PRODUCER_ROLES).map(r=>r.label),'Voix lead','Backs','Adlibs','Master']);
 assert.equal(await page.locator('.instru-producer-mix li span').first().textContent(),'FORGE LOW → FORGE CLIP → CIRCUIT EQ');
 assert.equal(await page.locator('[data-instru-add-mixed]').count(),noir.patches.length);
 for(const card of await page.locator('.instru-sound-card').all())assert.ok(await card.evaluate(n=>n.scrollHeight<=n.clientHeight+2),'card shows its four actions');
 await page.screenshot({path:folder+'/noir-desktop.png',fullPage:true});
 // a role chain on the selected track: inserts replaced, sound and notes kept, one undo step
 await page.locator('[data-producer-mix="melody"]').click();
 let saved=await save();
 assert.deepEqual(chain(saved.project.tracks[0]),noir.mix.melody.map(s=>({id:s.id,on:true})));
 assert.deepEqual(saved.project.tracks[0].instrument,lead.instrument);assert.deepEqual(saved.project.tracks[0].clips[0].notes,lead.clips[0].notes);
 const relay=saved.project.tracks[0].inserts.find(id=>id&&effectType(id)==='relay');assert.equal(saved.project.tracks[0].effects[relay].feedback,.38);
 await page.locator('#undo').click();saved=await save();assert.deepEqual(saved.project.tracks[0].inserts,lead.inserts);
 // a sound added with its chain
 await open();await page.locator('[data-producer-bank="NOIR"]').click();await page.locator('[data-instru-add-mixed="'+bass.id+'"]').click();saved=await save();
 assert.equal(saved.project.tracks.length,2);assert.deepEqual(saved.project.tracks[1].instrument,instruValues(bass.id));
 assert.deepEqual(chain(saved.project.tracks[1]),noir.mix.bass.map(s=>({id:s.id,on:true})));
 await page.locator('#undo').click();saved=await save();assert.equal(saved.project.tracks.length,1,'track and chain leave in one undo');
 // the plain add is unchanged: no producer chain
 await open();await page.locator('[data-producer-bank="NOIR"]').click();await page.locator('[data-instru-add="'+bass.id+'"]').click();saved=await save();
 assert.equal(chain(saved.project.tracks[1]).some(s=>s.id==='forgelow'),false);
 // master chain
 const before=saved.project.mastering;
 await open();await page.locator('[data-producer-bank="NOIR"]').click();await page.locator('[data-producer-mix="master"]').click();saved=await save();
 assert.deepEqual(saved.project.mastering.inserts.filter(Boolean),['vectoreq','circuitbus','vectorlimit']);assert.equal(saved.project.mastering.vectorlimit.drive,1.25);assert.equal(saved.project.mastering.vectorlimit.release,120);
 await page.locator('#undo').click();saved=await save();assert.deepEqual(saved.project.mastering,before);
 // tempo, then the whole kit: every sound as a mixed track playing its own part, one undo
 const groove=producerGroove('NOIR'),sounds=INSTRU_PRESETS.filter(p=>p.bank==='NOIR');
 await open();await page.locator('[data-producer-bank="NOIR"]').click();
 assert.equal(await page.locator('[data-producer-tempo]').isDisabled(),false);assert.match(await page.locator('.instru-producer-start span').textContent(),/Sol mineur.*140 BPM.*session à 120 BPM/);
 await page.locator('[data-producer-tempo]').click();await page.waitForFunction(()=>document.querySelector('[data-producer-tempo]')?.disabled===true);
 saved=await save();assert.equal(saved.project.bpm,groove.bpm);const tracksBefore=saved.project.tracks.length;
 await open();await page.locator('[data-producer-bank="NOIR"]').click();assert.equal(await page.locator('[data-producer-kit]').textContent(),'+ Charger le kit · '+sounds.length+' pistes mixées');
 await page.locator('[data-producer-kit]').click();saved=await save();
 const added=saved.project.tracks.slice(tracksBefore);assert.equal(added.length,sounds.length);
 for(const [i,p] of sounds.entries()){
  const t=added[i];assert.equal(t.type,p.type);assert.equal(t.name,p.name);assert.deepEqual(t.instrument,instruValues(p.id));
  assert.deepEqual(chain(t).map(s=>s.id),noir.mix[p.role].map(s=>s.id),p.id);
  if(p.type==='drums'){assert.deepEqual(t.clips[0].pattern,producerDrumClip('NOIR').pattern);assert.equal(t.clips[0].hits.length,producerDrumClip('NOIR').hits.length);}
  else assert.deepEqual(t.clips[0].notes.map(({id,...n})=>n),instruPhrase(p.id));
 }
 assert.deepEqual(added.find(t=>t.type==='bass').clips[0].notes.map(n=>n.midi),producerPhrase('NOIR','bass',0).map(n=>n.midi));
 await page.locator('#undo').click();saved=await save();assert.equal(saved.project.tracks.length,tracksBefore,'the kit leaves in one undo');
 // phone width: the panel wraps, nothing overflows
 await page.setViewportSize({width:390,height:844});await open();await page.locator('[data-producer-bank="GANG"]').click();
 const boxes=await page.locator('.instru-producer-mix li, .instru-producer-chip, .instru-sound-card').evaluateAll(nodes=>nodes.map(n=>{const b=n.getBoundingClientRect();return {x:b.x,right:b.right,width:b.width};}));
 for(const b of boxes)assert.ok(b.x>=-1&&b.right<=391&&b.width>0,'mobile overflow '+JSON.stringify(b));
 await page.screenshot({path:folder+'/gang-mobile.png',fullPage:true});
 assert.deepEqual(errors,[]);
 console.log('PASS: '+report.filter(r=>r.kind==='mix').length+' role chains and '+report.filter(r=>r.kind==='master').length+' master chains and '+report.filter(r=>r.kind==='kit').length+' full kits rendered (track gain '+Math.min(...gains)+' to '+Math.max(...gains)+' dB, no clipping, masters under −1 dBFS); bank mix panel, mixed track, role chain, master, tempo, full kit, undo and mobile');
}finally{await browser.close();}
