// Aggregate public entry counts only. The existing opted-in API counters remain separate.
export const optOutKey='em_skip_cf_web';
export function startWebAnalytics(){
 try{
  if(location.origin!=='https://editminute.com')return;
  if(!/^\/(?:explore|about|compatibility|terms|how-to-make-a-reel|studio|photo|reels(?:\/[tc]-[a-z0-9_-]{1,80})?)?\/?$/.test(location.pathname))return;
  if(navigator.globalPrivacyControl||navigator.doNotTrack==='1'||window.doNotTrack==='1')return;
  if(sessionStorage.getItem('ms_admin_token')||localStorage.getItem(optOutKey)==='yes')return;
  if(document.querySelector('script[data-cf-beacon]'))return;
  const script=document.createElement('script');
  script.type='module';
  script.src='https://static.cloudflareinsights.com/beacon.min.js';
  script.setAttribute('data-cf-beacon',JSON.stringify({token:'f94eece5250145bb9c77d346a69324e7',spa:false}));
  document.body.appendChild(script);
 }catch{/* Blocked analytics or storage must not interrupt editing. */}
}
