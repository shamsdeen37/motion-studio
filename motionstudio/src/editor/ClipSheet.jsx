import MaskPanel from './MaskPanel';
import { freezeAt, setVideoSpeed } from '../video/videoClips';

/** part: 'speed' | 'mask'. Speed and freeze are for video clips; mask works on photos and videos. */
export default function ClipSheet({ part, sel, layer, commit, time, setMsg, onCutout, onAdd, sm, onVideoCutout, photo }) {
    const edit = (fn, key) => commit(d => { fn(d.imageLayers[sel.i], d); }, key);
    if (part === 'speed') {
        if (!layer.vid || layer.freeze) return <p className="ed-hint">Speed, slow motion and freeze work on video clips.</p>;
        const set = (s) => commit(d => { setVideoSpeed(d, sel.i, s); }, 'clip-speed');
        const freeze = () => {
            if (time < layer.start + 0.1 || time > layer.end - 0.1) return setMsg('Move the playhead inside this clip, then freeze.');
            commit(d => { freezeAt(d, sel.i, +time.toFixed(3)); });
        };
        return (<div>
            <div className="ed-chips">{[0.25, 0.5, 1, 1.5, 2, 4].map(s => <button key={s} className="cat" aria-pressed={(layer.speed ?? 1) === s} onClick={() => set(s)}>{s < 1 ? `Slow ${s}x` : `${s}x`}</button>)}</div>
            <label className="ed-field">Speed {(layer.speed ?? 1).toFixed(2)}x<input type="range" min={0.25} max={4} step={0.05} value={layer.speed ?? 1} onChange={e => set(+e.target.value)}/></label>
            <button className="btn sm" onClick={freeze}>Freeze frame at playhead (2 s)</button>
        </div>);
    }
    if (part === 'cutout') {
        if (layer.vid) return (<div>
            <label className="ed-field" style={{ flexDirection: 'row', gap: 8 }}><input type="checkbox" checked={!!layer.cutVideo} onChange={e => onVideoCutout(e.target.checked)}/>Remove video background</label>
            <p className="ed-hint">Works on people. Hair and fast movement may look rough.</p>
        </div>);
        const on = sm.isCut(layer.slot), cutOfPhoto = sm.photoOf(layer.slot), name = sm.label(cutOfPhoto).toLowerCase(); // "photo 3" or "extra 2"
        return (<div>
            <label className="ed-field" style={{ flexDirection: 'row', gap: 8 }}><input type="checkbox" checked={on} onChange={e => onCutout(e.target.checked)}/>Remove background ({name})</label>
            <button className="btn sm" onClick={() => onAdd(cutOfPhoto)}>Add cutout on top ({name})</button>
            <div className="ed-chips"><button className="cat" onClick={() => onCutout(true, true)}>Remove on all photos</button><button className="cat" onClick={() => onCutout(false, true)}>Restore all</button></div>
            <p className="ed-hint">The cutout appears once a real photo is added; demo pictures are not processed.</p>
        </div>);
    }
    return <MaskPanel mask={layer.mask} photo={photo} onChange={(m, key) => edit(l => { if (m) l.mask = m; else delete l.mask; }, key)}/>;
}
