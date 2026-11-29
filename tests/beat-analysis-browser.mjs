// Beat analysis in Chromium: tempo, key and chords of an imported audio clip, applied to the session.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const out='artifacts/beat-analysis';await mkdir(out,{recursive:true});
import {emptyProject} from '../dist/audio.js';
import {encodeWav} from '../dist/wav.js';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1500,height:950}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 // An eight-bar beat at 100 BPM in F minor: Fm, D♭, A♭, E♭ twice, a bass on each root and a click on every beat.
 const rate=22050,bpm=100,bar=240/bpm,chords=[[5,3],[1,4],[8,4],[3,4],[5,3],[1,4],[8,4],[3,4]],samples=new Float32Array(Math.round(chords.length*bar*rate));let seed=3;
 chords.forEach(([root,third],index)=>{
  const start=Math.round(index*bar*rate),end=Math.round((index+1)*bar*rate);
  for(const [midi,gain] of [[root+36,.5],[root+60,.3],[root+60+third,.3],[root+67,.3]]){const hz=440*2**((midi-69)/12);for(let i=start;i<end;i++){const t=(i-start)/rate;let v=0;for(let k=1;k<=5;k++)v+=Math.sin(2*Math.PI*hz*k*t)/k;samples[i]+=v*gain*.22*Math.min(1,t*40)*Math.exp(-t*.5);}}
  for(let beat=0;beat<4;beat++){const at=start+Math.round(beat*bar/4*rate);for(let i=0;i<rate*.03;i++){seed=(seed*16807)%2147483647;samples[at+i]+=(seed/1073741823-1)*.35*Math.exp(-i/(rate*.008));}}
 });
 const wav=Buffer.from(encodeWav({numberOfChannels:1,length:samples.length,sampleRate:rate,getChannelData:()=>samples}));
 const project=emptyProject();project.name='Analyse QA';project.bpm=100;project.bars=8;project.pianoKey=9;project.pianoScale='minor';
 project.tracks[0].clips=[{id:'beat',name:'Prod importée',start:0,length:8,audioId:'beatasset'}];
 await page.locator('#projectInput').setInputFiles({name:'analyse.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:0,assets:[{id:'beatasset',name:'prod.wav',data:wav.toString('base64')}]}))});
 await page.waitForFunction(()=>/Projet importé et sauvegardé|Ouverture impossible/.test(document.querySelector('#toast').textContent));
 assert.equal(await page.locator('#toast').textContent(),'Projet importé et sauvegardé.');await page.locator('#modal').waitFor({state:'hidden'});
 // Right-click the clip: the analysis is one of its commands.
 await page.locator('[data-clip="beat"]').click({button:'right',position:{x:200,y:20}});
 await page.locator('[data-context-action="clip-analyse"]').click();
 await page.locator('.beat-analysis').waitFor({state:'visible'});
 const text=await page.locator('.beat-analysis').innerText();
 assert.match(text,/100\.0 BPM/,'tempo of the beat');
 assert.equal(await page.locator('[data-analysis-key]').innerText(),'Fa mineur');assert.equal(await page.locator('[data-analysis-unsure]').count(),0,'a clear beat is not flagged as uncertain');assert.match(text,/relative : La♭ majeur/);
 const cells=await page.locator('[data-analysis-chords] span').evaluateAll(nodes=>nodes.map(n=>n.lastChild.textContent));
 assert.deepEqual(cells,['Fam','Ré♭','La♭','Mi♭','Fam','Ré♭','La♭','Mi♭'],'one chord per bar, spelled in the key');
 assert.match(text,/Progression : Fam → Ré♭ → La♭ → Mi♭ → Fam/);
 await page.screenshot({path:out+'/analysis.png'});
 // Reading the same audio on the half-tempo grid gives one chord for every two bars of the beat.
 await page.locator('[data-chord-grid="50"]').click();
 assert.equal(await page.locator('[data-analysis-chords] span').count(),4);
 await page.locator('[data-chord-grid="100"]').click();
 // Apply the key to the session.
 await page.locator('[data-key-apply="5:minor"]').click();
 assert.equal(await page.locator('#sessionRoot').inputValue(),'5');assert.equal(await page.locator('#sessionScale').inputValue(),'minor');
 assert.match(await page.locator('#toast').textContent(),/Fa mineur/);
 // Chords as markers on the ruler, through the Edit menu this time.
 await page.locator('[data-clip="beat"]').click({position:{x:200,y:20}});
 await page.locator('#editMenuBtn').click();await page.getByRole('menuitem',{name:'Clip'}).click();await page.getByRole('menuitem',{name:/Analyser : tempo, tonalité, accords/}).click();
 await page.locator('[data-chord-markers]').click();
 await page.waitForFunction(()=>/8 accords posés en marqueurs/.test(document.querySelector('#toast').textContent));
 const flags=await page.locator('.marker-flag').evaluateAll(nodes=>nodes.map(n=>n.textContent.replace(/^\d+/,'').trim()+'@'+Math.round(parseFloat(n.style.left))));
 assert.deepEqual(flags,['Fam@0','Ré♭@13','La♭@25','Mi♭@38','Fam@50','Ré♭@63','La♭@75','Mi♭@88'],'each chord sits on its bar');
 await page.keyboard.press('Escape');await page.locator('#timelineScroll').click({position:{x:700,y:600}});await page.keyboard.press('Control+z');await page.waitForTimeout(300);
 assert.equal(await page.locator('.marker-flag').count(),0,'one undo removes the chord markers');
 assert.deepEqual(errors,[]);
 console.log('PASS beat analysis: 100.0 BPM, Fa mineur, '+cells.join(' ')+', key applied, chords as markers');
}finally{await browser.close();}
