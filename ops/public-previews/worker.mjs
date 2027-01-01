// Independent public reader. Bind PREVIEWS only. Never install on a private Worker.
const origin='https://editminute.com';
const indexURL='https://api.editminute.com/api/templates/preview-index';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Expose-Headers':'X-Preview-Revision, X-Preview-Source','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'};
const empty=status=>new Response(null,{status,headers:{...cors,'Cache-Control':'no-store'}});
export function slot(id,size){
 return 'em2:'+size+':'+id;
}
function legacySlot(id,size){
 let h=2166136261;
 for(const c of id)h=Math.imul(h^c.charCodeAt(0),16777619);
 return 'em1:'+size+':'+((h>>>0)%110);
}
async function approved(req,cache,id,v,ctx){
 const key=new URL('/_approved',req.url).href;
 let index=await cache.match(key);
 if(!index){
  const r=await fetch(indexURL,{redirect:'manual',signal:AbortSignal.timeout(2500)});
  if(r.status!==200||!r.headers.get('Content-Type')?.includes('application/json'))return false;
  const data=await r.json();
  if(!Array.isArray(data)||data.length>10000)return false;
  index=Response.json(data,{headers:{'Cache-Control':'public, max-age=45'}});
  ctx.waitUntil(cache.put(key,index.clone()).catch(()=>{}));
 }
 const rows=await index.json();
 return rows.some(row=>row[0]===id&&String(row[1])===v);
}
export default {
 async fetch(req,env,ctx){
  if(req.method!=='GET')return empty(405);
  if(req.headers.has('Authorization'))return empty(403);
  const url=new URL(req.url);
  const poster=/^\/poster\/([a-z0-9_-]{1,80})\/([1-9]\d{0,15})\.jpg$/.exec(url.pathname);
  if(!poster&&req.headers.get('Origin')!==origin)return empty(403);
  if(poster&&!url.search){
   const [,id,v]=poster;
   try{
    const cache=caches.default;
    if(!await approved(req,cache,id,v,ctx))return empty(404);
    const cached=await cache.match(url.href);
    if(cached)return cached;
    const upstream=await fetch('https://api.editminute.com/api/templates/'+id+'/poster/'+v+'.jpg',
     {redirect:'error',signal:AbortSignal.timeout(18000)});
    if(upstream.status!==200||upstream.headers.get('Content-Type')!=='image/jpeg')return empty(upstream.status===404?404:503);
    const image=new Response(upstream.body,{headers:{'Content-Type':'image/jpeg','Cache-Control':'public, max-age=30','X-Content-Type-Options':'nosniff'}});
    ctx.waitUntil(cache.put(url.href,image.clone()).catch(()=>{}));
    return image;
   }catch{return empty(503)}
  }
  const parts=/^\/p\/([a-z0-9_-]{1,80})\/(small|full)\/([1-9]\d{0,15})\.jpg$/.exec(url.pathname);
  if(!parts||url.search)return empty(404);
  if(!env.PREVIEWS)return empty(503);
  const [,id,size,v]=parts;
  try{
   const cache=caches.default;
   if(!await approved(req,cache,id,v,ctx))return empty(404);
   let sheet=await cache.match(url.href);
   const hit=!!sheet;
   if(!sheet){
    const current=await env.PREVIEWS.getWithMetadata(slot(id,size),'arrayBuffer');
    const {value,metadata}=current.value?current:await env.PREVIEWS.getWithMetadata(legacySlot(id,size),'arrayBuffer');
    if(!value||metadata?.id!==id||metadata.v!==v||value.byteLength>900000)return empty(404);
    const b=new Uint8Array(value);
    if(b.length<4||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)return empty(404);
    sheet=new Response(value,{headers:{'Content-Type':'image/jpeg','Cache-Control':'public, max-age=3600'}});
    ctx.waitUntil(cache.put(url.href,sheet.clone()).catch(()=>{}));
   }
   return new Response(sheet.body,{headers:{...cors,'Content-Type':'image/jpeg','X-Preview-Revision':v,
    'X-Preview-Source':hit?'edge':'kv','Cache-Control':'private, max-age=30'}});
  }catch{return empty(503)}
 }
};
