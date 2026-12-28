export function origins(value,production){
 const list=(value||'').split(',').map(s=>s.trim()).filter(Boolean);
 if(!list.length&&production)throw Error('CORS_ORIGIN is required in production');
 for(const item of list){const u=new URL(item);if(u.origin!==item||!(u.protocol==='https:'||(!production&&u.protocol==='http:')))throw Error('Invalid CORS_ORIGIN')}
 return new Set(list.length?list:['http://localhost:5173','http://127.0.0.1:5173']);
}
export function throttle(limit,windowMs,{keyFor=req=>req.ip,capacity=10000}={}){
 const entries=new Map();
 return (req,res,next)=>{
  const now=Date.now(),key=keyFor(req);
  let state=entries.get(key);
  if(!state||now>=state.until){
   if(entries.size>=capacity)entries.delete(entries.keys().next().value);
   state={until:now+windowMs,n:0};entries.set(key,state);
  }
  if(++state.n>limit)return res.set('Retry-After',String(Math.ceil((state.until-now)/1000))).status(429).json({error:'Try again later.'});
  next();
 };
}

// This is a bounded, in-process limit. A reverse proxy/WAF is still required for distributed abuse.
export function concurrency(limit){
 let active=0;
 return (req,res,next)=>{
  if(active>=limit)return res.set('Retry-After','2').status(503).json({error:'Studio is busy. Retry shortly.'});
  active++;let done=false;const release=()=>{if(!done){done=true;active--}};
  res.once('finish',release);res.once('close',release);next();
 };
}
export function editorRequest(trusted,production){
 return (req,res,next)=>{
  const origin=req.get('Origin');
  if((production&&!origin)||(origin&&!trusted.has(origin))||req.get('X-MotionStudio-Client')!=='editor-v2'||!req.is('application/json'))return res.status(403).json({error:'Open this template from MotionStudio.'});
  next();
 };
}
