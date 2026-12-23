import MaskPanel from './MaskPanel';
import { CURVES, freezeAt, setVideoSpeed } from '../video/videoClips';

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
            <p className="ed-hint">Speed curve (the clip’s own sound is muted while a curve is on)</p>
            <div className="sz">{[['', ['None', [1, 1]]], ...Object.entries(CURVES)].map(([id, [name, pts]]) => <button key={name} className={(layer.curve ?? '') === id ? 'on' : ''} onClick={() => edit(l => {
                if (id) { if (!l.curve) l.volumeBefore = l.volume ?? 1; l.curve = id; l.volume = 0; }
                else if (l.curve) { delete l.curve; l.volume = l.volumeBefore ?? 1; delete l.volumeBefore; }
            })}><svg width="48" height="28" viewBox="0 0 48 28" aria-hidden="true"><polyline fill="none" stroke="currentColor" strokeWidth="2" points={pts.map((v, i) => `${2 + (i * 44) / (pts.length - 1)},${26 - v * 10}`).join(' ')}/></svg><small>{name}</small></button>)}</div>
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
    if (part === 'blend') return (<div className="ed-chips">{[['', 'Normal'], ['screen', 'Screen'], ['multiply', 'Multiply'], ['overlay', 'Overlay'], ['soft-light', 'Soft light'], ['lighten', 'Lighten'], ['darken', 'Darken'], ['lighter', 'Add'], ['difference', 'Difference']].map(([v, n]) =>
        <button key={n} className={(layer.blend ?? '') === v ? 'on' : ''} onClick={() => edit(l => { if (v) l.blend = v; else delete l.blend; })}>{n}</button>)}</div>);
    if (part === 'chroma') {
        const ck = layer.chroma, patch = (p) => edit(l => { l.chroma = { color: '#00ff00', tolerance: 0.3, soft: 0.1, ...l.chroma, ...p }; }, `chroma-${Object.keys(p)}`);
        return (<div>
            <div className="ed-chips"><button className={ck ? '' : 'on'} onClick={() => edit(l => { delete l.chroma; })}>Off</button>
                {[['#00ff00', 'Green'], ['#0000ff', 'Blue']].map(([c, n]) => <button key={c} className={ck?.color === c ? 'on' : ''} onClick={() => patch({ color: c })}>{n}</button>)}
                <label>Pick colour <input type="color" value={ck?.color ?? '#00ff00'} onChange={e => patch({ color: e.target.value })}/></label></div>
            {ck && [['tolerance', 'Strength', 0.05, 0.8], ['soft', 'Soft edge', 0, 0.4]].map(([k, n, min, max]) => <label key={k} className="ts-r"><span>{n}<b>{ck[k]}</b></span><input type="range" min={min} max={max} step={0.01} value={ck[k]} onChange={e => patch({ [k]: +e.target.value })}/></label>)}
        </div>);
    }
    return <MaskPanel mask={layer.mask} photo={photo} onChange={(m, key) => edit(l => { if (m) l.mask = m; else delete l.mask; }, key)}/>;
}
