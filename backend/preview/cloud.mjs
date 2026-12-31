// Only the backend calls this private Worker. Never expose credentials to Vite.
export function cloudArchive(env=process.env,send=fetch){
 const token=env.PREVIEW_SERVICE_TOKEN;
 const origin=env.PREVIEW_WORKER_URL?.replace(/\/$/,'');
 if(!origin&&!token)return null;
 if(!/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(origin)||
    !/^[A-Za-z0-9_-]{32,128}$/.test(token||'')||
    [env.ADMIN_SECRET,env.MUSIC_SERVICE_TOKEN].includes(token)){
  console.warn('Preview KV disabled: check Worker URL and dedicated secret');
  return null;
 }
 let retry=0;
 const counts={hits:0,misses:0,writes:0,errors:0};
 async function call(method,{id,v},compact,body){
  if(Date.now()<retry&&method!=='DELETE')return;
  if(!/^[a-z0-9_-]{1,80}$/.test(id)||!Number.isSafeInteger(v)||v<0)return;
  const url=origin+'/v1/'+id+'/'+(compact?'small':'full')+'/'+v;
  try{
   const headers={Authorization:'Bearer '+token};
   if(body)headers['Content-Type']='image/jpeg';
   const r=await send(url,{method,headers,body,redirect:'error',signal:AbortSignal.timeout(2200)});
   if(method==='GET'&&r.status===200&&r.headers.get('content-type')==='image/jpeg'){
    const n=Number(r.headers.get('x-preview-bytes'));
    if(n>0&&n<=900000){
     const b=Buffer.from(await r.arrayBuffer());
     if(b.length===n&&b[0]===255&&b[1]===216&&b.at(-2)===255&&b.at(-1)===217){
      counts.hits++;return b;
     }
    }
   }
   await r.body?.cancel().catch(()=>{});
   if(r.status===404&&method!=='PUT'){if(method==='GET')counts.misses++;return}
   if(r.status===204&&method!=='GET'){if(method==='PUT')counts.writes++;return}
   throw Object.assign(Error(),{status:r.status});
  }catch(e){
   counts.errors++;
   if(Date.now()>=retry)console.warn('Preview KV fallback',e.status||e.name);
   retry=Date.now()+60000;
  }
 }
 return {
  counts,
  read:(item,c)=>call('GET',item,c),
  write:(item,c,b)=>call('PUT',item,c,b),
  async remove(ids){
   for(const id of ids)for(const c of [false,true])await call('DELETE',{id,v:0},c);
  }
 };
}
