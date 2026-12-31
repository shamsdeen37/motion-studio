// One request per sheet URL, independent subscriptions for each visible card.
const pending=new Map(),recent=new Map();
const noop=()=>{};
export const playingRequests=()=>[...pending.values()].some(job=>job.img.fetchPriority==='high'||job.interactive);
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
 const fresh=!job;
 if(fresh){
  job={img:new Image(),clients:new Set()};
  pending.set(url,job);
 }
 job.clients.add(subscriber);
 const {img,clients}=job;
 if(priority==='high')job.interactive=true;
 img.fetchPriority=job.interactive?'high':'low';
 if(fresh){
  const finish=ok=>{
   img.onload=img.onerror=null;
   pending.delete(url);
   const w=img.naturalWidth,h=img.naturalHeight;
   const valid=ok&&w>0&&h>0&&w%8===0&&h%8===0;
   if(valid&&w*h<=4194304){
    recent.set(url,{img,at:performance.now()});
    while(recent.size>(navigator.deviceMemory<=4?1:2))recent.delete(recent.keys().next().value);
   }
   for(const client of clients)valid?client.success(img):client.failure();
   clients.clear();
  };
  img.onload=()=>finish(true);img.onerror=()=>finish(false);
  img.decoding='async';img.src=url;
 }
 return ()=>{
  clients.delete(subscriber);
  if(!clients.size&&pending.get(url)===job){
   pending.delete(url);img.onload=img.onerror=null;img.removeAttribute('src');
  }
 };
}
