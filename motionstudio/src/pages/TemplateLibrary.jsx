import useBack from '../hooks/useBack';
import { useState } from 'react';
import { labelOf } from '../templates/meta';
import './admin.css';
import './library.css';
import { withDefaults } from '../templates/taxonomyData';
import { Avatar } from './CreatorBoard';
import {reelOf} from '../editor/EntryGate';

const STATUS = { review: 'In review', draft: 'Draft', approved: 'Live' };
const nameOf = (c) => (typeof c?.label === 'string' ? c.label : c ? labelOf(c) : '');
const author = (t) => t.createdByName ?? 'Imported';
const day = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date unknown');
const src = (u) => (/^(https?:|data:|\/)/.test(u) ? u : `${import.meta.env.BASE_URL}templates/${u}`);

/** Two main actions stay visible; the rest sit behind "More". */
function Actions({ children }) {
    const [open, setOpen] = useState(false);
    useBack(open, () => setOpen(false));
    return (<div className={open ? 'lib-actions open' : 'lib-actions'}>{children}
        <button className="btn ghost sm more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Less' : 'More'}</button></div>);
}

const FESTS = withDefaults({ categories: [], festivals: [] }).festivals;
const stored = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

/** Search and filter first; then grouped, collapsible results as cards or a compact list. */
export default function TemplateLibrary({ items, categories, isAdmin, actions, bulk, creator = '' }) {
    const [cat, setCat] = useState(''), [fest, setFest] = useState(''), [status, setStatus] = useState(''), [who, setWho] = useState(creator);
    const [q, setQ] = useState(''), [sort, setSort] = useState('new');
    const [group, setGroup] = useState(() => stored('lib-group', 'category')), [view, setView] = useState(() => stored('lib-view', 'grid'));
    const catName = (id) => nameOf(categories.find(c => c.id === id)) || id || 'No category';
    const festName = (id) => (id ? nameOf(FESTS.find(f => f.id === id)) || id : 'No festival');
    const needle = q.trim().toLowerCase();
    const match = (t, skip) => (skip === 'status' || !status || t.status === status) && (skip === 'cat' || !cat || t.category === cat)
        && (skip === 'fest' || !fest || t.festival === fest) && (!who || author(t) === who)
        && (!needle || `${t.name} ${t.id} ${catName(t.category)} ${t.festival ? festName(t.festival) : ''} ${(t.tags ?? []).join(' ')} ${author(t)}`.toLowerCase().includes(needle));
    const shown = items.filter(t => match(t)).sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : (sort === 'new' ? -1 : 1) * String(a.added).localeCompare(String(b.added))));
    // only choices that have templates, each with the number a click would show
    const options = (key, skip, label) => [...new Set(items.map(t => t[key]).filter(Boolean))].sort((a, b) => label(a).localeCompare(label(b)))
        .map(id => <option key={id} value={id}>{label(id)} ({items.filter(t => t[key] === id && match(t, skip)).length})</option>);
    const keyOf = (t) => (group === 'category' ? t.category : group === 'festival' ? t.festival ?? '' : '');
    const groups = [...new Set(shown.map(keyOf))].map(id => [id, shown.filter(t => keyOf(t) === id)]);
    const title = (id) => (group === 'category' ? catName(id) : group === 'festival' ? festName(id) : 'All templates');
    const filtered = cat || fest || status || q || who !== creator;
    const clear = () => { setCat(''); setFest(''); setStatus(''); setQ(''); setWho(creator); };
    const choose = (set, key) => (v) => { set(v); keep(key, v); };

    return (<div>
        <div className="lb-top">
            <div className="adm-tabs">
                {['', 'review', 'draft', 'approved'].map(s => <button key={s} aria-pressed={status === s} onClick={() => setStatus(s)}>{STATUS[s] ?? 'All'} ({items.filter(t => (!s || t.status === s) && match(t, 'status')).length})</button>)}
            </div>
            <input className="in" aria-label="Search templates" placeholder="Search name, tag, festival or creator" value={q} onChange={e => setQ(e.target.value)}/>
            <div className="lb-filters">
                <select className="in" aria-label="Category" value={cat} onChange={e => setCat(e.target.value)}><option value="">All categories</option>{options('category', 'cat', catName)}</select>
                <select className="in" aria-label="Festival" value={fest} onChange={e => setFest(e.target.value)}><option value="">All festivals</option>{options('festival', 'fest', festName)}</select>
                {isAdmin && <select className="in" aria-label="Created by" value={who} onChange={e => setWho(e.target.value)}>
                    <option value="">All creators</option>{[...new Set(items.map(author))].sort().map(n => <option key={n}>{n}</option>)}</select>}
                <select className="in" aria-label="Sort" value={sort} onChange={e => setSort(e.target.value)}><option value="new">Newest first</option><option value="old">Oldest first</option><option value="name">Name A–Z</option></select>
                <select className="in" aria-label="Group by" value={group} onChange={e => choose(setGroup, 'lib-group')(e.target.value)}><option value="category">Group by category</option><option value="festival">Group by festival</option><option value="none">No groups</option></select>
                <button className="btn ghost sm" onClick={() => choose(setView, 'lib-view')(view === 'grid' ? 'list' : 'grid')}>{view === 'grid' ? 'List view' : 'Card view'}</button>
                {filtered && <button className="btn ghost sm" onClick={clear}>Clear filters</button>}
                {bulk}
            </div>
        </div>
        {!shown.length && <p className="adm-muted">{items.length ? 'No templates match these filters.' : 'No templates yet. Open “Add new” to make your first one.'}</p>}
        <div className={`lib-main ${view === 'list' ? 'lb-list' : ''}`}>
            {groups.map(([id, list]) => <details key={`${group}-${id}`} open>
                <summary><h3>{title(id)} <small className="adm-muted">{list.length}</small></h3></summary>
                <div className="lib-grid">{list.map(t => <article key={t.id} className="lib-card">
                    <div className="lib-thumb">{t.thumb ? <img src={src(t.thumb)} alt="" loading="lazy"/> : <span>{t.name.slice(0, 1)}</span>}<b className={`st ${t.status}`}>{STATUS[t.status]}</b></div>
                    <div className="lib-info">
                        <strong title={t.id}>{t.name}</strong>
                        {isAdmin && <span><Avatar name={author(t)}/> {author(t)}</span>}
                        {reelOf(t.reel) ? <a href={reelOf(t.reel).url} target="_blank" rel="noopener noreferrer">Reference reel</a> : <span className="adm-muted">Reference: none</span>}
                        <span className="adm-muted">Created {day(t.added)}</span>
                        <span className="adm-muted">{t.duration}s, {t.requiredImages} photos, {t.lang}</span>
                        {t.status === 'draft' && t.reviewNote && <span className="lib-note">Fix: {t.reviewNote}</span>}
                        <Actions>{actions(t)}</Actions>
                    </div>
                </article>)}</div>
            </details>)}
        </div>
    </div>);
}
