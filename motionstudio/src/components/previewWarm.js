import {previewURL} from '../cache/previewSheets';
import {requestSheet,playingRequests} from './previewPool';
import {API} from '../templates/apiConfig';

export const compactPreview=()=>!!navigator.connection?.saveData||navigator.deviceMemory<=4;
export const sheetURL=t=>previewURL(API,t,compactPreview());
const queue=new Map(), warmed=new Map();
let working=false, timer, started=0, count=0;
function schedule(delay=120){
 if(working||timer||!queue.size)return;
 timer=setTimeout(()=>{timer=null;pump()},delay);
}
function pump(){
 if(!queue.size||working)return;
 if(playingRequests()||document.hidden||document.readyState!=='complete')return schedule(750);
 if(navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType||''))return;
 const now=Date.now();
 if(now-started>=60000){started=now;count=0}
 // Leave server capacity for explicit playback. Only one speculative fetch at a time.
 if(count>=18)return schedule(Math.max(500,60000-(now-started)));
 // Prefer a visible card over neighboring strips and horizontally clipped cards.
 const url=[...queue.keys()].find(key=>[...queue.get(key)].some(({node})=>{
    const r=node.getBoundingClientRect?.();
    return r&&r.bottom>0&&r.right>0&&r.top<window.innerHeight&&r.left<window.innerWidth;
 }))??queue.keys().next().value;
 queue.delete(url);
 if(now-(warmed.get(url)??0)<90000)return schedule();
 let cancel;
 working=true;count++;
 const done=()=>{
    clearTimeout(timeout);working=false;schedule(150);
 };
 const timeout=setTimeout(()=>{cancel();done()},18000);
 cancel=requestSheet(url,()=>{
    warmed.set(url,Date.now());
    if(warmed.size>80)warmed.delete(warmed.keys().next().value);
    done();
 },done,'low');
}
export function warmCard(node,t){
 if(!API||!node||navigator.connection?.saveData||typeof IntersectionObserver==='undefined')return;
 const url=sheetURL(t), token={node};
 function remove(){
    const clients=queue.get(url);
    if(clients?.delete(token)&&!clients.size)queue.delete(url);
 }
 const observer=new IntersectionObserver(([entry])=>{
    if(!entry.isIntersecting)return remove();
    if(!queue.has(url))queue.set(url,new Set());
    queue.get(url).add(token);
    schedule();
 },{rootMargin:'450px 1300px'});
 // A horizontal strip clips its fourth and fifth cards on phones. Observe the row.
 observer.observe(node.closest?.('.ms3-strip,.grid')??node);
 return ()=>{observer.disconnect();remove()};
}

export function playSheet(url,success,failure){
 queue.delete(url);
 return requestSheet(url,img=>{
    warmed.set(url,Date.now());
    if(warmed.size>80)warmed.delete(warmed.keys().next().value);
    success(img);
 },failure);
}
