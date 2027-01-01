import {useEffect,useRef,useState} from 'react';
import './MediaWait.css';
export default function MediaWait({progress,cut}){
 const active=!!(progress||cut);
 const [visible,show]=useState(false);
 const ref=useRef(null);
 useEffect(()=>{
  if(!active){show(false);return}
  const timer=setTimeout(()=>show(true),450);
  return ()=>clearTimeout(timer);
 },[active]);
 useEffect(()=>{
  if(!visible||!active)return;
  const node=ref.current;
  if(node.showModal)node.showModal();else node.setAttribute('open','');
  return ()=>node.close?.();
 },[visible,active]);
 if(!visible||!active)return null;
 return <dialog className="em-media-wait" ref={ref} aria-labelledby="em-wait-title" onCancel={e=>{e.preventDefault();show(false)}}>
  <section role="status" aria-live="polite">
   <span className="em-orbit" aria-hidden="true"/>
   <h2 id="em-wait-title">{progress?'Preparing your media':'Removing background'}</h2>
   <p>{progress?progress.done+' of '+progress.total+' files processed':cut}</p>
   <progress aria-label="Media preparation" {...(progress?{value:progress.done,max:progress.total}:{})}/>
   <small>Keep this tab open while EditMinute works on your device.</small>
   <button type="button" className="btn ghost sm" onClick={()=>show(false)}>Hide progress</button>
  </section>
 </dialog>
}
