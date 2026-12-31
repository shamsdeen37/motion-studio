import {API} from './templates/apiConfig';
const sent=new Set();
export async function submit(kind,note=''){
 const page=location.pathname.split('/')[1]||'home';
 const area=['home','explore','photo','studio','editor'].includes(page)?page:'other';
 if(!API)throw Error('Unavailable');
 const r=await fetch(API+'/reports',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
  headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,area,note}),signal:globalThis.AbortSignal?.timeout?.(90000)});
 if(!r.ok)throw Error(r.status===429?'Slow down':'Unavailable');
}
export function report(kind){
 try{
  if(!API||/^\/(admin|creator)(\/|$)/i.test(location.pathname)||navigator.globalPrivacyControl||navigator.doNotTrack==='1'||localStorage.getItem('ms_diagnostics')!=='on'||sent.has(kind))return;
  sent.add(kind);submit(kind).catch(()=>{});
 }catch{}
}
export function startReports(){
 for(const [event,code] of [['error','runtime'],['unhandledrejection','promise'],['motionstudio:savefail','save']])
  window.addEventListener(event,()=>report(code));
 if(!API)return;
 let pinged=0,active=Date.now();
 const ping=()=>{
   if(document.hidden||!navigator.onLine||Date.now()-pinged<12*60000||Date.now()-active>3*60000)return;
   pinged=Date.now();
   fetch(API+'/health',{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:globalThis.AbortSignal?.timeout?.(90000)}).catch(()=>{pinged=0});
 };
 const resume=()=>{active=Date.now();ping()};
 for(const event of ['visibilitychange','online','pageshow'])window.addEventListener(event,resume);
 for(const event of ['pointerdown','keydown','scroll'])window.addEventListener(event,()=>{active=Date.now()},{passive:true});
 ping();setInterval(ping,60000);
}
