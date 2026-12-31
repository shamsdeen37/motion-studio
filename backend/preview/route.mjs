import {Worker} from 'node:worker_threads';
import {throttle,concurrency} from '../policy.js';
// Two render workers at most. Queue short bursts without starting excess workers.
function createQueue(){
 const waiting=[];
 let running=0;
 function pump(){
  while(running<2 && waiting.length){
   const {work,resolve,reject}=waiting.shift();
   running++;
   Promise.resolve().then(work).then(resolve,reject).finally(()=>{running--;pump()});
  }
 }
 return work=>new Promise((resolve,reject)=>{waiting.push({work,resolve,reject});pump()});
}
function render(body,compact){
 return new Promise((resolve,reject)=>{
 const worker=new Worker(new URL('./paint.mjs',import.meta.url),{workerData:{...body,compactPreview:compact},resourceLimits:{maxOldGenerationSizeMb:72}});
 const timer=setTimeout(()=>{reject(Error('Preview timeout'));void worker.terminate()},8500);
 worker.once('message',data=>{clearTimeout(timer);resolve(Buffer.from(data));void worker.terminate()});
 worker.once('error',e=>{clearTimeout(timer);reject(e)});
 worker.once('exit',()=>{clearTimeout(timer);reject(Error('Preview ended'))});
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
       if(cache.size>=28)cache.delete(cache.keys().next().value);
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
