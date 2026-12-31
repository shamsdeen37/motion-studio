import {useLocation,Link} from 'react-router-dom';
import {useEffect,useState} from 'react';
import {publicCatalog,directory,collection,normalizePath,tips,guide} from '../catalogPages.mjs';
import {loadManifest,CATALOG_REFRESH} from '../templates/catalog';
import {API} from '../templates/apiConfig';
import Seo from '../Seo';
import TemplateCard from '../components/TemplateCard';
import CatalogState from '../components/CatalogState';
import './directory.css';

export default function ReelDirectory(){
 const {pathname}=useLocation(),path=normalizePath(pathname);
 const [state,set]=useState({});
 useEffect(()=>{
  let seq=0;
  function load(){
   const id=++seq;
   loadManifest().then(m=>{
    if(id===seq)set({pages:publicCatalog(m,API),items:new Map(m.items.map(t=>[t.id,t])),stale:m.stale});
   }).catch(error=>{if(id===seq)set({error})});
  }
  load();window.addEventListener(CATALOG_REFRESH,load);
  return ()=>{seq++;window.removeEventListener(CATALOG_REFRESH,load)};
 },[]);
 useEffect(()=>{window.scrollTo(0,0)},[path]);
 if(state.error)return <CatalogState error={state.error}/>;
 if(!state.pages)return <p className="wrap sec" role="status">Loading reel templates…</p>;
 const page=state.pages.get(path);
 if(!page)return <div className="wrap sec"><Seo entry={null}/><h1>Template or category unavailable</h1><Link to="/explore">Browse current templates</Link></div>;
 const {item,list,categories}=page;
 return <div className="wrap sec em-directory">
  <Seo entry={page}/>
  <nav aria-label="Breadcrumb"><Link to="/">Home</Link> / <Link to={directory}>Reel templates</Link>{item&&<> / <Link to={collection(item.cat)}>{item.label}</Link></>}</nav>
  {state.stale&&<CatalogState stale/>}
  <div className="em-lead">
   <div><h1>{page.heading}</h1>
   {item?<><p>{item.facts}</p>{item.hook&&<p>{item.hook}</p>}<Link className="btn" to={'/editor/'+item.id}>Use this template</Link></>:<p>{page.description}</p>}
   </div>
   {item&&<TemplateCard key={item.id} t={state.items.get(item.id)} poster={item.poster} warm/>}
  </div>
  {categories&&<div className="em-groups">{categories.map(g=><Link key={g.path} to={g.path}><strong>{g.name}</strong><span>{g.list.length} →</span></Link>)}</div>}
  {categories&&!categories.length&&<Link to="/explore">Check the latest templates</Link>}
  {categories&&<><h2>How to choose a reel template</h2><ol className="em-steps">{guide.map(([title,copy])=><li key={title}><h3>{title}</h3><p>{copy}</p></li>)}</ol></>}
  {item&&<ol className="em-steps">{tips.map(([title,copy])=><li key={title}><h2>{title}</h2><p>{copy}</p></li>)}</ol>}
  {list.length>0&&<><h2>{item?'More in '+item.label:'Choose a template'}</h2>
  <div className="em-gallery">{list.map(t=><Link to={t.path} key={t.path}>
    <img src={t.image} loading="lazy" alt="" referrerPolicy="no-referrer"/>
    <strong>{t.name}</strong><small>{t.facts}</small>
  </Link>)}</div></>}
  <Link className="btn ghost" to="/how-to-make-a-reel">How to make a reel</Link>
 </div>;
}
