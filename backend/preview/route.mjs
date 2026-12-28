import {Worker} from 'node:worker_threads';
import {throttle,concurrency} from '../policy.js';
const cache=new Map(),jobs=new Map();
function render(body){
 return new Promise((resolve,reject)=>{
 const worker=new Worker(new URL('./paint.mjs',import.meta.url),{workerData:body,resourceLimits:{maxOldGenerationSizeMb:72}});
 const timer=setTimeout(()=>{reject(Error('Preview timeout'));void worker.terminate()},8500);
 worker.once('message',data=>{clearTimeout(timer);resolve(Buffer.from(data));void worker.terminate()});
 worker.once('error',e=>{clearTimeout(timer);reject(e)});
 worker.once('exit',()=>{clearTimeout(timer);reject(Error('Preview ended'))});
 });
}
export function installPreviews(app,store){
 app.get('/api/templates/:id/preview.jpg',throttle(45,60000),concurrency(5),async(req,res)=>{
  const {id}=req.params;
  try{
   if(!store.ID_RE.test(id))return res.sendStatus(404);
   const item=(await store.getManifest()).items.find(x=>x.id===id&&x.status==='approved');
   if(!item)return res.sendStatus(404);
   const key=id+':'+item.v;
   let bytes=cache.get(key);
   if(!bytes){
    if(!jobs.has(key)){
     if(jobs.size>=2)return res.set('Retry-After','2').sendStatus(503);
     const job=Promise.resolve().then(()=>store.getBody(id)).then(b=>b?render(b):null).then(buf=>{
      if(buf&&buf.length<=900000){if(cache.size>=28)cache.delete(cache.keys().next().value);cache.set(key,buf)}
      return buf;
     }).finally(()=>jobs.delete(key));
     jobs.set(key,job);
    }
    bytes=await jobs.get(key);
   }
   if(!bytes)return res.sendStatus(404);
   res.set('Cache-Control','private, max-age=120').type('image/jpeg').send(bytes);
  }catch(e){console.warn('Preview failed',e.code||e.name);if(!res.headersSent)res.sendStatus(503)}
 });
}
