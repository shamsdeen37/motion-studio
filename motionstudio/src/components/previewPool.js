// Keep at most two transfers in flight. A sheet already playing doesn't use a slot.
const pending=new Map(),recent=new Map();
const noop=()=>{};
let running=0;
export const playingRequests=()=>[...pending.values()].some(job=>job.interactive);
function pump(){
 while(running<2){
  const waiting=[...pending.values()].filter(job=>!job.started);
  const next=waiting.find(job=>job.interactive)||waiting[0];
  if(!next)return;
  next.begin();
 }
}
export function requestSheet(url,success,failure,priority='high'){
 const cached=recent.get(url);
 if(cached){
  recent.delete(url);
  if(performance.now()-cached.at<60000){
   recent.set(url,cached);
   success(cached.img);
   return noop;
  }
 }
 const subscriber={success,failure};
 let job=pending.get(url);
 if(!job){
  const img=new Image(),clients=new Set();
  job={img,clients,started:false};
  pending.set(url,job);
  const finish=(ok,abort=false)=>{
   if(pending.get(url)!==job)return;
   clearTimeout(job.timer);
   img.onload=img.onerror=null;
   pending.delete(url);
   if(job.started)running--;
   if(abort&&job.started)img.removeAttribute('src');
   const w=img.naturalWidth,h=img.naturalHeight;
   const valid=ok&&w>0&&h>0&&w%8===0&&h%8===0;
   if(valid&&w*h<=4194304){
    recent.set(url,{img,at:performance.now()});
    while(recent.size>(navigator.deviceMemory<=4?1:2))recent.delete(recent.keys().next().value);
   }
   try{
    for(const client of clients)valid?client.success(img):client.failure();
   }finally{clients.clear();pump()}
  };
  job.cancel=()=>finish(false,true);
  job.begin=()=>{
   job.started=true;running++;
   job.timer=setTimeout(job.cancel,40000);
   img.onload=()=>finish(true);img.onerror=()=>finish(false);
   img.decoding='async';img.src=url;
  };
 }
 job.clients.add(subscriber);
 if(priority==='high')job.interactive=true;
 job.img.fetchPriority=job.interactive?'high':'low';
 pump();
 return ()=>{
  job.clients.delete(subscriber);
  if(!job.clients.size&&pending.get(url)===job)job.cancel();
 };
}
