import { useEffect, useState } from 'react';
const URL_ = (import.meta.env?.VITE_MUSIC_URL ?? '').replace(/\/$/, '');

/** The website's own tracks (GET /api/music). Tapping one hands it to onPick as a File, like an uploaded song. */
export default function MusicLibrary({ onPick, disabled }) {
    const [items, setItems] = useState([]), [q, setQ] = useState(''), [loading, setLoading] = useState(''), [err, setErr] = useState('');
    useEffect(() => {
        if (!URL_) return;
        fetch(`${URL_}/index.json`).then(r => (r.ok ? r.json() : Promise.reject())).then(d => setItems(d)).catch(() => setErr('Could not load our music. Check your connection.'));
    }, []);
    async function use(t) {
        setLoading(t.id); setErr('');
        try {
            const r = await fetch(`${URL_}/file/${t.id}?v=${t.v ?? 0}`); if (!r.ok) throw new Error();
            const blob = await r.blob(), ext = 'mp3';
            await onPick(new File([blob], `${t.name}.${ext}`, { type: blob.type }), t);
        } catch { setErr(`Could not add “${t.name}”. Try again.`); }
        setLoading('');
    }
    if (!items.length) return err ? <p className="ed-hint">{err}</p> : null;
    const s = q.trim().toLowerCase(), shown = items.filter(t => !s || `${t.name} ${t.mood} ${(t.tags ?? []).join(' ')}`.toLowerCase().includes(s));
    return (<div>
        <h4>Our music</h4>
        <input className="in" style={{ width: '100%' }} placeholder="Search music" value={q} onChange={e => setQ(e.target.value)}/>
        <div style={{ maxHeight: 180, overflowY: 'auto', display: 'grid', gap: 4, marginTop: 6 }}>{shown.slice(0, 50).map(t => (
            <button key={t.id} className="btn ghost sm" style={{ justifyContent: 'space-between' }} disabled={disabled || !!loading} onClick={() => use(t)}>
                <span>{t.name}</span><small>{loading === t.id ? 'Adding…' : `${Math.round(t.duration)}s`}</small></button>))}</div>
        {err && <p className="ed-hint" role="alert">{err}</p>}
    </div>);
}
