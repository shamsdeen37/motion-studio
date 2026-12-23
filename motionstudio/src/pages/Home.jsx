import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Film, Image as ImageIcon, LayoutTemplate, Search } from 'lucide-react';
import { labelOf } from '../templates/meta';
import { useMeta, usePage } from '../hooks/useCatalog';
import TemplateCard from '../components/TemplateCard';
import { AdSlot } from '../components/Layout';
import '../styles/home.css';

const MODES = [
    { to: '/explore', icon: LayoutTemplate, title: 'Templates', text: 'Add your photos, video and music to a ready-made edit.' },
    { to: '/studio', icon: Film, title: 'Video editor', text: 'Start a blank project or reopen a saved one.' },
    { to: '/photo', icon: ImageIcon, title: 'Photo editor', text: 'Crop, filter and add text to a photo.' },
];

function CategoryRow({ id, title, count, tax }) {
    const { data } = usePage({ cat: id, sort: 'trending', page: 1, size: 20 }); // reads the cached listing, no extra server request
    const strip = useRef(null);
    const scroll = (dir) => strip.current.scrollBy({ left: dir * strip.current.clientWidth * 0.85, behavior: 'smooth' });
    return (<section className="hm-row">
        <div className="hm-head">
            <h2>{title}</h2>
            <Link to={`/explore?cat=${id}`}>View all {count}</Link>
            <button onClick={() => scroll(-1)} aria-label={`Scroll ${title} left`}><ChevronLeft size={18}/></button>
            <button onClick={() => scroll(1)} aria-label={`Scroll ${title} right`}><ChevronRight size={18}/></button>
        </div>
        <div className="hm-strip" ref={strip}>
            {data ? data.items.map(t => <TemplateCard key={t.id} t={t} tax={tax}/>) : Array.from({ length: 5 }, (_, i) => <div key={i} className="card skel"/>)}
        </div>
    </section>);
}

export default function Home() {
    const nav = useNavigate();
    const [q, setQ] = useState('');
    const { meta, error } = useMeta();
    const tax = meta?.taxonomy;
    // every category that has templates, in the taxonomy's order, then any the taxonomy does not list
    const counts = meta?.counts.category ?? {};
    const known = (tax?.categories ?? []).filter(c => counts[c.id]);
    const cats = [...known, ...Object.keys(counts).filter(id => id && !known.some(c => c.id === id)).map(id => ({ id }))];
    const go = (e) => { e.preventDefault(); nav(q.trim() ? `/explore?q=${encodeURIComponent(q.trim())}` : '/explore'); };

    return (<div className="wrap hm">
        <h1>What do you want to make?</h1>
        <div className="hm-modes">
            {MODES.map(({ to, icon: Icon, title, text }) => {
                const body = <><Icon size={26}/><span><b>{title}</b><small>{text}</small></span>{to && <ArrowRight size={18}/>}</>;
                return to ? <Link key={title} to={to} className="hm-mode">{body}</Link> : <div key={title} className="hm-mode" aria-disabled="true">{body}</div>;
            })}
        </div>
        <form className="hero-search" onSubmit={go}>
            <Search size={17}/>
            <input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder="Search Pongal, birthday, பொங்கல்…" aria-label="Search templates"/>
            <button className="btn">Search</button>
        </form>
        {error && <p role="alert">Could not load templates. Check your connection and reload.</p>}
        {cats.map(c => <CategoryRow key={c.id} id={c.id} title={labelOf(c) || c.id} count={counts[c.id]} tax={tax}/>)}
        <AdSlot label="Homepage banner"/>
    </div>);
}
