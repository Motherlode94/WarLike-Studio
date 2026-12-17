import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';

const dist=path.resolve(import.meta.dirname,'..','dist');
// The policy Cloudflare Pages sends with every static file (dist/_headers, block /*).
export async function readPolicy(){
 const headers=await readFile(path.join(dist,'_headers'),'utf8');
 const block=headers.split(/^(?=\S)/m).find(part=>part.startsWith('/*\n'));
 assert.ok(block,'_headers has a /* block');
 const line=block.split('\n').find(row=>row.trim().startsWith('Content-Security-Policy:'));
 assert.ok(line,'the /* block carries the policy');
 const policy=line.trim().slice('Content-Security-Policy:'.length).trim();
 return {policy,directives:Object.fromEntries(policy.split(';').map(part=>part.trim().split(/\s+/)).map(([name,...values])=>[name,values]))};
}
