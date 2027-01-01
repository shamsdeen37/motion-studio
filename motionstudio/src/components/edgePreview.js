// Opt in on the public site only. The original URL remains the storage key.
const host=import.meta.env.VITE_PREVIEW_EDGE?.trim().replace(/\/$/,'');
let retryAt=0;
export function edgeURL(url,edge=host){
 if(!/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(edge||''))return;
 const m=/^https:\/\/api\.editminute\.com\/api\/templates\/([a-z0-9_-]{1,80})\/preview\.jpg\?rev=2&v=([1-9]\d{0,15})(&size=compact)?$/.exec(url);
 if(m)return edge+'/p/'+m[1]+'/'+(m[3]?'small':'full')+'/'+m[2]+'.jpg';
}
export async function previewResponse(url,options,edge=host,interactive=()=>true){
 const target=location.origin==='https://editminute.com'&&edgeURL(url,edge);
 if(target&&Date.now()>=retryAt){
  const ctrl=new AbortController();
  const abort=()=>ctrl.abort();
  const timer=setTimeout(abort,2400);
  options.signal?.addEventListener('abort',abort,{once:true});
  try{
   options.signal?.throwIfAborted();
   const r=await fetch(target,{...options,referrerPolicy:'no-referrer',signal:ctrl.signal});
   if(r.status===200&&r.headers.get('Content-Type')==='image/jpeg'&&
      r.headers.get('X-Preview-Revision')===new URL(url).searchParams.get('v')){
    const blob=await r.blob();
    if(blob.size>0&&blob.size<=900000)return new Response(blob,{headers:r.headers});
   }else{
    void r.body?.cancel().catch(()=>{});
    if(r.status!==404)retryAt=Date.now()+60000;
   }
  }catch{if(!options.signal?.aborted)retryAt=Date.now()+60000}
  finally{clearTimeout(timer);options.signal?.removeEventListener('abort',abort)}
 }
 options.signal?.throwIfAborted();
 // A click joining a preload still gets the direct fallback.
 if(target&&!interactive())return new Response(null,{status:503});
 return fetch(url,options);
}
