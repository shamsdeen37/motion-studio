import { useState } from 'react';
import { Copy, Trash2, Diamond, BookmarkPlus, ChevronLeft, ChevronRight, Crosshair, ChevronsUp, ChevronsDown, ArrowUp, ArrowDown } from 'lucide-react';
import { EASES, cameraLegacy, sample, zOf } from '../engine/animation';
import { DEFAULT_NESTED, FIELDS, FONTS, FX_FIELDS, FX_TYPES, GRADES, KINDS, SCENE_TRACKS } from './schema';
import { addLayer, duplicateLayer, getLayer, moveZ, removeLayer, setZ, writeTrack } from './ops';
import { curve, getPath, keyIndexAt, patchKey, removeKey, setPath, upsertKey } from './tracks';
import { allKeys, deleteKey, neighborKey } from './keyframes';
import { CAM_MOVES, STRENGTHS, addCamMove } from './cameraMoves';

const hex = (v) => {
    if (typeof v !== 'string') return '#ffffff';
    if (/^#[0-9a-f]{6}$/i.test(v)) return v;
    if (/^#[0-9a-f]{3}$/i.test(v)) return '#' + [...v.slice(1)].map(c => c + c).join('');
    const m = v.match(/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/);
    return m ? '#' + [m[1], m[2], m[3]].map(n => (+n).toString(16).padStart(2, '0')).join('') : '#000000';
};

function Num({ v, min, max, step, onChange, slider = true }) {
    return (<div className="ed-num">
        {slider && min != null && max != null && <input type="range" min={min} max={max} step={step} value={v ?? 0} onChange={e => onChange(+e.target.value)} />}
        <input className="in" type="number" step={step} value={v ?? ''} onChange={e => e.target.value !== '' && onChange(+e.target.value)} />
    </div>);
}

function Field({ f, layer, set, slots }) {
    const v = getPath(layer, f.p);
    let ctl;
    switch (f.t) {
        case 'str': ctl = <input className="in" value={v ?? ''} onChange={e => set(f.p, e.target.value)} />; break;
        case 'num': ctl = <Num v={v ?? ''} {...f} onChange={x => set(f.p, x)} />; break;
        case 'color': ctl = <input type="color" value={hex(v)} onChange={e => set(f.p, e.target.value)} />; break;
        case 'fill': ctl = Array.isArray(v)
            ? <div className="ed-pair"><input type="color" value={hex(v[0])} onChange={e => set(f.p, [e.target.value, v[1]])} /><input type="color" value={hex(v[1])} onChange={e => set(f.p, [v[0], e.target.value])} /><button className="btn ghost sm" onClick={() => set(f.p, v[0])}>Solid</button></div>
            : <div className="ed-pair"><input type="color" value={hex(v ?? layer.color)} onChange={e => set(f.p, e.target.value)} /><button className="btn ghost sm" onClick={() => set(f.p, [hex(v ?? layer.color), hex(v ?? layer.color)])}>Gradient</button></div>; break;
        case 'select': ctl = <select className="in" value={v ?? f.options[0]} onChange={e => set(f.p, e.target.value)}>{f.options.map(o => <option key={o} value={o}>{o || 'none'}</option>)}</select>; break;
        case 'bool': ctl = <input type="checkbox" checked={!!v} onChange={e => set(f.p, e.target.checked)} />; break;
        case 'font': ctl = <select className="in" value={v ?? ''} onChange={e => set(f.p, e.target.value)}>{[...new Set([...FONTS, v ?? ''])].map(o => <option key={o} value={o}>{o ? o.replace(/"/g, '') : 'default (Impact)'}</option>)}</select>; break;
        case 'slot': ctl = <select className="in" value={v ?? 0} onChange={e => set(f.p, +e.target.value)}>{Array.from({ length: slots }, (_, i) => <option key={i} value={i}>Slot {i + 1}</option>)}</select>; break;
        default: ctl = null;
    }
    return <div className="ed-field"><label>{f.l}</label>{ctl}</div>;
}

const keyAtSel = (layer, k) => !!layer?.[k.track]?.[k.idx];

function Graph({ keys, dur, def, selI, onPick }) {
    const pts = curve(keys, dur, def), vs = pts.map(p => p[1]);
    const lo = Math.min(...vs, def), hi = Math.max(...vs, def), span = hi - lo || 1;
    const X = (t) => 4 + (t / dur) * 232, Y = (v) => 62 - ((v - lo) / span) * 54;
    return (<svg viewBox="0 0 240 70" className="ed-graph">
        <polyline fill="none" stroke="#8B5CF6" strokeWidth="2" points={pts.map(([t, v]) => `${X(t)},${Y(v)}`).join(' ')} />
        {keys.map((k, i) => <circle key={i} cx={X(Math.min(k.t, dur))} cy={Y(k.v)} r={i === selI ? 5 : 3.5} fill={i === selI ? '#EC4899' : '#fff'} onClick={() => onPick(i)} style={{ cursor: 'pointer' }} />)}
    </svg>);
}

function Keyframes({ sel, layer, tracksDef, time, setTime, trackKey, setTrackKey, selKey, setSelKey, commit, dur }) {
    const off = sel.kind === 'scene' ? 0 : layer.start;
    const lt = Math.max(0, time - off);
    const keysOf = (k) => layer?.[k] ?? [];
    const write = (k, keys, merge) => commit(d => writeTrack(d, sel, k, keys), merge);
    const cur = tracksDef.find(t => t.k === trackKey);
    const keys = cur ? keysOf(cur.k) : [];
    const selI = keyIndexAt(keys, lt);
    const mine = selKey && selKey.kind === sel.kind && selKey.i === sel.i, pickedIdx = mine && cur && selKey.track === cur.k ? selKey.idx : -1;
    const pick = (track, idx) => { setTrackKey(track); setSelKey({ kind: sel.kind, i: sel.i, track, idx }); };
    const jump = (dir) => { // step to the previous / next key of ANY track of this layer
        const k = neighborKey(layer, sel.kind, time, dir); if (!k) return;
        setTime(Math.max(0, k.t)); pick(k.track, k.idx);
    };
    const total = allKeys(layer, sel.kind).length;
    const delPicked = () => { if (!mine) return; commit(d => deleteKey(d, selKey)); setSelKey(null); };
    return (<div className="ed-kf">
        <h5>Keyframes <small>(playhead {lt.toFixed(2)}s{sel.kind !== 'scene' ? ' into layer' : ''} · {total} key{total === 1 ? '' : 's'})</small></h5>
        <div className="ed-kbar">
            <button className="ed-ib" title="Previous keyframe" disabled={!neighborKey(layer, sel.kind, time, -1)} onClick={() => jump(-1)}><ChevronLeft size={14} /></button>
            <button className="ed-ib" title="Next keyframe" disabled={!neighborKey(layer, sel.kind, time, 1)} onClick={() => jump(1)}><ChevronRight size={14} /></button>
            <button className="ed-ib" title="Delete the selected keyframe (Del)" disabled={!(mine && keyAtSel(layer, selKey))} onClick={delPicked}><Trash2 size={13} /> Delete key</button>
            <button className="ed-ib" title="Remove every keyframe of the selected property" disabled={!keys.length} onClick={() => { write(cur.k, []); setSelKey(null); }}>Clear</button>
        </div>
        {lt > dur + 0.001 && sel.kind !== 'scene' && <p className="ed-hint">Playhead is after this layer ends.</p>}
        {tracksDef.map(t => {
            const keysT = keysOf(t.k), has = keyIndexAt(keysT, lt) >= 0, val = sample(keysT, lt, t.d);
            return (<div key={t.k} className={'ed-track' + (trackKey === t.k ? ' on' : '')}>
                <button className="ed-tn" onClick={() => setTrackKey(t.k)}>{t.l}{keysT.length ? <em>{keysT.length}</em> : null}</button>
                <input className="in" type="number" step={t.step} value={+(+val).toFixed(3)} onChange={e => e.target.value !== '' && write(t.k, keysT.length ? upsertKey(keysT, lt, +e.target.value) : [{ t: 0, v: +e.target.value }], `kv-${sel.kind}-${sel.i}-${t.k}`)} />
                <button className={'ed-diamond' + (has ? ' on' : '')} title={has ? 'Remove key at playhead' : 'Add key at playhead'} onClick={() => { setTrackKey(t.k); write(t.k, has ? removeKey(keysT, keyIndexAt(keysT, lt)) : upsertKey(keysT, lt, val)); }}><Diamond size={13} /></button>
            </div>);
        })}
        {cur && <div className="ed-keylist">
            <Graph keys={keys} dur={Math.max(dur, 0.1)} def={cur.d} selI={selI} onPick={i => keys[i] && setTrackKey(cur.k)} />
            {keys.length === 0 && <p className="ed-hint">No keys: constant {cur.d}. Change the value above or press ◆ to add a key.</p>}
            {keys.map((k, i) => (<div key={i} className={'ed-krow' + (i === selI ? ' on' : '') + (i === pickedIdx ? ' picked' : '')}>
                <button className="ed-x" title="Select this key and jump to it" onClick={() => { pick(cur.k, i); setTime(Math.max(0, (sel.kind === 'scene' ? 0 : layer.start) + k.t)); }}><Crosshair size={12} /></button>
                <input className="in" type="number" step="0.05" value={k.t} title="time (s)" onChange={e => e.target.value !== '' && write(cur.k, patchKey(keys, i, { t: Math.max(0, +e.target.value) }), `kt-${cur.k}-${i}`)} />
                <input className="in" type="number" step={cur.step} value={k.v} title="value" onChange={e => e.target.value !== '' && write(cur.k, patchKey(keys, i, { v: +e.target.value }), `kvv-${cur.k}-${i}`)} />
                <select className="in" value={k.ease ?? ''} title="easing into this key" onChange={e => write(cur.k, patchKey(keys, i, { ease: e.target.value }))}>{['', ...EASES.filter(x => x !== 'linear')].map(x => <option key={x} value={x}>{x || 'linear'}</option>)}</select>
                <button className="ed-x" title="Delete this key" onClick={() => { write(cur.k, removeKey(keys, i)); if (i === pickedIdx) setSelKey(null); }}><Trash2 size={12} /></button>
            </div>))}
            {keys.length > 0 && <button className="btn ghost sm" onClick={() => { write(cur.k, []); setSelKey(null); }}>Clear track</button>}
        </div>}
    </div>);
}

/** Camera options: what it moves, and whether a rotated picture is zoomed in to hide the black corners. */
function CameraOptions({ project, commit }) {
    const sc = project.scene ?? {}, legacy = cameraLegacy(project);
    const setS = (k, v) => commit(d => { d.scene = d.scene ?? {}; d.scene[k] = v; }, `scene-${k}`);
    return (<>
        <div className="ed-field"><label>Camera moves</label><select className="in" value={legacy ? 'layers' : 'all'} onChange={e => setS('target', e.target.value)}>
            <option value="all">Whole screen (everything)</option><option value="layers">Only layers marked “Follows camera”</option></select></div>
        <div className="ed-field"><label>Fill screen when rotated</label><input type="checkbox" checked={!!sc.cover} onChange={e => setS('cover', e.target.checked)} /></div>
    </>);
}

/** One-click camera moves: no numbers to type. Each button adds keyframes at the playhead. */
function CameraMoves({ project, time, commit }) {
    const [len, setLen] = useState(1), [str, setStr] = useState(1);
    return (<div className="ed-kf">
        <h5>Quick moves <small>(starts at the playhead {time.toFixed(2)}s)</small></h5>
        <div className="ed-field"><label>Takes (seconds)</label><Num v={len} min={0.2} max={30} step={0.1} onChange={v => setLen(Math.max(0.1, v))} /></div>
        <div className="ed-field"><label>Strength</label><select className="in" value={str} onChange={e => setStr(+e.target.value)}>{STRENGTHS.map(([n, v]) => <option key={n} value={v}>{n}</option>)}</select></div>
        <div className="ed-chips">{CAM_MOVES.map(([id, label]) => <button key={id} className="cat" onClick={() => commit(d => addCamMove(d, id, time, len, str, project.width, project.height))}>{label}</button>)}</div>
        <p className="ed-hint">Press a button to add the move at the playhead. Press several in a row for a longer path (move the playhead between them). Fine-tune by dragging the picture in the preview.</p>
    </div>);
}

export default function Inspector({ project, sel, setSel, time, setTime, commit, trackKey, setTrackKey, selKey, setSelKey, slotCount, onSavePreset }) {
    const layer = getLayer(project, sel);
    const kind = sel?.kind;

    if (kind === 'audio') return <div><h4>Music</h4><p className="ed-hint">Volume, fades, trim and beats are in the <b>Audio</b> tab on the left. Drag the green clip on the timeline to move it; drag its edges to trim.</p></div>;
    if (!sel || !layer) return <Global project={project} commit={commit} time={time} setTime={setTime} trackKey={trackKey} setTrackKey={setTrackKey} selKey={selKey} setSelKey={setSelKey} />;
    if (kind === 'scene') return (<div><h4>Camera</h4><p className="ed-hint">Zoom, move left / right / up / down and rotate. Times here are absolute video seconds.</p>
        <CameraOptions project={project} commit={commit} />
        <CameraMoves project={project} time={time} commit={commit} />
        <Keyframes sel={sel} layer={layer} tracksDef={SCENE_TRACKS} time={time} setTime={setTime} trackKey={trackKey} setTrackKey={setTrackKey} selKey={selKey} setSelKey={setSelKey} commit={commit} dur={project.duration} /></div>);

    const set = (path, value) => commit(d => { setPath(getLayer(d, sel), path, value, DEFAULT_NESTED); }, `f-${kind}-${sel.i}-${path}`);
    const isFx = kind === 'effect';
    const fields = isFx ? (FX_FIELDS[layer.type] ?? []) : FIELDS[kind] ?? [];
    const dur = isFx ? layer.duration : layer.end - layer.start;
    return (<div>
        <div className="ed-head"><h4>{KINDS[kind].label}{layer.id ? ` · ${layer.id}` : ''}</h4>
            <div>
                <button className="ed-x" title="Save as my preset" onClick={() => onSavePreset(kind, layer)}><BookmarkPlus size={14} /></button>
                <button className="ed-x" title="Duplicate" onClick={() => commit(d => { const i = duplicateLayer(d, kind, sel.i); setSel({ kind, i }); })}><Copy size={14} /></button>
                <button className="ed-x" title="Delete" onClick={() => { commit(d => removeLayer(d, kind, sel.i)); setSel(null); }}><Trash2 size={14} /></button></div></div>
        {isFx && <div className="ed-field"><label>Type</label><select className="in" value={layer.type} onChange={e => set('type', e.target.value)}>{FX_TYPES.map(t => <option key={t}>{t}</option>)}</select></div>}
        {!isFx && <>
            <div className="ed-field"><label>Start (s)</label><Num v={layer.start} min={0} max={project.duration} step={0.05} onChange={v => commit(d => { const l = getLayer(d, sel), len = l.end - l.start; l.start = v; l.end = +(v + len).toFixed(3); }, `st-${kind}-${sel.i}`)} /></div>
            <div className="ed-field"><label>End (s)</label><Num v={layer.end} min={0} max={project.duration + 5} step={0.05} onChange={v => set('end', Math.max(layer.start + 0.05, v))} /></div></>}
        {!isFx && kind !== 'sound' && <div className="ed-field"><label>Layer order <small>(front = on top)</small></label>
            <div className="ed-kbar">
                <button className="ed-ib" title="Bring to front" onClick={() => commit(d => moveZ(d, kind, sel.i, 'front'))}><ChevronsUp size={14} /></button>
                <button className="ed-ib" title="Bring forward (over the next layer on screen)" onClick={() => commit(d => moveZ(d, kind, sel.i, 'forward'))}><ArrowUp size={14} /></button>
                <button className="ed-ib" title="Send backward (under the previous layer on screen)" onClick={() => commit(d => moveZ(d, kind, sel.i, 'backward'))}><ArrowDown size={14} /></button>
                <button className="ed-ib" title="Send to back" onClick={() => commit(d => moveZ(d, kind, sel.i, 'back'))}><ChevronsDown size={14} /></button>
                <input className="in" type="number" step="1" title="z value: higher = in front. 100 and above is drawn over effects, vignette and grain." value={zOf(layer, kind)} onChange={e => e.target.value !== '' && commit(d => setZ(d, kind, sel.i, +e.target.value), `z-${kind}-${sel.i}`)} />
            </div></div>}
        {fields.filter(f => !(f.p === 'behind')).map(f => <Field key={f.p} f={f} layer={layer} set={set} slots={slotCount} />)}
        {!isFx && KINDS[kind].tracks.length > 0 && <Keyframes sel={sel} layer={layer} tracksDef={KINDS[kind].tracks} time={time} setTime={setTime} trackKey={trackKey} setTrackKey={setTrackKey} selKey={selKey} setSelKey={setSelKey} commit={commit} dur={dur} />}
        {isFx && <div className="ed-field"><label>Trigger</label><select className="in" value={layer.trigger ?? 'time'} onChange={e => set('trigger', e.target.value)}><option value="time">at start time</option><option value="beat">on every beat</option></select></div>}
    </div>);
}

const BG_DEFAULTS = {
    solid: { type: 'solid', color: '#111827' },
    linear: { type: 'linear', from: '#1e1b4b', to: '#8B5CF6', angle: 180 },
    radial: { type: 'radial', inner: '#8B5CF6', outer: '#1e1b4b', cx: 0.5, cy: 0.4, radius: 0.8 },
};

function Global({ project: p, commit, time, setTime, trackKey, setTrackKey, selKey, setSelKey }) {
    const bg = p.background;
    const setP = (path, v) => commit(d => setPath(d, path, v), `g-${path}`);
    return (<div>
        <h4>Project</h4>
        <div className="ed-field"><label>Duration (s)</label><Num v={p.duration} min={1} max={600} step={0.1} onChange={v => setP('duration', Math.max(1, v))} /></div>
        <div className="ed-field"><label>Frame rate</label><select className="in" value={p.fps} onChange={e => setP('fps', +e.target.value)}>{[24, 30, 60].map(f => <option key={f}>{f}</option>)}</select></div>
        <h4>Background</h4>
        <div className="ed-field"><label>Type</label><select className="in" value={bg ? (bg.type ?? 'radial') : 'none'} onChange={e => commit(d => { const v = e.target.value; if (v === 'none') delete d.background; else d.background = BG_DEFAULTS[v]; })}>
            <option value="none">none (black)</option><option value="solid">solid colour</option><option value="linear">linear gradient</option><option value="radial">radial gradient</option></select></div>
        {bg?.type === 'solid' && <div className="ed-field"><label>Colour</label><input type="color" value={hex(bg.color)} onChange={e => setP('background.color', e.target.value)} /></div>}
        {bg?.type === 'linear' && <>
            <div className="ed-field"><label>From</label><input type="color" value={hex(bg.from)} onChange={e => setP('background.from', e.target.value)} /></div>
            <div className="ed-field"><label>To</label><input type="color" value={hex(bg.to)} onChange={e => setP('background.to', e.target.value)} /></div>
            <div className="ed-field"><label>Angle °</label><Num v={bg.angle ?? 180} min={0} max={360} step={1} onChange={v => setP('background.angle', v)} /></div></>}
        {bg && (bg.type ?? 'radial') === 'radial' && <>
            <div className="ed-field"><label>Inner colour</label><input type="color" value={hex(bg.inner)} onChange={e => setP('background.inner', e.target.value)} /></div>
            <div className="ed-field"><label>Outer colour</label><input type="color" value={hex(bg.outer)} onChange={e => setP('background.outer', e.target.value)} /></div>
            <div className="ed-field"><label>Centre X</label><Num v={bg.cx ?? 0.5} min={0} max={1} step={0.01} onChange={v => setP('background.cx', v)} /></div>
            <div className="ed-field"><label>Centre Y</label><Num v={bg.cy ?? 0.4} min={0} max={1} step={0.01} onChange={v => setP('background.cy', v)} /></div>
            <div className="ed-field"><label>Radius</label><Num v={bg.radius ?? 0.8} min={0.2} max={2} step={0.01} onChange={v => setP('background.radius', v)} /></div></>}
        <h4>Colour grade</h4>
        <div className="ed-chips">{GRADES.map(([n, v]) => <button key={n} className={'cat' + ((p.grade ?? '') === v ? ' on' : '')} onClick={() => setP('grade', v)}>{n}</button>)}</div>
        <div className="ed-field"><label>Custom CSS filter</label><input className="in" value={p.grade ?? ''} onChange={e => setP('grade', e.target.value)} /></div>
        <div className="ed-field"><label>Vignette</label><Num v={p.vignette ?? 0.55} min={0} max={1} step={0.01} onChange={v => setP('vignette', v)} /></div>
        <div className="ed-field"><label>Film grain</label><input type="checkbox" checked={p.grain !== 0} onChange={e => setP('grain', e.target.checked ? 1 : 0)} /></div>
        <h4>Camera</h4>
        <CameraOptions project={p} commit={commit} />
        <CameraMoves project={p} time={time} commit={commit} />
        <Keyframes sel={{ kind: 'scene', i: 0 }} layer={p.scene ?? {}} tracksDef={SCENE_TRACKS} time={time} setTime={setTime} trackKey={trackKey} setTrackKey={setTrackKey} selKey={selKey} setSelKey={setSelKey} commit={commit} dur={p.duration} />
    </div>);
}
