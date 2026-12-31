import {playSheet,sheetURL} from './previewWarm';
import {useEffect,useRef} from 'react';
import {API} from '../templates/apiConfig';
export default function TemplatePreview({t,ready,fail}){
 const canvas=useRef(null);
 useEffect(()=>{
  let release=()=>{};
  let alive=true,frameTimer,raf=0,last=-1,retryTimer,retried=false;
  const url=sheetURL(t);
  const stop=()=>{alive=false;clearTimeout(frameTimer);clearTimeout(retryTimer);cancelAnimationFrame(raf);release()};
  function error(){if(alive){stop();fail()}}
  const retry=()=>{
   if(!alive)return;
   if(retried||navigator.onLine===false)return error();
   retried=true;
   retryTimer=setTimeout(()=>{if(!alive)return;
    const smaller=url.includes('size=compact')?url:url+'&size=compact';
    release=playSheet(smaller,play,error)},2100);
  };
  const play=img=>{
   if(!alive)return;
   const c=canvas.current,w=img.naturalWidth/8,h=img.naturalHeight/8;
   c.width=w;c.height=h;
   const ctx=c.getContext('2d'),start=performance.now(),period=1000*Math.min(6.4,Number(t.duration)||6.4);
   function tick(now){
    if(!alive)return;
    const i=Math.floor(((now-start)%period)*64/period);
    try{if(i!==last){ctx.drawImage(img,(i%8)*w,Math.floor(i/8)*h,w,h,0,0,w,h);if(last<0){ready()}last=i}}
    catch{return error()}
    // Schedule just before the next sprite boundary, not every display refresh.
    const delay=period/64-((now-start)%(period/64))-10;
    if(delay>8)frameTimer=setTimeout(()=>{if(alive)raf=requestAnimationFrame(tick)},delay);
    else raf=requestAnimationFrame(tick);
   }
   tick(start);
  };
  if(!API)error();else release=playSheet(url,play,retry);
  return stop;
 },[t.id,t.v,t.duration,ready,fail]);
 return <canvas ref={canvas} className="pulse-frame" aria-hidden="true"/>;
}
