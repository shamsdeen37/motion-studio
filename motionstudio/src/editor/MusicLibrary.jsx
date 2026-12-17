import { useEffect, useState } from 'react';
import { API } from '../pages/adminApi';

/** The website's own tracks (GET /api/music). Tapping one hands it to onPick as a File, like an uploaded song. */
export default function MusicLibrary({ onPick, disabled }) {
    const [items, setItems] = useState([]), [q, setQ] = useState(''), [loading, setLoading] = useState(''), [err, setErr] = useState('');
    useEffect(() => {
        if (!API) return;
        fetch(`${API}/music?kind=music`).then(r => (r.ok ? r.json() : Promise.reject())).then(d => setItems(d.items ?? [])).catch(() => setErr('Could not load our music. Check your connection.'));
    }, []);
    async function use(t) {
        setLoading(t.id); setErr('');
        try {
            const r = await fetch(t.url); if (!r.ok) throw new Error();
            const blob = await r.blob(), ext = t.url.split('?')[0].split('.').pop();
            await onPick(new File([blob], `${t.name}.${ext}`, { type: blob.type }));
        } catch { setErr(`Could not add “${t.name}”. Try again.`); }
        setLoading('');
    }
    if (!items.length) return err ? <p className="ed-hint">{err}</p> : null;
    const s = q.trim().toLowerCase(), shown = items.filter(t => !s || `${t.name} ${t.mood} ${(t.tags ?? []).join(' ')}`.toLowerCase().includes(s));
    return (<div>
        <h4>Our music</h4>
        <input className="in" style={{ width: '100%' }} placeholder="Search music" value={q} onChange={e => setQ(e.target.value)}/>
        <div style={{ maxHeight: 180, overflowY: 'auto', display: 'grid', gap: 4, marginTop: 6 }}>{shown.map(t => (
            <button key={t.id} className="btn ghost sm" style={{ justifyContent: 'space-between' }} disabled={disabled || !!loading} onClick={() => use(t)}>
                <span>{t.name}</span><small>{loading === t.id ? 'Adding…' : `${Math.round(t.duration)}s`}</small></button>))}</div>
        {err && <p className="ed-hint" role="alert">{err}</p>}
    </div>);
}
