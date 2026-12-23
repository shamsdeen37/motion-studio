import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Download, Film, Flame, Image as ImageIcon, LayoutTemplate, Search, Sparkles, Upload, Wand2 } from 'lucide-react';
import { DEFAULT_COLORS, labelOf } from '../templates/meta';
import { useMeta, usePage } from '../hooks/useCatalog';
import TemplateCard from '../components/TemplateCard';
import TemplatePreview from '../components/TemplatePreview';
import { AdSlot } from '../components/Layout';
import '../styles/home.css';

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Row({ icon: Icon, title, to, linkText = 'View all', children }) {
    return (<section className="sec"><h2><span className="h-t">{Icon && <Icon size={20}/>} {title}</span><Link to={to}>{linkText} <ArrowRight size={14}/></Link></h2>{children}</section>);
}

const MODES = [
    { to: '/explore', icon: LayoutTemplate, title: 'Templates', text: 'Add your photos, video and music to a ready-made edit.' },
    { to: '/studio', icon: Film, title: 'Video editor', text: 'Start a blank project or reopen a saved one.' },
    { to: '/photo', icon: ImageIcon, title: 'Photo editor', text: 'Crop, filter and add text to a photo.' },
];

/** One Trending row. The admin's saved order wins; otherwise the automatic ranking. */
function TrendingRow({ tax }) {
    const { data } = usePage({ sort: 'trending', page: 1, size: 1000 });
    const strip = useRef(null);
    const scroll = (dir) => strip.current.scrollBy({ left: dir * strip.current.clientWidth * 0.85, behavior: 'smooth' });
    const picked = (tax?.trending ?? []).map(id => data?.items.find(t => t.id === id)).filter(Boolean);
    const list = picked.length ? picked : data?.items.slice(0, 12);
    return (<section className="hm-row">
        <div className="hm-head"><h2><Flame size={20}/> Trending</h2><Link to="/explore">View all</Link>
            <button onClick={() => scroll(-1)} aria-label="Scroll Trending left"><ChevronLeft size={18}/></button>
            <button onClick={() => scroll(1)} aria-label="Scroll Trending right"><ChevronRight size={18}/></button></div>
        <div className="hm-strip" ref={strip}>{list ? list.map(t => <TemplateCard key={t.id} t={t} tax={tax}/>) : Array.from({ length: 5 }, (_, i) => <div key={i} className="card skel"/>)}</div>
    </section>);
}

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
    const { meta } = useMeta();
    const trending = usePage({ sort: 'trending', page: 1, size: 8 });  // all three read the cached listing in the browser:
    const fresh = usePage({ sort: 'new', page: 1, size: 4 });            // no extra server requests
    const tamil = usePage({ lang: 'ta', sort: 'trending', page: 1, size: 4 });
    const tax = meta?.taxonomy, counts = meta?.counts;
    const hero = trending.data?.items[0];
    const fests = tax ? tax.festivals.filter(f => counts.festival[f.id]) : [];
    const cats = tax ? tax.categories.filter(c => c.id !== 'trending' && counts.category[c.id]) : [];
    const go = (e) => { e.preventDefault(); nav(q.trim() ? `/explore?q=${encodeURIComponent(q.trim())}` : '/explore'); };

    return (<>
    <section className="hero2"><div className="wrap hero2-in">
      <div className="hero2-copy">
        <span className="chip"><Sparkles size={10}/> Free · no sign-up · your photos never leave your device</span>
        <h1>Make a stunning video <span className="grad">in minutes</span></h1>
        <p>Pick an animated template, drop in your photos, and export an MP4 for Reels, Shorts and WhatsApp status.</p>
        <form className="hero-search" onSubmit={go}>
          <Search size={17}/>
          <input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder="Search — Pongal, birthday, பொங்கல்…" aria-label="Search templates"/>
          <button className="btn">Search</button>
        </form>
        <div className="quick">
          <span>Popular:</span>
          {fests.slice(0, 4).map(f => <Link key={f.id} className="cat" to={`/explore?fest=${f.id}`}>{labelOf(f)}</Link>)}
          {cats.slice(0, 3).map(c => <Link key={c.id} className="cat" to={`/explore?cat=${c.id}`}>{labelOf(c)}</Link>)}
        </div>
        <div className="stats">
          <div><b>{meta ? meta.total : '–'}</b><span>templates</span></div>
          <div><b>{tax ? tax.languages.length : '–'}</b><span>languages</span></div>
          <div><b>MP4</b><span>HD export</span></div>
        </div>
      </div>
      <div className="hero2-demo">
        {hero ? (<Link to={`/editor/${hero.id}`} className="phone" style={{ aspectRatio: `${hero.width}/${hero.height}` }} aria-label={`Use template ${hero.name}`}>
          {!reduced() && <TemplatePreview id={hero.id} width={380} maxLoop={15}/>}
          <span className="phone-tag"><Flame size={12}/> {hero.name}</span>
          <span className="phone-cta">Use this template <ArrowRight size={14}/></span>
        </Link>) : <div className="phone skel"/>}
      </div>
    </div></section>

    <div className="wrap">
      <div className="hm-modes">
        {MODES.map(({ to, icon: Icon, title, text }) => <Link key={title} to={to} className="hm-mode"><Icon size={26}/><span><b>{title}</b><small>{text}</small></span><ArrowRight size={18}/></Link>)}
      </div>
      {Object.keys(counts?.category ?? {}).map(id => <CategoryRow key={id} id={id} title={labelOf(tax.categories.find(c => c.id === id)) || id} count={counts.category[id]} tax={tax}/>)}

      {fests.length > 0 && <Row title="Festivals" to="/explore" linkText="All templates">
        <div className="tiles">{fests.map(f => { const [a, b] = f.colors ?? DEFAULT_COLORS; return (
          <Link key={f.id} to={`/explore?fest=${f.id}`} className="tile" style={{ background: `linear-gradient(145deg,${a},${b})` }}>
            <b>{labelOf(f)}</b><em>{labelOf(f, 'ta')}</em><small>{counts.festival[f.id]} templates</small>
          </Link>); })}</div>
      </Row>}

      <TrendingRow tax={tax}/>

      <AdSlot label="Homepage banner"/>

      {tamil.data?.items.length > 0 && <Row title="தமிழ் templates" to="/explore?lang=ta">
        <div className="grid">{tamil.data.items.map(t => <TemplateCard key={t.id} t={t} tax={tax}/>)}</div>
      </Row>}

      {meta?.total > 8 && fresh.data?.items.length > 0 && <Row icon={Sparkles} title="Just added" to="/explore?sort=new">
        <div className="grid">{fresh.data.items.map(t => <TemplateCard key={t.id} t={t} tax={tax}/>)}</div>
      </Row>}

      <section className="sec"><h2><span className="h-t">How it works</span></h2><div className="steps3">
        {[[Wand2, 'Pick a template', 'Hover any card to see it move with sample photos.'], [Upload, 'Add your photos', 'Replace the demo photos. Nothing is uploaded to a server.'], [Download, 'Export MP4', 'Rendered on your device, frame by frame, then downloaded.']].map(([Ic, h, d], i) =>
          <div className="step3" key={i}><i>{i + 1}</i><Ic size={22} color="#8B5CF6"/><h3>{h}</h3><p>{d}</p></div>)}
      </div></section>

      <section className="cta"><h2>Ready to create?</h2><p>Choose a template and have your video in a few minutes.</p><Link to="/explore" className="btn">Browse all templates <ArrowRight size={16}/></Link></section>
    </div></>);
}
