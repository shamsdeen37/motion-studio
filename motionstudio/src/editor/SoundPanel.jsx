import { useEffect, useRef, useState } from 'react';
import { FX } from '../audio/voiceFx';
import { SFX } from '../audio/sounds';
import { kfAt } from '../audio/mix';
import { MEDIA_ACCEPT } from '../audio/extract';

const SLIDERS = [['volume', 'Volume', 0, 4], ['fadeIn', 'Fade in (s)', 0, 60], ['fadeOut', 'Fade out (s)', 0, 60]];

export function Recorder({ onFile }) {
    const rec = useRef(null), [on, setOn] = useState(false), [err, setErr] = useState('');
    useEffect(() => () => { if (rec.current?.state === 'recording') rec.current.stop(); }, []);
    async function toggle() {
        if (on) return rec.current.stop();
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
            const m = new MediaRecorder(stream), parts = [];
            m.ondataavailable = e => parts.push(e.data);
            m.onstop = () => {
                stream.getTracks().forEach(t => t.stop()); setOn(false);
                const type = (m.mimeType || 'audio/webm').split(';')[0];
                onFile(new File(parts, `Voice-over.${type.includes('mp4') ? 'm4a' : 'webm'}`, { type }));
            };
            m.start(); rec.current = m; setOn(true); setErr('');
        } catch { setErr('Microphone not available or permission denied.'); }
    }
    return (<><button className="btn ghost sm" onClick={toggle}>{on ? '■ Stop recording' : '● Record voice-over'}</button>{err && <p className="ed-hint">{err}</p>}</>);
}

export function VolumePoints({ clip, time, onSet }) {
    const sp = clip.speed ?? 1, off = clip.offset ?? 0, kf = clip.vkf ?? [];
    const inside = time >= clip.start && time <= clip.end;
    const add = () => { const t = +(off + (time - clip.start) * sp).toFixed(3); onSet('vkf', [...kf.filter(k => Math.abs(k.t - t) > 0.05), { t, v: +kfAt(kf, t).toFixed(2) }].sort((a, b) => a.t - b.t)); };
    return (<>
        <h4>Volume over time</h4>
        <button className="btn ghost sm" disabled={!inside} onClick={add}>Add volume point at playhead</button>
        {kf.map((k, i) => <div key={k.t} className="ed-field">
            <label>At {(clip.start + (k.t - off) / sp).toFixed(2)} s: {Math.round(k.v * 100)}%</label>
            <input type="range" aria-label="Volume at this point" min={0} max={2} step={0.05} value={k.v} onChange={e => onSet('vkf', kf.map((x, j) => (j === i ? { ...x, v: +e.target.value } : x)))} />
            <button className="ed-x" onClick={() => onSet('vkf', kf.filter((_, j) => j !== i))}>Remove point</button></div>)}
        <p className="ed-hint">{kf.length ? 'Volume glides from one point to the next.' : 'Move the playhead onto this clip, add a point, then set its level. Two or more points make a fade or dip.'}</p>
    </>);
}

export default function SoundPanel({ clip, onFile, onSfx, onSet, onBeatCut, dragSfx, onSplit, onDup, onDel, onLoop, onFill, onSpeed, onReverse, time, onBeats }) {
    const [step, setStep] = useState(2);
    return (<>
        <h4>Extra music and sounds</h4>
        <label className="btn ghost sm" style={{ cursor: 'pointer' }}>Add audio or video file<input type="file" hidden accept={MEDIA_ACCEPT} onChange={e => { if (e.target.files[0]) onFile(e.target.files[0]); e.target.value = ''; }} /></label>
        <Recorder onFile={onFile} />
        <p className="ed-hint">Each one goes on the timeline at the playhead. Drag a sound effect or an audio file onto the timeline to choose the spot.</p>
        <div className="ed-fxgrid">{SFX.map(s => <button key={s.id} className="ed-fx" data-sfx={s.id} draggable onDragStart={dragSfx(s.id)} onClick={() => onSfx(s.id)}><i>♪</i><span>{s.name}</span></button>)}</div>
        {clip && <>
            <h4>Selected: {clip.name}</h4>
            <div className="ed-chips">
                <button className="cat" onClick={onSplit} title="Shortcut: S">Split at playhead</button>
                <button className="cat" onClick={onDup} title="Shortcut: Ctrl+D">Duplicate</button>
                <button className="cat" onClick={onDel} title="Shortcut: Delete">Delete</button>
                <button className="cat" onClick={() => onBeats(clip)}>Detect beats</button></div>
            <label className="ed-field" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!clip.loop} onChange={e => onLoop(e.target.checked)} />Loop (repeat the sound)</label>
            {clip.loop && <button className="btn ghost sm" onClick={onFill}>Repeat until the end of the video</button>}
            <p className="ed-hint">{clip.loop ? 'Drag the right edge of the clip on the timeline to make it longer. The sound repeats to fill it.' : 'Turn on Loop to stretch a short sound or beat over the whole video.'}</p>
            <label className="ed-field" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!clip.muted} onChange={e => onSet('muted', e.target.checked || undefined)} />Mute</label>
            <label className="ed-field" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!clip.reverse} onChange={onReverse} />Play backwards</label>
            <label className="ed-field" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={clip.duck != null} onChange={e => onSet('duck', e.target.checked ? 0.25 : undefined)} />This is a voice: lower other sounds while it speaks</label>
            {clip.duck != null && <label className="ed-field">Other sounds drop to {Math.round(clip.duck * 100)}%<input type="range" min={0} max={0.8} step={0.05} value={clip.duck} onChange={e => onSet('duck', +e.target.value)} /></label>}
            <VolumePoints clip={clip} time={time} onSet={onSet} />
            <h4>Sound effect</h4>
            <div className="ed-chips">{[['', 'None'], ...FX].map(([id, name]) => <button key={id} className="cat" aria-pressed={(clip.fx ?? '') === id} style={(clip.fx ?? '') === id ? { outline: '2px solid #38bdf8' } : undefined} onClick={() => onSet('fx', id)}>{name}</button>)}</div>
            {SLIDERS.map(([k, name, min, max]) => <label key={k} className="ed-field">{name}<input type="range" min={min} max={max} step={0.05} value={clip[k] ?? (k === 'volume' ? 1 : 0)} onChange={e => onSet(k, +e.target.value)} /></label>)}
            <label className="ed-field">Speed {(clip.speed ?? 1).toFixed(2)}x<input type="range" min={0.1} max={10} step={0.05} value={clip.speed ?? 1} onChange={e => onSpeed(+e.target.value)} /></label>
            <div className="ed-chips">{[0.5, 1, 1.5, 2].map(s => <button key={s} className="cat" onClick={() => onSpeed(s)}>{s}x</button>)}</div>
            <label className="ed-field" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!clip.keepPitch} onChange={e => onSet('keepPitch', e.target.checked || undefined)} />Keep the original pitch</label>
            <p className="ed-hint">{clip.keepPitch ? 'Only the pace changes. Long files may pause briefly the first time you play them.' : 'Faster sounds higher, slower sounds lower.'} The clip gets shorter or longer on the timeline to match.</p>
        </>}
        <h4>Beat sync</h4>
        <p className="ed-hint">Moves every photo cut onto a beat. Detect or tap beats first.</p>
        <label className="ed-field">New photo every<select className="in" value={step} onChange={e => setStep(+e.target.value)}>{[1, 2, 4, 8].map(n => <option key={n} value={n}>{n === 1 ? 'beat' : `${n} beats`}</option>)}</select></label>
        <button className="btn sm" onClick={() => onBeatCut(step)}>Cut photos to beats</button>
    </>);
}
