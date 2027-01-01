export const rights=['Free','AI generated','Own','Licensed'];
export function setSong(body,song){
 const clips=(body.audioClips||[]).filter(c=>!String(c.id).startsWith('music'));
 if(song){
  if(!song.id||!(song.duration>0)||!(body.duration>0))throw Error('Check song and template durations.');
  delete body.audio;
  clips.push({id:'music-'+song.id,src:'lib:'+song.id,name:song.name,start:0,offset:0,
   end:Number(body.duration),fileDuration:Number(song.duration),volume:1,fadeIn:0,fadeOut:0,loop:true});
 }
 body.audioClips=clips;
}
export const mainSong=body=>body?.audioClips?.find?.(c=>String(c?.id).startsWith('music')&&String(c.src).startsWith('lib:'));
export function initialTags(existing,body,hook,taxonomy,suggest){
 const texts=[body?.name,hook,...(Array.isArray(body?.textLayers)?body.textLayers.map(l=>l?.text):[])].filter(Boolean);
 const tags=suggest(texts,taxonomy);
 const words=String(body?.name??'').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[];
 return [...new Set([...String(existing||'').split(','),...tags.tags,tags.category,tags.festival,
 ...words.filter(w=>w.length>2&&!['the','and','for','with','from','this','that','your','template','reel'].includes(w)).slice(0,6)]
 .filter(Boolean).map(x=>x.trim().toLowerCase()).filter(Boolean))].slice(0,50).join(', ');
}
