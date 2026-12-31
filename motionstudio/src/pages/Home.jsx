import {AdSlot} from '../components/Sponsor';
import {useWishlist} from '../components/Wishlist';
import {NEW, NEW_URL, newRow, selected} from '../templates/newlyAdded';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Film, Flame, Image as ImageIcon, LayoutTemplate, Search, Sparkles, ShieldCheck } from 'lucide-react';
import { DEFAULT_COLORS, labelOf } from '../templates/meta';
import { useMeta, usePage } from '../hooks/useCatalog';
import TemplateCard from '../components/TemplateCard';
import CatalogState from '../components/CatalogState';
import Banner3D from '../components/Banner3D';
import '../styles/home.css';

function Row({ title, to, linkText='View all', children }) {
 return <section className="ms3-row"><header className="ms3-section-head"><h2>{title}</h2><Link to={to}>{linkText}<ArrowUpRight size={16}/></Link></header>{children}</section>;
}
/** Curated row metadata only. The catalog fetch is shared, never loads a timeline. */
function HomeRow({row,tax,items}){
 const strip=useRef(null);
 const [kind,id]=String(row.source||'trending').split(':');
 const eligible=items.filter(t=>kind==='trending'||(kind==='cat'?t.category:t.festival)===id);
 const picked=selected(row,items);
 if(row.order==='new')eligible.sort((a,b)=>b.added.localeCompare(a.added));
 if(row.order==='az')eligible.sort((a,b)=>a.name.localeCompare(b.name));
 const list=[...new Map([...picked,...(kind===NEW||row.order==='manual'?[]:eligible)].map(t=>[t.id,t])).values()].slice(0,Math.max(1,Math.min(60,Number(row.count)||12)));
 if(!list.length)return null;
 const found=kind==='cat'?tax?.categories?.find(c=>c.id===id):tax?.festivals?.find(f=>f.id===id);
 const title=row.title||(kind===NEW?'Newly Added':kind==='trending'?'Trending reels':found?labelOf(found):id||'Templates');
 const single=row.layout!=='grid';
 const to=kind===NEW?NEW_URL:kind==='trending'?'/explore':`/explore?${kind}=${encodeURIComponent(id||'')}`;
 const scroll=dir=>strip.current?.scrollBy({left:dir*strip.current.clientWidth*.82,behavior:'smooth'});
 return <section className="ms3-row">
  <header className="ms3-section-head"><h2>{kind==='trending'&&<Flame size={21}/>} {title}</h2><Link to={to}>View all <ArrowUpRight size={16}/></Link>{single&&<div className="ms3-scroll-controls"><button type="button" onClick={()=>scroll(-1)} aria-label={`Scroll ${title} left`}><ChevronLeft size={19}/></button><button type="button" onClick={()=>scroll(1)} aria-label={`Scroll ${title} right`}><ChevronRight size={19}/></button></div>}</header>
  <div className={single?'ms3-strip':'grid'} ref={strip}>{list.map((t,i)=><TemplateCard warm={i<5} key={t.id} t={t} tax={tax}/>)}</div>
 </section>;
}

