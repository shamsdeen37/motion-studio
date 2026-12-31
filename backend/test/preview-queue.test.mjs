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
  assert.equal(reads,5);
 }finally{server.close()}
});
