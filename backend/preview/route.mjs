import {fork} from 'node:child_process';
import {throttle,concurrency} from '../policy.js';
// One isolated renderer. Queue short bursts without starting excess workers.
function createQueue(){
 const waiting=[];
 let running=0;
 function pump(){
  while(running<1 && waiting.length){
   const {work,resolve,reject}=waiting.shift();
   running++;
   Promise.resolve().then(work).then(resolve,reject).finally(()=>{running--;pump()});
  }
 }
 return work=>new Promise((resolve,reject)=>{waiting.push({work,resolve,reject});pump()});
}
function render(body,compact){
 return new Promise((resolve,reject)=>{
  // Native canvas allocations are outside the JS heap. Wait for process
  // closure before admitting another render so their lifetimes never overlap.
  const child=fork(new URL('./paint.mjs',import.meta.url),[],{
   serialization:'advanced',execArgv:['--max-old-space-size=72'],
   env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,MALLOC_ARENA_MAX:'2'}
  });
  let bytes,failure;
  const abort=error=>{
   failure??=error;
   if(child.pid && !child.killed)child.kill('SIGKILL');
  };
  const timer=setTimeout(()=>abort(Error('Preview timeout')),8500);
  child.on('error',error=>{failure??=error});
  child.once('message',data=>{if(Buffer.isBuffer(data))bytes=data});
  child.once('close',(code,signal)=>{
   clearTimeout(timer);
   if(!failure && code===0 && bytes?.length)return resolve(bytes);
   console.warn('Preview renderer stopped',{code,signal,rssMiB:Math.round(process.memoryUsage().rss/1048576)});
   reject(failure||Error('Preview ended'));
  });
  child.send({...body,compactPreview:compact},error=>{if(error)abort(error)});
 });
}
export function installPreviews(app,store){
 const cache=new Map(),jobs=new Map(),enqueue=createQueue();
 app.get('/api/templates/:id/preview.jpg',throttle(45,60000),concurrency(5),async(req,res)=>{
  const {id}=req.params;
  try{
   if(!store.ID_RE.test(id))return res.sendStatus(404);
   const item=(await store.getManifest()).items.find(x=>x.id===id&&x.status==='approved');
   if(res.destroyed)return;
   if(!item)return res.sendStatus(404);
   const compact=req.query.size==='compact';
   const key=id+':'+item.v+(compact?':compact':'');
   let bytes=cache.get(key);
   if(!bytes){
    let job=jobs.get(key);
    if(!job){
     if(jobs.size>=5)return res.set('Retry-After','2').sendStatus(503);
     job={clients:new Set()};
     jobs.set(key,job);
     job.result=enqueue(async()=>{
      if(!job.clients.size)return null;
      const body=await store.getBody(id);
      if(!body||!job.clients.size)return null;
      const buf=await render(body,compact);
      if(buf.length<=900000){
       if(cache.size>=12)cache.delete(cache.keys().next().value);
       cache.set(key,buf);
      }
      return buf;
     }).finally(()=>jobs.delete(key));
    }
    const release=()=>job.clients.delete(res);
    job.clients.add(res);
    res.once('close',release);
    try{bytes=await job.result}finally{res.off('close',release);release()}
    if(res.destroyed)return;
   }
   if(!bytes)return res.sendStatus(404);
   res.set('Cache-Control','private, max-age=120').type('image/jpeg').send(bytes);
  }catch(e){console.warn('Preview failed',e.code||e.name);if(!res.headersSent)res.sendStatus(503)}
 });
}
