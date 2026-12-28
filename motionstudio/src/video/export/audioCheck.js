// Skip intentional silence and clips wholly outside the export window.
export function allowExport(p,main,buffers,ask=message=>window.confirm(message)){
    const audible=c=>!c.hidden&&!c.muted&&c.volume!==0&&(c.start??0)<p.duration&&(c.end??p.duration)>0;
    const missing=(p.audioClips??[]).filter(c=>audible(c)&&!buffers[c.src]);
    if(p.audio&&audible(p.audio)&&!main)missing.unshift(p.audio);
    if(!missing.length)return true;
    const names=missing.slice(0,3).map(c=>String(c.name||'Music').slice(0,60)).join(', ');
    return ask('Audio unavailable: '+names+(missing.length>3?' and more':'')+'. Cancel to wait or re-add the audio. Export without the missing audio?');
}
