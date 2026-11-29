import assert from 'node:assert/strict';import {readFile,mkdir} from 'node:fs/promises';import {chromium} from 'playwright';
// Asset Store chain packs installed in localStorage → grouped chain picker in the track panel,
// one click adds the chain to free inserts; the extensions page lists each pack by name.
const out='artifacts/extension-chains';await mkdir(out,{recursive:true});
const ids=['studio-home-recording-chains','studio-rage-chains','studio-beat-chains','studio-fx-chains'];
const entries={};for(const id of ids)entries[id]={id,version:'1.0.0',schema:'warlike.studio.track-chains.v1',enabled:true,installedAt:new Date().toISOString(),data:JSON.parse(await readFile('../warlike-asset-stores/extensions/'+id+'.json','utf8'))};
const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:1440,height:960}});await ctx.addInitScript(v=>{if(!localStorage.getItem('warlike.extensions.v1'))localStorage.setItem('warlike.extensions.v1',v);},JSON.stringify(entries));
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 // Same as the Plugins tab of the track panel (opened from a clip double-click, then « Plugins »).
 await page.evaluate(()=>document.getElementById('pluginsTab').click());
 const select=page.locator('.track-chain-extension select');await select.waitFor({state:'attached',timeout:15000});
 const groups=await select.locator('optgroup').evaluateAll(g=>g.map(x=>x.label+':'+x.children.length));
 assert.equal(groups.length,4,JSON.stringify(groups));
 await select.selectOption('studio-home-recording-chains:voix-maison-propre');await page.locator('.track-chain-extension button').click();
 await page.waitForFunction(()=>/ajoutée aux inserts libres/.test(document.getElementById('toast').textContent));
 await page.locator('[data-view="mixer"]').click();
 const loaded=await page.locator('#mixerView [data-mixer-track]').first().locator('[data-insert-open]').evaluateAll(b=>b.map(x=>x.dataset.insertOpen));
 assert.deepEqual(loaded.slice(0,5),['forgeclean','sculpt','forgeride','sibil','glue'],JSON.stringify(loaded));
 await page.screenshot({path:out+'/mixer.png'});
 await page.goto('http://127.0.0.1:8765/extensions.html');await page.locator('.item').first().waitFor();
 const names=await page.locator('.item h2').allTextContents();assert.ok(names.some(n=>n.startsWith('Rage · Hyperpop')),JSON.stringify(names));
 await page.screenshot({path:out+'/extensions.png'});
 assert.deepEqual(errors,[]);console.log('PASS chain packs:',JSON.stringify(groups),'→',loaded.slice(0,5).join(' > '));
}finally{await browser.close();}
