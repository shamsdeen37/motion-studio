import {throttle,concurrency} from './policy.js';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const day=(ago=0)=>new Date(Date.now()-ago*86400000).toISOString().slice(0,10);
export const schema=`CREATE TABLE IF NOT EXISTS site_counts (
 day date NOT NULL, visitor uuid NOT NULL, kind text NOT NULL, source text NOT NULL,
 hits integer NOT NULL DEFAULT 1, PRIMARY KEY(day,visitor,kind,source))`;
export const record=`INSERT INTO site_counts(day,visitor,kind,source) VALUES ($1,$2,$3,$4)
 ON CONFLICT(day,visitor,kind,source) DO UPDATE SET hits=site_counts.hits+1 WHERE site_counts.hits<50`;
export const stats=`SELECT count(distinct case when kind in ('home','entry') then visitor end) as browsers,
 coalesce(sum(case when kind in ('home','entry') then hits else 0 end),0) as loads,
 coalesce(sum(case when kind='home' then hits else 0 end),0) as home,
 coalesce(sum(case when kind='video' then hits else 0 end),0) as video,
 coalesce(sum(case when kind='photo' then hits else 0 end),0) as photo,
 coalesce(sum(case when source='google' then hits else 0 end),0) as google,
 coalesce(sum(case when source='instagram' then hits else 0 end),0) as instagram
 FROM site_counts WHERE day >= $1 AND day <= $2`;
export function event(body){
 const {visitor,kind,source}=body??{};
 if(typeof visitor!=='string'||!uuid.test(visitor)||!['home','entry','video','photo'].includes(kind))return null;
 const allowed=['video','photo'].includes(kind)?['none']:['google','instagram','other','unknown'];
 return allowed.includes(source)?[day(),visitor.toLowerCase(),kind,source]:null;
}
export function audience(app,pool,admin,h,trusted){
 let ready=false;
 async function prepare(){
  try{
   if(!ready)await pool.query(schema);
   ready=true;
   await pool.query('DELETE FROM site_counts WHERE day < $1',[day(89)]);
  }catch{console.warn('Site counts setup or cleanup failed')}
 }
 void prepare();
 setInterval(prepare,86400000).unref();
 app.post('/api/site-count',throttle(20,60000),throttle(300,60000,{keyFor:()=>0}),concurrency(3),h(async(req,res)=>{
  if(!trusted.has(req.get('Origin'))||req.get('DNT')==='1'||req.get('Sec-GPC')==='1')return res.sendStatus(403);
  const args=event(req.body);
  if(!args)return res.sendStatus(400);
  if(!ready)return res.sendStatus(503);
  await pool.query(record,args);
  res.status(204).end();
 }));
 app.get('/api/admin/audience',...admin,h(async(req,res)=>{
  const days=Number(req.query.days);
  if(![1,7,30,90].includes(days))return res.status(400).json({error:'Invalid period'});
  if(!ready)return res.status(503).json({error:'Site counts unavailable'});
  const result=await pool.query(stats,[day(days-1),day()]);
  res.set('Cache-Control','private, no-store').json(result.rows[0]);
 }));
}
