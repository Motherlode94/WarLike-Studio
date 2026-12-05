// Plug-in browser in the manner of REAPER: folder tree (All, Favorites, Recently used, Types, Collections),
// list with Nom · Type · Collection, status line, keyboard insertion. Real app in Chromium.
import assert from 'node:assert/strict';import {mkdir} from 'node:fs/promises';import {chromium} from 'playwright';
await mkdir('artifacts/plugin-browser',{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 await page.locator('[data-view="mixer"]').click();
 const open=async(slot=0)=>{await page.locator('#mixerView [data-mixer-track]').first().locator('.insert-slot.empty [data-insert-slot]').first().click();await page.locator('.plugin-browser .picker-tree').waitFor();};
 await open();
 const tree=page.locator('.plugin-browser .picker-tree'),rows=page.locator('#pluginPickerResults [data-picker-load]'),status=page.locator('.plugin-browser .picker-status');
 const total=await rows.count();assert.equal(total,68,'all effects in one flat list');assert.match(await status.textContent(),/^68 plugins/);
 assert.equal(await tree.locator('[data-picker-node="all"] small').textContent(),'68');
 // Alphabetical list with Type and Collection columns.
 const names=await rows.locator('strong').allTextContents();assert.deepEqual(names,[...names].sort((a,b)=>a.localeCompare(b,'fr')));
 assert.equal(await page.locator('[data-picker-load="voxtune"] em').textContent(),'VOX LAB');assert.equal(await page.locator('[data-picker-load="voxtune"] small').textContent(),'Voix');
 // Collections folder.
 await tree.locator('[data-picker-bundle-node="VOX LAB"]').click();const vox=await rows.evaluateAll(b=>b.map(x=>x.dataset.pickerLoad));assert.ok(vox.length>=10&&vox.every(id=>id.startsWith('vox')),JSON.stringify(vox));assert.equal(await page.locator('#pickerBundle').inputValue(),'VOX LAB');
 // Type folder (exclusive, like REAPER folders).
 await tree.locator('[data-picker-category="EQ"]').click();const eq=await rows.evaluateAll(b=>b.map(x=>x.dataset.pickerLoad));assert.ok(eq.includes('vectoreq')&&eq.includes('circuiteq')&&!eq.includes('voxtune'));assert.equal(await page.locator('#pickerBundle').inputValue(),'all');
 // Favorites folder.
 await page.locator('[data-picker-favorite="circuiteq"]').click();await tree.locator('[data-picker-node="favorites"]').click();assert.deepEqual(await rows.evaluateAll(b=>b.map(x=>x.dataset.pickerLoad)),['circuiteq']);
 await page.screenshot({path:'artifacts/plugin-browser/favorites.png'});
 // Search across everything, then keyboard: ↓ then Enter inserts the highlighted plug-in.
 await tree.locator('[data-picker-node="all"]').click();await page.locator('#pluginSearch').fill('pitch correction');const found=await rows.evaluateAll(b=>b.map(x=>x.dataset.pickerLoad));assert.ok(found.includes('voxtune'),JSON.stringify(found));
 await page.locator('#pluginSearch').fill('vox tune');await page.locator('#pluginSearch').press('ArrowDown');assert.equal(await page.evaluate(()=>document.activeElement?.dataset.pickerLoad),'voxtune');
 await page.keyboard.press('Enter');await page.locator('#modal').waitFor({state:'hidden'});await page.locator('#pluginFloat .vox-tune-hardware').waitFor();
 await page.locator('#pluginFloat [data-float-close]').click();
 // Recently used: the inserted plug-in is remembered for the next picker.
 await open();assert.equal(await tree.locator('[data-picker-node="recent"] small').textContent(),'1');await tree.locator('[data-picker-node="recent"]').click();assert.deepEqual(await rows.evaluateAll(b=>b.map(x=>x.dataset.pickerLoad)),['voxtune']);
 await page.screenshot({path:'artifacts/plugin-browser/recent.png'});
 // Presets mode honours the Recent folder, and inserting through a preset is remembered too.
 await page.locator('#pickerMode').selectOption('presets');await tree.locator('[data-picker-node="recent"]').click();
 const recentPresets=await page.locator('#pluginPickerResults [data-picker-preset]').evaluateAll(b=>[...new Set(b.map(x=>x.dataset.pickerPreset))]);assert.deepEqual(recentPresets,['voxtune'],'presets of recent plug-ins only');
 await tree.locator('[data-picker-node="all"]').click();await page.locator('#pluginPickerResults [data-picker-preset="voxclean"]').first().dispatchEvent('click');await page.locator('#modal').waitFor({state:'hidden'});
 if(await page.locator('#pluginFloat [data-float-close]').isVisible())await page.locator('#pluginFloat [data-float-close]').click();
 await open();assert.equal(await tree.locator('[data-picker-node="recent"] small').textContent(),'2','preset insertion remembered');await tree.locator('[data-picker-node="recent"]').click();assert.deepEqual(await rows.evaluateAll(b=>b.map(x=>x.dataset.pickerLoad)),['voxclean','voxtune']);
 await tree.locator('[data-picker-node="all"]').click();await page.screenshot({path:'artifacts/plugin-browser/desktop.png'});
 // Mobile: the tree folds into a compact folder list, the list stays usable.
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(300);assert.equal(await tree.isVisible(),false,'tree folds on phones');const pick=page.locator('#pickerTreeSelect');const box=await pick.boundingBox();assert.ok(box&&box.x>=0&&box.x+box.width<=391,'compact folder list fits '+JSON.stringify(box));
await pick.selectOption({label:'VOX LAB (10)'});await page.waitForTimeout(100);assert.equal(await rows.count(),10,'compact folder list filters');assert.match(await pick.locator('option:checked').textContent(),/VOX LAB/);
 await page.screenshot({path:'artifacts/plugin-browser/mobile.png'});
 assert.deepEqual(errors,[]);console.log('PASS: REAPER-style plug-in browser (tree, list, favorites, recent, keyboard, mobile)');
}finally{await browser.close();}
