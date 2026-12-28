import {API} from '../templates/apiConfig';
export function musicServer(raw,api){
    const base=(raw||'').trim().replace(/\/+$/,'');
    return base===api || base===api.replace(/\/api$/,'')?'':base;
}
const server=musicServer(import.meta.env.VITE_MUSIC_URL,API);
async function read(url){
    const response=await fetch(url,{credentials:'omit'});
    if(!response.ok)throw Error('Music unavailable');
    return response;
}
export async function listMusic(){
    if(!server&&!API)return [];
    const result=await (await read(server?server+'/index.json':API+'/music')).json();
    const songs=server?result:result.items;
    if(!Array.isArray(songs))throw Error('Invalid music list');
    return songs.filter(song=>{try{musicUrl(song);return true}catch{return false}});
}
export function musicUrl(song){
    if(server)return server+'/file/'+encodeURIComponent(song.id)+'?v='+encodeURIComponent(song.v??0);
    const url=new URL(song.url,API);
    if(!song.url||!(url.protocol==='https:'||(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname))))throw Error('Invalid audio URL');
    return url.href;
}
export async function loadSong(id){
    const song=server?{id}:await (await read(API+'/music/'+encodeURIComponent(id))).json();
    return (await read(musicUrl(song))).blob();
}
