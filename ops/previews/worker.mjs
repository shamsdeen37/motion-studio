// Dedicated Cloudflare Worker. Bind only PREVIEWS and PREVIEW_SERVICE_TOKEN.
const max=900000;
const reply=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
function slot(id,size){
 return 'em2:'+size+':'+id;
}
function legacySlot(id,size){
 // Old data expires naturally. Never write to shared slots again.
 let h=2166136261;
 for(const c of id)h=Math.imul(h^c.charCodeAt(0),16777619);
 return 'em1:'+size+':'+((h>>>0)%110);
}
export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname;
  const token=env.PREVIEW_SERVICE_TOKEN;
  if(!env.PREVIEWS||!token||token.length<32)return reply(503);
  if(request.headers.get('Authorization')!=='Bearer '+token)return reply(401);
  const match=/^\/v1\/([a-z0-9_-]{1,80})\/(small|full)\/(\d{1,16})$/.exec(path);
  if(!match)return reply(404);
  const [,id,size,v]=match;
  const key=slot(id,size);
  try{
   if(request.method==='PUT'){
    const length=Number(request.headers.get('content-length'));
    if(request.headers.get('content-type')!=='image/jpeg')return reply(415);
    if(!Number.isInteger(length)||length<4||length>max)return reply(413);
    const data=await request.arrayBuffer();
    const b=new Uint8Array(data);
    if(b.length!==length||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)return reply(422);
    await env.PREVIEWS.put(key,data,{metadata:{id,v},expirationTtl:30*86400});
    return reply(204);
   }
   if(!['GET','DELETE'].includes(request.method))return reply(405);
   const current=await env.PREVIEWS.getWithMetadata(key,'arrayBuffer');
   if(request.method==='DELETE'){
    if(current.value&&current.metadata?.id===id)await env.PREVIEWS.delete(key);
    const oldKey=legacySlot(id,size);
    const old=await env.PREVIEWS.getWithMetadata(oldKey,'arrayBuffer');
    if(old.value&&old.metadata?.id===id)await env.PREVIEWS.delete(oldKey);
    return reply(204);
   }
   const {value,metadata}=current.value?current:await env.PREVIEWS.getWithMetadata(legacySlot(id,size),'arrayBuffer');
   if(!value||metadata?.id!==id)return reply(404);
   if(metadata.v!==v)return reply(404);
   return new Response(value,{headers:{'X-Preview-Bytes':String(value.byteLength),'Content-Type':'image/jpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }catch{return reply(503)}
 }
};
