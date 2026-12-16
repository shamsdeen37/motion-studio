import { useState } from 'react';
import { SFX } from '../audio/sounds';
import { MEDIA_ACCEPT } from '../audio/extract';

const SLIDERS = [['volume', 'Volume', 0, 2], ['fadeIn', 'Fade in (s)', 0, 5], ['fadeOut', 'Fade out (s)', 0, 5]];

export default function SoundPanel({ clip, onFile, onSfx, onSet, onBeatCut, dragSfx, onSplit, onDup, onDel, onLoop, onFill }) {
    const [step, setStep] = useState(2);
    return (<>
        <h4>Extra music and sounds</h4>
        <label className="btn ghost sm" style={{ cursor: 'pointer' }}>Add audio or video file<input type="file" hidden accept={MEDIA_ACCEPT} onChange={e => { if (e.target.files[0]) onFile(e.target.files[0]); e.target.value = ''; }} /></label>
        <p className="ed-hint">Each one goes on the timeline at the playhead. Drag a sound effect or an audio file onto the timeline to choose the spot.</p>
        <div className="ed-fxgrid">{SFX.map(s => <button key={s.id} className="ed-fx" data-sfx={s.id} draggable onDragStart={dragSfx(s.id)} onClick={() => onSfx(s.id)}><i>♪</i><span>{s.name}</span></button>)}</div>
        {clip && <>
            <h4>Selected: {clip.name}</h4>
            <div className="ed-chips">
                <button className="cat" onClick={onSplit} title="Shortcut: S">Split at playhead</button>
                <button className="cat" onClick={onDup} title="Shortcut: Ctrl+D">Duplicate</button>
                <button className="cat" onClick={onDel} title="Shortcut: Delete">Delete</button></div>
            <label className="ed-field" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!clip.loop} onChange={e => onLoop(e.target.checked)} />Loop (repeat the sound)</label>
            {clip.loop && <button className="btn ghost sm" onClick={onFill}>Repeat until the end of the video</button>}
            <p className="ed-hint">{clip.loop ? 'Drag the right edge of the clip on the timeline to make it longer. The sound repeats to fill it.' : 'Turn on Loop to stretch a short sound or beat over the whole video.'}</p>
            {SLIDERS.map(([k, name, min, max]) => <label key={k} className="ed-field">{name}<input type="range" min={min} max={max} step={0.05} value={clip[k] ?? (k === 'volume' ? 1 : 0)} onChange={e => onSet(k, +e.target.value)} /></label>)}
        </>}
        <h4>Beat sync</h4>
        <p className="ed-hint">Moves every photo cut onto a beat. Detect or tap beats first.</p>
        <label className="ed-field">New photo every<select className="in" value={step} onChange={e => setStep(+e.target.value)}>{[1, 2, 4, 8].map(n => <option key={n} value={n}>{n === 1 ? 'beat' : `${n} beats`}</option>)}</select></label>
        <button className="btn sm" onClick={() => onBeatCut(step)}>Cut photos to beats</button>
    </>);
}
