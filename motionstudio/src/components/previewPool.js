import {previewResponse} from './edgePreview';
import {canReuse,readSheet,saveSheet,forgetSheet} from '../cache/previewSheets';

// Local reads can finish even when both transfer slots are occupied.
const pending=new Map(),recent=new Map();
const noop=()=>{};
let running=0;
export const playingRequests=()=>[...pending.values()].some(job=>job.interactive);
function pump(){
 while(running<2){
  const waiting=[...pending.values()].filter(job=>job.waiting);
  const next=waiting.find(job=>job.interactive)||waiting[0];
  if(!next)return;
  next.begin();
 }
}
export function requestSheet(url,success,failure,priority='high'){
 const cached=recent.get(url);
 if(cached){
  recent.delete(url);
  if(performance.now()-cached.at<60000&&(!cached.catalog||canReuse(url))){
   recent.set(url,cached);
   success(cached.img);
   return noop;
  }
 }
 const subscriber={success,failure};
 let job=pending.get(url);
 if(!job){
  const img=new Image(),clients=new Set();
  const catalog=canReuse(url);
  const live=()=>pending.get(url)===job;
  let objectURL,controller,save;
  job={img,clients};
  pending.set(url,job);
  function releaseBlob(){
   if(objectURL)URL.revokeObjectURL(objectURL);
   objectURL=null;
  }
  const valid=()=>img.naturalWidth>0&&img.naturalHeight>0&&img.naturalWidth%8===0&&img.naturalHeight%8===0;
  const finish=(ok,abort=false)=>{
   if(!live())return;
   clearTimeout(job.timer);
   img.onload=img.onerror=null;
   pending.delete(url);
   if(job.started)running--;
   if(abort){controller?.abort();img.removeAttribute('src')}
   releaseBlob();
   if(ok&&img.naturalWidth*img.naturalHeight<=4194304){
    if(save)void saveSheet(url,save);
    recent.set(url,{img,at:performance.now(),catalog});
    while(recent.size>(navigator.deviceMemory<=4?1:2))recent.delete(recent.keys().next().value);
   }
   try{
    for(const client of clients)ok?client.success(img):client.failure();
   }finally{clients.clear();pump()}
  };
  job.cancel=()=>finish(false,true);
  const queue=()=>{
   if(!live())return;
   clearTimeout(job.timer);
   releaseBlob();
   job.waiting=true;
   pump();
  };
  const direct=()=>{
   img.onload=()=>finish(valid());
   img.onerror=()=>finish(false);
   img.src=url;
  };
  async function download(){
   controller=new AbortController();
   let response;
   try{
    response=await previewResponse(url,{credentials:'omit',redirect:'error',signal:controller.signal,priority:img.fetchPriority},undefined,()=>job.interactive);
   }catch{
    // Existing image loading still works on hosts without fetch CORS support.
    if(live())direct();
    return;
   }
   if(!live())return;
   if(response.status!==200||!/^image\/jpeg(?:;|$)/i.test(response.headers.get('Content-Type')||'')){
    void response.body?.cancel().catch(noop);
    finish(false);return;
   }
   try{
    const blob=await response.blob();
    if(!live())return;
    const revision=response.headers.get('X-Preview-Revision');
    if(revision===new URL(url,location.href).searchParams.get('v')&&!/no-store/i.test(response.headers.get('Cache-Control')||''))save=blob;
    objectURL=URL.createObjectURL(blob);
    img.onload=()=>finish(valid());
    img.onerror=()=>finish(false);
    img.src=objectURL;
   }catch{if(live())finish(false)}
  }
  job.begin=()=>{
   job.waiting=false;job.started=true;running++;
   job.timer=setTimeout(job.cancel,40000);
   if(catalog&&typeof URL.createObjectURL==='function'&&typeof fetch==='function')void download();
   else direct();
  };
  job.lookup=()=>{
   img.decoding='async';
   if(!catalog)return queue();
   readSheet(url).then(blob=>{
    if(!live())return;
    if(!blob)return queue();
    const bad=()=>{void forgetSheet(url);queue()};
    objectURL=URL.createObjectURL(blob);
    job.timer=setTimeout(job.cancel,5000);
    img.onload=()=>{if(!valid())bad();else if(canReuse(url))finish(true);else queue()};
    img.onerror=bad;
    img.src=objectURL;
   }).catch(queue);
  };
 }
 job.clients.add(subscriber);
 if(priority==='high')job.interactive=true;
 job.img.fetchPriority=job.interactive?'high':'low';
 if(job.clients.size===1)job.lookup();
 return ()=>{
  job.clients.delete(subscriber);
  if(!job.clients.size&&pending.get(url)===job)job.cancel();
 };
}
