import {useEffect,useRef,useState} from 'react';
import './Banner3D.css';
export default function Banner3D(){
 const host=useRef(null),[status,set]=useState('loading');
 useEffect(()=>{
  const el=host.current,section=el.closest('section')||el,reduce=matchMedia('(prefers-reduced-motion: reduce)');
  if(reduce.matches || navigator.connection?.saveData || typeof WebGL2RenderingContext==='undefined'){
   set('fallback');
   return;
  }
  let dead=false,scene;
  const motion=()=>scene?.setPaused(reduce.matches);
  const reset=()=>scene?.reset();
  const move=e=>{const r=section.getBoundingClientRect();scene?.hover((e.clientX-r.left)/r.width-.5,(e.clientY-r.top)/r.height-.5)};
  const release=e=>{if(e.pointerType!=='mouse')reset()};
  const lost=()=>{if(!dead){scene?.dispose();scene=null;set('fallback')}};
  const start=()=>import('./heroScene').then(m=>{if(dead)return;scene=m.createHeroScene(el,{onLost:lost});motion();set('ready')}).catch(lost);
  // Let the light card deck paint first. Don't start WebGL for an offscreen banner.
  let started=false,idle,delay;
  const begin=()=>{if(dead||started)return;started=true;observer?.disconnect();
   // Give the poster and the catalog first access to the main thread.
   const run=()=>{if(!dead)start()};
   if(window.requestIdleCallback)idle=window.requestIdleCallback(run,{timeout:900});
   else delay=setTimeout(run,150);
  };
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(([entry])=>{
   if(entry.isIntersecting)begin();
  },{rootMargin:'120px'}):null;
  if(observer)observer.observe(el);else begin();
  reduce.addEventListener?.('change',motion);
  const events={pointermove:move,pointerdown:move,pointerleave:reset,pointerup:release,pointercancel:reset};
  for(const [k,f] of Object.entries(events))section.addEventListener(k,f,{passive:true});
  return()=>{dead=true;clearTimeout(delay);if(idle!=null)window.cancelIdleCallback?.(idle);observer?.disconnect();scene?.dispose();reduce.removeEventListener?.('change',motion);for(const [k,f] of Object.entries(events))section.removeEventListener(k,f)};
 },[]);
 return <div className={'ms3-hero-art '+status} aria-hidden="true"><div className="em-deck">{[0,1,2].map(i=><img key={i} alt="" src={import.meta.env.BASE_URL+'brand/sample'+i+'.jpg'}/>)}</div><div className="ms3-art-stage" ref={host}/></div>;
}
