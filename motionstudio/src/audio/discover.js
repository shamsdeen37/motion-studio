// Never turn arbitrary search-result URLs into network requests.
const trusted = (raw, hosts) => {
 try{
  const url=new URL(raw);
  if(url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&hosts.includes(url.hostname))return url;
 }catch{}
};
export function audioResult(row){
 if(!row||row.license!=='cc0'||row.mature!==false||row.sensitive||!Number.isFinite(row.duration)||
    row.duration<1000||row.duration>300000||typeof row.title!=='string'||typeof row.id!=='string')return;
 const media=trusted(row.url,['cdn.freesound.org','upload.wikimedia.org']);
 const page=trusted(row.foreign_landing_url,['freesound.org','commons.wikimedia.org']);
 if(!media||!page||!/^https:\/\/creativecommons.org\/publicdomain\/zero\/1\.0\/?$/.test(row.license_url))return;
 const preview=media.hostname==='cdn.freesound.org';
 if(preview?(page.hostname!=='freesound.org'||!/^\/previews\/\d+\/[\w-]+\.mp3$/.test(media.pathname)):
  page.hostname!=='commons.wikimedia.org'||!media.pathname.startsWith('/wikipedia/commons/'))return;
 const ext=media.pathname.match(/\.(mp3|ogg|oga|wav|flac)$/i)?.[1];
 if(!ext)return;
 return {id:row.id,title:row.title.slice(0,100),by:String(row.creator||'Unknown artist').slice(0,80),url:media.href,
  source:page.href,seconds:Math.round(row.duration/1000),ext,preview};
}
const recent=new Map();
export async function discover(term,signal){
 const q=term.trim().toLowerCase();
 if(q.length<2)return [];
 const hit=recent.get(q);
 if(hit&&Date.now()-hit.at<600000)return hit.items;
 const url=new URL('https://api.openverse.org/v1/audio/');
 url.search=new URLSearchParams({q,license:'cc0',page_size:'16',mature:'false'});
 const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok)throw Error(response.status===429?'quota':'offline');
 const items=(await response.json()).results.map(audioResult).filter(Boolean);
 if(recent.size>=20)recent.delete(recent.keys().next().value);
 recent.set(q,{at:Date.now(),items});
 return items;
}
export async function downloadAudio(item,signal){
 const r=await fetch(item.url,{signal,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});
 const max=12*1024*1024,type=r.headers.get('content-type')?.split(';')[0];
 if(!r.ok||!type?.startsWith('audio/')||Number(r.headers.get('content-length'))>max){await r.body?.cancel();throw Error()}
 const chunks=[],reader=r.body.getReader();
 let size=0;
 for(;;){
  const {done,value}=await reader.read();if(done)break;
  size+=value.byteLength;
  if(size>max){await reader.cancel();throw Error()}
  chunks.push(value);
 }
 if(!size)throw Error();
 return new File(chunks,item.title.replace(/[^\p{L}\p{N} _-]/gu,' ').trim().slice(0,70)+'.'+item.ext,{type});
}
