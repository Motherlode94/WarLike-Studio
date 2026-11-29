// Plug-in faces in Chromium: knob caps sit on their knobs, display labels are not covered by an outline,
// value boxes show their whole value, and the knobs of a row do not overlap.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {emptyProject} from '../dist/audio.js';
import {placeInsert,ensurePlugins} from '../dist/plugins.js';
const types=['vectorcomp','vectoreq','vectorlimit','circuitbus','circuiteq','circuitcolor','voxlevel','voxclean','voxaireq','voxambience','voxtune','exostrip','exofocus','exoair','exospace','forgeclean','sibil','glue'];
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1500,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('html[data-app-ready=true]').waitFor({state:'attached'});
 const report=[];
 for(let group=0;group<types.length;group+=6){
  const batch=types.slice(group,group+6),project=emptyProject();project.name='Faces '+group;
  const base=project.tracks.find(t=>t.type==='audio')||project.tracks[0],track={...structuredClone(base),id:'vox',name:'VOIX',type:'audio',clips:[]};
  ensurePlugins(track);batch.forEach((type,slot)=>{placeInsert(track,slot,type);track.effects[type].enabled=true;});project.tracks=[track];
  await page.locator('#projectInput').setInputFiles({name:'faces.chayah',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'chayah-studio',project,masterVolume:0,assets:[]}))});
  await page.waitForFunction(name=>document.getElementById('projectName').value===name,project.name);await page.locator('#modal').waitFor({state:'hidden'});
  await page.locator('[data-view=mixer]').click();
  for(const type of batch){
   await page.locator(`#mixerView [data-mixer-track="vox"] [data-insert-open="${type}"],#mixerView [data-mixer-track="vox"] [data-plugin-open="${type}"]`).first().click({force:true});
   const win=page.locator(`.floating-plugin:has([data-processor="${type}"])`).last();await win.waitFor();await page.waitForTimeout(250);
   const seen=await win.evaluate(root=>{
    const knobs=[...root.querySelectorAll('.plugin-window .knob')],floating=[],overlaps=[],cut=[],outlined=[];
    for(const knob of knobs){const cap=getComputedStyle(knob,'::before');if(cap.content!=='none'&&cap.transform!=='none'&&cap.position!=='absolute')floating.push(knob.querySelector('input')?.getAttribute('aria-label')||'?');}
    const boxes=knobs.map(k=>k.getBoundingClientRect()).filter(r=>r.width>0);
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j],w=Math.min(a.right,b.right)-Math.max(a.left,b.left),h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);if(w>2&&h>2)overlaps.push([i,j]);}
    for(const value of root.querySelectorAll('.plugin-window .param>.param-value'))if(value.scrollWidth>value.clientWidth+1)cut.push(value.textContent);
    for(const text of root.querySelectorAll('.plugin-window svg text'))if(getComputedStyle(text).stroke!=='none')outlined.push(text.textContent);
    return {knobs:knobs.length,floating,overlaps:overlaps.length,cut,outlined};});
   report.push(type+':'+seen.knobs);
   assert.ok(seen.knobs>0,type+' shows knobs');
   assert.deepEqual(seen.floating,[],type+': knob caps are positioned on their knobs');
   assert.equal(seen.overlaps,0,type+': knobs do not overlap');
   assert.deepEqual(seen.cut,[],type+': value boxes show the whole value');
   assert.deepEqual(seen.outlined,[],type+': display labels are not outlined');
   await page.keyboard.press('Escape');
  }
 }
 assert.deepEqual(errors,[]);
 console.log('plugin knob visuals browser test passed · '+report.join(' '));
}finally{await browser.close();}
