// Cloudflare scheduled handler only. No incoming route, token or DB connection.
export default {
 async scheduled(){
  const start=Date.now();
  const response=await fetch('https://api.editminute.com/api/health',{
   redirect:'error',cache:'no-store',signal:AbortSignal.timeout(90000)
  });
  if(!response.ok || (await response.json())?.ok!==true)throw Error('EditMinute health check failed, HTTP '+response.status);
  console.log('EditMinute API healthy in '+(Date.now()-start)+' ms');
 }
};
