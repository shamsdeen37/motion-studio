import {lazy,Suspense,useState,useRef,useEffect} from 'react';
import {can,getUser} from './adminApi';
import {listMusic,musicUrl} from '../audio/library';
import {mainSong} from './soundtrack';
import './desk.css';
const Upload=lazy(()=>import('./MusicAdmin'));
export default function SoundPicker({body,onSelect,disabled=false}){
 const [songs,set]=useState([]),[q,search]=useState(''),[error,note]=useState(''),[upload,show]=useState(false);
 const [opened,start]=useState(false),[busy,wait]=useState(false);
 const current=mainSong(body),user=getUser();
 const latest=useRef(onSelect);latest.current=onSelect;
 const refresh=async()=>{note('');wait(true);try{set(await listMusic())}catch{note('Could not load music. Try refresh.')}finally{wait(false)}};
 useEffect(()=>{if(opened)void refresh()},[opened]);
 function select(s){try{latest.current(s);note(s?'Track selected. Save the template to keep it.':'Main song removed. Save your changes.')}catch(e){note(e.message)}}
 const matches=songs.filter(s=>[s.name,s.mood,...(s.tags||[])].join(' ').toLowerCase().includes(q.toLowerCase()));
 const [limit,more]=useState(8);
 return <details className="em-sound" onToggle={e=>start(e.currentTarget.open)}>
 <summary>♫ Template music · {current?.name||body?.audio?.name||'Choose a song'}</summary>
 {opened&&<>
 <div className="em-tools">
 <input className="in" placeholder="Find a song or mood" aria-label="Find a song" value={q} onChange={e=>{search(e.target.value);more(8)}}/>
 <button type="button" className="btn sm ghost" disabled={busy} onClick={refresh}>Refresh</button>
 {can(user,'music')&&import.meta.env.VITE_MUSIC_URL&&<button type="button" className="btn sm" onClick={()=>show(!upload)}>{upload?'Hide upload':'Upload new'}</button>}
 {current&&<button type="button" className="btn sm ghost" disabled={disabled} onClick={()=>select(null)}>Remove song</button>}
 </div>
 {upload&&<Suspense fallback={<p>Loading uploader…</p>}><Upload user={user} inline onAdded={(list,items)=>{
  set(list);show(false);
  if(items.length===1&&list.some(x=>x.id===items[0].id))select(items[0]);
  else note(can(user,'music_manage')?'Choose an uploaded track below.':'Sent for approval. Refresh when approved.');
 }}/></Suspense>}
 <small>Replacing the main song keeps additional sound clips. Only use music cleared for your project.</small>
 <div role="status">{busy?'Loading songs…':error||(!matches.length?'No matching songs.':'')}</div>
 <div className="em-songs">{matches.slice(0,limit).map(s=><div className="em-track" key={s.id}>
 <b>{s.name}</b><audio controls preload="none" aria-label={'Listen to '+s.name} src={musicUrl(s)}/>
 <button type="button" disabled={disabled||current?.src==='lib:'+s.id} className="btn sm" onClick={()=>select(s)}>{current?.src==='lib:'+s.id?'Selected':'Use song'}</button>
 </div>)}</div>
 {matches.length>limit&&<button type="button" className="btn sm ghost" onClick={()=>more(limit+10)}>More songs</button>}
 </>}
 </details>
}

export function SongDialog({body,onClose,onSelect}){
 const ref=useRef(null);
 useEffect(()=>{
  const el=ref.current;
  el.showModal();
  el.querySelector('details').open=true;
  return ()=>el.close();
 },[]);
 return <dialog ref={ref} className="em-music-dialog" aria-label="Template soundtrack" onCancel={onClose}>
 <div className="em-tools"><b>Template soundtrack</b><button className="btn sm ghost" onClick={onClose}>Close</button></div>
 <SoundPicker body={body} onSelect={onSelect}/>
 </dialog>
}
