// Pitch corrector key from the instrumental, and the guard against doubling a chain, in Chromium.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {emptyProject} from '../dist/audio.js';
import {encodeWav} from '../dist/wav.js';
import {placeInsert,ensurePlugins} from '../dist/plugins.js';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1500,height:950}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 // A 32-bar beat at 100 BPM in F minor (Fm, D♭, A♭, E♭), as in the beat analysis test.
 const rate=22050,bpm=100,bar=240/bpm,chords=Array.from({length:32},(_,i)=>[[5,3],[1,4],[8,4],[3,4]][i%4]),samples=new Float32Array(Math.round(chords.length*bar*rate));let seed=3;
 chords.forEach(([root,third],index)=>{const start=Math.round(index*bar*rate),end=Math.round((index+1)*bar*rate);
  for(const [midi,gain] of [[root+36,.5],[root+60,.3],[root+60+third,.3],[root+67,.3]]){const hz=440*2**((midi-69)/12);for(let i=start;i<end;i++){const t=(i-start)/rate;let v=0;for(let k=1;k<=5;k++)v+=Math.sin(2*Math.PI*hz*k*t)/k;samples[i]+=v*gain*.22*Math.min(1,t*40)*Math.exp(-t*.5);}}
  for(let beat=0;beat<4;beat++){const at=start+Math.round(beat*bar/4*rate);for(let i=0;i<rate*.03;i++){seed=(seed*16807)%2147483647;samples[at+i]+=(seed/1073741823-1)*.35*Math.exp(-i/(rate*.008));}}});
 const wav=Buffer.from(encodeWav({numberOfChannels:1,length:samples.length,sampleRate:rate,getChannelData:()=>samples}));
 const project=emptyProject();project.name='Tuner key QA';project.bpm=100;project.bars=32;project.pianoKey=9;project.pianoScale='major';
 const base=project.tracks.find(t=>t.type==='audio')||project.tracks[0];
 const beat={...structuredClone(base),id:'beat',name:'BEAT',type:'audio',clips:[{id:'prod',name:'Prod',start:0,length:32,audioId:'prodasset'}]};
 const vox={...structuredClone(base),id:'vox',name:'LEAD',type:'audio',clips:[]};ensurePlugins(vox);
 ['voxtune','voxclean','voxlevel','voxaireq','voxambience'].forEach((type,slot)=>{placeInsert(vox,slot,type);vox.effects[type].enabled=true;});
 Object.assign(vox.effects.voxtune,{key:9,scale:1}); // La majeur: the wrong key for this beat
 project.tracks=[beat,vox];
 await page.locator('#projectInput').setInputFiles({name:'tuner.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:0,assets:[{id:'prodasset',name:'prod.wav',data:wav.toString('base64')}]}))});
 await page.waitForFunction(()=>/Projet importé et sauvegardé|Ouverture impossible/.test(document.querySelector('#toast').textContent));
 assert.equal(await page.locator('#toast').textContent(),'Projet importé et sauvegardé.');await page.locator('#modal').waitFor({state:'hidden'});
 await page.evaluate(()=>{window.keys=[];window.addEventListener('warlike:tuner-key',e=>window.keys.push(e.detail));});
 await page.locator('[data-view=mixer]').click();
 await page.locator('#mixerView [data-mixer-track="vox"] [data-insert-open="voxtune"],#mixerView [data-mixer-track="vox"] [data-plugin-open="voxtune"]').first().click({force:true});
 const keyBar=page.locator('.floating-plugin:has([data-processor="voxtune"]) .tuner-key-bar').last();await keyBar.waitFor();
 await keyBar.locator('button').click();await page.waitForFunction(()=>window.keys.length>0,null,{timeout:120000});
 const found=await page.evaluate(()=>window.keys[0]);
 assert.equal(found.key.name,'Fa mineur');assert.equal(found.clip,'Prod');assert.deepEqual(found.values,{key:5,scale:0});assert.deepEqual([found.before.key,found.before.scale],[9,1]);
 assert.match(await page.locator('#toast').innerText(),/Fa mineur.*le correcteur était réglé ailleurs/);
 assert.equal(await page.locator('#sessionRoot').inputValue(),'5','the session follows');assert.equal(await page.locator('#sessionScale').inputValue(),'minor');
 // Adding the chain that is already there is refused with the reason.
 await page.keyboard.press('Escape');
 await page.locator('#mixerView [data-mixer-track="vox"] [data-template-track]').first().evaluate(n=>n.click());
 await page.locator('#templateSearch').waitFor();
 const pick=await page.evaluate(async()=>{const {MIX_TEMPLATES}=await import('/mix-master-templates.js');const want=['voxclean','voxlevel','voxaireq','voxambience'];const t=MIX_TEMPLATES.find(t=>{const ids=t.stages.map(s=>s.id.split('__')[0]);return want.filter(w=>ids.includes(w)).length>=Math.max(2,Math.ceil(new Set(ids).size*.6));});return t?.name||null;});
 assert.ok(pick,'a factory template shares this chain');
 await page.locator('#templateSearch').fill(pick);await page.waitForTimeout(250);
 await page.locator('input[name="templateApplyMode"][value="append"]').check();
 await page.locator('#applyMixMasterTemplate').click();
 assert.match(await page.locator('#toast').innerText(),/contient déjà .*doublerait ce traitement/);
 assert.equal(await page.evaluate(()=>document.getElementById('modal').open),true,'nothing was applied');
 assert.deepEqual(errors,[]);
 console.log('tuner key browser test passed · '+pick);
}finally{await browser.close();}
