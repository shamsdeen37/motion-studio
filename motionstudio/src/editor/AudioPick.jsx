import { isIOS } from '../media/device';
import { useRef, useState } from 'react';
import { stopPreview, togglePreview, usePlaying } from '../audio/preview';
import { SFX, makeSfx } from '../audio/sounds';
import SourceCut from './SourceCut';
import { bufferToWav, extractAudio, isMediaFile } from '../audio/extract';

export function PlayButton({ id, source, label, onError }) {
    const on = usePlaying() === id;
    return <button type="button" className="btn ghost sm" aria-label={`${on ? 'Stop' : 'Listen to'} ${label}`} onClick={() => togglePreview(id, source, onError)}>{on ? '■' : '▶'}</button>;
}

/** A chosen file or recording waits here: listen, then Add or Cancel. -> [choose(file), card] */
export function useStagedAudio(onAdd,allowCut=true) {
    const files = useRef(null);
    const [pending,setPending]=useState(null),[error,setError]=useState('');
    async function cut(){
        stopPreview();setBusy(true);setError('');
        try{
            const decoded=await extractAudio(file);
            if(decoded.buffer.duration<.05)throw Error('Choose a longer recording.');
            setPending(decoded);
        }catch(e){setError(e.message)}finally{setBusy(false)}
    }
    const [file, setFile] = useState(null), [bad, setBad] = useState(false), [busy, setBusy] = useState(false);
    const choose = (f) => {
        if (busy) return;
        stopPreview(); setError(''); setPending(null); setBad(false);
        if (f && (!f.size || !isMediaFile(f))) {
            setFile(null);
            setError('Choose a downloaded audio or video file, such as MP3, M4A, WAV or MP4.');
            return;
        }
        setFile(f);
    };
    const add = async parts => {
        if (busy) return;
        stopPreview(); setBusy(true); setError('');
        try {
            const ok = parts ? await onAdd(file,undefined,{...pending,parts}) : await onAdd(file);
            if (ok === false) throw Error('Could not add this track. Check device storage or try a local MP3 or M4A file.');
            setFile(null);
        } catch (e) { setError(e.message || 'Could not read the track. Choose another file.'); }
        finally { setPending(null); setBusy(false); }
    };
    const card = file && (<div role="group" aria-label="New sound" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', margin: '8px 0', width: '100%' }}>
        <span style={{ flex: '1 1 100%', wordBreak: 'break-word' }}>{file.name}</span>
        <PlayButton id={`file:${file.name}:${file.size}`} source={() => file} label={file.name} onError={() => setBad(true)} />
        <button type="button" className="btn sm" disabled={busy} onClick={()=>add()}>{busy ? 'Adding…' : 'Add'}</button>
        <button type="button" className="btn ghost sm" disabled={busy} onClick={() => choose(null)}>Cancel</button>
        {allowCut&&<button type="button" className="btn ghost sm" disabled={busy} onClick={cut}>Cut</button>}
        {error&&<small role="alert">{error}</small>}
        {pending&&<SourceCut adding clip={{name:file.name,start:0,end:pending.buffer.duration}} duration={pending.buffer.duration} buffer={pending.buffer} onApply={add} onCancel={()=>setPending(null)}/>}
        {bad && <small>This file can’t be previewed here, but you can still add it.</small>}
    </div>);
    return [choose, <>
        {isIOS && allowCut && <div style={{margin:'8px 0',display:'grid',gap:6}}>
            <button className="btn ghost sm" style={{minHeight:44}} type="button" disabled={busy} onClick={()=>files.current?.click()}>Browse Files for music</button>
            <input hidden type="file" aria-label="Music from Files" ref={files} disabled={busy} onChange={e=>{
                const picked=e.target.files?.[0]; e.target.value=''; if(picked)choose(picked);
            }}/>
            <small>Choose a downloaded MP3, M4A or WAV in Files. If the picker won’t open, try Safari. Protected streaming tracks cannot be imported.</small>
        </div>}
        {!file && error && <p role="alert">{error}</p>}
        {busy && <small role="status">Reading audio…</small>}
        {card}
    </>];
}

export function SfxList({ onSfx, dragSfx }) {
    usePlaying();
    const source = (id) => () => { const b = makeSfx(id); return b && bufferToWav(b); };
    return (<div style={{ display: 'grid', gap: 6, margin: '6px 0' }}>{SFX.map(s => (
        <div key={s.id} draggable={!!dragSfx} onDragStart={dragSfx?.(s.id)} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <PlayButton id={`sfx:${s.id}`} source={source(s.id)} label={s.name} />
            <span style={{ flex: 1 }}>{s.name}</span>
            <button type="button" className="btn ghost sm" data-sfx={s.id} onClick={() => { stopPreview(); onSfx(s.id); }}>Add</button>
        </div>))}</div>);
}
