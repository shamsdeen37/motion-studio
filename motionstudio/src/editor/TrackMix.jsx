import {useState} from 'react';

export default function TrackMix({project,commit,pause,selected}) {
    const [choice,choose] = useState('');
    const tracks = (project?.audioClips ?? []).map((clip,i)=>({clip,i,key:clip.id ?? String(i)}));
    if(project?.audio) tracks.push({clip:project.audio,i:-1,key:'legacy-music'});
    if(!tracks.length || !commit) return null;
    const {clip:c,i,key} = tracks.find(t=>t.key===choice) ?? tracks.find(t=>t.i===selected)
        ?? tracks.find(t=>String(t.key).startsWith('music')) ?? tracks[0];
    const start=c.start ?? 0, speed=c.speed || 1, legacy=i===-1;
    const offset=(legacy?c.trimStart:c.offset) ?? 0;
    const available=legacy?(c.trimEnd ?? c.fileDuration):c.fileDuration;
    const end=legacy?start+(available-offset):c.end;
    const span=Math.max(0,end-start);
    const change=(field,value)=>{
        pause();
        commit(d=>{
            const t=legacy?d.audio:d.audioClips[i];
            if(field==='start'&&!legacy) t.end=+(value+span).toFixed(4);
            t[field]=value;
            if(field==='offset'&&!t.loop) t.end=Math.min(t.end,start+(available-value)/speed);
            if(field==='end'||field==='offset'||field==='trimStart'||field==='trimEnd'){
                const length=legacy?(t.trimEnd??available)-(t.trimStart??0):t.end-start;
                for(const f of ['fadeIn','fadeOut']) if(t[f]>length)t[f]=Math.max(0,length);
            }
        },'mix-'+key+'-'+field);
    };
    function slider(label,field,value,min,max){
        if(!Number.isFinite(max)||max<=min)return null;
        return <label><span>{label}</span><b>{field==='volume'?Math.round(value*100)+'%':value.toFixed(2)+' s'}</b>
            <input aria-label={label} type="range" min={min} max={max} step="0.01" value={value} onChange={e=>change(field,+e.target.value)}/></label>;
    }
    return <div className="ms-mix">
        {tracks.length>1?<select aria-label="Edit track" value={key} onChange={e=>choose(e.target.value)}>
            {tracks.map(t=><option key={t.key} value={t.key}>{t.clip.name||'Track '+(t.i+1)}</option>)}</select>:<strong>{c.name||'Soundtrack'}</strong>}
        {slider('Volume','volume',c.volume??1,0,Math.max(2,c.volume??1))}
        {slider('Fade in','fadeIn',c.fadeIn??0,0,span)}
        {slider('Fade out','fadeOut',c.fadeOut??0,0,span)}
        {slider('Timeline start','start',start,0,Math.max(start,project.duration-.05))}
        {!c.reverse && slider('Source in',legacy?'trimStart':'offset',offset,0,available-.05*speed)}
        {legacy?slider('Source out','trimEnd',available,offset+.05,c.fileDuration):
            slider('Timeline end','end',end,start+.05,Math.max(end,Math.min(project.duration,c.loop?project.duration:start+(available-offset)/speed)))}
    </div>;
}
