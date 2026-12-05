import {selectMasterModule,closeMasterRack} from './master-rack-helpers.mjs';
import {chooseFolderPreset} from './preset-picker-helpers.mjs';
import assert from 'node:assert/strict';import {mkdir} from 'node:fs/promises';import {chromium} from 'playwright';
await mkdir('artifacts/vox-suite',{recursive:true});const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 const ids=['voxtune','voxclean','voxlevel','voxaireq','voxambience'];
 for(const id of ids){
  await page.locator('#openMastering').click();await page.locator('#masteringView [data-add-insert-track="master"]').click();
  await page.locator('#pickerBundle').selectOption('VOX LAB');await page.locator('#pickerMode').selectOption('presets');assert.equal(await page.locator('[data-picker-preset^="vector"]').count(),0);
  await chooseFolderPreset(page.locator('[data-picker-preset="'+id+'"]').first());await page.locator('#modal').waitFor({state:'hidden'});
 }
 const master=page.locator('#masteringView');
 for(const [id,count] of [['voxtune',10],['voxclean',9],['voxlevel',8],['voxaireq',7],['voxambience',6]]){
  await selectMasterModule(page,id);
  const module=master.locator('.master-module').filter({has:page.locator('[data-master-power="'+id+'"]')});
  assert.equal(await module.locator('[data-master-param]').count(),count);assert.ok(await module.locator('.vox-master-presets').isVisible());
 }
 const ambience=master.locator('.vox-ambience-hardware');
 await ambience.locator('.vox-master-presets select').selectOption('1');assert.equal(await ambience.locator('[data-master-param="voxambience.slap"]').inputValue(),'118');
 await ambience.locator('.vox-master-presets input').fill('Suite QA');await ambience.locator('[data-vox-save]').click();
 assert.ok((await ambience.locator('.vox-master-presets select').innerText()).includes('Suite QA'));
 const bank=await page.evaluate(()=>JSON.parse(localStorage.getItem('warlike.plugin.user-presets.v1')));assert.ok(bank.some(p=>p.name==='Suite QA'&&p.plugin==='voxambience'&&p.values.slap===118));
 for(const theme of ['forest','graphite','slate','light']){await page.locator('.top-actions [data-studio-theme]').selectOption(theme);await page.screenshot({path:'artifacts/vox-suite/'+theme+'.png'});}
 await page.locator('#projectMenuBtn').click();const pending=page.waitForEvent('download');await page.locator('#saveProject').click();const file=await pending;await file.saveAs('artifacts/vox-suite/chain.chayah');
 const {readFile}=await import('node:fs/promises');const saved=JSON.parse(await readFile('artifacts/vox-suite/chain.chayah','utf8'));
 assert.deepEqual(saved.project.mastering.inserts.filter(Boolean),ids);assert.equal(saved.project.mastering.voxambience.slap,118);
 // Resize triggers the host's debounced render, replacing the master hardware DOM.
 await ambience.waitFor({state:'visible'});
 const desktopAmbience=await ambience.elementHandle();assert.ok(desktopAmbience);
 await page.setViewportSize({width:390,height:844});
 await page.waitForFunction(previous=>innerWidth===390&&!previous.isConnected,desktopAmbience);
 await desktopAmbience.dispose();
 await ambience.waitFor({state:'visible'});
 await page.waitForFunction(()=>{const face=document.querySelector('#masteringView .vox-ambience-hardware');if(!face?.isConnected)return false;face.scrollIntoView({block:'nearest',inline:'nearest'});const rect=face.getBoundingClientRect();return rect.width>0&&rect.width<=innerWidth;});
 assert.equal(await ambience.locator('[data-master-param="voxambience.slap"]').inputValue(),'118');
 await page.screenshot({path:'artifacts/vox-suite/mobile.png'});
 await page.setViewportSize({width:1440,height:960});
 await closeMasterRack(page);await page.locator('[data-view="mixer"]').click();await page.locator('#mixerView [data-mixer-track]').first().locator('.insert-slot.empty [data-insert-slot]').first().click();
 await page.locator('#pickerBundle').selectOption('VOX LAB');await page.locator('#pickerMode').selectOption('presets');await page.locator('#pluginSearch').fill('Suite QA');
 await chooseFolderPreset(page.locator('[data-picker-preset="voxambience"]'));await page.locator('#modal').waitFor({state:'hidden'});
 const track=page.locator('#pluginFloat .vox-ambience-hardware');await track.waitFor();assert.equal(await track.locator('[data-param="voxambience.slap"]').inputValue(),'118');
 assert.deepEqual(errors,[]);console.log('PASS: five live VOX LAB surfaces, factory picker, user preset, chain order, project persistence, four themes and mobile');
}finally{await browser.close();}
