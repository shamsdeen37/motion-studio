// Only use an empty disposable PostgreSQL database. Never import a live environment.
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import pg from 'pg';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
const url=process.env.TEST_DATABASE_URL;
if(!url||!['localhost','127.0.0.1'].includes(new URL(url).hostname)||!new URL(url).pathname.endsWith('_test'))throw Error('Set TEST_DATABASE_URL to an empty local *_test database');
const db=new pg.Client({connectionString:url});await db.connect();
try {
 assert.equal((await db.query("select count(*)::int as n from pg_tables where schemaname='public'")).rows[0].n,0);
 await db.query(await readFile('schema.sql','utf8'));
}finally{await db.end()}
const password=randomBytes(24).toString('hex'),port=18787;
const child=spawn(process.execPath,['index.js'],{env:{PATH:process.env.PATH,PORT:String(port),ADMIN_USERNAME:'admin',ADMIN_PASSWORD:password,ADMIN_SECRET:randomBytes(42).toString('hex'),DATABASE_URL:url,CORS_ORIGIN:'https://studio.example',NODE_ENV:'production',DOTENV_CONFIG_PATH:'__no_env__'},stdio:'inherit'});
const api='http://127.0.0.1:'+port+'/api';
async function request(path,status,body,token,method=body?'POST':'GET',origin='https://studio.example'){
 const r=await fetch(api+path,{method,headers:{Origin:origin,'Content-Type':'application/json','X-MotionStudio-Client':'editor-v2',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
 const data=await r.json();assert.equal(r.status,status,path+' '+(data.error||''));return data;
}
try{
 for(let i=0;i<80;i++){try{if((await fetch(api+'/ready')).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 await request('/ready',200);await request('/health',403,null,null,'GET','https://other.example');
 await request('/admin/me',401);
 const {token}=await request('/admin/login',200,{username:'admin',password});
 const me=await request('/admin/me',200,null,token);
 await request('/admin/users/'+me.user.id,409,{active:false},token,'PATCH');
 const creator='studio_creator';
 await request('/admin/users',201,{username:creator,password,role:'creator'},token);
 const staff=(await request('/admin/login',200,{username:creator,password})).token;
 await request('/admin/users',403,null,staff);
 await request('/admin/reports',401);
 await request('/admin/reports',403,null,staff);
 await request('/reports',400,{area:'studio',kind:'runtime',note:'raw text blocked'});
 await request('/reports',400,{area:'studio',kind:'feedback',note:'a'.repeat(701)});
 await request('/reports',201,{area:'editor',kind:'feedback',note:'Improve playback'});
 for(let i=0;i<2;i++)await request('/reports',201,{area:'editor',kind:'export'});
 const reports=await request('/admin/reports',200,null,token);
 assert.equal(reports.rows.find(x=>x.kind==='export').hits,2);
 const feedback=(await request('/admin/reports?filter=feedback',200,null,token)).rows[0];
 assert.equal(feedback.note,'Improve playback');
 await request('/admin/reports/'+feedback.id,403,{resolved:true},staff,'PATCH');
 await request('/admin/reports/'+feedback.id,200,{resolved:true},token,'PATCH');
 assert.equal((await request('/admin/reports?filter=feedback',200,null,token)).rows[0].resolved,true);
 const t=JSON.parse(await readFile((existsSync('../web/public/templates/data/mass_punch_001.json')?'../web':'../motionstudio')+'/public/templates/data/mass_punch_001.json','utf8'));
 await request('/admin/templates',200,{templates:[t]},token);
 await request('/templates/'+t.id,410);
 await request('/templates/'+t.id+'/open',404,{});
 await request('/admin/status',403,{ids:[t.id],status:'approved'},staff);
 await request('/admin/status',200,{ids:[t.id],status:'approved'},token);
 assert.equal((await request('/templates/'+t.id+'/open',200,{})).id,t.id);
 const blocked=await fetch(api+'/templates/'+t.id+'/open',{method:'POST',headers:{Origin:'https://studio.example','Content-Type':'application/json'},body:'{}'});assert.equal(blocked.status,403);
 const raw=await fetch(api+'/templates/'+t.id+'/open',{method:'POST',headers:{Origin:'https://studio.example','Content-Type':'application/json','X-MotionStudio-Client':'editor-v2'},body:'{}'});assert.equal(raw.status,200);assert.match(raw.headers.get('cache-control'),/no-store/);
 await request('/templates/'+t.id+'/open',403,{},null,'POST','https://evil.example');
 await request('/admin/status',200,{ids:[t.id],status:'draft'},token);
 await request('/templates/'+t.id,410);
 await request('/templates/'+t.id+'/open',404,{});
 const draft={...t,id:'creator_draft',noReel:true};
 assert.equal((await request('/admin/templates',200,{templates:[draft]},staff)).results[0].ok,true);
 assert.equal((await request('/admin/status',200,{ids:[draft.id],status:'review'},staff)).results[0].ok,true);
 await request('/admin/status',200,{ids:[draft.id],status:'draft'},staff);
 await request('/admin/templates/'+draft.id,200,null,staff,'DELETE');
 await request('/admin/password',200,{current:password,next:password+'x'},staff);
 await request('/admin/me',401,null,staff);
 await request('/admin/login',200,{username:creator,password:password+'x'});
 for(let i=0;i<8;i++)await request('/templates/'+t.id+'/open',404,{});
 await request('/templates/'+t.id+'/open',429,{});
 console.log('PostgreSQL API lifecycle, protected open route, and abuse controls passed');
}finally{child.kill('SIGTERM')}
