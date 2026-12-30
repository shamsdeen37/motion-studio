import {useState,useEffect,useRef} from 'react';
import {discover,downloadAudio} from '../audio/discover';
import {stopPreview} from '../audio/preview';
import {extractAudio} from '../audio/extract';
import {PlayButton} from './AudioPick';
import SourceCut from './SourceCut';

export default function OnlineMusic({onPick,disabled}){
 const [query,type]=useState(''),[rows,show]=useState([]),[message,tell]=useState(''),[busy,mark]=useState(false);
 const [pending,trim]=useState(null),request=useRef();
 useEffect(()=>()=>{request.current?.abort();stopPreview()},[]);
 async function run(task){
  if(busy||disabled)return;
  stopPreview();tell('');mark(true);
  const c=new AbortController();request.current=c;
  const timer=setTimeout(()=>c.abort(),30000);
  try{await task(c.signal)}
  catch(e){tell(e.message==='quota'?'Openverse search limit reached. Try Featured or upload your own audio.':'Unavailable or unsupported audio. Try another track or Featured.')}
  finally{clearTimeout(timer);mark(false)}
 }
 function search(){
  if(query.trim().length<2||busy)return;
  show([]);
  run(async signal=>{
   const items=await discover(query,signal);
   if(!signal.aborted){show(items);if(!items.length)tell('No eligible tracks. Try “lofi” or “piano”.')}
  });
 }
 function add(item,cut){
  run(async signal=>{
   const file=await downloadAudio(item,signal);
   const decoded=await extractAudio(file);
   if(signal.aborted||decoded.buffer.duration>305)throw Error();
   // Imports use the upload path so autosave restores local media, never a library ID.
   if(cut)trim({file,decoded,item});else await onPick(file,null);
  });
 }
 return <div className="ms-online">
  <div><input type="search" className="in" aria-label="Search online audio" maxLength={70} value={query} onKeyDown={e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();search()}}} onChange={e=>type(e.target.value)} placeholder="Lo-fi, piano, drums…"/>
   <button type="button" className="btn sm" disabled={busy||disabled||query.trim().length<2} onClick={search}>Search</button></div>
  <small>Openverse · CC0 labels · Check the source before publishing. Preview imports use the available audio clip.</small>
  <div role="status">{busy?'Loading…':message}</div>
  <section>{rows.map(item=><article key={item.id}>
   <PlayButton id={'ov:'+item.id} label={item.title} source={item.url} onError={()=>tell('This clip cannot play. Try another result.')}/>
   <div><strong>{item.title}</strong><small>{item.by} · {item.seconds}s {item.preview?'· Preview':''} · <a href={item.source} target="_blank" rel="noreferrer">Source</a></small></div>
   <button type="button" disabled={busy||disabled} className="btn ghost sm" onClick={()=>add(item,true)}>Cut</button>
   <button type="button" disabled={busy||disabled} className="btn sm" onClick={()=>add(item,false)}>Add</button>
  </article>)}</section>
  {pending&&<SourceCut adding clip={{name:pending.item.title,start:0,end:pending.decoded.buffer.duration}} duration={pending.decoded.buffer.duration} buffer={pending.decoded.buffer} onCancel={()=>trim(null)} onApply={parts=>{trim(null);onPick(pending.file,null,{...pending.decoded,parts})}}/>}
 </div>;
}
