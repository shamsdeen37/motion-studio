import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Heart, Search, X } from 'lucide-react';
import { NEW_CAT, newRow, selected } from '../templates/newlyAdded';
import { SORT_OPTIONS, queryItems } from '../templates/catalog';
import { labelOf } from '../templates/meta';
import { useMeta, usePage } from '../hooks/useCatalog';
import { useWishlist } from '../components/Wishlist';
import TemplateCard from '../components/TemplateCard';
import CatalogState from '../components/CatalogState';
import { AdSlot } from '../components/Layout';
import '../styles/explore.css';
import '../styles/finder.css';

const SIZE = 24;
function choices(items, field, labels) {
    const names = new Map(labels?.map(row => [row.id, typeof row.label === 'string' ? row.label : labelOf(row)]));
    return [...new Set(items.map(t => t[field]).filter(Boolean))]
        .map(id => [id, names.get(id) || id.replaceAll('_',' ')])
        .sort((a,b) => a[1].localeCompare(b[1]));
}
function numbers(items, get, suffix) {
    return [...new Set(items.map(get).filter(Number.isFinite))].sort((a,b) => a-b)
        .map(n => [String(n), n + suffix]);
}

export default function Explore() {
    const [sp, setSp] = useSearchParams();
    const [more, setMore] = useState(() => ['dur','lang','fest','sort'].some(k => sp.has(k)));
    const search = useRef(null), results = useRef(null);
    const {meta,error:metaError} = useMeta();
    const {data,error} = usePage({size:10000,page:1});
    const wishlist = useWishlist();
    const items = data?.items || [], tax = meta?.taxonomy;
    const saved = items.filter(t => wishlist.has(t.id));
    const onlySaved = sp.get('wishlist') === '1';
    const q = sp.get('q') || '';
    const categories = choices(items,'category',tax?.categories);
    if (selected(newRow(tax),items).length) categories.unshift([NEW_CAT,'Newly Added']);
    const festivals = choices(items,'festival',tax?.festivals);
    const fields = [
        ['cat','Category',categories],
        ['slots','Photos or clips',numbers(items,t => t.requiredImages,' slots')],
        ['dur','Duration',numbers(items,t => Math.round(t.duration),' sec')],
        ['lang','Language',choices(items,'lang',tax?.languages)],
    ];
    if (festivals.length || sp.has('fest')) fields.push(['fest','Festival',festivals]);
    const sorts = SORT_OPTIONS.map(([id,name]) => [id,id === 'trending' && sp.get('cat') === NEW_CAT ? 'Selected order' : name]);
    if (q.trim()) sorts.unshift(['relevance','Best match']);
    const sort = sorts.find(([v]) => v === sp.get('sort'))?.[0] || sorts[0][0];
    const filters = Object.fromEntries(fields.map(([key]) => [key,sp.get(key) || '']));
    const extraCount = [filters.dur,filters.lang,filters.fest,sp.get('sort')].filter(Boolean).length;
    const page = queryItems(onlySaved ? saved : items, {...filters,q,sort,size:SIZE,page:sp.get('page')},tax);
    const active = q || Object.values(filters).some(Boolean) || sp.has('sort');
    function change(key,value) {
        const next = new URLSearchParams(sp);
        next.delete('page');
        if (value) next.set(key,value);
        else next.delete(key);
        if (key === 'q' && !value.trim() && sort === 'relevance') next.delete('sort');
        setSp(next,{replace:key === 'q',preventScrollReset:true});
    }
    function reset() {
        setSp(onlySaved ? {wishlist:'1'} : {});
        search.current?.focus();
    }
    function jump() {
        results.current?.focus({preventScroll:true});
        results.current?.scrollIntoView?.({block:'start'});
    }
    function go(n) {
        change('page',String(n));
        jump();
    }
    const failed = error || metaError;
    const start = (page.page-1)*SIZE+1;
    const renderField = ([key,label,options]) => <label key={key}>{label}
                    <select value={filters[key]} onChange={e => change(key,e.target.value)}>
                        <option value="">All</option>
                        {filters[key] && !options.some(([v]) => v === filters[key]) && <option value={filters[key]}>{filters[key]}</option>}
                        {options.map(([id,name]) => <option key={id} value={id}>{name}</option>)}
                    </select>
                </label>;
    return <div className="wrap sec ms3-explore finder">
        <div className="find-head">
            <h1>{onlySaved ? 'Wishlist' : filters.cat === NEW_CAT ? 'Newly Added' : 'Explore templates'}</h1>
            <Link to="/reels/">Browse by category →</Link>
            <Link className="find-saved" to={onlySaved ? '/explore' : '/explore?wishlist=1'}>
                <Heart size={17} aria-hidden="true"/>{onlySaved ? 'Browse templates' : 'Wishlist ('+saved.length+')'}
            </Link>
        </div>
        {onlySaved && <p>Saved in this browser on this device.</p>}
        <form role="search" onSubmit={e => {e.preventDefault(); jump()}}>
            <div className="find-input">
                <Search size={20} aria-hidden="true"/>
                <input ref={search} type="search" aria-label="Search templates" placeholder="Search by name, tag or occasion"
                    value={q} onChange={e => change('q',e.target.value)}/>
                {q && <button type="button" aria-label="Clear search" onClick={() => {change('q',''); search.current.focus()}}><X size={20}/></button>}
                <button type="submit" className="find-submit">Results</button>
            </div>
            <div className="find-filters">
                {fields.slice(0,2).map(renderField)}
                <button type="button" className="find-more" aria-expanded={more} aria-controls="find-extra" onClick={() => setMore(!more)}>
                    {more ? 'Fewer filters −' : 'More filters & sort' + (extraCount ? ' ('+extraCount+')' : '') + ' +'}
                </button>
                <div id="find-extra" className={more ? 'expanded' : ''}>
                {fields.slice(2).map(renderField)}
                <label>Sort by<select aria-label="Sort templates" value={sort} onChange={e => change('sort',e.target.value)}>
                    {sorts.map(([v,name]) => <option key={v} value={v}>{name}</option>)}
                </select></label>
                </div>
            </div>
        </form>
        <div className="find-count">
            <h2 tabIndex={-1} ref={results} aria-live="polite" aria-atomic="true">
                {failed ? 'Catalog unavailable' : !data ? 'Loading templates…' : page.pages > 1 ?
                    `Showing ${start}–${start+page.items.length-1} of ${page.total} templates` :
                    page.total === 1 ? '1 template' : page.total+' templates'}
            </h2>
            {active && <button onClick={reset}>Clear filters</button>}
        </div>
        {failed ? <CatalogState error={failed}/> : !data ? <div className="ms3-skeletons" aria-hidden="true">
            {Array.from({length:5},(_,i) => <div key={i} className="card skel"/>)}
        </div> : <>
            {data.stale && <CatalogState stale/>}
            {!items.length ? <CatalogState empty/> : onlySaved && !saved.length ?
                <p>Tap the heart on a template to save it here.</p> : !page.total ?
                <p>No matches. Try a shorter name or clear the filters.</p> :
                <div className="grid">{page.items.map((t,i) => <TemplateCard key={t.id} t={t} warm={i<5}/>)}</div>}
            {page.pages > 1 && <nav className="pager" aria-label="Template pages">
                <button disabled={page.page === 1} onClick={() => go(page.page-1)}>Previous</button>
                <span>Page {page.page} of {page.pages}</span>
                <button disabled={page.page === page.pages} onClick={() => go(page.page+1)}>Next</button>
            </nav>}
        </>}
        <AdSlot label="Template gallery"/>
    </div>;
}
