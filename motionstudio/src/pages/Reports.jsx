import {useState,useEffect,useRef} from 'react';
import {call} from './adminApi';
export default function Reports(){
 const [filter,setFilter]=useState('all'),[items,setItems]=useState([]),[more,setMore]=useState(false),[status,set]=useState('');
 const ticket=useRef(0);
 async function load(before=''){
  const id=++ticket.current;
  set('Loading…');
  try{
   const d=await call('/admin/reports?filter='+filter+'&before='+before);
   if(ticket.current!==id)return;
   setItems(old=>before?[...old,...d.rows]:d.rows);setMore(d.more);set(d.rows.length?'':'No reports yet.');
  }catch{if(ticket.current===id)set('Could not load reports. Try refreshing.')}
 }
 useEffect(()=>{setItems([]);setMore(false);load()},[filter]);
 async function toggle(r){
  try{await call('/admin/reports/'+r.id,{method:'PATCH',body:{resolved:!r.resolved}});
  setItems(old=>old.map(x=>x.id===r.id?{...x,resolved:!x.resolved}:x))}
  catch{set('Could not update this report.')}
 }
 return <section className="ms-inbox"><h2>Feedback & errors</h2>
 <p>Last 30 days · Client events are unverified and grouped by day and page. Server errors are sampled.</p>
 <div>{['all','feedback','errors'].map(f=><button key={f} className={'btn sm '+(f===filter?'':'ghost')} onClick={()=>setFilter(f)}>{f}</button>)}<button className="btn ghost sm" onClick={()=>load()}>Refresh</button></div>
 <p role="status">{status}</p>
 {items.map(r=><article key={r.id}><strong>{r.kind} · {r.area} · ×{r.hits}</strong> <small>{new Date(r.seen).toLocaleString()} · {r.resolved?'Resolved':'Open'}</small>
 {r.note&&<p>{r.note}</p>}<button className="btn ghost sm" onClick={()=>toggle(r)}>{r.resolved?'Reopen':'Resolve'}</button></article>)}
 {more&&<button className="btn" disabled={status==='Loading…'} onClick={()=>load(items.at(-1).id)}>Older reports</button>}</section>
}
