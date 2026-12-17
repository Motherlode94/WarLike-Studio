import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';

const root=path.resolve(import.meta.dirname,'..');
// Imported by scenarios, never run on their own.
const helpers=new Set(['browser-app-module','browser-viewport']);

test('every browser scenario in tests/ is run by a workflow',async()=>{
 const directory=path.join(root,'.github','workflows');
 const workflows=(await Promise.all((await readdir(directory)).filter(name=>name.endsWith('.yml')).map(name=>readFile(path.join(directory,name),'utf8')))).join('\n');
 const scenarios=(await readdir(path.join(root,'tests'))).filter(name=>/browser.*\.mjs$/.test(name)&&!name.endsWith('.test.mjs')).map(name=>name.slice(0,-4)).filter(name=>!helpers.has(name));
 assert.ok(scenarios.length>100,'the scan must see the scenarios ('+scenarios.length+')');
 const orphans=scenarios.filter(name=>!new RegExp('(^|[^A-Za-z0-9-])'+name+'($|[^A-Za-z0-9-])','m').test(workflows));
 assert.deepEqual(orphans,[],'add them to .github/workflows/browser-extras.yml');
});
