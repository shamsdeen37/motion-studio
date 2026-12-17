import { useRef, useState } from 'react';
import { Music, Trash2, Volume2 } from 'lucide-react';
import { MEDIA_ACCEPT } from '../audio/extract';
import ApplyAllButton from './ApplyAllButton';
import { beatsToProject, clipLen, detectFromBuffer, estimateBpm } from '../audio/audio';

const Num = ({ v, min, max, step, onChange }) => (
    <div className="ed-num"><input type="range" min={min} max={max} step={step} value={v ?? 0} onChange={e => onChange(+e.target.value)} />
        <input className="in" type="number" step={step} value={+(+v).toFixed(2)} onChange={e => e.target.value !== '' && onChange(+e.target.value)} /></div>);

/** Left-panel tab: import music, trim/fade/volume, beat markers and beat-driven effects. */
export default function AudioPanel({ project: p, buffer, commit, time, onImport, onRemove, onUnlock, setMsg }) {
    const pick = useRef(null);
    const [sens, setSens] = useState(1.5), [busy, setBusy] = useState(false);
    const a = p.audio, beats = p.beats ?? [];
    const set = (k, v) => commit(d => { d.audio[k] = v; }, `audio-${k}`);

    function detect() {
        if (!buffer) return;
        setBusy(true);
        setTimeout(() => { // let the "Detecting…" label paint first
            const found = beatsToProject(detectFromBuffer(buffer, { sensitivity: sens }), a, p.duration);
            commit(d => { d.beats = found; });
            setMsg(found.length ? `Found ${found.length} beats${estimateBpm(found) ? ` (about ${estimateBpm(found)} BPM)` : ''}. Add or remove beats on the “Beats” row of the timeline.` : 'No clear beats found. Try a lower sensitivity, or tap beats in manually.');
            setBusy(false);
        }, 30);
    }
    const addBeat = () => commit(d => { d.beats = [...new Set([...(d.beats ?? []), +time.toFixed(2)])].sort((x, y) => x - y); });
    const addFx = (fx) => commit(d => { (d.effects = d.effects ?? []).push({ trigger: 'beat', ...fx }); });

    return (<div>
        <input ref={pick} type="file" hidden accept={MEDIA_ACCEPT} onChange={e => { if (e.target.files[0]) onImport(e.target.files[0]); e.target.value = ''; }} />
        <h4>Music</h4>
        {a && <ApplyAllButton sel={{ kind: 'audio' }} project={p} commit={commit} label="Apply volume + fades to all sounds" />}
        {!a && <>
            <button className="btn" style={{ width: '100%', justifyContent: 'center' }} onClick={() => pick.current?.click()}><Music size={16} /> Add music or extract from video</button>
            <p className="ed-hint">Choose any audio file (MP3, WAV, M4A, AAC, OGG, FLAC, WMA, AMR, OPUS…) <b>or a video</b> (MP4, MOV, MKV, AVI, WEBM, 3GP, WMV…) and its sound becomes your music. The file stays on your device and is mixed into the exported MP4.</p></>}
        {a && <>
            <div className="ed-aud"><Volume2 size={16} /><span title={a.name}>{a.name}</span>
                <button className="ed-x" title="Replace" onClick={() => pick.current?.click()}>Replace</button>
                <button className="ed-x" title="Remove music" onClick={onRemove}><Trash2 size={14} /></button></div>
            {!buffer && <p className="ed-hint" style={{ color: '#f59e0b' }}>The audio file isn’t loaded on this device. Press Replace and choose “{a.name}” again to hear and export it.</p>}
            <button className="btn sm" disabled={!buffer} onClick={onUnlock}>Split, speed and effects</button>
            <p className="ed-hint">Turns the music into a normal sound clip. Detect beats first, because detection only works before this. Undo reverses it.</p>
            <div className="ed-field"><label>Volume</label><Num v={a.volume ?? 1} min={0} max={1.5} step={0.01} onChange={v => set('volume', v)} /></div>
            <div className="ed-field"><label>Fade in (s)</label><Num v={a.fadeIn ?? 0} min={0} max={8} step={0.1} onChange={v => set('fadeIn', v)} /></div>
            <div className="ed-field"><label>Fade out (s)</label><Num v={a.fadeOut ?? 0} min={0} max={8} step={0.1} onChange={v => set('fadeOut', v)} /></div>
            <div className="ed-field"><label>Starts at (s)</label><Num v={a.start} min={0} max={p.duration} step={0.05} onChange={v => set('start', Math.max(0, v))} /></div>
            <div className="ed-field"><label>Use from (s)</label><Num v={a.trimStart} min={0} max={Math.max(0.1, (a.trimEnd ?? a.fileDuration) - 0.1)} step={0.05} onChange={v => set('trimStart', Math.max(0, v))} /></div>
            <div className="ed-field"><label>Use until (s)</label><Num v={a.trimEnd ?? a.fileDuration} min={Math.min(a.fileDuration, a.trimStart + 0.1)} max={a.fileDuration} step={0.05} onChange={v => set('trimEnd', Math.min(a.fileDuration, v))} /></div>
            <button className="btn ghost sm" onClick={() => commit(d => { d.duration = +Math.max(1, d.audio.start + clipLen(d.audio)).toFixed(2); })}>Make the video as long as the music</button>

            <h4>Beats · {beats.length}</h4>
            <div className="ed-field"><label>Sensitivity</label><Num v={sens} min={1.1} max={3} step={0.05} onChange={setSens} /></div>
            <p className="ed-hint">Lower = more beats. {sens < 1.4 ? 'Very sensitive.' : sens > 2.2 ? 'Only the strongest hits.' : 'Balanced.'}</p>
            <div className="ed-chips">
                <button className="cat" disabled={!buffer || busy} onClick={detect}>{busy ? 'Detecting…' : 'Detect beats'}</button>
                <button className="cat" onClick={addBeat} title="Shortcut: B">+ Beat at playhead</button>
                <button className="cat" disabled={!beats.length} onClick={() => commit(d => { d.beats = []; })}>Clear</button></div>
            <p className="ed-hint">Tip: play the video and press <b>B</b> in time with the music to tap beats yourself. On the timeline’s Beats row, click to add one; Shift+click a marker to remove it.</p>

            <h4>Do this on every beat</h4>
            <div className="ed-chips">
                <button className="cat" disabled={!beats.length} onClick={() => addFx({ type: 'flash', duration: 0.12, color: '#ffffff', intensity: 0.8 })}>White flash</button>
                <button className="cat" disabled={!beats.length} onClick={() => addFx({ type: 'shake', duration: 0.25, intensity: 0.8 })}>Camera shake</button>
                <button className="cat" disabled={!beats.length} onClick={() => addFx({ type: 'rgb-split', duration: 0.2, intensity: 1 })}>RGB split</button>
                <button className="cat" disabled={!beats.length} onClick={() => addFx({ type: 'glitch', duration: 0.2, intensity: 1 })}>Glitch</button></div>
            <p className="ed-hint">Each button adds one effect that fires at every beat marker. Change or delete it on the timeline (“FX” rows).</p>
        </>}
    </div>);
}
