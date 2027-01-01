import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import TemplateCard from '../components/TemplateCard';
import {sheetURL} from '../components/previewWarm';
import {loadManifest,resetCatalog} from '../templates/catalog';
import {pinSheet,pinned,forgetSheet} from '../cache/previewSheets';
import './desk.css';
function Pin({item}){
 const url=sheetURL(item);
 const [saved,set]=useState(false),[msg,note]=useState(''),[busy,wait]=useState(false);
 useEffect(()=>{let active=true;pinned(url).then(v=>{if(active)set(v)});return()=>{active=false}},[url]);
 async function toggle(){
  wait(true);note('');
  try{
   if(saved){await forgetSheet(url);if(await pinned(url))throw Error('Could not remove pin.')}
   else{
    try{navigator.storage?.persist?.().catch(()=>{})}catch{}
    await loadManifest();await pinSheet(url);
   }
   set(!saved);
  }catch(e){note(e.message)}finally{wait(false)}
 }
 return <><button className="btn sm ghost" aria-pressed={saved} disabled={busy} onClick={toggle}>{busy?'Working…':saved?'Unpin preview':'Pin preview'}</button>
 {msg&&<small role="status">{msg}</small>}</>
}
export default function Published({download}){
 const [items,set]=useState(null),[err,note]=useState(''),[q,search]=useState(''),[limit,more]=useState(12),[rev,reload]=useState(0);
 useEffect(()=>{let active=true;set(null);note('');
  loadManifest().then(m=>{if(active){if(m.stale)throw Error('Reconnect to refresh published templates.');set(m.items.filter(t=>t.status==='approved'))}}).catch(e=>{if(active)note(e.message)});
  return()=>{active=false};
 },[rev]);
 const shown=(items||[]).filter(t=>[t.name,t.category,...(t.tags||[])].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
 return <section className="em-published">
 <div className="em-tools"><h3>Published {items&&'· '+shown.length}</h3>
 <input className="in" type="search" placeholder="Search title, category or tag" aria-label="Search published templates" value={q} onChange={e=>{search(e.target.value);more(12)}}/>
 <button className="btn ghost sm" onClick={()=>{resetCatalog();reload(v=>v+1)}}>Refresh</button></div>
 <p className="adm-muted">Play a preview or pin its current version on this device. Sample videos can include library music. Open the editor to add your media and export with sound.</p>
 {err?<p role="alert">{err}</p>:!items?<p>Loading library…</p>:!shown.length?<p>No matching templates.</p>:null}
 <div className="em-gallery">{shown.slice(0,limit).map(t=><section className="em-tile" key={t.id+':'+t.v}>
 <TemplateCard t={t}/><div className="em-tile-actions"><Pin item={t}/>
 <button className="btn ghost sm" onClick={()=>download({...t,publicPreview:true})}>Sample video</button>
 <Link className="btn sm" to={'/editor/'+encodeURIComponent(t.id)}>Use my media</Link></div></section>)}</div>
 {shown.length>limit&&<button className="btn ghost" onClick={()=>more(limit+12)}>Show more</button>}
 </section>
}
