// Cloudflare scheduled handler only. No incoming route, token or DB connection.
export default {
 async scheduled(){
  const start=Date.now();
  const response=await fetch('https://motion-studio-2ucr.onrender.com/api/health',{
   redirect:'error',cache:'no-store',signal:AbortSignal.timeout(90000)
  });
  if(!response.ok || (await response.json())?.ok!==true)throw Error('Motion Studio health check failed, HTTP '+response.status);
  console.log('Motion Studio API healthy in '+(Date.now()-start)+' ms');
 }
};
