import {NEW_CAT,newRow,selected} from '../templates/newlyAdded';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { SORT_OPTIONS } from '../templates/catalog';
import { labelOf } from '../templates/meta';
import { useMeta, usePage } from '../hooks/useCatalog';
import {useWishlist} from '../components/Wishlist';
import TemplateCard from '../components/TemplateCard';
import CatalogState from '../components/CatalogState';
import { AdSlot } from '../components/Layout';
import '../styles/explore.css';

const SIZE = 24;
const PER_GROUP = 6;
const KEYS = ['cat', 'fest', 'lang', 'q', 'dur', 'sort', 'page'];

/** 1 … 4 5 [6] 7 8 … 20 */
function pageList(p, n) {
    const s = new Set([1, n, p - 2, p - 1, p, p + 1, p + 2].filter(x => x >= 1 && x <= n)), out = [];
    [...s].sort((a, b) => a - b).forEach((x, i, a) => { if (i && x - a[i - 1] > 1) out.push('…' + x); out.push(x); });
    return out;
}

function Chips({ title, items, value, onPick, allLabel = 'All' }) {
    return (<div className="chiprow"><b>{title}</b>
      <div className="chips"><button className={'cat' + (!value ? ' on' : '')} onClick={() => onPick('')}>{allLabel}</button>
        {items.map(([id, label, n]) => <button key={id} className={'cat' + (value === id ? ' on' : '')} onClick={() => onPick(id)}>{label}<small>{n}</small></button>)}</div>
    </div>);
}

