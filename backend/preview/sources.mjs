import {createCanvas,loadImage} from '@napi-rs/canvas';
import {fileURLToPath} from 'node:url';
const asset=name=>loadImage(fileURLToPath(new URL(name,import.meta.url)));
export async function sampleSources(tpl){
 const R=Number(tpl.requiredImages)||0,offset=[...String(tpl.id)].reduce((s,c)=>s+c.charCodeAt(0),0)%6;
 const photos=await Promise.all(Array.from({length:6},(_,i)=>asset('./sample'+i+'.jpg')));
 const src=Array.from({length:Math.max(6,Math.min(256,R*2+80))},(_,i)=>photos[(i+offset)%6]);
 const pairs=new Map();
 for(const [i,l] of tpl.imageLayers.entries()){
  if(l.vid){delete l.vid;l.slot??=i%Math.max(1,R)}
  const slot=Number(l.slot);
  if(!Number.isInteger(slot)||slot<0||slot>1024)continue;
  if(l.cutVideo){l.slot=src.length; pairs.set(l.slot,slot);delete l.cutVideo}
  else if(slot>=R&&slot<2*R)pairs.set(slot,slot-R);
  else if(slot>=2*R+40&&slot<2*R+80)pairs.set(slot,slot-40);
  else if(!src[slot])src[slot]=photos[(slot+offset)%6];
  delete l.chroma;delete l.erase;
 }
 if(!pairs.size)return src;
 const subjects=await Promise.all([0,1,2].map(i=>asset('./subject'+i+'.png')));
 const cache=new Map();
 for(const [cut,plain] of pairs){
  const i=(plain+offset)%3,subject=subjects[i];
  if(!cache.has(i)){
   const canvas=createCanvas(360,576),g=canvas.getContext('2d');
   const bg=g.createLinearGradient(0,0,360,576);
   bg.addColorStop(0,['#ffd4a5','#6483f4','#fa6b94'][i]);bg.addColorStop(1,['#8c2847','#26134c','#6d217c'][i]);
   g.fillStyle=bg;g.fillRect(0,0,360,576);g.drawImage(subject,0,0);cache.set(i,canvas);
  }
  src[plain]=cache.get(i);src[cut]=subject;
 }
 return src;
}
