import {launchLoadedPublicDemo} from './browser-app-module.mjs';

async function sessionTab(page,tab){const button=page.locator('[data-session-tab="'+tab+'"]');await button.waitFor({state:'visible'});await button.click();if(tab==='demos')await page.locator('#modal [data-factory-project-open]').first().waitFor({state:'visible'});}
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true});
const directory='artifacts/beat-demos';await mkdir(directory,{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[],externalKits=[];
 page.on('request',r=>{if(r.url().includes('oramics.github.io'))externalKits.push(r.url());});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'load'});
 await sessionTab(page,'create');await page.locator('#libraryNew').waitFor({state:'visible'});
 await sessionTab(page,'demos');
 const demoButtons=page.locator('#modal [data-factory-project-open]');
 assert.equal(await page.locator('.project-public-demos [data-public-demo]').count(),0,'the removed public demo buttons must not return');
 assert.equal(await demoButtons.count(),6,'the project catalog displays six editable compositions per page');
 assert.match(await page.locator('#modal [data-composition-page-status]').textContent(),/Page 1 \/ \d+/,'composition pagination is available');
 await page.setViewportSize({width:390,height:844});
 for(const button of await demoButtons.all()){
  const box=await button.boundingBox();assert.ok(box&&box.x>=0&&box.x+box.width<=391,'demo button exceeds mobile viewport');
 }
 await page.screenshot({path:directory+'/library-mobile.png',fullPage:true});
 await page.setViewportSize({width:1440,height:960});
 const renders=await page.evaluate(async()=>{
  const {AudioEngine}=await import('./audio.js');
  const {createBeatDemoSession}=await import('./beat-demo-sessions.js');
  const {encodeWav}=await import('./wav.js');
  const decoder=new AudioContext(),results=[];
  function stats(buffer){
   let peak=0,energy=0;for(let ch=0;ch<buffer.numberOfChannels;ch++)for(const v of buffer.getChannelData(ch)){
    if(!Number.isFinite(v))throw Error('Nonfinite audio');peak=Math.max(peak,Math.abs(v));energy+=v*v;
   }
   return {peak,rms:Math.sqrt(energy/(buffer.length*buffer.numberOfChannels))};
  }
  for(const kind of ['drill','trap808','trap-air','funk']){
   const p=createBeatDemoSession(kind),renderer=new AudioEngine(()=>p,()=>new Map());
   const buffer=await renderer.renderRange({sampleRate:44100,tail:false});
   const sections=p.sections.map(section=>{
    const pcm=buffer.getChannelData(0),start=Math.round(section.start*240/p.bpm*44100),end=Math.round((section.start+section.length)*240/p.bpm*44100);
    let energy=0;for(let i=start;i<end;i++)energy+=pcm[i]**2;
    return {name:section.name,rms:Math.sqrt(energy/(end-start))};
   });
   // Exercise the real WAV encoder and browser decoder for the complete score.
   const wav=encodeWav(buffer,{bits:24}),header=new DataView(wav);
   const decoded=await decoder.decodeAudioData(wav.slice(0));
   let sub=null;
   {
    const stem=structuredClone(p);stem.tracks=stem.tracks.filter(t=>t.type==='bass');stem.tracks[0].volume=0;stem.masterVolume=0;
    const dry=await renderer.renderRange({project:stem,startBar:12,endBar:16,sampleRate:44100,tail:false,clean:true});
    const pcm=dry.getChannelData(0),alpha=1-Math.exp(-2*Math.PI*90/44100);let low=0,energy=0;
    for(const v of pcm){low+=alpha*(v-low);energy+=low*low;}
    sub={...stats(dry),lowRms:Math.sqrt(energy/pcm.length)};
   }
   let percussion=null;
   if(kind==='funk'){percussion={};for(const voice of ['kick','tom','rim','clap','perc','hat','open','shaker']){const raw=await renderer.renderDrumWav(voice,p.tracks[0].instrument);percussion[voice]=stats(await decoder.decodeAudioData(raw));}}
   results.push({kind,percussion,...stats(buffer),sections,wav:{bytes:wav.byteLength,bits:header.getUint16(34,true),sampleRate:decoded.sampleRate,frames:decoded.length,rms:stats(decoded).rms},sub});
  }
  // Measure a real dry slide: late fundamental must be an octave above the
  // opening fundamental, with the harmonic oscillator following the same bend.
  const slideContext=new OfflineAudioContext(2,44100*2,44100);
  const slideEngine=new AudioEngine(()=>({tracks:[],masterVolume:0}),()=>new Map());
  slideEngine.synth(slideContext,slideContext.destination,'bass',33,.01,1.5,false,{body:.8,harmonics:0,release:.2},.8,null,{slide:12});
  const slideBuffer=await slideContext.startRendering(),data=slideBuffer.getChannelData(0);
  const frequency=(a,b)=>{const crossings=[];for(let i=Math.ceil(a*44100);i<b*44100;i++)if(data[i-1]<0&&data[i]>=0)crossings.push(i-1-data[i-1]/(data[i]-data[i-1]));return 44100*(crossings.length-1)/(crossings.at(-1)-crossings[0]);};
  results[0].slide={earlyHz:frequency(.2,.6),lateHz:frequency(1.44,1.55)};
  await decoder.close();return results;
 });
 await writeFile(directory+'/audio-report.json',JSON.stringify(renders,null,2)+'\n');
 assert.ok(Math.abs(renders[0].slide.earlyHz-55)<.2);
 assert.ok(Math.abs(renders[0].slide.lateHz-110)<1,'808 pitch ramp is missing from the actual audio');
 for(const r of renders){
  assert.ok(r.peak>.03&&r.peak<.9,r.kind+' missing signal or clipping: '+r.peak);
  assert.ok(r.rms>.006,r.kind+' mix virtually inaudible');
  assert.ok(r.sections.every(s=>s.rms>.003),r.kind+' has a silent section');
  assert.equal(r.wav.bits,24);assert.equal(r.wav.sampleRate,44100);assert.ok(Math.abs(r.wav.rms-r.rms)<.00001);
  if(r.percussion)for(const [voice,s] of Object.entries(r.percussion))assert.ok(s.rms>.0003&&s.peak<1,'silent/clipped baile voice '+voice);
  if(r.sub){assert.ok(r.sub.rms>.04,r.kind+' silent 808');assert.ok(r.sub.lowRms/r.sub.rms>.55,r.kind+' lacks sub energy');}
 }
 // Actual project launch, transport, portable download/import and cold reload.
 for(const [kind,bpm,name] of [['drill',142,'WARLIKE · Drill nocturne'],['trap808',140,'WARLIKE · Atlanta After Dark'],['trap-air',146,'WARLIKE · Atlanta Floating'],['funk',130,'WARLIKE · Baile Tamborzão']]){
  await sessionTab(page,'demos');
  assert.equal(await page.locator('#modal .project-public-demos').count(),0);
  await launchLoadedPublicDemo(page,kind);
  await page.locator('#modal').waitFor({state:'hidden'});
  assert.equal(await page.locator('#projectName').inputValue(),name);assert.equal(await page.locator('#bpm').inputValue(),String(bpm));
  await page.locator('#play').click();await page.waitForFunction(()=>document.getElementById('play').getAttribute('aria-label')==='Pause');
  assert.doesNotMatch(await page.locator('#toast').textContent(),/undefined/,'sample loading status needs a real instrument name');
  await page.locator('#stop').click();
  await page.screenshot({path:directory+'/'+kind+'.png',fullPage:true});
  await page.locator('#projectMenuBtn').click();
  const downloadPromise=page.waitForEvent('download');await page.locator('#saveProject').click();
  const download=await downloadPromise,path=directory+'/'+kind+'.chayah';await download.saveAs(path);
  const saved=JSON.parse(await readFile(path,'utf8'));
  assert.equal(saved.project.demoGenre,kind);assert.equal(saved.project.tracks.filter(t=>t.type!=='bus').length,kind==='funk'?10:12);
   assert.equal(saved.project.tracks.filter(t=>t.type==='wlvox'&&t.clips.length).length,3,'complete public demos must contain lead, harmonies and adlibs');
  const buses=saved.project.tracks.filter(t=>t.type==='bus');
  assert.equal(buses.length,4,'complete demos require drums, bass, music and vocal group buses');
  assert.deepEqual(buses.map(t=>t.id).sort(),['demobusbass','demobusdrums','demobusmusic','demobusvocals']);
  for(const bus of buses){assert.equal(bus.output,'master');assert.equal(bus.volume,0);assert.ok(saved.project.tracks.some(t=>t.type!=='bus'&&t.output===bus.id),'group bus must receive a source');}
  for(const t of saved.project.tracks.filter(t=>t.type!=='bus'&&t.clips.length))assert.ok(buses.some(b=>b.id===t.output),'source must route to its group bus');assert.equal(saved.masterVolume,0);
  const bass=saved.project.tracks.find(t=>t.type==='bass');
  if(kind==='trap808'){
   assert.equal(saved.project.bars,112,'Atlanta After Dark must have 112 editable bars');
   assert.equal(saved.project.fullSong,true);
   assert.equal(saved.project.demoRevision,4);
   assert(bass?.clips.length>4,'extended Atlanta 808 must cover more than four blocks');
   assert(saved.project.sections.some(s=>s.name==='COUPLET C'));
   assert.equal(saved.project.sections.at(-1).start+saved.project.sections.at(-1).length,112);
   for(const track of saved.project.tracks)for(const clip of track.clips)
    assert(clip.start>=0&&clip.start+clip.length<=112+1e-7,'out-of-range full-length clip');
   assert(saved.project.tracks[5].clips.some(c=>Math.abs(c.start-1/48)<1e-9),
    'original microtiming must survive in an intro block');
  }else{
   // Every public beat is a complete song: form, written variations, plugins and automation.
   const layout={drill:104,'trap-air':104,rage:88,funk:80}[kind],bars=saved.project.bars;
   assert.equal(bars,layout,kind+' must be laid out as a full song');
   assert.equal(saved.project.fullSong,true);assert.equal(saved.project.demoSong,1);
   assert.ok(bars*240/saved.project.bpm>=130,'a song lasts more than two minutes');
   assert.ok(saved.project.sections.length>=7&&/INTRO/.test(saved.project.sections[0].name)&&/OUTRO/.test(saved.project.sections.at(-1).name));
   assert.ok(bass?.clips.length>=16,'the bass plays through the song');
   for(const track of saved.project.tracks)for(const clip of track.clips)assert(clip.start>=0&&clip.start+clip.length<=bars+1e-7,'out-of-range clip');
   assert.ok(saved.project.tracks.filter(t=>Object.keys(t.automation?.curves||{}).length).length>=5,'automation is written on tracks and buses');
   assert.ok(saved.project.tracks.some(t=>t.inserts?.some(id=>id&&/^forge/.test(id))),'FORGE plugins are used');
  }
  if(kind==='drill')assert.ok(saved.project.tracks[1].clips.some(c=>c.notes.some(n=>n.slide===12)),'808 slides survive');
  if(kind==='drill')assert.ok(saved.project.tracks[5].clips.some(c=>Math.abs(c.start%4-1/32)<1e-9),'hi-hat microtiming survives');
  if(kind==='trap-air'){assert.ok(saved.project.tracks[5].clips.some(c=>Math.abs(c.start%4-1/48)<1e-9));assert.ok(saved.project.tracks[5].clips.some(c=>Math.abs(c.start%4-1/24)<1e-9));}
  await page.locator('#projectInput').setInputFiles(path);
  await page.waitForFunction(()=>document.getElementById('toast')?.textContent.includes('Projet importé et sauvegardé.'));
  await page.reload({waitUntil:'load'});await page.locator('[data-project-open]').first().waitFor({state:'visible'});
  assert.ok((await page.locator('[data-project-open]').count())>=2);
  await sessionTab(page,'open');await page.locator('[data-project-open]').first().click();await page.locator('#modal').waitFor({state:'hidden'});
  assert.equal(await page.locator('#projectName').inputValue(),name);assert.equal(await page.locator('#bpm').inputValue(),String(bpm));
  await page.locator('#projectMenuBtn').click();await page.locator('#myProjects').click();await sessionTab(page,'create');await page.locator('#libraryNew').waitFor({state:'visible'});
 }
 assert.deepEqual(errors,[]);assert.deepEqual(externalKits,[],'baile kit must work without acoustic sample downloads');
 console.log('PASS: piano-preserving drill, two Atlanta directions and baile funk complete audio, 808 sub energy, 24-bit WAV, mobile library, transport and project round-trip',JSON.stringify(renders));
}finally{await browser.close();}
