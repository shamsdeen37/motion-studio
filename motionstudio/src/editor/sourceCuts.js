// Range offsets are source seconds. Lengths are timeline seconds.
export const totalTime = parts => parts.reduce((n,p)=>n+p.length,0);
export function makeCuts(c,parts,duration,fileDuration,uid){
    const speed=c.speed??1, limit=Math.min(duration,c.end);
    if(!parts.length || !(speed>0) || !Number.isFinite(fileDuration)) throw Error('Missing source');
    let cursor=c.start;
    return parts.map(({offset,length},i)=>{
        const end=cursor+length;
        if(![offset,length,end,limit].every(Number.isFinite)||offset<0||length<.049999||offset+length*speed>fileDuration+.000001||end>limit+.000001)
            throw Error('Selection outside the available audio or timeline');
        const next={...c,id:uid(String(c.id).startsWith('music')?'music':'sound'),start:cursor,end:Math.min(limit,end),offset,fileDuration,
            fadeIn:i===0?Math.min(length,c.fadeIn??0):0,fadeOut:i===parts.length-1?Math.min(length,c.fadeOut??0):0};
        delete next.loop; delete next.loopFrom;
        cursor=next.end;
        return next;
    });
}
