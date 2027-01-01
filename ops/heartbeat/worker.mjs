// Cloudflare Cron Trigger. Public liveness probe only; no database or secrets.
const target='https://api.editminute.com/api/health';
const transient=new Set([408,500,502,503,504,520,522,523,524]);
async function check(){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),60000);
 try{
  const r=await fetch(target,{redirect:'manual',headers:{Accept:'application/json','Cache-Control':'no-cache'},signal:controller.signal});
  if(!r.ok){
   await r.body?.cancel().catch(()=>{});
   return {ok:false,reason:'HTTP '+r.status,retry:transient.has(r.status)};
  }
  let data;
  try{data=await r.json()}catch{return {ok:false,reason:'Invalid health JSON',retry:false}}
  return data?.ok===true?{ok:true}:{ok:false,reason:'Health check returned unhealthy',retry:false};
 }catch(e){
  return {ok:false,reason:controller.signal.aborted?'Timeout':('Fetch '+e.name),retry:true};
 }finally{clearTimeout(timer)}
}
export default {
 async scheduled(){
  const start=Date.now();
  for(let attempt=1;attempt<=2;attempt++){
   const status=await check();
   const ms=Date.now()-start;
   if(status.ok){
    console.log('EditMinute API healthy',{attempt,ms});
    return;
   }
   console.warn('EditMinute heartbeat',{attempt,ms,reason:status.reason});
   if(!status.retry||attempt===2)throw Error('EditMinute health check failed: '+status.reason);
   await new Promise(resolve=>setTimeout(resolve,2000));
  }
 }
};
