import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {previewAdmission} from '../preview/admission.mjs';
import {installPreviews} from '../preview/route.mjs';
import express from 'express';
import {once} from 'node:events';
function request(gate,id){
 const res=Object.assign(new EventEmitter(),{
  set(){return this},status(n){this.code=n;return this},json(){this.emit('finish')}
 });
 gate({params:{id},query:{}},res,()=>{res.started=true});
 return res;
}
test('share a group, cap clients, skip closed clients and release only once',()=>{
 const gate=previewAdmission({groups:1,clients:4});
 const a=request(gate,'a'),b=request(gate,'a'),c=request(gate,'c'),d=request(gate,'d');
 assert.ok(a.started&&b.started&&!c.started&&!d.started);
 assert.equal(request(gate,'e').code,503);
 c.emit('close');a.emit('finish');a.emit('close');
 assert.ok(!d.started);
 b.emit('close');
 assert.ok(d.started&&!c.started);
 d.emit('finish');
});
test('queued requests expire and cannot later start',async()=>{
 const gate=previewAdmission({groups:1,waitMs:10});
 const a=request(gate,'a'),b=request(gate,'b');
 await once(b,'finish');
 a.emit('close');
 assert.equal(b.code,503);assert.ok(!b.started);
});
test('20 requests across 12 cached sheets without rendering',async()=>{
 const app=express(),items=Array.from({length:12},(_,n)=>({id:'t'+n,status:'approved',v:1}));
 let lookups=0;
 installPreviews(app,{ID_RE:/^t[0-9]+$/,getManifest:async()=>({items})},{
  read:async()=>{lookups++;await new Promise(r=>setTimeout(r,80));return Buffer.alloc(1024)}
 });
 const server=app.listen(0,'127.0.0.1');
 await once(server,'listening');
 try{
  await Promise.all(Array.from({length:20},async(_,i)=>{
   const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/templates/t'+(i%12)+'/preview.jpg');
   assert.equal(r.status,200);await r.arrayBuffer();
  }));
  assert.equal(lookups,12);
 }finally{server.close()}
});
