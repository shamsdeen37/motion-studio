import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {call} from './adminApi';
const path='/admin/assignments';
const toggle=(list,id)=>list.includes(id)?list.filter(x=>x!==id):[...list,id];
export default function Assignments({admin,refresh}){
 const [items,setItems]=useState([]),[team,setTeam]=useState([]),[ids,pick]=useState([]),[users,choose]=useState([]);
 const [q,search]=useState(''),[busy,setBusy]=useState(false),[msg,note]=useState(''),[all,every]=useState(false);
 async function run(action,t){
  const confirmText=t?(action==='apply'?'Apply shared edits to '+t.name+'? '+(t.status==='approved'?'This changes the live template.':'Publication status stays the same.'):'Discard shared edits for '+t.name+'?'):(action==='assign'?'Grant':'Revoke')+' shared editing access for '+users.length+' creators across '+(all?'ALL current':ids.length)+' templates?';
  if(action&&!window.confirm(confirmText))return;
  setBusy(true);note('');
  try{
   if(action){
    const r=await call(path+(t?'/'+t.id:''),{method:'POST',body:t?{action,revision:t.revision}:{action,ids:all?[]:ids,all,users}});
    note(t?'Shared version '+(action==='apply'?'applied.':'discarded.'):r.changed+' assignments changed.');
    if(t)await refresh();
   }
   const list=await call(path);setItems(list.items);
   if(admin)setTeam((await call('/admin/users')).users.filter(u=>u.role==='creator'||list.items.some(t=>t.members.includes(u.id))));
  }catch(e){note(e.message)}finally{setBusy(false)}
 }
 useEffect(()=>{run()},[admin]);
 const shown=items.filter(t=>(t.name+' '+t.id).toLowerCase().includes(q.trim().toLowerCase()));
 return <section className="ms-assign">
 <h2>{admin?'Assign templates':'Assigned to me'}</h2>
 <p>Editors share one working copy. Only a full admin can apply it to the original. Refresh before reviewing new edits.</p>
 {admin&&<fieldset disabled={busy}><legend>Creators</legend>
 {team.map(u=><label key={u.id}><input type="checkbox" checked={users.includes(u.id)} onChange={()=>choose(toggle(users,u.id))}/>{u.displayName} (@{u.username}){!u.active?' · inactive':''}</label>)}
 {!team.length&&!busy&&<p>Create a creator account in Team first.</p>}
 <hr/><label><input type="checkbox" checked={all} onChange={()=>{every(!all);pick([])}}/>All current templates, including hidden results</label>
 <div><button className="btn sm" disabled={!users.length||(!all&&!ids.length)} onClick={()=>run('assign')}>Assign {all?'all':ids.length}</button>
 <button className="btn ghost sm" disabled={!users.length||(!all&&!ids.length)} onClick={()=>run('revoke')}>Revoke assignment</button></div>
 <small>Revoking leaves the shared edits and any original owner rights intact.</small></fieldset>}
 <div role="status">{busy?'Updating…':msg}</div>
 <input className="in" aria-label="Find assignments" placeholder="Find template by name or ID" value={q} onChange={e=>search(e.target.value)}/>
 <button className="btn ghost sm" disabled={busy} onClick={()=>run()}>Refresh</button>
 {!shown.length&&!busy&&<p>No matching assignments.</p>}
 {shown.map(t=><article key={t.id}><div><label>{admin&&<input type="checkbox" disabled={busy||all} checked={all||ids.includes(t.id)} onChange={()=>pick(toggle(ids,t.id))}/>}<b>{t.name}</b></label>
 <small>{t.id} · {t.status}{t.revision?' · Shared changes by '+(t.author||'former user'):''}</small>
 {admin&&<small>{team.filter(u=>t.members.includes(u.id)).map(u=>'@'+u.username).join(', ')||'Unassigned'}</small>}
 {t.stale&&<p>Original changed. Review and copy any needed edits before discarding this outdated version.</p>}</div>
 <Link className="btn ghost sm" to={'/editor/'+t.id+'?admin=1&shared=1'}>Open shared editor</Link>
 {admin&&t.revision&&<><button className="btn sm" disabled={busy||t.stale} onClick={()=>run('apply',t)}>Apply edits</button><button disabled={busy} className="btn ghost sm" onClick={()=>run('discard',t)}>Discard</button></>}
 </article>)}
 </section>
}