export default function Home(){
 const nav=useNavigate(),[q,setQ]=useState('');
 const {meta,error:metaError}=useMeta();
 const page=usePage({sort:'trending',page:1,size:10000});
 const tax=meta?.taxonomy,counts=meta?.counts;
 const cats=tax?.categories?.filter(c=>c.id!=='trending'&&counts?.category[c.id])||[];
 const fests=tax?.festivals?.filter(f=>counts?.festival[f.id])||[];
 const items=page.data?.items||[], error=metaError||page.error;
 const rows=Array.isArray(tax?.homeRows)&&tax.homeRows.length?tax.homeRows:[{source:'trending',ids:tax?.trending,count:12},...cats.slice(0,5).map(c=>({source:'cat:'+c.id,count:12}))];
 const curated=newRow(tax), hasNew=!!curated&&selected(curated,items).length>0;
 const wishlist=useWishlist(), saved=items.filter(t=>wishlist.has(t.id));
 const fresh=[...items].sort((a,b)=>b.added.localeCompare(a.added)).slice(0,4);
 const tamil=items.filter(t=>t.lang==='ta').slice(0,4);
 const go=e=>{e.preventDefault();nav(q.trim()?'/explore?q='+encodeURIComponent(q.trim()):'/explore')};
 return <div className="ms3-home">
  <section className="ms3-hero wrap">
    <div className="ms3-hero-shell">
      <div className="ms3-hero-copy">
        <h1>Cut to the<br/><span>good part.</span></h1>
        <p>EditMinute is an online video and photo editor. Pick a reel template, add your clips and edit to the beat.</p>
        <div className="ms3-hero-actions"><Link className="btn" to="/explore">Browse templates <ArrowUpRight size={19}/></Link><Link className="pulse-studio" to="/studio">Start from scratch <ArrowRight size={16}/></Link></div>
      </div>
      <Banner3D/>
    </div>
  </section>
  <div className="wrap ms3-content">
    <section className="ms3-library-intro">
      <h2>Discover</h2>
      <form className="ms3-search" onSubmit={go}><Search size={18}/><input type="search" aria-label="Search templates" placeholder="Search" value={q} onChange={e=>setQ(e.target.value)}/><button aria-label="Submit search"><ArrowRight size={17}/></button></form>
    </section>
    {(hasNew||cats.length>0||fests.length>0)&&<nav aria-label="Popular template categories" className="ms3-chips"><Link className="ms3-chip active" to="/explore">All templates</Link>{hasNew&&<Link className="ms3-chip" to={NEW_URL}>Newly Added</Link>}{cats.slice(0,6).map(c=><Link key={c.id} className="ms3-chip" to={'/explore?cat='+encodeURIComponent(c.id)}>{labelOf(c)}</Link>)}{fests.slice(0,4).map(f=><Link key={f.id} className="ms3-chip" to={'/explore?fest='+encodeURIComponent(f.id)}>{labelOf(f)}</Link>)}</nav>}
    {error?<CatalogState error={error}/>:page.loading&&!page.data?<div className="ms3-skeletons" aria-label="Loading templates" role="status">{Array.from({length:5},(_,i)=><div key={i} className="card skel"/>)}</div>:<>
      {page.data?.stale&&<CatalogState stale/>}
      {page.data&&items.length===0&&<CatalogState empty/>}
      {items.length>0&&rows.filter(r=>r&&typeof r==='object').map((r,i)=><HomeRow key={r.key??(r.source+'-'+i)} row={r} tax={tax} items={items}/>)}
      {fests.length>0&&<Row title="Festivals and celebrations" to="/explore" linkText="All templates"><div className="ms3-fests">{fests.slice(0,12).map(f=>{const [a,b]=f.colors??DEFAULT_COLORS;return <Link key={f.id} to={'/explore?fest='+encodeURIComponent(f.id)} style={{background:`linear-gradient(145deg,${a},${b})`}}><b>{labelOf(f)}</b><small>{counts.festival[f.id]} templates</small><ArrowUpRight size={17}/></Link>})}</div></Row>}
      {tamil.length>0&&<Row title="தமிழ் templates" to="/explore?lang=ta"><div className="grid ms3-four">{tamil.map((t,i)=><TemplateCard warm={i<5} key={t.id} t={t} tax={tax}/>)}</div></Row>}
      {!curated&&items.length>12&&<Row title={<><Sparkles size={21}/> Just added</>} to="/explore?sort=new"><div className="grid ms3-four">{fresh.map((t,i)=><TemplateCard warm={i<5} key={t.id} t={t} tax={tax}/>)}</div></Row>}
      <AdSlot label="Home gallery"/>
      {saved.length>0&&<Row title="Your wishlist" to="/explore?wishlist=1" linkText={'View all ('+saved.length+')'}><div className="grid ms3-four">{saved.slice(0,4).map(t=><TemplateCard key={t.id} t={t}/>)}</div></Row>}
    </>}
  </div>
 </div>;
}
