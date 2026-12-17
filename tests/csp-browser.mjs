import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {readPolicy} from './csp-policy-helper.mjs';

// python -m http.server ignores dist/_headers, so this scenario serves dist/ itself with the
// policy Cloudflare Pages will send, and fails on any securitypolicyviolation event.
const dist=path.resolve(import.meta.dirname,'..','dist'),{policy}=await readPolicy();
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=createServer(async(request,response)=>{
 const name=decodeURIComponent(new URL(request.url,'http://x').pathname),file=path.join(dist,name.endsWith('/')?name+'index.html':name);
 if(!file.startsWith(dist))return response.writeHead(403).end();
 try{const body=await readFile(file);response.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Security-Policy':policy,'X-Content-Type-Options':'nosniff'}).end(body);}
 catch{response.writeHead(404,{'Content-Security-Policy':policy}).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900}});
 await context.addInitScript(()=>{window.__csp=[];document.addEventListener('securitypolicyviolation',event=>window.__csp.push(event.violatedDirective+' ← '+(event.blockedURI||'inline')+' @'+event.sourceFile+':'+event.lineNumber));});
 const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 const violations=async label=>(await page.evaluate(()=>window.__csp.splice(0))).map(item=>label+': '+item);
 const found=[];
 await page.goto(origin+'/',{waitUntil:'load'});
 await page.locator('[data-session-tab="create"]').click();await page.locator('#libraryNew').click();await page.locator('#modal').waitFor({state:'hidden'});
 // Play starts the audio engine: worklets, workers and sample fetches all go through the policy.
 await page.locator('#play').click();await page.waitForTimeout(2500);await page.locator('#stop').click();
 await page.evaluate(()=>document.getElementById('pluginsTab')?.click());await page.waitForTimeout(500);
 found.push(...await violations('index.html'));
 for(const name of ['extensions.html','diagnostics.html','hardi-file-tools.html','audio-quality-check.html','_demos-qa.html']){
  await page.goto(origin+'/'+name,{waitUntil:'load'});await page.waitForTimeout(1500);
  found.push(...await violations(name));
 }
 assert.deepEqual(found,[],'the Content-Security-Policy must not block the application');
 assert.deepEqual(errors,[]);
 // The policy does its job: script injected as markup or as text is refused.
 await page.goto(origin+'/',{waitUntil:'load'});
 const injected=await page.evaluate(async()=>{const holder=document.createElement('div');holder.innerHTML='<img src="/favicon.png" onload="window.__pwned=1" onerror="window.__pwned=1">';document.body.append(holder);const script=document.createElement('script');script.textContent='window.__pwned=2';document.body.append(script);await new Promise(resolve=>setTimeout(resolve,800));return {pwned:window.__pwned||0,blocked:window.__csp.length};});
 assert.equal(injected.pwned,0,'injected script must not run');assert.ok(injected.blocked>=2,'both injections are reported as violations');
 console.log('PASS Content-Security-Policy: application, audio engine and 5 secondary pages run without violation; injected script blocked');
}finally{await browser.close();server.close();}
