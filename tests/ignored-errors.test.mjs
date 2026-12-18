import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {noteIgnored,ignoredErrors,clearIgnoredErrors} from '../dist/ignored-errors.js';

const named=name=>Object.assign(new Error('x'),{name});

test('expected teardown errors are dropped, real failures are kept with their origin',()=>{
 clearIgnoredErrors();const debug=console.debug,seen=[];console.debug=(...args)=>seen.push(args);
 try{
  for(const name of ['InvalidStateError','InvalidAccessError','NotFoundError'])assert.equal(noteIgnored(named(name),'audio · disconnect'),false);
  assert.deepEqual(ignoredErrors(),[]);assert.equal(seen.length,0);
  assert.equal(noteIgnored(named('QuotaExceededError'),'view-options · localStorage'),true);
  assert.equal(noteIgnored(new TypeError('route is not a function'),'record-monitor · cleanup'),true);
  assert.equal(noteIgnored('plain text','x'),true);
 }finally{console.debug=debug;}
 const kept=ignoredErrors();
 assert.deepEqual(kept.map(entry=>[entry.where,entry.message]),[['view-options · localStorage','QuotaExceededError: x'],['record-monitor · cleanup','TypeError: route is not a function'],['x','plain text']]);
 assert.equal(seen.length,3);assert.match(seen[1][0],/erreur ignorée · record-monitor · cleanup/);
});

test('the journal is bounded and callers cannot alter it',()=>{
 clearIgnoredErrors();const debug=console.debug;console.debug=()=>{};
 try{for(let index=0;index<80;index++)noteIgnored(new Error('n'+index),'loop');}finally{console.debug=debug;}
 const kept=ignoredErrors();assert.equal(kept.length,50);assert.equal(kept[0].message,'Error: n30');assert.equal(kept.at(-1).message,'Error: n79');
 kept[0].message='changed';kept.length=0;assert.equal(ignoredErrors()[0].message,'Error: n30');
});

test('no application module swallows an error in an empty catch',async()=>{
 const dist=path.resolve(import.meta.dirname,'..','dist'),offenders=[];
 for(const file of (await readdir(dist)).filter(name=>name.endsWith('.js'))){
  const text=await readFile(path.join(dist,file),'utf8');
  const count=[...text.matchAll(/catch\s*(?:\(\s*[A-Za-z_$]*\s*\))?\s*\{\s*\}/g)].length;if(count)offenders.push(file+' ×'+count);
 }
 assert.deepEqual(offenders,[],'use noteIgnored(error, where) from ./ignored-errors.js');
});
