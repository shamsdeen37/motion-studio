import { API, hasToken } from '../pages/adminApi';

export function source(ref){
 try{
  const host=new URL(ref).hostname;
  if(/(^|\.)instagram\.com$/.test(host))return 'instagram';
  if(/(^|\.)google\.(com|co\.in|in|co\.uk|de|fr|com\.au)$/.test(host))return 'google';
  return 'other';
 }catch{return 'unknown'}
}
let sent=false;
export function countSite(kind){
 try{
  if(navigator.globalPrivacyControl||navigator.doNotTrack==='1'||localStorage.getItem('em_stats')!=='yes'){
   localStorage.removeItem('em_site_id');return;
  }
  if(!API||hasToken()||/^\/(admin|creator|editor\/draft-)/i.test(location.pathname))return;
  const entry=kind==='load';
  if(entry&&sent)return;
  let visitor=localStorage.getItem('em_site_id');
  if(!visitor)localStorage.setItem('em_site_id',visitor=crypto.randomUUID());
  if(entry)sent=true;
  const body={visitor,kind:entry?(location.pathname==='/'?'home':'entry'):kind,
   source:entry?source(document.referrer):'none'};
  fetch(API+'/site-count',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).catch(()=>{});
 }catch{/* Storage and analytics failures must never interrupt editing. */}
}
