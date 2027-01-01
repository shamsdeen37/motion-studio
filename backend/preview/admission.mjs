// Limit distinct preview requests while allowing several clients to wait for
// the same sheet. Actual JPEG work stays serialized inside installPreviews.
export function previewAdmission({groups=5,clients=32,waitMs=8000}={}){
 const active=new Map(),waiting=new Set();
 let total=0;
 const busy=res=>res.set('Retry-After','3').status(503).json({error:'Preview busy. Please retry.'});
 function pump(){
  for(const item of waiting){
   if(active.size<groups||active.has(item.key))item.start();
  }
 }
 return (req,res,next)=>{
  if(total>=clients)return busy(res);
  const key=JSON.stringify([req.params.id,req.params.revision??null,req.query.size==='compact']);
  total++;
  let running=false,done=false,timer;
  const item={key,start(){
   waiting.delete(item);
   clearTimeout(timer);
   if(res.destroyed||res.writableEnded)return release();
   running=true;
   active.set(key,(active.get(key)||0)+1);
   next();
  }};
  function release(){
   if(done)return;
   done=true;total--;clearTimeout(timer);waiting.delete(item);
   res.off('finish',release);res.off('close',release);
   if(running){
    const rest=active.get(key)-1;
    if(rest)active.set(key,rest);
    else active.delete(key);
    pump();
   }
  }
  res.once('finish',release);res.once('close',release);
  if(active.size<groups||active.has(key))return item.start();
  waiting.add(item);
  timer=setTimeout(()=>{
   if(waiting.delete(item)&&!res.destroyed)busy(res);
  },waitMs);
 };
}
