import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';

import {readPolicy} from './csp-policy-helper.mjs';

const dist=path.resolve(import.meta.dirname,'..','dist');
test('every page is served with a Content-Security-Policy that blocks injected script',async()=>{
 const {directives}=await readPolicy();
 assert.deepEqual(directives['default-src'],["'self'"]);
 assert.deepEqual(directives['object-src'],["'none'"]);
 assert.deepEqual(directives['base-uri'],["'self'"]);
 assert.deepEqual(directives['form-action'],["'self'"]);
 const script=directives['script-src'];
 assert.ok(script.includes("'self'"));
 for(const source of script)assert.match(source,/^'(self|sha256-[A-Za-z0-9+\/]+=*)'$/,'script-src allows only our files and pinned inline scripts, not '+source);
});

test('each inline script is pinned by its hash, and no HTML uses inline event handlers',async()=>{
 const {directives}=await readPolicy(),allowed=new Set(directives['script-src']),used=new Set();
 for(const file of (await readdir(dist)).filter(name=>name.endsWith('.html'))){
  const html=await readFile(path.join(dist,file),'utf8');
  for(const match of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)){
   const hash="'sha256-"+createHash('sha256').update(match[1]).digest('base64')+"'";used.add(hash);
   assert.ok(allowed.has(hash),file+': inline script changed — add '+hash+' to script-src in dist/_headers, or move the script to a file');
  }
  assert.doesNotMatch(html,/<[^>]+\son[a-z]+\s*=/i,file+': inline event handlers are blocked by the policy');
 }
 for(const source of allowed)if(source!=="'self'")assert.ok(used.has(source),'stale hash in script-src: '+source);
});

test('application code never needs eval or script built from text',async()=>{
 for(const file of (await readdir(dist)).filter(name=>name.endsWith('.js'))){
  const text=await readFile(path.join(dist,file),'utf8');
  assert.doesNotMatch(text,/\beval\(|new Function\(|set(?:Timeout|Interval)\(\s*['"`]/,file);
 }
});
