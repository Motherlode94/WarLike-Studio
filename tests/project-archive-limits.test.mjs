import test from 'node:test';
import assert from 'node:assert/strict';
import {expandProjectFiles,MAX_PROJECT_BYTES,MAX_PROJECT_FILES} from '../dist/project-archive.js';

// A stand-in that reports a size without allocating it.
const fake=(name,size)=>({name,size});

test('une session de plus de 128 Mio (prises voix incluses) s’importe',async()=>{
 const big=fake('album.chayah',300*1024*1024);
 assert.deepEqual(await expandProjectFiles([big]),[big]);
});

test('les limites restent explicites',async()=>{
 await assert.rejects(expandProjectFiles([fake('x.chayah',MAX_PROJECT_BYTES+1)]),/x\.chayah pèse .* une session est limitée à 500 Mio/);
 await assert.rejects(expandProjectFiles([fake('a.chayah',300*1048576),fake('b.chayah',300*1048576)]),/plusieurs fois/);
 await assert.rejects(expandProjectFiles(Array.from({length:MAX_PROJECT_FILES+1},(_,i)=>fake(i+'.chayah',1))),/Maximum 32 projets par import/);
});

test('reste sous la longueur maximale d’une chaîne V8',()=>assert.ok(MAX_PROJECT_BYTES<2**29-24));