export default function Explore() {
    const [sp, setSp] = useSearchParams();
    const p = Object.fromEntries(KEYS.map(k => [k, sp.get(k) ?? '']));
    const { meta, error:metaError } = useMeta();
    const [q, setQ] = useState(p.q), top = useRef(null);
    const set = (patch) => {
        const next = new URLSearchParams(sp);
        if (!('page' in patch)) next.delete('page');
        for (const [k, v] of Object.entries(patch)) (v && v !== 'trending' && v !== 1) ? next.set(k, v) : next.delete(k);
        setSp(next);
    };
    useEffect(() => { // debounce the search box into the URL
        if (q === p.q) return;
        const h = setTimeout(() => set({ q: q.trim() }), 250);
        return () => clearTimeout(h);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q]);
    useEffect(() => { setQ(p.q); /* back/forward */ // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [p.q]);

    const { data, loading, error } = usePage({ cat: p.cat, fest: p.fest, lang: p.lang, q: p.q, dur: p.dur, sort: p.sort || 'trending', page: +p.page || 1, size: SIZE });
    const tax = meta?.taxonomy, counts = meta?.counts;
    const statusError=error||metaError;
    // nothing searched or filtered: show the library grouped by category
    const browsing = !KEYS.slice(0, 5).some(k => p[k]) && !p.page;
    const all = usePage({ sort: p.sort || 'trending', page: 1, size: 10000 }); // cached listing, no extra server request
    const wishlist=useWishlist();
    const favorites=all.data?.items.filter(t=>wishlist.has(t.id))??[];
    if(sp.get('wishlist')==='1')return <div className="wrap sec ms3-explore"><h1>Wishlist</h1>
    <button className="btn ghost sm" onClick={()=>set({wishlist:null})}>Browse templates</button>
    <p>Saved in this browser on this device.</p>
    {all.error?<p role="alert">Could not load the catalog. Try refreshing.</p>:!all.data?<p>Loading…</p>:favorites.length?<div className="grid">{favorites.map((t,i)=><TemplateCard warm={i<5} key={t.id} t={t}/>)}</div>:<p>Tap the heart on a template to save it here.</p>}</div>;
    const groups = [];
    if (browsing && tax && all.data) {
        const known = tax.categories.filter(c => c.id !== 'trending'), ids = new Set(known.map(c => c.id));
        for (const c of known) groups.push({ id: c.id, title: labelOf(c), items: all.data.items.filter(t => t.category === c.id) });
        groups.push({ id: '', title: 'More templates', items: all.data.items.filter(t => !ids.has(t.category)) });
    }
    const cats = tax ? tax.categories.filter(c => c.id !== 'trending' && counts.category[c.id]).map(c => [c.id, labelOf(c), counts.category[c.id]]) : [];
    const newItems=selected(newRow(tax),all.data?.items??[]);
    if(newItems.length)cats.unshift([NEW_CAT,'Newly Added',newItems.length]);
    const fests = tax ? tax.festivals.filter(f => counts.festival[f.id]).map(f => [f.id, labelOf(f), counts.festival[f.id]]) : [];
    const go = (n) => { set({ page: n }); top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    const active = KEYS.slice(0, 5).some(k => p[k]);
    const from = data && data.total ? (data.page - 1) * SIZE + 1 : 0;

    return (<div className="wrap sec ms3-explore" ref={top}>
    <Link className="btn ghost sm" to="/reels/">Browse by category →</Link><h1>{p.cat===NEW_CAT?'Newly Added':'Explore templates'}</h1><button className="btn ghost sm" onClick={()=>set({wishlist:'1'})}>♡ Wishlist ({favorites.length})</button>
    <label className="bigsearch"><Search size={18}/><input className="in" type="search" aria-label="Search templates" placeholder="Search by name, occasion or festival" value={q} onChange={e => setQ(e.target.value)}/></label>
    <Chips title="Category" items={cats} value={p.cat} onPick={v => set({ cat: v })}/>
    {fests.length > 0 && <Chips title="Festival" items={fests} value={p.fest} onPick={v => set({ fest: v })} allLabel="Any"/>}
    <div className="filters">
      <div className="seg">{[['', 'All'], ...(tax?.languages ?? []).map(l => [l.id, l.label])].map(([id, n]) => <button key={id} className={p.lang === id ? 'on' : ''} onClick={() => set({ lang: id })}>{n}{id && counts ? <small>{counts.lang[id] ?? 0}</small> : null}</button>)}</div>
      <select className="in" aria-label="Duration" value={p.dur} onChange={e => set({ dur: e.target.value })}><option value="">Any duration</option>{[15, 20, 30, 45, 60].map(d => <option key={d} value={d}>{d}s</option>)}</select>
      <select className="in" aria-label="Sort templates" value={p.sort || 'trending'} onChange={e => set({ sort: e.target.value })}>{SORT_OPTIONS.map(([v, n]) => <option key={v} value={v}>{p.cat===NEW_CAT&&v==='trending'?'Selected order':n}</option>)}</select>
    </div>

    {(statusError||all.error)&&browsing&&<CatalogState error={statusError||all.error}/>}
    {browsing&&all.data?.stale&&<CatalogState stale/>}
    {browsing&&all.data?.total===0&&!statusError&&!all.error&&<CatalogState empty/>}
    {browsing&&!all.data&&!statusError&&!all.error&&<div className="ms3-skeletons" role="status" aria-label="Loading templates">{Array.from({length:5},(_,i)=><div key={i} className="card skel"/>)}</div>}
    {browsing ? groups.filter(g => g.items.length).map(g => <section key={g.id || 'more'} className="group">
      <header><h3>{g.title}</h3>{g.id && g.items.length > PER_GROUP && <button className="btn ghost sm" onClick={() => set({ cat: g.id })}>View all {g.items.length}</button>}</header>
      <div className="grid">{g.items.slice(0, PER_GROUP).map((t,i) => <TemplateCard warm={i<5} key={t.id} t={t} tax={tax}/>)}</div>
    </section>) : <>
    <div className="resbar">
      <span>{error ? '' : data ? (data.total ? `Showing ${from}–${from + data.items.length - 1} of ${data.total}` : '0 templates') : 'Loading…'}</span>
      {active && <button className="btn ghost sm" onClick={() => { setQ(''); setSp({}); }}><X size={13}/> Clear filters</button>}
    </div>
    {statusError&&<CatalogState error={statusError}/>}
    {!statusError&&data?.stale&&<CatalogState stale/>}
    <div className={'grid' + (loading && data ? ' busy' : '')}>
      {data ? data.items.map((t,i) => <TemplateCard warm={i<5} key={t.id} t={t} tax={tax}/>) : !statusError&&Array.from({ length: 12 }, (_, i) => <div key={i} className="card skel"/>)}
    </div>
    {data && data.total === 0 && <p style={{ color: 'var(--m)' }}>No templates match. Try another category, festival or language.</p>}
    {data && data.pages > 1 && <nav className="pager" aria-label="Pages">
      <button className="btn ghost sm" disabled={data.page <= 1} onClick={() => go(data.page - 1)}><ChevronLeft size={14}/> Prev</button>
      {pageList(data.page, data.pages).map(x => typeof x === 'string' ? <span key={x}>…</span> : <button key={x} className={'pg' + (x === data.page ? ' on' : '')} onClick={() => go(x)}>{x}</button>)}
      <button className="btn ghost sm" disabled={data.page >= data.pages} onClick={() => go(data.page + 1)}>Next <ChevronRight size={14}/></button>
    </nav>}
    </>}
    <AdSlot label="Template gallery"/>
  </div>);
}
