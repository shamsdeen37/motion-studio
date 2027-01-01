import {useEffect,useRef,useState} from 'react';
import SoundPicker from './SoundPicker';
import {setSong,mainSong} from './soundtrack';
import {call} from './adminApi';
import PrelookDownload from './PrelookDownload';

export default function CardMusic({target,close,onDraft,onSaved}){
 const dialog=useRef(null);
 const [data,set]=useState(null),[changed,mark]=useState(false),[busy,wait]=useState(false);
 const [error,note]=useState(''),[watch,preview]=useState(false);
 const local=!!target.draft;
 useEffect(()=>{
  const node=dialog.current;
  node.showModal();
  let active=true;
  async function load(){
   const result=local?{body:target.body}:await call('/admin/templates/'+encodeURIComponent(target.id));
   if(!local&&(!result.editable||result.status!==target.status||result.v!==target.v))
    throw Error('The template changed or is read-only. Refresh the library.');
   if(active)set(result);
  }
  load().catch(e=>{if(active)note(e.message)});
  return ()=>{active=false;node.close()};
 },[target,local]);
 useEffect(()=>{if(data)dialog.current.querySelector('details').open=true},[!!data]);
 function dismiss(){
  if(!busy&&(!changed||confirm('Discard the selected soundtrack change?')))close();
 }
 async function save(){
  if(!changed||busy)return;
  wait(true);note('');
  try{
   if(local)await onDraft(target.draft,data.body);
   else{
    await call('/admin/templates/'+encodeURIComponent(target.id),{method:'PUT',body:{body:data.body,expectedVersion:data.v}});
    await onSaved(target.id);
   }
   close();
  }catch(e){note(e.message||'Could not save this song.');wait(false)}
 }
 const song=mainSong(data?.body);
 return <dialog className="em-music-dialog em-card-music" ref={dialog} aria-label="Template music" onCancel={e=>{e.preventDefault();dismiss()}}>
  <div className="em-tools"><b>{target.name}</b><button className="btn ghost sm" disabled={busy} onClick={dismiss}>Close</button></div>
  <p>{local?'Local draft':target.status==='approved'?'Live template · Saving updates the published version.':target.status==='review'?'In review · Saving leaves this template in review.':'Saved draft'}</p>
  {error&&<p role="alert">{error}</p>}
  {!data&&!error&&<p role="status">Opening template…</p>}
  {data&&<>
   <fieldset disabled={busy}>
    <SoundPicker body={data.body} onSelect={track=>{
     const body={...data.body};setSong(body,track);set({...data,body});mark(true);note('');
    }}/>
   </fieldset>
   <footer><b>{song?.name||data.body.audio?.name||'No main song'}</b>
    <div className="em-tools">
     <button className="btn ghost sm" disabled={busy} onClick={()=>preview(true)}>Preview</button>
     <button className="btn sm" disabled={!changed||busy} onClick={save}>{busy?'Saving…':local?'Save to draft':target.status==='approved'?'Update live music':'Save music'}</button>
    </div>
   </footer>
   {watch&&<PrelookDownload item={{id:data.body.id,name:target.name,localBody:data.body}} initialSound={!!song} onClose={()=>preview(false)}/>}
  </>}
 </dialog>
}
