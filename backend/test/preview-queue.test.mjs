import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadImage} from '@napi-rs/canvas';
import express from 'express';
import {installPreviews} from '../preview/route.mjs';
test('queues bursts and shares repeated requests for approved templates only',async()=>{
 const app=express(),ids=['a','b','c','d'];
 let reads=0,activeReads=0,peakReads=0;
 installPreviews(app,{
  ID_RE:/^[a-z]+$/,
  getManifest:async()=>({items:ids.map(id=>({id,status:'approved',v:1}))}),
  getBody:async id=>{
   reads++;
   peakReads=Math.max(peakReads,++activeReads);
   await new Promise(resolve=>setTimeout(resolve,40));
   activeReads--;
   return {id,width:320,height:480,duration:2,requiredImages:1,imageLayers:[{slot:0,start:0,end:2}]}}
 });
 const server=app.listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 try{
  const get=id=>fetch('http://127.0.0.1:'+server.address().port+'/api/templates/'+id+'/preview.jpg');
  const results=await Promise.all([...ids,'a'].map(get));
  for(const r of results){
   assert.equal(r.status,200);
   assert.match(r.headers.get('content-type'),/image\/jpeg/);
   assert.ok((await r.arrayBuffer()).byteLength>100);
  }
  assert.equal((await get('hidden')).status,404);
  assert.equal(reads,4);
  assert.equal(peakReads,1,'only one uncached preview body should be loaded at a time');
  const size=async suffix=>{
   const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/templates/a/preview.jpg'+suffix);
   assert.equal(response.status,200);
   return (await loadImage(Buffer.from(await response.arrayBuffer()))).height;
  };
  assert.equal(await size('?size=compact'),192*8);
  assert.equal(await size(''),256*8);
  assert.equal(await size('?size=compact'),192*8);
  assert.equal(reads,4,'reuse full RAM sheet without a second body read');
 }finally{server.close()}
});
test('prepares approved sizes, reuses saved sheets after restart and refreshes on edit',async()=>{
 const saved=new Map(),key=(item,c)=>item.id+':'+item.v+':'+c;
 const archive={read:async(i,c)=>saved.get(key(i,c)),write:async(i,c,b)=>saved.set(key(i,c),b)};
 const item={id:'a',status:'approved',v:1};
 let reads=0;
 const store={ID_RE:/^[a-z]+$/,getManifest:async()=>({items:[{...item}]}),
  getBody:async id=>{reads++;return {id,width:300,height:400,duration:2,imageLayers:[]}}};
 const warm=installPreviews(express(),store,archive);
 warm(['a','a']);
 for(let i=0;i<150&&saved.size<2;i++)await new Promise(r=>setTimeout(r,100));
 assert.equal(saved.size,2);
 saved.delete('a:1:true');
 const app=express();
 installPreviews(app,store,archive);
 const server=app.listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));
 try{
  const compact=await fetch('http://127.0.0.1:'+server.address().port+'/api/templates/a/preview.jpg?size=compact&v=999');
  assert.equal(compact.headers.get('x-preview-revision'),'1');
  assert.equal((await loadImage(Buffer.from(await compact.arrayBuffer()))).width,144*8);
  assert.ok(saved.has('a:1:true'));
  assert.equal(reads,1,'archive full hit after restart avoids another render');
  const fetchSheet=async()=>{
   const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/templates/a/preview.jpg');
   await r.arrayBuffer();return r.status;
  };
  assert.equal(await fetchSheet(),200);
  assert.equal(reads,1);
  item.v++;
  assert.equal(await fetchSheet(),200);
  assert.equal(reads,2);
  item.status='draft';
  assert.equal(await fetchSheet(),404);
 }finally{server.close()}
});

import {frameSpan} from '../preview/sampling.mjs';
test('slow previews reduce work while covering all 64 positions and both ends',()=>{
 function simulate(ms){
  const frames=[];
  let count=0;
  while(frames.length<64){
   const i=frames.length;
   const span=frameSpan(i,count,count*ms);
   assert.ok(span>=1&&span<=8);
   frames.push(...Array(span).fill(i));
   count++;
  }
  assert.equal(frames.length,64);
  assert.equal(frames[0],0);
  assert.equal(frames[63],63);
  return count;
 }
 assert.equal(simulate(10),64);
 assert.ok(simulate(200)*200<10000);
 assert.ok(simulate(500)*500<12000);
});

test('indexes only current approved stills and shares work with the preview pool',async()=>{
 const app=express(),item={id:'sample',v:123,status:'approved'};
 let reads=0;
 app.use((req,res,next)=>{res.set('X-Robots-Tag','noindex, nofollow');next()});
 installPreviews(app,{ID_RE:/^[a-z]+$/,getManifest:async()=>({items:[{...item}]}),
  getBody:async id=>{reads++;return {id,width:1080,height:1920,duration:3,imageLayers:[]}}});
 const server=app.listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 try{
  const get=path=>fetch('http://127.0.0.1:'+server.address().port+'/api/templates/sample/'+path);
  assert.equal((await get('poster/99.jpg')).status,404);
  const results=await Promise.all([get('poster/123.jpg'),get('poster/123.jpg'),get('preview.jpg')]);
  for(const r of results.slice(0,2)){
   assert.equal(r.status,200);
   assert.equal(r.headers.get('x-robots-tag'),null);
   const im=await loadImage(Buffer.from(await r.arrayBuffer()));
   assert.deepEqual([im.width,im.height],[144,256]);
  }
  assert.match(results[2].headers.get('x-robots-tag'),/noindex/);
  assert.equal(reads,1);
  item.status='draft';
  assert.equal((await get('poster/123.jpg')).status,404);
 }finally{server.close()}
});
