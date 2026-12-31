import {NEW} from '../templates/newlyAdded';
import { useState } from 'react';
import { labelOf } from '../templates/meta';

const swap = (list, i, d) => { const n = [...list]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; };
const row = (source, ids = []) => ({ key: `${source}-${Date.now()}`, source, ...(source === NEW ? {order:'manual'} : {}), title: '', layout: 'row', count: 12, ids });

/** Home page rows: which ones, in what order, how they look and which templates lead them. */
export function HomeOrder({ items, taxonomy, busy, onSave }) {
    const live = items.filter(t => t.status === 'approved');
    const [rows, setRows] = useState(() => (taxonomy.homeRows?.length ? taxonomy.homeRows : [
        row('trending', taxonomy.trending ?? []),
        ...taxonomy.categories.filter(c => c.id !== 'trending' && live.some(t=>t.category===c.id)).slice(0,5).map(c=>row('cat:'+c.id))
    ]));
    const sources = [[NEW, 'Newly Added'], ['trending', 'Trending'],
        ...taxonomy.categories.filter(c => c.id !== 'trending' && live.some(t => t.category === c.id)).map(c => [`cat:${c.id}`, labelOf(c)]),
        ...taxonomy.festivals.filter(f => live.some(t => t.festival === f.id)).map(f => [`fest:${f.id}`, labelOf(f)])];
    const nameOf = (s) => sources.find(x => x[0] === s)?.[1] ?? s.split(':').pop();
    const set = (i, p) => setRows(l => l.map((r, j) => (j === i ? { ...r, ...p } : r)));
    const matches = (t, s) => s === NEW || s === 'trending' || s === `cat:${t.category}` || s === `fest:${t.festival}`;

    return (<div className="ins">
        <h3>Home page rows</h3>
        <p className="adm-muted">Rows appear in this order. Newly Added shows only live templates you select, in your chosen order. Other rows can fill automatically. With no rows saved, the home page shows Trending and then each category.</p>
        <select className="in" aria-label="Add row" value="" onChange={e => setRows([...rows, row(e.target.value)])}><option value="">Add a row…</option>
            {sources.map(([v, n]) => <option key={v} value={v} disabled={v===NEW && rows.some(r=>r.source===NEW)}>{n}</option>)}</select>
        {rows.map((r, i) => { const ids = r.ids.filter(id => live.some(t => t.id === id)); return (
            <details key={r.key} style={{ border: '1px solid var(--line)', borderRadius: 12, padding: 12, marginTop: 10 }}>
                <summary style={{ cursor: 'pointer' }}><b>{i + 1}. {r.title || nameOf(r.source)}</b> <small className="adm-muted">{r.layout === 'row' ? 'single row' : 'multiple rows'}, {r.count} templates</small></summary>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
                    <input className="in" aria-label="Row title" placeholder={nameOf(r.source)} value={r.title} onChange={e => set(i, { title: e.target.value })}/>
                    <select className="in" aria-label="Layout" value={r.layout} onChange={e => set(i, { layout: e.target.value })}><option value="row">Single row (scrolls sideways)</option><option value="grid">Multiple rows (grid)</option></select>
                    {r.source===NEW ? <span>Manual selection only</span> : <select className="in" aria-label="Order" value={r.order ?? 'trending'} onChange={e => set(i, { order: e.target.value })}><option value="trending">Automatic: trending</option><option value="new">Automatic: newest</option><option value="az">Automatic: A–Z</option><option value="manual">Only my chosen templates, in my order</option></select>}
                    <label>Count <input className="in" type="number" min="1" max="60" value={r.count} onChange={e => set(i, { count: Math.min(60, Math.max(1, Number(e.target.value) || 1)) })}/></label>
                </div>
                <select className="in" aria-label="Add template" value="" onChange={e => set(i, { ids: [...ids, e.target.value] })}><option value="">{r.source===NEW?'Add a live template…':'Choose a template to show first…'}</option>
                    {[...live].sort((a, b) => matches(b, r.source) - matches(a, r.source)).filter(t => !ids.includes(t.id)).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
                <ul>{ids.map((id, k) => <li key={id}><b>{k + 1}. {live.find(t => t.id === id).name}</b><span>
                    <button disabled={!k} onClick={() => set(i, { ids: swap(ids, k, -1) })}>Up</button><button disabled={k === ids.length - 1} onClick={() => set(i, { ids: swap(ids, k, 1) })}>Down</button>
                    <button onClick={() => set(i, { ids: ids.filter(x => x !== id) })}>Remove</button></span></li>)}</ul>
                <button className="btn ghost sm" disabled={!i} onClick={() => setRows(swap(rows, i, -1))}>Move row up</button>{' '}
                <button className="btn ghost sm" disabled={i === rows.length - 1} onClick={() => setRows(swap(rows, i, 1))}>Move row down</button>{' '}
                <button className="btn ghost sm" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove row</button>
            </details>); })}
        <p><button className="btn sm" disabled={busy} onClick={() => onSave({ homeRows: rows, trending: rows.find(r => r.source === 'trending')?.ids ?? [] })}>Save home page</button></p>
    </div>);
}
