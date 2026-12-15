import { useState } from 'react';
import { EFFECT_PRESETS } from './presets';
import { applyGrade, placeEffect } from './transitions';

const FILTERS = [['Original', ''], ['Black & white', 'grayscale(1) contrast(1.15)'], ['Noir', 'grayscale(1) contrast(1.5) brightness(0.9)'], ['Sepia', 'sepia(0.85)'], ['Vintage', 'sepia(0.35) contrast(0.95) saturate(0.85) brightness(1.05)'],
    ['Warm', 'contrast(1.05) saturate(1.1) sepia(0.15)'], ['Cool', 'contrast(1.05) saturate(1.05) hue-rotate(-12deg)'], ['Vivid', 'contrast(1.1) saturate(1.4)'], ['Faded', 'contrast(0.9) saturate(0.8) brightness(1.08)'],
    ['Dramatic', 'contrast(1.3) saturate(0.9) brightness(0.95)'], ['Sunset', 'sepia(0.3) saturate(1.5) hue-rotate(-10deg)'], ['Neon', 'saturate(2) contrast(1.2) hue-rotate(20deg)'], ['Dreamy', 'brightness(1.1) contrast(0.9) saturate(1.2) blur(0.6px)']];
const WHERE = [['playhead', 'At the playhead'], ['starts', 'Start of clip'], ['ends', 'End of clip']];

/** Phone sheet: colour filters (black & white, sepia…) and effects (glitch, shake, flash…). Filters go on the selected clips, or on every clip if none is selected. */
export default function FilterSheet({ items, current, time, commit, onPreview, onDone }) {
    const [tab, setTab] = useState('filters'), [where, setWhere] = useState(items.length ? 'starts' : 'playhead');
    const chip = (key, label, on, onClick) => <button key={key} className={'ts-chip' + (on ? ' on' : '')} onClick={onClick}>{label}</button>;
    const addFx = (fx) => { commit(d => { placeEffect(d, { ...fx }, where, time, items); }); onPreview?.(where); };
    return (<div className="ed-tsheet" role="dialog" aria-label="Filters and effects">
        <div className="ts-head"><div className="ts-tabs">{chip('filters', 'Filters', tab === 'filters', () => setTab('filters'))}{chip('fx', 'Effects', tab === 'fx', () => setTab('fx'))}</div><button className="ts-done" onClick={onDone} aria-label="Done">✓</button></div>
        <div className="ts-body">
            {tab === 'filters' && <>
                <p className="ts-h">{items.length ? 'On the selected clip' : 'On every clip (select a clip to change just that one)'}</p>
                <div className="ts-list">{FILTERS.map(([n, f]) => chip(n, n, (current ?? '') === f, () => commit(d => { applyGrade(d, items, f); })))}</div>
            </>}
            {tab === 'fx' && <>
                <p className="ts-h">Add effect</p>
                <div className="ts-list">{(items.length ? WHERE : WHERE.slice(0, 1)).map(([v, n]) => chip(v, n, where === v, () => setWhere(v)))}</div>
                <div className="ts-list">{EFFECT_PRESETS.map(p => chip(p.name, p.name, false, () => addFx(p.fx)))}</div>
            </>}
        </div>
    </div>);
}
