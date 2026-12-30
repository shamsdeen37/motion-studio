// Store coarse incident categories only. No request contents, stack traces or identities.
const areas=['home','explore','photo','studio','editor','other'];
const codes=['crash','runtime','promise','save','export','catalog','audio','feedback'];
export async function prepareReports(pool){
 await pool.query(`CREATE TABLE IF NOT EXISTS studio_reports(
 id bigserial primary key, kind text not null, area text not null, note text not null default '',
 seen timestamptz not null default now(), hits integer not null default 1, resolved boolean not null default false,
 bucket text unique);
 CREATE INDEX IF NOT EXISTS studio_reports_seen ON studio_reports(seen)`);
}
export function reports(app,pool,admin,h,throttle){
 let pruneAt=0;
 async function prune(){
   if(Date.now()<pruneAt)return;
   await pool.query("DELETE FROM studio_reports WHERE seen < now()-interval '30 days' OR id IN (SELECT id FROM studio_reports ORDER BY seen DESC OFFSET 5000)");
   pruneAt=Date.now()+3600000;
 }
 async function record(kind,area,note=''){
   await prune();
   const bucket=kind==='feedback'?null:[new Date().toISOString().slice(0,10),area,kind].join('/');
   await pool.query(`INSERT INTO studio_reports(kind,area,note,bucket) VALUES($1,$2,$3,$4)
      ON CONFLICT(bucket) DO UPDATE SET hits=studio_reports.hits+1,seen=now(),resolved=false`,[kind,area,note,bucket]);
 }
 let last=0;
 app.use('/api',(req,res,next)=>{
   res.on('finish',()=>{
    if(res.statusCode>=500&&Date.now()-last>10000){
     last=Date.now();record('server','api').catch(()=>console.error('Report storage unavailable'));
    }
   });next();
 });
 app.post('/api/reports',throttle(8,60000),throttle(80,60000,{keyFor:()=> 'all',capacity:1}),h(async(req,res)=>{
    const {area,kind,note=''}=req.body??{};
    if(!req.headers.origin||!req.is('application/json')||!areas.includes(area)||!codes.includes(kind)||
       typeof note!=='string'||note.length>700||/\x00/.test(note)||(kind==='feedback'?note.trim().length<3:note!=='')){
       return res.status(400).json({error:'Invalid report'});
    }
    await record(kind,area,note.trim());res.status(201).json({ok:true});
 }));
 app.get('/api/admin/reports',...admin,h(async(req,res)=>{
   await prune();
   const filter=['feedback','errors'].includes(req.query.filter)?req.query.filter:'all';
   const before=/^\d{1,18}$/.test(req.query.before)?req.query.before:null;
   const result=await pool.query(`SELECT id,kind,area,note,seen,hits,resolved FROM studio_reports
      WHERE ($1='all' OR (kind='feedback')=($1='feedback')) AND ($2::bigint IS NULL OR id<$2)
      AND seen>=now()-interval '30 days' ORDER BY id DESC LIMIT 51`,[filter,before]);
   res.json({rows:result.rows.slice(0,50),more:result.rows.length>50});
 }));
 app.patch('/api/admin/reports/:id',...admin,h(async(req,res)=>{
    if(typeof req.body?.resolved!=='boolean'||!/^\d{1,18}$/.test(req.params.id))return res.status(400).json({error:'Invalid update'});
    const result=await pool.query('UPDATE studio_reports SET resolved=$1 WHERE id=$2',[req.body.resolved,req.params.id]);
    res.status(result.rowCount?200:404).json({ok:!!result.rowCount});
 }));
}
