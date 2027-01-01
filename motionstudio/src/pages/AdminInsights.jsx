import {Audience} from './Audience';
import { useEffect, useState } from 'react';
import { call } from './adminApi';

const sum = (l, k) => l.reduce((n, r) => n + r[k], 0);
function Bars({ days, k = 'views' }) {
    const max = Math.max(1, ...days.map(d => d[k]));
    if (!days.length) return <p className="adm-muted">No visits recorded in this period.</p>;
    return <div className={`bars ${k}`}>{days.map(d => <i key={d.day} title={`${d.day}: ${d.views} views, ${d.users} users`} style={{ height: `${d[k] / max * 100}%` }}/>)}</div>;
}

function Ranked({ title, data }) {
    const max = Math.max(1, ...data.map(x => x[1]));
    return (<section className="chart"><h3>{title}</h3>{!data.some(x => x[1]) ? <p className="adm-muted">Nothing to show yet.</p>
        : [...data].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, n]) => <div className="hbar" key={name}><span>{name}</span><b>{n}</b><i style={{ width: `${n / max * 100}%` }}/></div>)}</section>);
}
const totals = (list, key, val) => Object.entries(list.reduce((m, r) => ({ ...m, [key(r)]: (m[key(r)] ?? 0) + val(r) }), {}));

export function Analytics({ items, isAdmin, fullAdmin=isAdmin, initial = '' }) {
    const [range, setRange] = useState(30), [id, setId] = useState(initial), [d, setD] = useState(null), [err, setErr] = useState('');
    useEffect(() => { setD(null); setErr(''); call(`/admin/analytics?days=${range}&id=${encodeURIComponent(id)}`).then(setD).catch(e => setErr(e.message)); }, [range, id]);
    const seen = new Map((d?.templates ?? []).map(r => [r.id, r]));
    const rows = items.map(t => ({ views: 0, users: 0, week: 0, before: 0, ...seen.get(t.id), ...t, by: t.createdByName ?? 'Imported' }));
    const trend = rows.filter(r => r.week > 0).sort((a, b) => (b.week - b.before) - (a.week - a.before)).slice(0, 5);
    return (<div className="ins">
        <div className="lib-bar">
            <select className="in" aria-label="Template" value={id} onChange={e => setId(e.target.value)}><option value="">All templates</option>{items.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            <select className="in" aria-label="Period" value={range} onChange={e => setRange(+e.target.value)}><option value={1}>Today</option><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select>
        </div>
        {fullAdmin && !id && <Audience key={range} range={range}/>}
        <h3>Template opens</h3>
        {err ? <p className="err">{err}</p> : !d ? <p className="adm-muted">Loading…</p> : <>
            <div className="stats-row"><div><strong>{d.views}</strong>Views</div><div><strong>{d.users}</strong>Users</div></div>
            <div className="charts">
                <section className="chart"><h3>Daily views</h3><Bars days={d.days}/></section>
                <section className="chart"><h3>Daily users</h3><Bars days={d.days} k="users"/></section>
                {!id && <>
                    <Ranked title="Top templates" data={rows.map(r => [r.name === '' ? r.id : r.name, r.views])}/>
                    <Ranked title="Views by category" data={totals(rows, r => r.category, r => r.views)}/>
                    <Ranked title="Templates by status" data={totals(rows, r => ({ approved: 'Live', review: 'In review', draft: 'Draft' })[r.status], () => 1)}/>
                    {isAdmin && <Ranked title="Views by creator" data={totals(rows, r => r.by, r => r.views)}/>}
                </>}
            </div>
            {!id && <>
                <h3>Trending this week</h3>
                {trend.length ? <ul>{trend.map(r => <li key={r.id}><button onClick={() => setId(r.id)}>{r.name}</button><span>{r.week} views, {r.before} the week before</span></li>)}</ul> : <p className="adm-muted">No visits this week.</p>}
                <h3>All templates</h3>
                <div className="lib-grid">{[...rows].sort((a, b) => b.views - a.views).map(r => <article key={r.id} className="lib-card"><div className="lib-info">
                    <strong>{r.name}</strong><span>{r.views} views</span><span className="adm-muted">{r.users} users</span>
                    <div className="lib-actions"><button className="btn ghost sm" onClick={() => setId(r.id)}>Details</button></div></div></article>)}</div>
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
