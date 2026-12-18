import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { KINDS } from './schema';
import { addLayer, buildRows, getLayer } from './ops';
import { EFFECT_PRESETS, MINIS, applyMotion, insertBundle, insertUserPreset, motionsFor } from './presets';
import { MotionTile } from './MotionThumb';
import { lookOf } from './motionPreview';

export function LayerList({ project, sel, setSel, time, commit }) {
    const rows = buildRows(project);
    return (<div>
        <div className="ed-chips">
            {['text', 'shape', 'image', 'line', 'sticker', 'effect'].map(k => <button key={k} className="cat" onClick={() => commit(d => { const i = addLayer(d, k, +time.toFixed(2)); setSel({ kind: k, i }); })}><Plus size={11} /> {KINDS[k].label}</button>)}
        </div>
        <div className="ed-layers">{rows.map(r => (
            <button key={r.kind + r.i} className={'ed-lrow' + (sel && sel.kind === r.kind && sel.i === r.i ? ' on' : '')} onClick={() => setSel({ kind: r.kind, i: r.i })}>
                <i style={{ background: r.kind === 'scene' ? '#64748b' : KINDS[r.kind].color }} /><span>{r.label}</span><small>{r.start.toFixed(1)}–{r.end.toFixed(1)}s</small>
            </button>))}</div>
    </div>);
}

export function PresetPanel({ project, sel, time, commit, setSel, userPresets, setUserPresets, photo, onPreview }) {
    const [tab, setTab] = useState('mini');
    const t = +time.toFixed(2), W = project.width, H = project.height;
    const layerKinds = ['image', 'text', 'line', 'sticker', 'shape'];
    const target = sel && layerKinds.includes(sel.kind) ? sel : null;
    return (<div>
        <div className="ed-chips">{[['mini', 'Mini templates'], ['motion', 'Motions'], ['fx', 'Effects'], ['mine', 'My presets']].map(([id, n]) => <button key={id} className={'cat' + (tab === id ? ' on' : '')} onClick={() => setTab(id)}>{n}</button>)}</div>
        <p className="ed-hint">Inserted at the playhead ({t.toFixed(2)}s).</p>

        {tab === 'mini' && MINIS.map(m => (<button key={m.id} className="ed-preset" onClick={() => commit(d => insertBundle(d, m.make(t, W, H), t))}><b>{m.name}</b><small>{m.desc}</small></button>))}

        {tab === 'motion' && <>
            <p className="ed-hint">{target ? `Applies to the selected ${KINDS[target.kind].label.toLowerCase()} layer and replaces the tracks it animates.` : 'Select a layer on the timeline first.'}</p>
            {target && (() => { const tl = getLayer(project, target); return <div className="mt-grid">{motionsFor(target.kind).map(m => <MotionTile key={m.id} name={m.name} kind={target.kind} motion={m} photo={photo} text={tl?.text} look={lookOf(tl)} on={tl?.motionId === m.id} onClick={() => { commit(d => applyMotion(d[KINDS[target.kind].list][target.i], target.kind, m, W, H)); onPreview?.(m.id === 'fade-out' || m.id === 'wipe-out' || m.id === 'line-erase' ? 'ends' : 'starts'); }}/>)}</div>; })()}
        </>}

        {tab === 'fx' && EFFECT_PRESETS.map(p => (<button key={p.name} className="ed-preset" onClick={() => commit(d => { (d.effects = d.effects ?? []).push({ ...p.fx, start: t }); setSel({ kind: 'effect', i: d.effects.length - 1 }); })}><b>{p.name}</b></button>))}

        {tab === 'mine' && <>
            {userPresets.length === 0 && <p className="ed-hint">Select a layer and press the bookmark button in the inspector to save it here.</p>}
            {userPresets.map(p => (<div key={p.id} className="ed-preset row">
                <button onClick={() => commit(d => insertUserPreset(d, p, t, KINDS[p.kind].list))}><b>{p.name}</b><small>{KINDS[p.kind].label}</small></button>
                <button className="ed-x" onClick={() => setUserPresets(userPresets.filter(x => x.id !== p.id))}><Trash2 size={12} /></button></div>))}
        </>}
    </div>);
}

const QUICK = ['pop', 'slide-up', 'fade-in', 'punch', 'drop', 'spin-in', 'rise', 'wipe-in', 'wipe-out', 'line-draw', 'line-sweep', 'fade-out'];
/** CapCut-style contextual bar under the preview: one-tap animations for the selected element. */
export function QuickBar({ project, sel, commit, onSplit, onDuplicate, onDelete, onPreview }) {
    const layer = getLayer(project, sel);
    if (!sel || !layer || sel.kind === 'scene' || sel.kind === 'audio')
        return <div className="ed-quick"><span className="ed-hint">Click an element in the video or the timeline. Drag to move · corner handle to resize · round handle to rotate · double-click text to retype.</span></div>;
    const kind = sel.kind, list = KINDS[kind].list;
    const motions = kind === 'effect' ? [] : motionsFor(kind).filter(m => QUICK.includes(m.id));
    return (<div className="ed-quick">
        <b style={{ color: KINDS[kind].color }}>{KINDS[kind].label}</b>
        {kind !== 'effect' && <button className="cat" onClick={onSplit}>Split</button>}
        <button className="cat" onClick={onDuplicate}>Duplicate</button>
        <button className="cat" onClick={onDelete}>Delete</button>
        {motions.length > 0 && <span className="ed-sep" />}
        {motions.map(m => <button key={m.id} className={'cat' + (layer.motionId === m.id ? ' on' : '')} onClick={() => { commit(d => applyMotion(d[list][sel.i], kind, m, project.width, project.height)); onPreview?.(m.id === 'fade-out' || m.id === 'wipe-out' ? 'ends' : 'starts'); }}>{m.name}</button>)}
    </div>);
}
