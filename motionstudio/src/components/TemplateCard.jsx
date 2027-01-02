import {warmCard} from './previewWarm';
import {memo,useId,useCallback,useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowUpRight,Images,Play,Pause,RotateCw,LoaderCircle} from 'lucide-react';
import Wishlist from './Wishlist';
import TemplatePreview from './TemplatePreview';
const active=new Set();
function TemplateCard({t,warm=false,poster=''}){
 const root=useRef(null),timer=useRef(),[state,set]=useState('idle'),[broken,mark]=useState(false);
 const [locked,lock]=useState(false);
 const pinned=useRef(false);
 useEffect(()=>warm?warmCard(root.current,t):undefined,[warm,t.id,t.v]);
 const stop=useCallback(()=>{clearTimeout(timer.current);active.delete(stop);pinned.current=false;lock(false);set('idle')},[]);
 const ready=useCallback(()=>set('playing'),[]);
 const fail=useCallback(()=>{active.delete(stop);set('error')},[stop]);
 const start=(manual=true)=>{
  clearTimeout(timer.current);
  const limit=navigator.deviceMemory<=4?2:4;
  if(active.size>=limit&&!manual)return;
  if(active.size>=limit)active.values().next().value();
  active.add(stop);pinned.current=manual;lock(manual);set('loading');
 };
 const on=state==='playing'||state==='loading';
 useEffect(()=>()=>{clearTimeout(timer.current);active.delete(stop)},[stop,t.id]);
 useEffect(()=>{
  if(!on)return;
  const hide=()=>{if(document.hidden)stop()};
  const ob=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(([e])=>{if(!e.isIntersecting)stop()});
  ob?.observe(root.current);document.addEventListener('visibilitychange',hide);
  return()=>{ob?.disconnect();document.removeEventListener('visibilitychange',hide)};
 },[on,stop]);
 const seed=[...t.id].reduce((a,c)=>a+c.charCodeAt(0),0)%6;
 const has=typeof t.thumb==='string'&&/^(https:\/\/|data:image\/(?:png|jpeg|webp|gif);base64,)/i.test(t.thumb)&&!broken;
 const Icon=state==='error'?RotateCw:state==='loading'?LoaderCircle:on&&locked?Pause:Play;
 const label=on&&!locked?'Keep playing':state==='error'?'Retry':state==='loading'?'Cancel':on?'Stop':'Play';
 const hover=e=>{if(!navigator.connection?.saveData&&!on&&e.pointerType==='mouse'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches){clearTimeout(timer.current);timer.current=setTimeout(()=>start(false),110)}};
 const detail=useId();
 const duration=Math.round(t.duration||0);
 return <article className={'template-card pulse-card '+state} ref={root} onPointerEnter={hover} onPointerLeave={e=>{if(e.pointerType==='mouse'&&!pinned.current)stop()}} onKeyDown={e=>{if(e.key==='Escape')stop()}}>
 <Link className="em-open" aria-describedby={detail} to={'/editor/'+encodeURIComponent(t.id)} aria-label={'Open '+t.name}>
 <div className="pulse-poster">
 <img src={poster&&!broken?poster:has?t.thumb:import.meta.env.BASE_URL+'brand/sample'+seed+'.jpg'} alt={poster&&!broken?t.name+" reel template preview":""} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>mark(true)}/>
 {!has&&(!poster||broken)&&<strong>{t.hook||t.name}</strong>}
 {on&&<TemplatePreview t={t} ready={ready} fail={fail}/>}
 <span hidden id={detail}>{duration} seconds, {t.requiredImages} media slots</span>
 <span className="pulse-time">{Math.floor(duration/60)}:{String(duration%60).padStart(2,'0')}</span>
 </div>
 <div className="pulse-use"><div><h3>{t.name}</h3><small><Images size={13}/>{t.requiredImages} media slots {t.lang==='ta'?' · தமிழ்':''}</small></div><ArrowUpRight size={19}/></div>
 </Link>
 <Wishlist compact id={t.id} name={t.name}/>
 <button className="pulse-play" type="button" aria-label={label+' preview of '+t.name} onClick={()=>{if(on&&!pinned.current){pinned.current=true;lock(true);return}on?stop():start()}}><Icon size={19} fill={state==='idle'||state==='playing'?'currentColor':'none'}/></button>
 {state==='error'&&<button type="button" className="em-retry" onClick={()=>start()}>Retry preview</button>}
 </article>;
}
export default memo(TemplateCard);
