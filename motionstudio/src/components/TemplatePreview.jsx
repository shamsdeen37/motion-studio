import {useEffect,useRef} from 'react';
import {API} from '../templates/apiConfig';
export default function TemplatePreview({t,ready,fail}){
 const canvas=useRef(null);
 useEffect(()=>{
  let alive=true,raf=0,last=-1;
  const img=new Image();
  const stop=()=>{alive=false;clearTimeout(timer);cancelAnimationFrame(raf);img.onload=img.onerror=null;img.removeAttribute('src')};
  function error(){if(alive){stop();fail()}}
  const timer=setTimeout(error,14000);
  img.onerror=error;
  img.onload=()=>{
   if(!alive)return;
   const c=canvas.current,w=img.naturalWidth/8,h=img.naturalHeight/8;
   if(!Number.isInteger(w)||!Number.isInteger(h)||!w||!h)return error();
   c.width=w;c.height=h;
   const ctx=c.getContext('2d'),start=performance.now(),period=1000*Math.min(6.4,Number(t.duration)||6.4);
   function tick(now){
    if(!alive)return;
    const i=Math.floor(((now-start)%period)*64/period);
    try{if(i!==last){ctx.drawImage(img,(i%8)*w,Math.floor(i/8)*h,w,h,0,0,w,h);if(last<0){clearTimeout(timer);ready()}last=i}}
    catch{return error()}
    raf=requestAnimationFrame(tick);
   }
   tick(start);
  };
  if(!API)error();else img.src=API+'/templates/'+encodeURIComponent(t.id)+'/preview.jpg?rev=2&v='+encodeURIComponent(t.v??0);
  return stop;
 },[t.id,t.v,t.duration,ready,fail]);
 return <canvas ref={canvas} className="pulse-frame" aria-hidden="true"/>;
}
