import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker,{slot} from './worker.mjs';
import privateWorker from '../previews/worker.mjs';
test('public JPEG reader reuses the private format while denying writes and old revisions',async t=>{
 const cache=new Map(),data=new Map(),tasks=[];
 const ctx={waitUntil:p=>tasks.push(p)};
 let reads=0,indexCalls=0;
 const bytes=new Uint8Array(290000);bytes.set([255,216]);bytes.set([255,217],bytes.length-2);
 const env={PREVIEW_SERVICE_TOKEN:'x'.repeat(45),PREVIEWS:{
  put:async(k,value,{metadata})=>data.set(k,{value,metadata}),
  getWithMetadata:async k=>{reads++;return data.get(k)||{}}
 }};
 const put=await privateWorker.fetch(new Request('https://fixture/v1/dawn/small/42',{method:'PUT',body:bytes,headers:{Authorization:'Bearer '+env.PREVIEW_SERVICE_TOKEN,'content-type':'image/jpeg','content-length':String(bytes.length)}}),env);
 assert.equal(put.status,204);assert.ok(data.has(slot('dawn','small')));
 let index=[['dawn',42]];
 t.mock.method(globalThis,'fetch',async u=>{assert.equal(u,'https://api.editminute.com/api/templates/preview-index');indexCalls++;return Response.json(index)});
 globalThis.caches={default:{match:async k=>cache.get(k)?.clone(),put:async(k,v)=>cache.set(k,v)}};
 t.after(()=>delete globalThis.caches);
 const path='/p/dawn/small/42.jpg';
 const run=(p=path,method='GET',Origin='https://editminute.com')=>worker.fetch(new Request('https://fixture'+p,{method,headers:{Origin}}),env,ctx);
 assert.equal((await run(path,'PUT')).status,405);
 assert.equal((await run(path,'GET','https://other.example')).status,403);
 assert.equal((await run('/v1/dawn/small/42')).status,404);
 assert.equal((await run('/p/dawn/small/41.jpg')).status,404);
 assert.equal(reads,0);
 const first=await run();assert.equal(first.headers.get('X-Preview-Source'),'kv');
 await Promise.all(tasks);
 for(let i=0;i<1000;i++){
  const r=await run();assert.equal(r.headers.get('X-Preview-Source'),'edge');assert.equal((await r.arrayBuffer()).byteLength,290000);
 }
 console.log({warmRequests:1000,indexCalls,reads});
 assert.equal(indexCalls,1);assert.equal(reads,1);
 index=[];cache.delete('https://fixture/_approved');assert.equal((await run()).status,404);
 cache.clear();index=[['dawn',42]];data.get(slot('dawn','small')).metadata.id='other';
 assert.equal((await run()).status,404);
});
test('poster is public, has a fixed source and checks approval even on cache hits',async t=>{
 const cache=new Map(),tasks=[];
 globalThis.caches={default:{match:async k=>cache.get(k)?.clone(),put:async(k,v)=>cache.set(k,v)}};
 t.after(()=>delete globalThis.caches);
 let published=true,loads=0;
 t.mock.method(globalThis,'fetch',async u=>{
  if(u.endsWith('/preview-index'))return Response.json(published?[['one',42]]:[]);
  assert.equal(u,'https://api.editminute.com/api/templates/one/poster/42.jpg');
  loads++;
  return new Response('poster',{headers:{'Content-Type':'image/jpeg'}});
 });
 const run=()=>worker.fetch(new Request('https://fixture/poster/one/42.jpg'),{},{waitUntil:p=>tasks.push(p)});
 assert.equal(await (await run()).text(),'poster');
 await Promise.all(tasks);
 assert.equal(await (await run()).text(),'poster');
 assert.equal(loads,1);
 published=false;
 cache.delete('https://fixture/_approved');
 assert.equal((await run()).status,404);
});
test('1000 simultaneous warm lookups with a mock edge cache',async t=>{
 let misses=0;
 const sheet=new Uint8Array([255,216,255,217]);
 globalThis.caches={default:{match:async key=>key.endsWith('/_approved')?Response.json([['one',42]]):new Response(sheet)}};
 t.after(()=>delete globalThis.caches);
 t.mock.method(globalThis,'fetch',async()=>{misses++;throw Error('unexpected origin read')});
 const env={PREVIEWS:{getWithMetadata(){misses++;throw Error('unexpected KV read')}}};
 const run=async()=>{
  const r=await worker.fetch(new Request('https://fixture/p/one/small/42.jpg',{headers:{Origin:'https://editminute.com'}}),env,{});
  assert.equal(r.status,200);
  assert.equal(r.headers.get('X-Preview-Source'),'edge');
  assert.equal((await r.arrayBuffer()).byteLength,4);
 };
 await Promise.all(Array.from({length:1000},run));
 assert.equal(misses,0);
});
test('legacy collision, coexistence, wrong revision, deletion and fallback',async t=>{
 const legacy=id=>{
  let h=2166136261;
  for(const c of id)h=Math.imul(h^c.charCodeAt(0),16777619);
  return 'em1:small:'+((h>>>0)%110);
 };
 const a='one',b=Array.from({length:5000},(_,i)=>'id'+i).find(id=>legacy(id)===legacy(a));
 assert.ok(b);assert.notEqual(slot(a,'small'),slot(b,'small'));
 const bytes=n=>new Uint8Array([255,216,n,255,217]);
 const data=new Map([[legacy(a),{metadata:{id:a,v:'1'},value:bytes(1).buffer}]]);
 const env={PREVIEW_SERVICE_TOKEN:'q'.repeat(40),PREVIEWS:{
  put:async(k,value,{metadata})=>data.set(k,{value,metadata}),
  getWithMetadata:async k=>data.get(k)||{},
  delete:async k=>data.delete(k)
 }};
 const priv=(id,method,v=1)=>privateWorker.fetch(new Request('https://fixture/v1/'+id+'/small/'+v,{
  method,headers:{Authorization:'Bearer '+env.PREVIEW_SERVICE_TOKEN,'Content-Type':'image/jpeg','Content-Length':'5'},
  body:method==='PUT'?bytes(2):undefined}),env);
 t.mock.method(globalThis,'fetch',async()=>Response.json([[a,1],[b,1]]));
 globalThis.caches={default:{match:async()=>undefined,put:async()=>{}}};
 t.after(()=>delete globalThis.caches);
 const pub=id=>worker.fetch(new Request('https://fixture/p/'+id+'/small/1.jpg',{headers:{Origin:'https://editminute.com'}}),env,{waitUntil:()=>{}});
 assert.equal((await pub(b)).status,404);
 assert.equal((await priv(a,'GET')).status,200);
 assert.equal((await priv(b,'PUT')).status,204);
 assert.deepEqual(new Uint8Array(await (await pub(a)).arrayBuffer()),bytes(1));
 assert.deepEqual(new Uint8Array(await (await pub(b)).arrayBuffer()),bytes(2));
 await priv(b,'DELETE');assert.ok(data.has(legacy(a)));
 await priv(a,'PUT',2);
 assert.equal((await pub(a)).status,404);
 assert.equal((await priv(a,'GET')).status,404);
 await priv(a,'DELETE');assert.equal(data.size,0);
});
