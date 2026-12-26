import { useState } from 'react';
import { stopPreview, togglePreview, usePlaying } from '../audio/preview';
import { SFX, makeSfx } from '../audio/sounds';
import { bufferToWav } from '../audio/extract';

export function PlayButton({ id, source, label, onError }) {
    const on = usePlaying() === id;
    return <button type="button" className="btn ghost sm" aria-label={`${on ? 'Stop' : 'Listen to'} ${label}`} onClick={() => togglePreview(id, source, onError)}>{on ? '■' : '▶'}</button>;
}

/** A chosen file or recording waits here: listen, then Add or Cancel. -> [choose(file), card] */
export function useStagedAudio(onAdd) {
    const [file, setFile] = useState(null), [bad, setBad] = useState(false), [busy, setBusy] = useState(false);
    const choose = (f) => { stopPreview(); setBad(false); setFile(f); };
    const add = async () => { stopPreview(); setBusy(true); try { await onAdd(file); setFile(null); } finally { setBusy(false); } };
    const card = file && (<div role="group" aria-label="New sound" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', margin: '8px 0', width: '100%' }}>
        <span style={{ flex: '1 1 100%', wordBreak: 'break-word' }}>{file.name}</span>
        <PlayButton id={`file:${file.name}:${file.size}`} source={() => file} label={file.name} onError={() => setBad(true)} />
        <button type="button" className="btn sm" disabled={busy} onClick={add}>{busy ? 'Adding…' : 'Add'}</button>
        <button type="button" className="btn ghost sm" disabled={busy} onClick={() => choose(null)}>Cancel</button>
        {bad && <small>This file can’t be previewed here, but you can still add it.</small>}
    </div>);
    return [choose, card];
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
