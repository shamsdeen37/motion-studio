import Loader from '../components/Loader';
import {useEffect,useState,useRef} from 'react';
import {designs,families,compose} from './art';
import {IMAGE_ACCEPT,toUsableImage} from '../media/formats';
import './gallery.css';
function Tile({bmp,d,active,choose}){
 const ref=useRef();
 useEffect(()=>{
 if(!bmp)return;
 const c=ref.current.getContext('2d'),k=Math.max(180/bmp.width,225/bmp.height);
 c.clearRect(0,0,180,225);
 c.drawImage(bmp,(180-bmp.width*k)/2,(225-bmp.height*k)/2,bmp.width*k,bmp.height*k);
 compose(c,180,225,{art:d.id});
 },[bmp,d]);
 return <button className="artTile" aria-pressed={active} onClick={()=>choose(d.id)}><canvas ref={ref} width="180" height="225"/><span>{d.name}</span></button>
}
export default function Gallery({bmp,selected,choose,start}){
 const [busy,mark]=useState(false);
 const [group,set]=useState(designs.find(d=>d.id===selected)?.family||'Featured'),[sample,setSample]=useState(),[file,setFile]=useState(),[error,fail]=useState('');
 useEffect(()=>{if(bmp)return;const i=new Image();i.onload=()=>setSample(i);i.src='/brand/sample0.jpg';return ()=>{i.onload=null}},[bmp]);
 useEffect(()=>()=>file?.bmp.close(),[file]);
 async function load(f){
 if(!f || busy)return;
 mark(true);
 await new Promise(resolve=>setTimeout(resolve,25));
 try{const img=await toUsableImage(f),src=await createImageBitmap(img);
 const k=Math.min(1,550/Math.max(src.width,src.height));
 try{setFile({img,bmp:await createImageBitmap(src,{resizeWidth:Math.max(1,Math.round(src.width*k)),resizeHeight:Math.max(1,Math.round(src.height*k))})});fail('')}finally{src.close()}
 }catch{fail('Cannot preview this photo. Try a JPEG or PNG.')}finally{mark(false)}
 }
 return <section className={bmp?'art compact':'art'}>
 {busy&&<Loader text="Preparing photo previews…"/>}
 {!bmp&&<div className="artHead"><div><h2>Photo templates</h2><p>48 looks · {file?'Your photo':'Sample portrait'} · Select a look to edit</p></div>
 <label className="btn ghost">{file?'Change photo':'Try my photo'}<input hidden type="file" accept={IMAGE_ACCEPT} onChange={e=>{load(e.target.files[0]);e.target.value=''}}/></label></div>}
 {error&&<p role="alert">{error}</p>}
 <div className="artTabs">{['Featured',...families].map(x=><button key={x} aria-pressed={group===x} onClick={()=>set(x)}>{x}</button>)}</div>
 <div className="artCards">{(group==='Featured'?[2,6,17,21,28,31].map(i=>designs[i]):designs.filter(d=>d.family===group)).map(d=><Tile key={d.id} d={d} bmp={bmp||file?.bmp||sample} active={selected===d.id} choose={id=>bmp?choose(id):start(id,file?.img)}/>)}</div>
 </section>
}
