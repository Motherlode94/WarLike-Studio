import test from 'node:test';
import assert from 'node:assert/strict';
import {StudioCloudClient,StudioCloudError} from '../dist/studio-cloud-client.js';

const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const response=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
test('cloud client requires HTTPS',()=>{
 assert.throws(()=>new StudioCloudClient({baseUrl:'http://warlike.example'}),/HTTPS/);
});
test('uses credentials, does not send client-selected owner ID',async()=>{
 let seen;
 const client=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async(url,opts)=>{seen={url,opts};return response({id,revision:1});}});
 await client.createProject({name:'A'});
 assert.equal(seen.opts.credentials,'include');
 assert.equal(seen.opts.cache,'no-store');
 assert.equal(seen.opts.method,'POST');
 assert.deepEqual(JSON.parse(seen.opts.body),{project:{name:'A'}});
 assert.equal(seen.url,'https://example.test/api/studio/projects');
});
test('rejects missing or invalid server identity',async()=>{
 const c=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async()=>response({userId:'a',studioAccess:false})});
 await assert.rejects(c.identity(),StudioCloudError);
});
test('denied project access fails closed',async()=>{
 const c=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async()=>response({code:'FORBIDDEN'},403)});
 await assert.rejects(c.getProject(id),e=>e.status===403);
});
test('refuses stale writes and requires expected revision',async()=>{
 let seen;
 const c=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async(_url,opts)=>{seen=opts;return response({code:'CONFLICT'},409);}});
 await assert.rejects(c.saveProject(id,{name:'A'},0),/Révision/);
 await assert.rejects(c.saveProject(id,{name:'A'},2),e=>e.status===409);
 assert.equal(JSON.parse(seen.body).expectedRevision,2);
});
test('rejects unsafe identifiers before fetch',async()=>{
 const c=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async()=>{throw Error('should not reach network')}});
 await assert.rejects(c.getProject('../private'),TypeError);
});
test('network outage remains an explicit error, not a fake success',async()=>{
 const c=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async()=>{throw Error('offline')}});
 await assert.rejects(c.listProjects(),e=>e.code==='NETWORK');
});

test('private audio upload includes session credentials but no owner ID',async()=>{
 let seen;
 const c=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async(url,options)=>{seen={url,options};return response({id});}});
 const file=new Blob(['RIFFfakeWAVE'],{type:'audio/wav'});
 const reply=await c.uploadAsset(id,file);
 assert.equal(reply.id,id);
 assert.equal(seen.options.credentials,'include');
 assert.equal(seen.options.method,'POST');
 assert.equal(seen.options.headers['Content-Type'],undefined);
 assert.equal(seen.url,'https://example.test/api/studio/projects/'+id+'/assets');
});
test('private audio download returns binary and rejects unauthorized access',async()=>{
 const c=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async(_url,options)=>({ok:true,status:200,arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer})});
 const bytes=await c.downloadAsset(id,id);
 assert.equal(new Uint8Array(bytes).length,3);
 const denied=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async()=>response({code:'DENIED'},403)});
 await assert.rejects(denied.downloadAsset(id,id),e=>e.status===403);
});

test('rejects malformed UUIDs that previously matched length-only checks',async()=>{
 const client=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async()=>{throw Error('must not fetch')}});
 for(const invalid of ['------------------------------------','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','aaaa-aaaa-aaaa-aaaa-aaaa-aaaa-aaaa','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaxxxx']){
  await assert.rejects(client.getProject(invalid),TypeError);
 }
});
test('rejects API URLs with credentials, port, paths, query and hash',()=>{
 for(const url of ['https://user:pass@example.test','https://example.test:8443','https://example.test/api','https://example.test/?key=x','https://example.test/#session']){
  assert.throws(()=>new StudioCloudClient({baseUrl:url}),TypeError,url);
 }
});
test('rejects array response bodies from cloud project API',async()=>{
 const client=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async()=>response([])});
 await assert.rejects(client.listProjects(),e=>e.code==='INVALID_RESPONSE');
});

test('malformed successful JSON returns a typed cloud error',async()=>{
 const c=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async()=>({ok:true,status:200,json:async()=>{throw new SyntaxError('invalid JSON')}})});
 await assert.rejects(c.listProjects(),e=>e instanceof StudioCloudError&&e.code==='INVALID_RESPONSE'&&e.status===502);
});
test('malformed upload confirmation is rejected rather than treated as saved audio',async()=>{
 const file=new Blob(['RIFFfakeWAVE'],{type:'audio/wav'});
 for(const data of [null,[],{}, {id:0}]){
  const c=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async()=>response(data,201)});
  await assert.rejects(c.uploadAsset(id,file),e=>e instanceof StudioCloudError&&e.code==='INVALID_RESPONSE');
 }
 const c=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async()=>({ok:true,status:201,json:async()=>{throw Error('malformed')}})});
 await assert.rejects(c.uploadAsset(id,file),e=>e.code==='INVALID_RESPONSE');
});
test('valid upload confirmation stays compatible with Server asset endpoint',async()=>{
 const c=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async()=>response({id,name:'test.wav',type:'audio/wav',size:12},201)});
 assert.equal((await c.uploadAsset(id,new Blob(['RIFFfakeWAVE'],{type:'audio/wav'}))).id,id);
});
test('browser fetch is invoked without binding its receiver to the transport object',async()=>{
 const client=new StudioCloudClient({baseUrl:'https://example.test',fetchImpl:async function(){
  assert.equal(this,undefined,'Window.fetch rejects an unrelated object receiver');return response({projects:[]});
 }});
 assert.deepEqual(await client.listProjects(),[]);
});
test('dropped reads are asked again; writes, refusals and rate limits are not',async()=>{
 const {READ_ATTEMPTS}=await import('../dist/studio-cloud-client.js');
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';let calls=0,script=[];
 const client=new StudioCloudClient({baseUrl:'https://example.test',wait:async()=>{},fetchImpl:async()=>{const next=script[Math.min(calls++,script.length-1)];if(next==='network')throw TypeError('network');return next===200?Response.json({projects:[]}):Response.json({error:'x'},{status:next});}});
 const run=async(list,task)=>{calls=0;script=list;try{await task();return [200,calls];}catch(error){return [error.status,calls];}};
 assert.deepEqual(await run([503,'network',502,200],()=>client.listProjects()),[200,4]);
 assert.deepEqual(await run([503,503,200],()=>client.downloadAsset(id,id)),[200,3]);
 assert.deepEqual(await run([503],()=>client.listProjects()),[503,READ_ATTEMPTS]);
 for(const status of [401,403,404,429])assert.deepEqual(await run([status],()=>client.listProjects()),[status,1]);
 assert.deepEqual(await run([503],()=>client.createProject({name:'x'})),[503,1],'a write could have been applied');
 assert.deepEqual(await run([503],()=>client.saveProject(id,{name:'x'},1)),[503,1]);
});
