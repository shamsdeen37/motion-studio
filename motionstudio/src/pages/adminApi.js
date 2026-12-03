// Shared by the Admin page and the editor's admin mode.
export const API = (import.meta.env?.VITE_TEMPLATE_API ?? '').replace(/\/$/, '');
export const KEY = 'ms_admin_token';      // login token (sessionStorage = this tab only)
export const DKEY = 'ms_admin_drafts';    // the admin's "review before upload" list
export const hasToken = () => { try { return !!sessionStorage.getItem(KEY); } catch { return false; } };

export async function call(path, { method = 'GET', body } = {}) {
    const token = sessionStorage.getItem(KEY);
    const r = await fetch(`${API}${path}`, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && token) sessionStorage.removeItem(KEY);
    if (!r.ok) throw Object.assign(new Error(data.error ?? `Request failed (${r.status})`), { status: r.status });
    return data;
}
