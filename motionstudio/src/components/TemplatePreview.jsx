import {useEffect,useRef} from 'react';
import {API} from '../templates/apiConfig';
// Keep only two validated sheets for short repeat plays. Never cache a failed request.
const sheets=new Map();
export default function TemplatePreview({t,ready,fail}){
 const canvas=useRef(null);
 useEffect(()=>{
  const compact=!!navigator.connection?.saveData||navigator.deviceMemory<=4;
  let alive=true,frameTimer,raf=0,last=-1,retryTimer,retried=false;
  const url=API+'/templates/'+encodeURIComponent(t.id)+'/preview.jpg?rev=2&v='+encodeURIComponent(t.v??0)+(compact?'&size=compact':'');
  const hit=sheets.get(url);
  const cached=hit && performance.now()-hit.at<60000;
  const img=cached?hit.img:new Image();
  let loaded=!!cached;
  const stop=()=>{alive=false;clearTimeout(frameTimer);clearTimeout(timer);clearTimeout(retryTimer);cancelAnimationFrame(raf);img.onload=img.onerror=null;if(!loaded)img.removeAttribute('src')};
  function error(){if(alive){stop();fail()}}
  const timer=setTimeout(error,14000);
  img.onerror=()=>{
   if(!alive)return;
   if(retried||navigator.onLine===false)return error();
   retried=true;
   retryTimer=setTimeout(()=>{if(alive)img.src=url},2100);
  };
  const play=()=>{
   if(!alive)return;
   const c=canvas.current,w=img.naturalWidth/8,h=img.naturalHeight/8;
   if(!Number.isInteger(w)||!Number.isInteger(h)||!w||!h)return error();
   loaded=true;
   sheets.delete(url);
   if(w*h*64<=4000000){
    sheets.set(url,{img,at:cached?hit.at:performance.now()});
    while(sheets.size>(compact?1:2))sheets.delete(sheets.keys().next().value);
   }
   c.width=w;c.height=h;
   const ctx=c.getContext('2d'),start=performance.now(),period=1000*Math.min(6.4,Number(t.duration)||6.4);
   function tick(now){
    if(!alive)return;
    const i=Math.floor(((now-start)%period)*64/period);
    try{if(i!==last){ctx.drawImage(img,(i%8)*w,Math.floor(i/8)*h,w,h,0,0,w,h);if(last<0){clearTimeout(timer);ready()}last=i}}
    catch{return error()}
    // Schedule just before the next sprite boundary, not every display refresh.
    const delay=period/64-((now-start)%(period/64))-10;
    if(delay>8)frameTimer=setTimeout(()=>{if(alive)raf=requestAnimationFrame(tick)},delay);
    else raf=requestAnimationFrame(tick);
   }
   tick(start);
  };
  if(!API)error();else if(cached)play();else {img.onload=play;img.fetchPriority='high';img.src=url}
  return stop;
 },[t.id,t.v,t.duration,ready,fail]);
 return <canvas ref={canvas} className="pulse-frame" aria-hidden="true"/>;
}
