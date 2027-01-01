import {useEffect,useRef,useState} from 'react';
import {call} from './adminApi';
import './prelook.css';

export default function PrelookDownload({item,onClose,initialSound=false}) {
 const dialog=useRef(null);
 const [percent,setPercent]=useState(0);
 const [file,setFile]=useState(null);
 const [error,setError]=useState('');
 const [sound,setSound]=useState(initialSound);
 const [attempt,retry]=useState(0);
 useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    return ()=>node.close();
 },[]);
 useEffect(()=>{
    const controller=new AbortController(), {signal}=controller;
    let url;
    async function run(){
        const [{body},{renderPrelook}]=await Promise.all([
            item.localBody?{body:item.localBody}:item.publicPreview?import('../templates/catalog').then(async m=>({body:await m.getTemplateBody(item.id)})):call('/admin/templates/'+encodeURIComponent(item.id)),import('./prelookVideo')
        ]);
        signal.throwIfAborted();
        const blob=await renderPrelook(body,signal,({frame,total})=>{
            if(!signal.aborted)setPercent(Math.min(99,Math.floor(frame*100/total)));
        },sound);
        signal.throwIfAborted();
        url=URL.createObjectURL(blob);
        const ext=blob.type==='video/webm'?'webm':'mp4';
        setFile({url,ext,name:'EditMinute-'+item.id+'.'+ext});
    }
    run().catch(e=>{if(!signal.aborted)setError(e.message||'Could not prepare video.')});
    return ()=>{controller.abort();if(url)URL.revokeObjectURL(url)};
 },[item.id,attempt,sound]);
 return <dialog className="em-prelook" ref={dialog} aria-labelledby="em-video-title" onCancel={onClose}>
    <h3 id="em-video-title">{item.name}</h3>
    <p>Full-length preview with EditMinute sample images. Video slots use still images.</p>
    <label><input type="checkbox" checked={sound} onChange={e=>{setError('');setPercent(0);setFile(null);setSound(e.target.checked)}}/> Include library music I have rights to use</label>
    {error?<p role="alert">{error}</p>:file?<video src={file.url} controls playsInline aria-label="Finished preview"/>:
    <div role="status">Preparing video · {percent}%<progress aria-label="Export progress" max="100" value={percent}/></div>}
    <footer>
        <button className="btn ghost sm" onClick={onClose}>{file||error?'Close':'Cancel'}</button>
        {error&&<button className="btn sm" onClick={()=>{setError('');setPercent(0);retry(n=>n+1)}}>Retry</button>}
        {file&&<a className="btn sm" download={file.name} href={file.url}>Save {file.ext.toUpperCase()}</a>}
    </footer>
 </dialog>;
}
