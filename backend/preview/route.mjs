import {previewAdmission} from './admission.mjs';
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
function render(body,compact,mode="paint"){
 return new Promise((resolve,reject)=>{
  // Native canvas allocations are outside the JS heap. Wait for process
  // closure before admitting another render so their lifetimes never overlap.
  const child=fork(new URL(mode==='poster'?'./poster.mjs':mode==='compact'?'./compact.mjs':'./paint.mjs',import.meta.url),[],{
   serialization:'advanced',execArgv:['--max-old-space-size=72'],
   env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,MALLOC_ARENA_MAX:'2'}
  });
  let bytes,failure;
  const abort=error=>{
   failure??=error;
   if(child.pid && !child.killed)child.kill('SIGKILL');
  };
  const timer=setTimeout(()=>abort(Object.assign(Error('Preview timeout'),{code:'PREVIEW_TIMEOUT'})),16000);
  child.on('error',error=>{failure??=error});
  child.once('message',data=>{if(Buffer.isBuffer(data))bytes=data});
  child.once('close',(code,signal)=>{
   clearTimeout(timer);
   if(!failure && code===0 && bytes?.length)return resolve(bytes);
   console.warn('Preview renderer stopped',{id:body.id,reason:failure?.code||failure?.name||'exit',code,signal,compact,rssMiB:Math.round(process.memoryUsage().rss/1048576)});
   reject(failure||Error('Preview ended'));
  });
  child.send({...body,compactPreview:compact},error=>{if(error)abort(error)});
 });
}
export function installPreviews(app,store,archive=null){
 const cache=new Map(),jobs=new Map(),enqueue=createQueue(),pending=new Set();
 const keyOf=(item,compact)=>item.id+':'+item.v+':'+compact;
 const lookup=async id=>(await store.getManifest()).items.find(x=>x.id===id&&x.status==='approved');
 const warn=e=>console.warn('Preview cache unavailable',e.code||e.name);
 function remember(key,buf){
  if(buf.length>900000)return;
  if(cache.size>=12)cache.delete(cache.keys().next().value);
  cache.set(key,buf);
 }
 async function obtain(item,compact,client){
  const key=keyOf(item,compact);
  if(cache.has(key))return cache.get(key);
  let job=jobs.get(key);
  if(!job){
   if(jobs.size>=6)return false;
   job={clients:new Set()};
   jobs.set(key,job);
   job.result=Promise.resolve().then(async()=>{
    // Stored images can be served concurrently, even during a costly render.
    if(archive){
     const saved=await archive.read(item,compact).catch(warn);
     if(saved){remember(key,saved);return saved}
    }
    // Only probe the other size on a compact miss. Keep archive I/O outside the renderer.
    const fullKey=keyOf(item,false);
    const savedFull=compact&&archive&&!cache.has(fullKey)&&!jobs.has(fullKey)
      ?await archive.read(item,false).catch(warn):null;
    return enqueue(async()=>{
     if(!job.clients.size)return null;
     const full=compact&&(cache.get(fullKey)||savedFull);
     let buf;
     if(full){
      try{
       buf=await render({id:item.id,width:item.width,height:item.height,full},true,'compact');
      }catch{console.warn('Preview resize failed',item.id)}
     }
     if(!buf){
      if(!job.clients.size)return null;
      const body=await store.getBody(item.id);
      if(!body||!job.clients.size)return null;
      buf=await render(body,compact);
     }
     if((await lookup(item.id))?.v!==item.v)return null;
     remember(key,buf);
     if(archive&&buf.length<=900000){
      // The network archive has its own timeout. Don't hold the renderer during a KV upload.
      const write=archive.write(item,compact,buf).catch(warn);
      if(!archive.remove)await write;
     }
     return buf;
    });
   }).finally(()=>jobs.delete(key));
  }
  const release=()=>job.clients.delete(client);
  job.clients.add(client);
  client?.once('close',release);
  try{return await job.result}finally{client?.off('close',release);release()}
 }
 function observe(req,res,next){
  const started=Date.now();
  res.once('finish',()=>{
   const ms=Date.now()-started;
   if(res.statusCode>=400||ms>=5000)console.info('Preview response',{
    status:res.statusCode,ms,compact:req.query.size==='compact',jobs:jobs.size
   });
  });
  next();
 }
 // Only these approved, revision-specific stills are indexable. Share the preview
 // budget and single child process. Never send the contact sheet as a poster.
 const posters=new Map(),posterJobs=new Map();
 const limit=throttle(45,60000),slots=previewAdmission();
 app.get('/api/templates/:id/poster/:revision.jpg',limit,slots,throttle(12,60000),concurrency(2),async(req,res)=>{
  const {id,revision}=req.params;
  try{
   if(!store.ID_RE.test(id)||!/^\d{1,16}$/.test(revision))return res.sendStatus(404);
   const item=await lookup(id);
   if(!item||String(item.v)!==revision)return res.sendStatus(404);
   const key=id+':'+revision;
   let bytes=posters.get(key);
   if(!bytes){
    let task=posterJobs.get(key);
    if(!task){
     if(posterJobs.size>=2)return res.set('Retry-After','5').sendStatus(503);
     task=(async()=>{
      const small=keyOf(item,true),large=keyOf(item,false);
      const sheet=cache.get(large)||cache.get(small)||await obtain(item,jobs.has(small),null);
      if(!sheet)return;
      const result=await enqueue(()=>render({id,sheet},false,'poster'));
      if(result.length<=100000){
       if(posters.size>=32)posters.delete(posters.keys().next().value);
       posters.set(key,result);
      }
      return result;
     })().finally(()=>posterJobs.delete(key));
     posterJobs.set(key,task);
    }
    bytes=await task;
   }
   if(res.destroyed)return;
   if((await lookup(id))?.v!==item.v)return res.sendStatus(404);
   if(!bytes)return res.set('Retry-After','5').sendStatus(503);
   res.removeHeader('X-Robots-Tag');
   res.set('Cache-Control','public, max-age=120').type('image/jpeg').send(bytes);
  }catch(e){warn(e);if(!res.headersSent)res.sendStatus(503)}
 });
 app.get('/api/templates/:id/preview.jpg',observe,limit,slots,async(req,res)=>{
  const {id}=req.params;
  try{
   if(!store.ID_RE.test(id))return res.sendStatus(404);
   const item=await lookup(id);
   if(res.destroyed)return;
   if(!item)return res.sendStatus(404);
   const bytes=await obtain(item,req.query.size==='compact',res);
   if(res.destroyed)return;
   if(bytes===false)return res.set('Retry-After','2').sendStatus(503);
   if(!bytes||(await lookup(id))?.v!==item.v)return res.sendStatus(404);
   res.set('X-Preview-Revision',String(item.v)).append('Access-Control-Expose-Headers','X-Preview-Revision');
   res.set('Cache-Control','private, max-age=120').type('image/jpeg').send(bytes);
  }catch(e){console.warn('Preview failed',e.code||e.name);if(!res.headersSent)res.sendStatus(503)}
 });
 let scheduled=false;
 function schedule(){
  if(!pending.size||scheduled)return;
  scheduled=true;
  setTimeout(async()=>{
   try{
    if(jobs.size)return;
    const task=pending.values().next().value;
    pending.delete(task);
    const item=await lookup(task.slice(1));
    if(item)await obtain(item,task[0]==='1',null);
   }catch(e){console.warn('Preview preparation failed',e.code||e.name)}
   finally{scheduled=false;schedule()}
  },500).unref();
 }
 if(process.env.PREVIEW_MEMORY_LOG==='1'){
  setInterval(()=>console.info('Preview stats',{
   apiRssMiB:Math.round(process.memoryUsage().rss/1048576),jobs:jobs.size,
   pending:pending.size,cached:cache.size,kv:archive?.counts
  }),60000).unref();
 }
 return ids=>{
  for(const id of ids){
   if(pending.size>=64)break;
   pending.add('0'+id);
   pending.add('1'+id);
  }
  schedule();
 };
}
