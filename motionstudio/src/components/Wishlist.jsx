import {useSyncExternalStore,useState} from 'react';
import {Heart} from 'lucide-react';
const key='motion:wishlist:v1', event='motion-wishlist';
const read=()=>{try{return localStorage.getItem(key)||'[]'}catch{return '[]'}};
function parse(raw){
 try{const ids=JSON.parse(raw);return new Set(Array.isArray(ids)?ids.filter(x=>typeof x==='string'):[])}catch{return new Set()}
}
function subscribe(fn){
 window.addEventListener(event,fn);window.addEventListener('storage',fn);
 return ()=>{window.removeEventListener(event,fn);window.removeEventListener('storage',fn)};
}
export function useWishlist(){return parse(useSyncExternalStore(subscribe,read,()=>'[]'))}
export default function Wishlist({id,name,compact=false}){
 const saved=useWishlist().has(id),[error,set]=useState(false);
 const toggle=()=>{
  const ids=parse(read());if(ids.has(id))ids.delete(id);else ids.add(id);
  try{localStorage.setItem(key,JSON.stringify([...ids]));set(false);window.dispatchEvent(new Event(event))}catch{set(true)}
 };
 const label=saved?'Remove '+name+' from wishlist':'Add '+name+' to wishlist';
 return <><button type="button" className={compact?'ms-heart':'btn ghost sm'} aria-label={label} title={label} aria-pressed={saved} onClick={toggle}><Heart size={19} fill={saved?'currentColor':'none'}/>{!compact&&(saved?'Saved':'Wishlist')}</button>{error&&<small role="alert">Allow browser storage to save.</small>}</>;
}
