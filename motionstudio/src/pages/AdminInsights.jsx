import { useEffect, useState } from 'react';
import { call } from './adminApi';

const sum = (l, k) => l.reduce((n, r) => n + r[k], 0);
function Bars({ days }) {
    const max = Math.max(1, ...days.map(d => d.views));
    if (!days.length) return <p className="adm-muted">No visits recorded in this period.</p>;
    return <div className="bars">{days.map(d => <i key={d.day} title={`${d.day}: ${d.views} views, ${d.users} users`} style={{ height: `${d.views / max * 100}%` }}/>)}</div>;
}

export function Analytics({ items }) {
    const [range, setRange] = useState(30), [id, setId] = useState(''), [d, setD] = useState(null), [err, setErr] = useState('');
    useEffect(() => { setD(null); setErr(''); call(`/admin/analytics?days=${range}&id=${encodeURIComponent(id)}`).then(setD).catch(e => setErr(e.message)); }, [range, id]);
    const info = new Map(items.map(t => [t.id, t]));
    const rows = (d?.templates ?? []).filter(r => info.has(r.id)).map(r => ({ ...r, ...info.get(r.id), by: info.get(r.id).createdByName ?? 'Imported' }));
    const makers = [...new Set(rows.map(r => r.by))].map(n => { const l = rows.filter(r => r.by === n); return { n, count: l.length, views: sum(l, 'views') }; }).sort((a, b) => b.views - a.views);
    const trend = rows.filter(r => r.week > 0).sort((a, b) => (b.week - b.before) - (a.week - a.before)).slice(0, 5);
    return (<div className="ins">
        <div className="lib-bar">
            <select className="in" aria-label="Template" value={id} onChange={e => setId(e.target.value)}><option value="">All templates</option>{items.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            <select className="in" aria-label="Period" value={range} onChange={e => setRange(+e.target.value)}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select>
        </div>
        {err ? <p className="err">{err}</p> : !d ? <p className="adm-muted">Loading…</p> : <>
            <div className="stats-row"><div><strong>{d.views}</strong>Views</div><div><strong>{d.users}</strong>Users</div></div>
            <h3>Daily views</h3><Bars days={d.days}/>
            {!id && <>
                <h3>Trending this week</h3>
                <ul>{trend.map(r => <li key={r.id}><button onClick={() => setId(r.id)}>{r.name}</button><span>{r.week} views, {r.before} the week before</span></li>)}</ul>
                <h3>Templates</h3>
                <ul>{rows.sort((a, b) => b.views - a.views).map(r => <li key={r.id}><button onClick={() => setId(r.id)}>{r.name}</button><span>{r.views} views, {r.users} users</span></li>)}</ul>
                <h3>Creators</h3>
                <ul>{makers.map(m => <li key={m.n}><b>{m.n}</b><span>{m.views} views across {m.count} templates</span></li>)}</ul>
            </>}
        </>}
    </div>);
}

/** Which templates appear in the home page Trending row, and in what order. An empty list means automatic. */
export function HomeOrder({ items, taxonomy, busy, onSave }) {
    const live = items.filter(t => t.status === 'approved');
    const [ids, setIds] = useState(() => (taxonomy.trending ?? []).filter(i => live.some(t => t.id === i)));
    const move = (i, d) => { const n = [...ids]; [n[i], n[i + d]] = [n[i + d], n[i]]; setIds(n); };
    return (<div className="ins">
        <h3>Home page Trending row</h3>
        <p className="adm-muted">Add templates and arrange them. Leave the list empty to order them automatically.</p>
        <select className="in" aria-label="Add template" value="" onChange={e => setIds([...ids, e.target.value])}><option value="">Add a template…</option>
            {live.filter(t => !ids.includes(t.id)).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <ul>{ids.map((id, i) => <li key={id}><b>{i + 1}. {live.find(t => t.id === id)?.name}</b><span>
            <button disabled={!i} onClick={() => move(i, -1)}>Up</button><button disabled={i === ids.length - 1} onClick={() => move(i, 1)}>Down</button>
            <button onClick={() => setIds(ids.filter(x => x !== id))}>Remove</button></span></li>)}</ul>
        <button className="btn sm" disabled={busy} onClick={() => onSave({ ...taxonomy, trending: ids })}>Save home order</button>
    </div>);
}
