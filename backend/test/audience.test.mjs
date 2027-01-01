import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {schema,record,stats,event} from '../audience.mjs';
const visitor='11111111-1111-4111-8111-111111111111';
test('accept only known events and source groups',()=>{
 assert.equal(event({visitor,kind:'photo',source:'none'})[2],'photo');
 for(const body of [{visitor,kind:'entry',source:'https://example.org'},{visitor,kind:'video',source:'google'},{visitor:'bad',kind:'home',source:'other'},null])
  assert.equal(event(body),null);
});
test('deduplicates across days, excludes exports from reach and caps duplicates',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(schema);
 const run=(sql,...values)=>db.prepare(sql.replace(/\$\d/g,'?')).all(...values)[0];
 for(let i=0;i<52;i++)run(record,'2027-01-01',visitor,'home','google');
 run(record,'2027-01-02',visitor,'entry','instagram');
 run(record,'2027-01-02',visitor,'video','none');
 run(record,'2027-01-02','21111111-1111-4111-8111-111111111111','photo','none');
 assert.deepEqual({...run(stats,'2027-01-01','2027-01-02')},{browsers:1,loads:51,home:50,video:1,photo:1,google:50,instagram:1});
 assert.equal(run(stats,'2027-01-02','2027-01-02').loads,1);
 assert.equal(run(stats,'2027-01-03','2027-01-03').loads,0);
 db.close();
});
import express from 'express';
import {audience} from '../audience.mjs';
test('checks origin, privacy signals and admin access on loopback',async t=>{
 const app=express(),calls=[];
 app.use(express.json());
 const pool={async query(sql,params){calls.push(sql);return {rows:[{loads:1}]}}};
 audience(app,pool,[(req,res,next)=>req.get('Authorization')==='fixture'?next():res.sendStatus(403)],fn=>fn,new Set(['https://example.org']));
 const server=app.listen(0,'127.0.0.1');
 t.after(()=>server.close());
 await new Promise(resolve=>server.once('listening',resolve));
 const root='http://127.0.0.1:'+server.address().port+'/api/';
 const post=headers=>fetch(root+'site-count',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://example.org',...headers},body:JSON.stringify({visitor,kind:'home',source:'google'})});
 assert.equal((await post({Origin:'https://other.example'})).status,403);
 assert.equal((await post({'Sec-GPC':'1'})).status,403);
 assert.equal((await post({})).status,204);
 assert.equal(calls.filter(x=>x===record).length,1);
 const url=root+'admin/audience?days=1';
 assert.equal((await fetch(url)).status,403);
 assert.deepEqual(await (await fetch(url,{headers:{Authorization:'fixture'}})).json(),{loads:1});
});
