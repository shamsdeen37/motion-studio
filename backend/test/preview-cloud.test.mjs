import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../ops/previews/worker.mjs';
import {cloudArchive} from '../preview/cloud.mjs';
import {installPreviews} from '../preview/route.mjs';
import express from 'express';
const config={PREVIEW_WORKER_URL:'https://motion-previews.example.workers.dev',PREVIEW_SERVICE_TOKEN:'a'.repeat(64)};
const item={id:'a',v:1,status:'approved'};
const jpeg=Buffer.from([255,216,1,2,255,217]);
function setup(){
 const data=new Map();
 const env={...config,PREVIEWS:{
  getWithMetadata:async k=>data.get(k)||{},
  put:async(k,value,{metadata,expirationTtl})=>{assert.equal(expirationTtl,2592000);data.set(k,{metadata,value})},
  delete:async k=>data.delete(k)
 }};
 const send=(url,opts)=>{
  if(opts.body)opts.headers['content-length']=String(opts.body.length);
  return worker.fetch(new Request(url,opts),env);
 };
 return {data,env,send,cache:cloudArchive(config,send)};
}
test('private Worker, dedicated secret, safe URL and JPEG validation',async()=>{
 const {send,data}=setup();
 const url=config.PREVIEW_WORKER_URL+'/v1/a/full/1';
 assert.equal((await send(url,{})).status,401);
 assert.equal(cloudArchive({...config,MUSIC_SERVICE_TOKEN:config.PREVIEW_SERVICE_TOKEN}),null);
 assert.equal(cloudArchive({...config,PREVIEW_WORKER_URL:'https://other.invalid'}),null);
 const put=body=>send(url,{body,method:'PUT',headers:{Authorization:'Bearer '+config.PREVIEW_SERVICE_TOKEN,'content-type':'image/jpeg'}});
 assert.equal((await put(Buffer.alloc(900001))).status,413);
 assert.equal((await put(Buffer.alloc(8))).status,422);
 assert.equal(data.size,0);
});
test('version, size and identity checks, independent template keys and deletion',async()=>{
 const {cache,data}=setup();
 await cache.write(item,false,jpeg);
 assert.deepEqual(await cache.read(item,false),jpeg);
 assert.equal(await cache.read(item,true),undefined);
 assert.equal(await cache.read({...item,v:2},false),undefined);
 await cache.write(item,true,jpeg);
 await cache.remove(['a']);
 assert.equal(data.size,0);
 for(let n=0;n<250;n++)await cache.write({...item,id:'a'+n},false,jpeg);
 assert.equal(data.size,250);
 for(let n=0;n<250;n++)assert.deepEqual(await cache.read({...item,id:'a'+n},false),jpeg);
 const record=data.values().next().value;
 const id=record.metadata.id;
 record.metadata.id='wrong';
 assert.equal(await cache.read({id,v:1},false),undefined);
});
test('Render serves real JPEGs across restarts and falls back during outage',async()=>{
 const {send}=setup();
 let renders=0;
 async function run(transport){
  const app=express(),archive=cloudArchive(config,transport);
  installPreviews(app,{ID_RE:/^a$/,getManifest:async()=>({items:[item]}),
   getBody:async()=>{renders++;return {id:'a',width:320,height:480,duration:2,imageLayers:[]}}},archive);
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  try{
   const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/templates/a/preview.jpg');
   assert.equal(res.status,200);
   const bytes=Buffer.from(await res.arrayBuffer());
   assert.ok(bytes.length>100);
   return bytes;
  }finally{server.close()}
 }
 const first=await run(send);
 assert.deepEqual(await run(send),first);
 assert.equal(renders,1);
 await run(async()=>new Response(null,{status:503}));
 assert.equal(renders,2);
});
