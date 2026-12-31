import {randomUUID} from 'node:crypto';
import {pool,build,catalogTransaction} from './store.js';
import {missing} from './music.js';

export const prepareAssignments=()=>pool.query(`
 create table if not exists studio_assignments (
 template text references templates(id) on delete cascade,
 creator integer references users(id) on delete cascade,
 primary key(template,creator));
 create index if not exists studio_by_creator on studio_assignments(creator);
 create table if not exists studio_work (
 template text primary key references templates(id) on delete cascade,
 revision uuid not null, base text not null, body jsonb not null,
 author integer references users(id) on delete set null)`);
const conflict=()=>Object.assign(Error('A newer version exists. Reopen the assignment before saving.'),{status:409});
const permitted="($2::boolean or exists(select 1 from studio_assignments a where a.template=t.id and a.creator=$1))";
async function validate(body,id){
 if(body?.id!==id)throw Object.assign(Error('Template ID must stay the same.'),{status:422});
 const r=build({body},{id});
 const errors=r.errors??await missing(r.body);
 if(errors.length)throw Object.assign(Error(errors.join(' ')),{status:422});
 return r;
}
export function assignments(app,auth,adminOnly,h){
 const path='/api/admin/assignments';
 app.get(path,auth,h(async(req,res)=>{
  const {rows}=await pool.query(`select t.id,t.name,t.status,w.revision,u.display_name as author,
    w.base<>t.xmin::text as stale,
    case when $2 then array(select a.creator from studio_assignments a where a.template=t.id) end as members
    from templates t left join studio_work w on w.template=t.id left join users u on u.id=w.author
    where ${permitted} order by t.name,t.id`,[req.user.id,req.user.role==='admin']);
  res.json({items:rows});
 }));
 app.post(path,auth,adminOnly,h(async(req,res)=>{
  const {ids,all,users,action}=req.body??{};
  if(!Array.isArray(users)||!users.length||users.length>200||!users.every(Number.isSafeInteger)||
     !['assign','revoke'].includes(action)||(all!==true&&(!Array.isArray(ids)||!ids.length||ids.length>10000||!ids.every(x=>typeof x==='string'))))
    return res.status(400).json({error:'Choose templates and creators.'});
  const args=[all===true,all===true?[]:ids,users];
  const r=await pool.query(action==='assign'?
   `insert into studio_assignments(template,creator) select t.id,u.id from templates t cross join users u
    where ($1 or t.id=any($2::text[])) and u.id=any($3::int[]) and u.active and u.role='creator' on conflict do nothing`:
   'delete from studio_assignments where ($1 or template=any($2::text[])) and creator=any($3::int[])',args);
  res.json({changed:r.rowCount});
 }));
 app.get(path+'/:id',auth,h(async(req,res)=>{
  const {rows:[r]}=await pool.query(`select coalesce(w.body,t.body) as body,coalesce(w.revision::text,'base-'||t.xmin::text) as revision
   from templates t left join studio_work w on w.template=t.id where t.id=$3 and ${permitted}`,[req.user.id,req.user.role==='admin',req.params.id]);
  if(!r)return res.status(404).json({error:'Assignment unavailable.'});
  res.json(r);
 }));
 app.put(path+'/:id',auth,h(async(req,res)=>{
  const id=req.params.id,revision=randomUUID();
  if(req.user.role!=='admin'&&!(await pool.query('select 1 from studio_assignments where template=$1 and creator=$2',[id,req.user.id])).rowCount)
   return res.status(403).json({error:'Assignment unavailable.'});
  const checked=await validate(req.body?.body,id);
  const c=await pool.connect();
  try{
   await c.query('begin');
   if(req.user.role!=='admin'&&!(await c.query('select 1 from studio_assignments where template=$1 and creator=$2 for share',[id,req.user.id])).rowCount)
    throw Object.assign(Error('Assignment unavailable.'),{status:403});
   const {rows:[t]}=await c.query('select xmin::text as base from templates where id=$1 for update',[id]);
   const {rows:[w]}=await c.query('select revision from studio_work where template=$1',[id]);
   if(!t||req.body?.revision!==(w?.revision??'base-'+t.base))throw conflict();
   const r=checked;
   await c.query(`insert into studio_work(template,revision,base,body,author) values ($1,$2,$3,$4,$5)
    on conflict(template) do update set body=excluded.body,revision=excluded.revision,author=excluded.author`,[id,revision,t.base,r.body,req.user.id]);
   await c.query('commit');res.json({revision,warnings:r.warnings});
  }catch(e){await c.query('rollback');throw e}finally{c.release()}
 }));
 app.post(path+'/:id',auth,adminOnly,h(async(req,res)=>{
  const id=req.params.id,{action,revision}=req.body??{};
  if(!['apply','discard'].includes(action))return res.status(400).json({error:'Choose an action.'});
  const {rows:[work]}=await pool.query('select * from studio_work where template=$1',[id]);
  if(!work||work.revision!==revision)throw conflict();
  const r=action==='apply'?await validate(work.body,id):null;
  await catalogTransaction(async c=>{
   const {rows:[t]}=await c.query('select xmin::text as base from templates where id=$1 for update',[id]);
   if(!t||(r&&t.base!==work.base))throw conflict();
   if(!(await c.query('delete from studio_work where template=$1 and revision=$2',[id,revision])).rowCount)throw conflict();
   if(r)await c.query('update templates set body=$2,name=$3,width=$4,height=$5,duration=$6,required_images=$7,updated_at=now() where id=$1',
    [id,r.body,r.row.name,r.row.width,r.row.height,r.row.duration,r.row.required_images]);
  });
  res.json({ok:true});
 }));
}
