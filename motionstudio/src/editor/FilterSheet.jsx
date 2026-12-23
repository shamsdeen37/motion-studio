import { useMemo, useRef, useState } from 'react';
import { EFFECT_PRESETS } from './presets';
import { EFFECTS } from './FxPanel';
import { tryEffect } from './transitions';
import { applyLook } from './filters';
import LookPicker from './LookPicker';
import FxThumb from './FxThumb';

const WHERE = [['playhead', 'At the playhead'], ['starts', 'Start of clip'], ['ends', 'End of clip']];

// every effect the editor has, once: the named presets first, then the effects the presets do not already cover
const ALL_EFFECTS = [...EFFECT_PRESETS.map(p => ({ key: p.name, name: p.name, fx: p.fx, icon: '✦' })),
    ...EFFECTS.filter(e => !EFFECT_PRESETS.some(p => p.fx.type === e.fx.type)).map(e => ({ key: e.id, name: e.name, fx: e.fx, icon: e.icon }))];

/** Phone sheet: filters (live thumbnails + strength) and effects (live thumbnails). Filters go on the selected clips, or on every clip if none is selected. */
export default function FilterSheet({ items, layer, photo, time, commit, onPreview, onDone, initial = 'filters' }) {
    const [tab, setTab] = useState(initial), [where, setWhere] = useState(items.length ? 'starts' : 'playhead');
    const chip = (key, label, on, onClick) => <button key={key} className={'ts-chip' + (on ? ' on' : '')} onClick={onClick}>{label}</button>;
    const [stack, setStack] = useState(false), tried = useRef([]); // tapping effects to audition them REPLACES the last one; turn on "Stack" to layer several on purpose
    const setWhereX = (v) => { tried.current = []; setWhere(v); };
    const addFx = (fx) => { commit(d => { tried.current = tryEffect(d, fx, where, time, items, tried.current, stack); }); onPreview?.(where, fx.duration); };
    const fxs = useMemo(() => ALL_EFFECTS, []);
    return (<div className="ed-tsheet" role="dialog" aria-label="Filters and effects">
        <div className="ts-head"><div className="ts-tabs">{chip('filters', 'Filters', tab === 'filters', () => setTab('filters'))}{chip('fx', 'Effects', tab === 'fx', () => setTab('fx'))}</div><button className="ts-done" onClick={onDone} aria-label="Done">✓</button></div>
        <div className="ts-body">
            {tab === 'filters' && <>
                <p className="ts-h">{items.length ? 'On the selected clip' : 'On every clip (select a clip to change just that one)'}</p>
                <LookPicker photo={photo} layer={layer} onPick={(look, k, merge) => commit(d => { applyLook(d, items, look, k); }, merge ? 'look-k' : undefined)} />
            </>}
            {tab === 'fx' && <>
                <p className="ts-h">Add effect</p>
                <div className="ts-list">{(items.length ? WHERE : WHERE.slice(0, 1)).map(([v, n]) => chip(v, n, where === v, () => setWhereX(v)))}{chip('stack', stack ? 'Stack: on' : 'Stack: off', stack, () => { tried.current = []; setStack(s => !s); })}</div>
                <div className="lk-grid">{fxs.map(x => <button key={x.key} className="lk" onClick={() => addFx(x.fx)} aria-label={x.name} title={x.name}>
                    <span className="lk-img"><FxThumb photo={photo} fx={x.fx} icon={x.icon} /></span><span className="lk-n">{x.name}</span></button>)}</div>
            </>}
        </div>
    </div>);
}
