// Share only an unfinished read. No project cache survives completion.
export function sharedRead(read){
 const pending=new Map();
 return id=>{
  let task=pending.get(id);
  if(!task){
   task=Promise.resolve().then(()=>read(id)).finally(()=>pending.delete(id));
   pending.set(id,task);
  }
  return task;
 };
}
export function editorSlots({max=5,waiting=20,ms=3000}={}){
 let active=0;
 const queue=new Set();
 return (req,res,next)=>{
  const busy=()=>res.set('Retry-After','3').status(503).json({error:'Editor busy. Retry shortly.'});
  if(active>=max&&queue.size>=waiting)return busy();
  let timer,started=false,done=false;
  function release(){
   if(done)return;
   done=true;clearTimeout(timer);queue.delete(start);
   res.off('finish',release);res.off('close',release);
   if(started){active--;queue.values().next().value?.()}
  }
  function start(){
   clearTimeout(timer);queue.delete(start);
   if(res.destroyed||res.writableEnded){release();return queue.values().next().value?.()}
   active++;started=true;next();
  }
  res.once('finish',release);res.once('close',release);
  if(active<max)return start();
  queue.add(start);
  timer=setTimeout(()=>{if(!started&&!done){release();if(!res.destroyed)busy()}},ms);
 };
}
export function publicCatalog(){
 let last,manifest,index;
 return m=>{
  if(last!==m){
   const items=m.items.filter(t=>t.status==='approved');
   manifest=JSON.stringify({version:m.version,taxonomy:m.taxonomy,items});
   index=JSON.stringify(items.map(t=>[t.id,t.v]));
   last=m;
  }
  return {manifest,index};
 };
}
