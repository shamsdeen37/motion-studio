import {useState} from 'react';
import {call,ownOnly} from './adminApi';
import {setSong,mainSong} from './soundtrack';
export default function TrackLinks({song,items,user,refresh}){
 const [q,search]=useState(''),[status,note]=useState(''),[busy,wait]=useState(false),[open,toggle]=useState(false);
 const linked=items.filter(t=>t.songIds?.includes(song.id));
 const editable=t=>!ownOnly(user)||t.status==='draft';
 async function change(t,remove){
  if(!confirm((remove?'Remove main song from ':'Set “'+song.name+'” as the main song for ')+t.name+'?'+(t.status==='approved'?' This changes the live template.':'')))return;
  wait(true);note('');
  try{
   const data=await call('/admin/templates/'+encodeURIComponent(t.id));
   if(data.v!==t.v||data.status!==t.status)throw Error('Template changed. Refresh your library.');
   if(remove&&mainSong(data.body)?.src!=='lib:'+song.id)throw Error('Edit additional clips in Visual edit.');
   setSong(data.body,remove?null:song);
   await call('/admin/templates/'+encodeURIComponent(t.id),{method:'PUT',body:{body:data.body,expectedVersion:data.v}});
   await refresh();note('Saved · '+t.name);
  }catch(e){note(e.message)}finally{wait(false)}
 }
 const options=items.filter(t=>editable(t)&&!linked.includes(t)&&t.name.toLowerCase().includes(q.toLowerCase()));
 return <details className="em-links" onToggle={e=>toggle(e.currentTarget.open)}>
 <summary>Assigned templates ({linked.length}) · Manage</summary>
 {open&&<>
 {linked.map(t=><div className="em-tools" key={t.id}><b>{t.name}</b><small>{t.status}</small>
 {editable(t)&&t.mainSongId===song.id&&<button className="btn sm ghost" disabled={busy} onClick={()=>change(t,true)}>Unassign</button>}</div>)}
 <input className="in" value={q} placeholder="Search editable templates" onChange={e=>search(e.target.value)}/>
 <p role="status">{busy?'Saving…':status}</p>
 {options.slice(0,10).map(t=><div className="em-tools" key={t.id}><b>{t.name}</b><small>{t.status}</small>
 <button className="btn sm" disabled={busy} onClick={()=>change(t,false)}>{t.mainSongId?'Replace song':'Assign'}</button></div>)}
 {options.length>10&&<small>Search to narrow down {options.length} templates.</small>}
 {!options.length&&<small>No matching editable templates.</small>}
 </>}
 </details>
}
