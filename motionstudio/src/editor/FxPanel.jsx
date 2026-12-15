import { useState } from 'react';
import { GRADES } from './schema';
import { TRANSITIONS } from './transitions';
import LookPicker from './LookPicker';
import FxThumb from './FxThumb';

export const FX_MIME = 'application/x-motionstudio-fx';
const E = (id, icon, name, fx) => ({ id, icon, name, fx: { type: id, ...fx } });
export const EFFECTS = [
    E('flash', '⚡', 'Flash', { duration: 0.18, color: '#ffffff', intensity: 0.9 }),
    E('shake', '≋', 'Shake', { duration: 0.35, intensity: 1.2 }),
    E('rgb-split', '◫', 'RGB split', { duration: 0.3, intensity: 1 }),
    E('glitch', '▒', 'Glitch', { duration: 0.3, intensity: 1 }),
    E('whip', '⤺', 'Whip', { duration: 0.5, angle: 6, intensity: 1 }),
    E('fade', '◑', 'Fade', { duration: 0.8 }),
    E('vslice', '▥', 'Slices', { duration: 0.5, intensity: 1, count: 6 }),
    E('spotlight', '◎', 'Spotlight', { duration: 1.5, intensity: 0.8 }),
    E('zoom', '⊕', 'Zoom punch', { duration: 0.4, intensity: 1, amount: 0.25, curve: 'pulse' }),
    E('blur', '◌', 'Blur', { duration: 0.5, intensity: 1, amount: 16, curve: 'pulse' }),
    E('pixelate', '▦', 'Pixelate', { duration: 0.4, intensity: 1, size: 32, curve: 'pulse' }),
    E('scanlines', '☰', 'Scanlines', { duration: 1.5, intensity: 1, curve: 'hold' }),
    E('letterbox', '▬', 'Cinema bars', { duration: 2, intensity: 1, bar: 0.12, curve: 'hold' }),
    E('tint', '◐', 'Colour tint', { duration: 1, intensity: 0.6, color: '#ff3366', blend: 'overlay', curve: 'hold' }),
    E('collapse', '═', 'Collapse', { duration: 0.5 }),
];

// touch screens: a draggable button swallows the swipe, so the list would not scroll
const canDrag = () => typeof window === 'undefined' || !window.matchMedia?.('(pointer: coarse)').matches;

function Card({ type, id, icon, name, title, on, onClick, thumb }) {
    return <button className={'ed-fx' + (on ? ' on' : '')} draggable={canDrag()} title={title} onClick={onClick}
        onDragStart={e => { e.dataTransfer.setData(FX_MIME, JSON.stringify({ type, id })); e.dataTransfer.effectAllowed = 'copy'; }}>
        {thumb ?? <i aria-hidden="true">{icon}</i>}<span>{name}</span></button>;
}

export default function FxPanel({ cut, dur, setDur, onTransition, onAll, onRemove, onEffect, onGrade, photo, layer, onLook }) {
    const [all, setAll] = useState(false), [view, setView] = useState('tx');
    return (<>
        <div className="ed-subtabs">{[['tx', 'Transitions'], ['fx', 'Effects'], ['grade', 'Filters']].map(([id, n]) => <button key={id} className={view === id ? 'on' : ''} onClick={() => setView(id)}>{n}</button>)}</div>
        {view === 'tx' && <>
        <p className="ed-hint">{cut ? 'Cut selected. Pick a transition for it.' : 'Drag one onto a ◇ between two photos, or select a photo and click one.'}</p>
        <div className="ed-fxgrid">{TRANSITIONS.map(t => <Card key={t.id} type="tx" id={t.id} icon={t.icon} name={t.name} title={t.desc} on={cut?.id === t.id} onClick={() => onTransition(t.id, all)} />)}</div>
        <label className="ed-field">Length {dur.toFixed(1)}s<input type="range" min={0.2} max={1.5} step={0.1} value={dur} onChange={e => setDur(+e.target.value)} /></label>
        <label className="ed-hint"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> Clicking applies to every cut</label>
        <div className="ed-kbar">
            <button className="ed-ib" disabled={!cut?.id} onClick={onRemove}>Remove transition</button>
            <button className="ed-ib" onClick={() => onAll(null)}>Remove all</button>
        </div>
        </>}
        {view === 'fx' && <>
        <p className="ed-hint">Click to add at the playhead, or drag onto the timeline.</p>
        <div className="ed-fxgrid">{EFFECTS.map(x => <Card key={x.id} type="fx" id={x.id} icon={x.icon} name={x.name} thumb={photo ? <FxThumb photo={photo} fx={x.fx} icon={x.icon} /> : undefined} onClick={() => onEffect(x.id)} />)}</div>
        </>}
        {view === 'grade' && <>
        <p className="ed-hint">Applies to the selected photos, or all photos if none are selected.</p>
        {onLook ? <LookPicker photo={photo} layer={layer} onPick={onLook} />
            : <div className="ed-fxgrid">{GRADES.map(([name], n) => <Card key={name} type="grade" id={n} icon="◍" name={name} onClick={() => onGrade(n)} />)}</div>}
        </>}
    </>);
}
