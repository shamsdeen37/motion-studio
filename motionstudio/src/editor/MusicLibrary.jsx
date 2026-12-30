import { useEffect, useState } from 'react';
import { stopPreview } from '../audio/preview';
import { PlayButton } from './AudioPick';
import {listMusic,musicUrl} from '../audio/library';
import SourceCut from './SourceCut';
import {extractAudio} from '../audio/extract';
/** The website's own tracks (GET /api/music). Tapping one hands it to onPick as a File, like an uploaded song. */
const words = (s) => String(s ?? '').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(w => w.length > 2 && !/^\d+$/.test(w));

/** Tracks ordered by how many words their name, mood and tags share with the template. */
export function rankTracks(tracks, template) {
    const want = new Set(words([template?.name, template?.category, template?.festival, ...(template?.tags ?? [])].join(' ')));
    const score = (t) => new Set(words(`${t.name} ${t.mood} ${(t.tags ?? []).join(' ')}`).filter(w => want.has(w))).size;
    const list = tracks.map(t => ({ t, n: score(t) })).sort((a, b) => b.n - a.n);
    return { list: list.map(x => x.t), matched: list.some(x => x.n > 0) };
}

/** limit: show only this many (best matches for `template` first) until "More music" is pressed. */
import OnlineMusic from './OnlineMusic';

export default function MusicLibrary(props){
    const [online,switchTo]=useState(false);
    return <div className="ms-songs">
        <div className="ms-switch">{['Featured','Online'].map((x,i)=><button key={x} type="button" aria-pressed={online===!!i} onClick={()=>{stopPreview();switchTo(!!i)}}>{x}</button>)}</div>
        {online?<OnlineMusic {...props}/>:<Featured {...props}/>}
    </div>;
}
function Featured({ onPick, disabled, template, limit, title = 'Our music' }) {
    const [all, setAll] = useState(false);
    const [items, setItems] = useState([]), [q, setQ] = useState(''), [loading, setLoading] = useState(''), [err, setErr] = useState('');
    useEffect(() => {
        listMusic().then(setItems).catch(()=>setErr('Music library unavailable. You can still upload a file.'));
    }, []);
    const [pending,setPending]=useState(null);
    async function use(t,cut=false) {
        stopPreview();
        setLoading(t.id); setErr('');
        try {
            const r = await fetch(musicUrl(t),{credentials:"omit"}); if (!r.ok) throw new Error();
            const blob = await r.blob(), ext = 'mp3';
            const file=new File([blob], `${t.name}.${ext}`, { type: blob.type });
            if(cut){
                const decoded=await extractAudio(file);
                if(decoded.buffer.duration<.05)throw Error();
                setPending({file,t,decoded});
            }else await onPick(file,t);
        } catch { setErr(`Could not add “${t.name}”. Try again.`); }
        setLoading('');
    }
    if (!items.length) return <p className="ed-hint">{err||'No featured tracks loaded. Try Online or upload audio.'}</p>;
    const s = q.trim().toLowerCase(), songs = limit ? items.filter(t => t.kind !== 'sfx') : items;
    const { list, matched } = rankTracks(songs, template);
    const found = list.filter(t => !s || `${t.name} ${t.mood} ${(t.tags ?? []).join(' ')}`.toLowerCase().includes(s));
    const short = limit && !all && !s, shown = found.slice(0, short ? limit : 50);
    return (<div>
        <h4>{title}</h4>
        <input className="in" style={{ width: '100%' }} placeholder="Search our music" aria-label="Search our music" value={q} onChange={e => setQ(e.target.value)}/>
        {short && matched && <p className="ed-hint">Suggested for this template</p>}
        <div style={{ maxHeight: 180, overflowY: 'auto', display: 'grid', gap: 4, marginTop: 6 }}>{shown.map(t => (
            <div key={t.id} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <PlayButton id={`lib:${t.id}`} source={musicUrl(t)} label={t.name} onError={() => setErr(`Could not play “${t.name}”.`)}/>
                <span style={{ flex: 1 }}>{t.name} <small>{Math.round(t.duration)}s</small></span>
                <button type="button" className="btn ghost sm" disabled={disabled || !!loading} onClick={() => use(t)}>{loading === t.id ? 'Adding…' : 'Add'}</button>
                <button type="button" className="btn ghost sm" disabled={disabled||!!loading} onClick={()=>use(t,true)}>Cut</button>
            </div>))}</div>
        {pending&&<SourceCut adding clip={{name:pending.t.name,start:0,end:pending.decoded.buffer.duration}} duration={pending.decoded.buffer.duration} buffer={pending.decoded.buffer} onCancel={()=>setPending(null)} onApply={parts=>{setPending(null);onPick(pending.file,pending.t,{...pending.decoded,parts})}}/>}
        {s && !shown.length && <p className="ed-hint">No music matches “{q.trim()}”. Try a mood such as happy or love.</p>}
        {limit && !s && found.length > limit && <button type="button" className="btn ghost sm" style={{ marginTop: 6 }} onClick={() => setAll(a => !a)}>{all ? 'Show fewer' : 'More music'}</button>}
        {err && <p className="ed-hint" role="alert">{err}</p>}
    </div>);
}
