import { useState } from 'react';
import { labelOf } from '../templates/meta';
import './admin.css';
import { Avatar } from './CreatorBoard';

const STATUS = { review: 'In review', draft: 'Draft', approved: 'Live' };
const nameOf = (c) => (typeof c?.label === 'string' ? c.label : c ? labelOf(c) : '');
const author = (t) => t.createdByName ?? 'Imported';
const day = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date unknown');
const src = (u) => (/^(https?:|data:|\/)/.test(u) ? u : `${import.meta.env.BASE_URL}templates/${u}`);

/** Two main actions stay visible; the rest sit behind "More". */
function Actions({ children }) {
    const [open, setOpen] = useState(false);
    return (<div className={open ? 'lib-actions open' : 'lib-actions'}>{children}
        <button className="btn ghost sm more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Less' : 'More'}</button></div>);
}

/** Templates grouped by category, with who made each one and when. */
export default function TemplateLibrary({ items, categories, isAdmin, actions, bulk, creator = '' }) {
    const [cat, setCat] = useState(''), [status, setStatus] = useState(''), [who, setWho] = useState(creator);
    const [q, setQ] = useState(''), [sort, setSort] = useState('new');
    const needle = q.trim().toLowerCase();
    // category counts follow the other filters, so the numbers always match what a click shows
    const base = items.filter(t => (!status || t.status === status) && (!who || author(t) === who)
        && (!needle || `${t.name} ${t.id} ${t.festival ?? ''} ${author(t)}`.toLowerCase().includes(needle)));
    const ids = [...new Set([...categories.map(c => c.id), ...items.map(t => t.category)])];
    const label = (id) => nameOf(categories.find(c => c.id === id)) || id || 'No category';
    const sorted = [...base].sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : (sort === 'new' ? -1 : 1) * String(a.added).localeCompare(String(b.added))));
    const groups = ids.filter(id => !cat || id === cat).map(id => [id, sorted.filter(t => t.category === id)]).filter(([, l]) => l.length);
    const count = (s) => items.filter(t => !s || t.status === s).length;

    return (<div className="lib">
        <nav className="lib-cats" aria-label="Categories">
            {['', ...ids].map(id => <button key={id} aria-pressed={cat === id} onClick={() => setCat(id)}>
                <span>{id ? label(id) : 'All categories'}</span><small>{id ? base.filter(t => t.category === id).length : base.length}</small></button>)}
        </nav>
        <div className="lib-main">
            <div className="adm-tabs">
                {['', 'review', 'draft', 'approved'].map(s => <button key={s} aria-pressed={status === s} onClick={() => setStatus(s)}>{STATUS[s] ?? 'All'} ({count(s)})</button>)}
            </div>
            <div className="lib-bar">
                <input className="in" aria-label="Search templates" placeholder="Search templates" value={q} onChange={e => setQ(e.target.value)}/>
                {isAdmin && <select className="in" aria-label="Created by" value={who} onChange={e => setWho(e.target.value)}>
                    <option value="">All creators</option>{[...new Set(items.map(author))].sort().map(n => <option key={n}>{n}</option>)}</select>}
                <select className="in" aria-label="Sort" value={sort} onChange={e => setSort(e.target.value)}><option value="new">Newest first</option><option value="old">Oldest first</option><option value="name">Name A–Z</option></select>
                {bulk}
            </div>
            {!groups.length && <p className="adm-muted">{items.length ? 'No templates match these filters.' : 'No templates yet. Open “Add new” to make your first one.'}</p>}
            {groups.map(([id, list]) => <section key={id}>
                <h3>{label(id)} <small className="adm-muted">{list.length}</small></h3>
                <div className="lib-grid">{list.map(t => <article key={t.id} className="lib-card">
                    <div className="lib-thumb">{t.thumb ? <img src={src(t.thumb)} alt="" loading="lazy"/> : <span>{t.name.slice(0, 1)}</span>}<b className={`st ${t.status}`}>{STATUS[t.status]}</b></div>
                    <div className="lib-info">
                        <strong title={t.id}>{t.name}</strong>
                        {isAdmin && <span><Avatar name={author(t)}/> {author(t)}</span>}
                        {t.reel?.url || typeof t.reel === 'string' ? <a href={t.reel.url ?? t.reel} target="_blank" rel="noreferrer">Reference reel</a> : <span className="adm-muted">Reference: none</span>}
                        <span className="adm-muted">Created {day(t.added)}</span>
                        <span className="adm-muted">{t.duration}s, {t.requiredImages} photos, {t.lang}</span>
                        {t.status === 'draft' && t.reviewNote && <span className="lib-note">Fix: {t.reviewNote}</span>}
                        <Actions>{actions(t)}</Actions>
                    </div>
                </article>)}</div>
            </section>)}
        </div>
    </div>);
}
