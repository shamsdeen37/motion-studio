import { API, hasToken } from '../pages/adminApi';

/** Counts a template visit under a random per-browser id. Signed-in staff are not counted. */
export function trackView(id) {
    if (!API || !id || id.startsWith('draft-') || hasToken()) return;
    try {
        let v = localStorage.getItem('ms_visitor');
        if (!v) localStorage.setItem('ms_visitor', v = crypto.randomUUID());
        fetch(`${API}/templates/${encodeURIComponent(id)}/view`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ visitor: v }) }).catch(() => { });
    } catch { /* storage blocked: skip */ }
}
