// Shared by the Admin page and the editor's admin mode.
import { API } from '../templates/apiConfig';
export { API };
export const KEY = 'ms_admin_token';      // login token (sessionStorage = this tab only)
export const DKEY = 'ms_admin_drafts';    // the admin's "review before upload" list
export const UKEY = 'ms_admin_user';      // who is logged in: { id, username, displayName, role }
export const getUser = () => { try { return JSON.parse(sessionStorage.getItem(UKEY) ?? 'null'); } catch { return null; } };
export const sessionEvent='editminute:session-change';
const notify=()=>{if(typeof window!=='undefined')window.dispatchEvent(new Event(sessionEvent))};
export function draftListKey(){
 const id=getUser()?.id;
 return hasToken() && id!=null ? DKEY+':'+encodeURIComponent(id) : null;
}
export function setSession(r){
 if(!r?.token || r.user?.id==null)throw Error('Incomplete sign-in response.');
 forgetAdmin();
 try{
  sessionStorage.setItem(UKEY,JSON.stringify(r.user));
  sessionStorage.setItem(KEY,r.token);
 }catch{
  clearSession();
  throw Error('Allow tab storage to sign in.');
 }
 notify();
}
// Memory only. Never persist private library data outside this tab.
let previous;
export function rememberAdmin(view){
    const token=sessionStorage.getItem(KEY);
    if(token)previous={...view, token, at:Date.now()};
}
export function readAdmin(){
    if(previous && previous.token===sessionStorage.getItem(KEY) && Date.now()-previous.at<900000)return previous;
    previous=null;
    return null;
}
export function forgetAdmin(){ previous=null; }
export const clearSession = () => { forgetAdmin(); try { sessionStorage.removeItem(KEY); sessionStorage.removeItem(UKEY);
 for(let i=sessionStorage.length-1;i>=0;i--){
  const key=sessionStorage.key(i);
  if(key?.startsWith('ms_draft:'))sessionStorage.removeItem(key);
 }
 } catch { /* storage disabled */ } notify(); };
export const can = (u, p) => u?.role === 'admin' || !!u?.permissions?.includes(p);
/** Works on their own templates only (a creator, or a limited admin without "templates"). */
export const ownOnly = (u) => !!u && !can(u, 'templates');
export const hasToken = () => { try { return !!sessionStorage.getItem(KEY); } catch { return false; } };

export async function call(path, { method = 'GET', body } = {}) {
    let token;
    try { token = sessionStorage.getItem(KEY); }
    catch { throw new Error('Allow session storage to use the dashboard.'); }
    const r = await fetch(`${API}${path}`, { method, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && token && sessionStorage.getItem(KEY) === token) clearSession();
    if (!r.ok) throw Object.assign(new Error(data.error ?? `Request failed (${r.status})`), { status: r.status });
    if((sessionStorage.getItem(KEY)??null)!==(token??null))throw Object.assign(Error('Session changed. Please try again.'),{status:409});
    if(method!=='GET' && previous && (path.startsWith('/admin/templates')||path==='/admin/status')){
        previous.changed=true;
        if(previous.live && (path.endsWith('/'+previous.live.id)||body?.ids?.includes(previous.live.id))){
            previous.live=null;
            if(previous.cur?.kind==='live')previous.cur=null;
        }
    }
    return data;
}
