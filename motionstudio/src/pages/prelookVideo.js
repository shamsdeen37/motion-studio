import '../fonts.js';
import {resizeProject} from '../editor/resize';
import {exportMp4} from '../video/export/exporter';

async function asset(name){
 const img=new Image();
 img.src=import.meta.env.BASE_URL+'brand/'+name;
 try { await img.decode(); } catch { throw Error('Preview image unavailable. Check your connection and retry.'); }
 return img;
}
function createCanvas(width,height){
 return Object.assign(document.createElement('canvas'),{width,height});
}
// Keep slot selection and cutout pairing consistent with backend/preview/sources.mjs.
export async function sampleSources(tpl){
 const R=Number(tpl.requiredImages)||0,offset=[...String(tpl.id)].reduce((s,c)=>s+c.charCodeAt(0),0)%6;
 const photos=await Promise.all(Array.from({length:6},(_,i)=>asset('sample'+i+'.jpg')));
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
 const subjects=await Promise.all([0,1,2].map(i=>asset('subject'+i+'.png')));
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

export async function renderPrelook(body, signal, progress, sound=false) {
 const tpl=structuredClone(body);
 if (!(tpl.width>0 && tpl.height>0 && tpl.duration>0)) throw Error('Missing template size or duration.');
 for (const key of ['textLayers','imageLayers','effects','stickerLayers','beats']) tpl[key]??=[];
 tpl.fps=Math.min(30,Number(tpl.fps)||30);
 tpl.grain=0;
 tpl.stickerLayers=tpl.stickerLayers.filter(l=>l.kind!=='image');
 const scale=Math.min(1,1280/Math.max(tpl.width,tpl.height));
 const even=n=>Math.max(2,Math.round(n*scale/2)*2);
 resizeProject(tpl,even(tpl.width),even(tpl.height));
 for (const l of tpl.textLayers) if(l.extrude) l.extrude.depth=Math.min(12,l.extrude.depth||0);
 signal.throwIfAborted();
 const sources=await sampleSources(tpl);
 signal.throwIfAborted();
 let mix=null;
 if(sound){
  const [{loadSong},{decodeFile},{tracksFor,mixTracks}]=await Promise.all([import('../audio/library'),import('../audio/audio'),import('../audio/sounds')]);
  const buffers=Object.create(null);
  const songs=new Set((tpl.audioClips||[]).filter(c=>!c.hidden&&!c.muted&&/^lib:[a-z0-9_-]{1,120}$/i.test(c.src)).map(c=>c.src));
  if(!songs.size)throw Error('No library music on this template. Turn off music to export silently.');
  if(songs.size>6||tpl.duration>180)throw Error('For large audio projects, use the full editor or turn off music.');
  for(const src of songs){
   signal.throwIfAborted();
   buffers[src]=await decodeFile(await loadSong(src.slice(4)));
  }
  signal.throwIfAborted();
  mix=await mixTracks(tracksFor(tpl,null,buffers),tpl.duration);
 }
 signal.throwIfAborted();
 return exportMp4(tpl,sources,progress,signal,mix);
}
