// Shared by the Admin page and the editor's admin mode.
import { API } from '../templates/apiConfig';
export { API };
export const KEY = 'ms_admin_token';      // login token (sessionStorage = this tab only)
export const DKEY = 'ms_admin_drafts';    // the admin's "review before upload" list
export const UKEY = 'ms_admin_user';      // who is logged in: { id, username, displayName, role }
export const getUser = () => { try { return JSON.parse(sessionStorage.getItem(UKEY) ?? 'null'); } catch { return null; } };
export const setSession = (r) => { try { sessionStorage.setItem(KEY, r.token); sessionStorage.setItem(UKEY, JSON.stringify(r.user)); } catch { /* ignore */ } };
export const clearSession = () => { try { sessionStorage.removeItem(KEY); sessionStorage.removeItem(UKEY); } catch { /* ignore */ } };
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
    return data;
}
