import {onlineItem,searchOnline} from '../stickers/online';
import {useState,useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {Star,X,Search} from 'lucide-react';
import {packs,popular,raster} from '../stickers/packs';
import credits from '../stickers/credits.txt?raw';
import '../stickers/shelf.css';

function saved(key){
 try{const ids=JSON.parse(localStorage.getItem(key));if(Array.isArray(ids))return ids.slice(0,100)}catch{}
 return [];
}
function remember(key,ids){try{localStorage.setItem(key,JSON.stringify(ids.slice(0,100)))}catch{}}
const byId=new Map(packs.map(x=>[x.id,x]));
const groups=['Popular','Online','Social','Memes','Reactions','Characters','3D','Emoji','Favourites','Recent'];
export default function StickerSheet({onPick,onHeart,onDone,photo=false}){
 const dialog=useRef(),list=useRef(),pending=useRef();
 const [group,select]=useState('Popular'),[query,search]=useState(''),[mode,animate]=useState('Pop');
 const [stars,favourite]=useState(()=>saved('ms.stars')),[recent]=useState(()=>saved('ms.recent'));
 const [limit,more]=useState(36),[status,message]=useState(''),[busy,loading]=useState(false);
 useEffect(()=>{
  const el=dialog.current;el.showModal();
  return ()=>{pending.current?.abort();el.close()};
 },[]);
 useEffect(()=>{more(36);list.current.scrollTop=0},[group,query]);
 const [remote,results]=useState([]),[network,notice]=useState('');
 const live=group==='Online';
 const term=query.trim().toLowerCase();
 useEffect(()=>{
  if(!live)return;
  results([]);notice('');
  if(term.length<2)return;
  const c=new AbortController();
  notice('Searching Iconify…');
  const timer=setTimeout(async()=>{
   const timeout=setTimeout(()=>c.abort(),12000);
   try{
    const hits=await searchOnline(term,c.signal);
    if(!c.signal.aborted){results(hits);notice(hits.length?'':'No matches. Try cat, heart or star.')}
   }catch{if(!closed)notice('Online search unavailable. Try the built-in packs.')}
   finally{clearTimeout(timeout)}
  },550);
  let closed=false;
  return ()=>{closed=true;clearTimeout(timer);c.abort()};
 },[live,term]);
 const items=live?remote:term?packs.filter(x=>(x.name+' '+x.group).toLowerCase().includes(term)):
 group==='Popular'?popular:group==='Favourites'||group==='Recent'?(group==='Recent'?recent:stars).map(id=>byId.get(id)??onlineItem(id)).filter(Boolean):
 packs.filter(x=>group==='3D'?x.online:x.group===group);
 async function pick(item){
  if(busy)return;
  const controller=new AbortController();pending.current=controller;
  const timer=setTimeout(()=>controller.abort(),15000);
  loading(true);message('Adding '+item.name+'…');
  try{
   const asset=item.emoji?{}:await raster(item,controller.signal);
   if(controller.signal.aborted)throw Error('Timeout');
   await onPick({...asset,name:item.name,emoji:item.emoji,mode:photo?'Still':mode});
   remember('ms.recent',[item.id,...recent.filter(id=>id!==item.id)]);
   onDone();
  }catch{message('Could not add this sticker. Retry or choose a built-in Social, Memes or Emoji sticker.')}
  finally{clearTimeout(timer);loading(false)}
 }
 return createPortal(<dialog className="ms-shelf" ref={dialog} aria-label="Stickers" onCancel={e=>{e.preventDefault();onDone()}} onKeyDown={e=>e.stopPropagation()}>
 <header><strong>Stickers</strong><button aria-label="Close stickers" onClick={onDone}><X size={20}/></button></header>
 <label><Search size={18}/><input type="search" aria-label="Search stickers" value={query} onChange={e=>search(e.target.value)} maxLength={64} placeholder={live?'Search online · cat, heart…':'Search sticker packs'}/></label>
 <div className="ms-cats">{groups.map(g=><button key={g} aria-pressed={group===g&&(live||!term)} onClick={()=>{if(g!=='Online')search('');select(g);message('')}}>{g}</button>)}</div>
 <div className="ms-tiles" ref={list}>
 {onHeart&&!term&&group==='Emoji'&&<button className="ms-heart" onClick={onHeart}>Animated heart and arrow</button>}
 {items.slice(0,limit).map(item=>{
 const marked=stars.includes(item.id);
 return <div key={item.id} className="ms-tile">
 <button disabled={busy} className="ms-use" aria-label={'Add sticker '+item.name} onClick={()=>pick(item)}>
 <span className={photo?'':mode}>{item.emoji||<img loading="lazy" decoding="async" referrerPolicy="no-referrer" alt="" src={item.src} onError={e=>{e.currentTarget.hidden=true;e.currentTarget.nextElementSibling.hidden=false}}/>}
 {!item.emoji&&<small hidden>Retry</small>}</span><small>{item.name}</small></button>
 <button className="ms-star" aria-pressed={marked} aria-label={'Favourite '+item.name} onClick={()=>{
 const next=marked?stars.filter(x=>x!==item.id):[item.id,...stars].slice(0,100);favourite(next);remember('ms.stars',next)
 }}><Star size={15} fill={marked?'currentColor':'none'}/></button></div>})}
 {live&&!items.length&&<p role="status">{network||'Enter at least two letters to search Microsoft Fluent Emoji via Iconify.'}</p>}
 {!live&&!items.length&&<p>{term?'Try a different search.':group==='Recent'?'Your last picks appear here.':'Tap a star to save a sticker.'}</p>}
 {limit<items.length&&<button className="ms-heart" onClick={()=>more(limit+36)}>Show more · {items.length-limit} left</button>}
 </div>
 {status&&<div role="status">{status}</div>}
 {!photo&&<div className="ms-cats">{['Pop','Bounce','Wiggle','Still'].map(m=><button key={m} aria-pressed={mode===m} onClick={()=>animate(m)}>{m}</button>)}</div>}
 <details><summary>Artwork · Microsoft Fluent Emoji · MIT</summary><pre>{credits}</pre></details>
 </dialog>,document.body);
}
