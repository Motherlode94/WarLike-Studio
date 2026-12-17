import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';

// A browser keys ES modules, workers and worklets by their full URL: './plugins.js' and
// './plugins.js?v=0.14.0' are two modules with two copies of every registry. Freshness is
// handled by dist/_headers (no-cache → revalidation), so local code URLs carry no query.
const dist=path.resolve(import.meta.dirname,'..','dist');
const local=/['"(=]((?:\.{1,2}\/|\/)[A-Za-z0-9_.\/-]+\.(?:js|css))(\?[^'")\s>]*)?['")]/g;

test('local scripts, modules and stylesheets are referenced by one URL, without a query string',async()=>{
 const files=(await readdir(dist,{recursive:true})).filter(file=>/\.(js|html)$/.test(file)&&!file.startsWith('vendor'));
 const offenders=[];let references=0;
 for(const file of files){
  const text=await readFile(path.join(dist,file),'utf8');
  for(const match of text.matchAll(local)){references++;if(match[2])offenders.push(file+' → '+match[1]+match[2]);}
 }
 assert.ok(references>400,'the scan must see the module graph ('+references+' references)');
 assert.deepEqual(offenders,[]);
});

test('unversioned code stays fresh: Cloudflare Pages revalidates HTML, JS and CSS',async()=>{
 const headers=await readFile(path.join(dist,'_headers'),'utf8');
 for(const route of ['/','/index.html','/*.js','/*.css'])assert.match(headers,new RegExp('^'+route.replace(/[.*\/]/g,'\\$&')+'\\n  Cache-Control: no-cache$','m'),route);
});
