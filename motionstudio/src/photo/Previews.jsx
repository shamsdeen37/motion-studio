import {createContext,useContext,useEffect,useRef} from 'react';
import {draw} from './render';
import './previews.css';

export const PhotoSource=createContext(null);
// Keep mobile scrolling responsive even with a long list of gradients.
const pending=new Set();
let frame=0;
function pump(){
 frame=0;
 const start=performance.now();
 for(const render of pending){
  pending.delete(render);render();
  if(performance.now()-start>=7)break;
 }
 if(pending.size)frame=requestAnimationFrame(pump);
}
function Tile({name,patch,active,choose}){
 const {bmp,s,assets}=useContext(PhotoSource);
 const ref=useRef(null);
 const key=JSON.stringify(patch);
 useEffect(()=>{
  const canvas=ref.current;
  const render=()=>{
   const state={...s,...JSON.parse(key)};
   draw(canvas,bmp,state,288,false,1,assets);
   canvas.dataset.painted='yes';
  };
  const queue=()=>{pending.add(render);if(!frame)frame=requestAnimationFrame(pump)};
  let io;
  if(typeof IntersectionObserver==='undefined')queue();
  else{
   io=new IntersectionObserver(([e])=>{
    if(e.isIntersecting){io.disconnect();queue()}
   },{rootMargin:'120px'});
   io.observe(canvas);
  }
  return ()=>{io?.disconnect();pending.delete(render)};
 },[bmp,s,assets,key]);
 return <button type="button" className="pvTile" aria-label={name} aria-pressed={active} onClick={()=>choose(patch,name)}>
  <canvas width="112" height="128" aria-hidden="true" ref={ref}/><span>{name}</span>
 </button>
}
export default function Previews({options,choose,label,active,strip=false}){
 return <div className={'pvList'+(strip?' pvStrip':'')} role="group" aria-label={label}>
 {options.map(([name,patch])=><Tile key={name} name={name} patch={patch} active={active===name} choose={choose}/>)}
 </div>
}
