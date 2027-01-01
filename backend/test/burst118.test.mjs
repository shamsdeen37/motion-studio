import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {sharedRead,editorSlots,publicCatalog} from '../burst.mjs';
test('public catalog excludes drafts, refreshes after writes',()=>{
 const encode=publicCatalog(),m={items:[{id:'p',v:2,status:'approved'},{id:'d',v:3,status:'draft'}]};
 assert.deepEqual(JSON.parse(encode(m).index),[['p',2]]);
 assert.equal(JSON.parse(encode(m).manifest).items.length,1);
 assert.equal(encode({...m,items:[]}).index,'[]');
});
test('shares simultaneous reads without retaining errors or bodies',async()=>{
 let calls=0;
 const read=sharedRead(async id=>{calls++;if(!id)throw Error('stop');return id});
 assert.deepEqual(await Promise.all([read('a'),read('a'),read('b')]),['a','a','b']);
 assert.equal(calls,2);
 await read('a');await assert.rejects(read(''));await assert.rejects(read(''));assert.equal(calls,5);
});
function response(){return Object.assign(new EventEmitter(),{set(){return this},status(s){this.code=s;return this},json(){}})}
test('editor queue has hard bounds, releases once, drops closed and expired clients',async()=>{
 const slots=editorSlots({max:1,waiting:2,ms:12}),calls=[];
 const add=i=>{const r=response();slots({},r,()=>calls.push(i));return r};
 const a=add(1),b=add(2),c=add(3);
 assert.equal(add(4).code,503);
 b.emit('close');a.emit('finish');a.emit('close');
 const d=add(5);
 await new Promise(r=>setTimeout(r,30));assert.equal(d.code,503);
 c.emit('finish');assert.deepEqual(calls,[1,3]);
});
test('1000 attempted editors in one limiter window, immediate burst and spaced batches',async()=>{
 const {throttle}=await import('../policy.js');
 for(const batch of [1000,5]){
  const cap=throttle(240,60000,{keyFor:()=>0}),slots=editorSlots();
  let db=0,ok=0,busy=0,limited=0,reads=[];
  const read=sharedRead(async()=>{db++;return true});
  for(let i=0;i<1000;i++){
   const r=response();
   cap({},r,()=>slots({},r,()=>reads.push(read('one').then(()=>{ok++;r.emit('finish')}))));
   if(r.code===503)busy++;
   if(r.code===429)limited++;
   if((i+1)%batch===0)while(reads.length)await Promise.all(reads.splice(0));
  }
  console.log({batch,ok,busy,limited,db});
  assert.equal(ok,batch===5?240:25);assert.equal(limited,760);assert.equal(ok+busy+limited,1000);
 }
});
