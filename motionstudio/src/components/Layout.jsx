import {instagram} from '../profile.mjs';
import {useWishlist} from './Wishlist';
import Feedback from "./Feedback";
import {Link,NavLink,Outlet,useLocation} from 'react-router-dom';
import {useState,useEffect,useRef} from 'react';
import {Heart,Plus,Film,Image as Photo,LayoutGrid,House,ShieldCheck,ChevronDown} from 'lucide-react';
export {AdSlot} from './Sponsor';
const nav=[['/','Home',House],['/explore','Templates',LayoutGrid],['/studio','Video editor',Film],['/photo','Photo editor',Photo]];
function Brand(){return <Link className="logo" to="/" aria-label="EditMinute home"><img src={import.meta.env.BASE_URL+'favicon.svg'} width="36" height="36" alt=""/><span>Edit<span className="brand-accent">Minute</span></span></Link>}
export default function Layout(){
 const saved=useWishlist().size;
 const viewingSaved=loc=>loc.pathname==='/explore'&&new URLSearchParams(loc.search).get('wishlist')==='1';
 const [open,set]=useState(false),group=useRef(),toggle=useRef(),loc=useLocation();
 useEffect(()=>set(false),[loc.key]);
 useEffect(()=>{
  const outside=e=>{if(!group.current?.contains(e.target))set(false)};
  const key=e=>{if(open&&e.key==='Escape'){set(false);toggle.current?.focus()}};
  document.addEventListener('pointerdown',outside);document.addEventListener('focusin',outside);document.addEventListener('keydown',key);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',outside);document.removeEventListener('keydown',key)};
 },[open]);
 return <><a className="skip-link" href="#main-content">Skip to content</a>
 <header className="nav nova-nav"><div className="wrap"><Brand/>
 <nav aria-label="Main navigation">{nav.map(([to,label,Icon])=><NavLink className={({isActive})=>isActive&&!viewingSaved(loc)?'active':''} key={to} to={to} end={to==='/'}><Icon size={17} aria-hidden="true"/>{label}</NavLink>)}<Link className={viewingSaved(loc)?'active':''} to="/explore?wishlist=1" aria-label={'Wishlist, '+saved+' saved'}><Heart size={17}/><span>Wishlist{saved?' ('+saved+')':''}</span></Link></nav>
 <div ref={group} className="nova-create"><button ref={toggle} className="btn nav-cta" aria-expanded={open} aria-controls="create-options" onClick={()=>set(!open)}><Plus size={17}/>Create<ChevronDown size={14}/></button>
 {open&&<div id="create-options">{nav.slice(1).map(([to,label,Icon],i)=><Link key={to} to={to}><Icon size={18}/>{['Use a template','Video project','Photo project'][i]}</Link>)}</div>}</div>
 </div></header><main id="main-content" className="site-main"><Outlet/></main>
 <footer className="foot"><div className="wrap"><Brand/><span className="footer-private"><ShieldCheck size={16}/> Editing runs on your device</span><nav aria-label="Footer"><Link to="/explore?wishlist=1">Wishlist ({saved})</Link><Link to="/reels/">Template directory</Link>{instagram&&<a href={instagram} rel="me noreferrer">Instagram</a>}<Feedback/><Link to="/how-to-make-a-reel">Reel guide</Link><Link to="/about">About</Link><Link to="/compatibility">Media support</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></nav></div></footer></>
}
