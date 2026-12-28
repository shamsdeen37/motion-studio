import { useState } from 'react';
import { GRADES } from './schema';
import { TRANSITIONS } from './transitions';
import LookPicker from './LookPicker';
import FxThumb from './FxThumb';
import TransitionThumb from './TransitionThumb';

export const FX_MIME = 'application/x-motionstudio-fx';
// E(id, icon, name, category, fx). `id` is unique (drag & drop and "add" look the effect up by id); `fx.type` is what the engine draws.
// Sizes: the older effects (shake, blur, pixelate, glitch...) use pixels of a 1080-wide video. The newer ones use fractions of the frame (0.03 = 3% of the width).
const E = (id, icon, name, cat, fx) => ({ id, icon, name, cat, fx: { type: id, ...fx } });
const V = (id, type, icon, name, cat, fx) => ({ id, icon, name, cat, fx: { type, ...fx } }); // a variant: same engine type, different look
export const FX_CATS = [['all', 'All'], ['camera', 'Camera'], ['glitch', 'Glitch'], ['color', 'Colour'], ['light', 'Light'], ['blur', 'Blur'], ['fun', 'Fun'], ['film', 'Film']];
export const EFFECTS = [
    V('v2-aqua','tint','◈','Aqua atmosphere','color',{duration:1.8,intensity:.52,color:'#4ce2c9',blend:'soft-light',curve:'bell'}),
    V('v2-amber','leak','☼','Amber flare','light',{duration:.85,intensity:.65,color:'#ffaf76',angle:28,curve:'bell'}),
    V('v2-pulse','chroma','◫','Chromatic pulse','glitch',{duration:.4,intensity:.8,amount:.013,angle:35,curve:'pulse'}),
    V('v2-vertical','motionblur','↕','Vertical speed','blur',{duration:.48,intensity:.84,amount:.055,angle:90,curve:'bell'}),
    V('v2-night','vignette','◉','Night focus','film',{duration:2,intensity:.6,amount:.35,curve:'bell'}),
    V('v2-horizon','drift','↗','Horizon drift','camera',{duration:2.4,intensity:.8,amount:.12,pan:.045,hold:true}),
    V('ms-silk','wave','≈','Silk ripple','glitch',{duration:1.3,intensity:.65,amount:.014,curve:'bell'}),
    V('ms-rows','hslice','▤','Six strip break','glitch',{duration:.42,intensity:.85,count:6,curve:'pulse'}),
    V('ms-lens','zoomblur','◎','Lens rush','blur',{duration:.55,intensity:.85,amount:.31,curve:'decay'}),
    V('ms-air','glow','☼','Soft bloom','light',{duration:2.3,intensity:.75,amount:.045,alpha:.52,curve:'bell'}),
    V('ms-dust','sparkle','✦','Silver dust','fun',{duration:2.5,intensity:.85,count:55,color:'#dcecff',size:.014,seed:22}),
    V('ms-brass','sparkle','✧','Brass glints','fun',{duration:1.4,intensity:.9,count:13,color:'#e8b270',size:.045,seed:15}),
    V('ms-breath','zoom','⊕','Slow breath','camera',{duration:2.8,intensity:1,amount:.095,curve:'bell'}),
    V('ms-kick','shake','≋','Beat kick','camera',{duration:.19,intensity:1,amount:23,rotate:1.1,cover:true,curve:'decay'}),
    // ---- camera
    E('shake', '≋', 'Shake', 'camera', { duration: 0.35, intensity: 1.2, cover: true }),
    V('earthquake', 'shake', '⌇', 'Earthquake', 'camera', { duration: 0.7, intensity: 1.3, amount: 70, rotate: 3, cover: true }),
    V('handheld', 'shake', '✋', 'Handheld', 'camera', { duration: 2, intensity: 1, amount: 9, rotate: 0.5, curve: 'flat', cover: true }),
    E('zoom', '⊕', 'Zoom punch', 'camera', { duration: 0.4, intensity: 1, amount: 0.25, curve: 'pulse' }),
    V('zoom-out', 'zoom', '⊖', 'Zoom out', 'camera', { duration: 0.5, intensity: 1, amount: -0.2, curve: 'pulse' }),
    V('slam', 'zoom', '⬤', 'Slam in', 'camera', { duration: 0.35, intensity: 1, amount: 0.4, curve: 'decay' }),
    V('dolly', 'zoom', '⇲', 'Dolly in', 'camera', { duration: 1.5, intensity: 1, amount: 0.3, curve: 'attack', hold: true }),
    E('heartbeat', '♥', 'Heartbeat', 'camera', { duration: 1, amount: 0.12 }),
    E('whip', '⤺', 'Whip', 'camera', { duration: 0.5, angle: 6, intensity: 1 }),
    E('swing', '⟲', 'Swing', 'camera', { duration: 1.2, intensity: 1, angle: 5, cycles: 2, curve: 'bell' }),
    E('spin', '↻', 'Spin', 'camera', { duration: 0.8, turns: 1 }),
    V('spin2', 'spin', '⟳', 'Spin ×2', 'camera', { duration: 1.2, turns: 2, direction: 'ccw' }),
    E('bounce', '⤒', 'Bounce', 'camera', { duration: 0.9, intensity: 1, amount: 0.05, cycles: 3, cover: true }),
    E('drift', '◧', 'Ken Burns', 'camera', { duration: 3, amount: 0.15, pan: 0.04, hold: true }),
    E('flip', '⇋', 'Flip', 'camera', { duration: 0.7 }),
    V('flip-v', 'flip', '⇅', 'Flip up', 'camera', { duration: 0.7, direction: 'v' }),
    E('collapse', '═', 'Collapse', 'camera', { duration: 0.5, hold: true }),
    // ---- glitch
    E('glitch', '▒', 'Glitch', 'glitch', { duration: 0.3, intensity: 1 }),
    V('glitch-heavy', 'glitch', '▓', 'Heavy glitch', 'glitch', { duration: 0.5, intensity: 1.3, slices: 14, shift: 140, maxHeight: 120 }),
    E('rgb-split', '◫', 'RGB split', 'glitch', { duration: 0.3, intensity: 1 }),
    E('chroma', '◨', 'Chroma', 'glitch', { duration: 0.6, intensity: 1, amount: 0.02, curve: 'pulse' }),
    V('chroma-v', 'chroma', '◩', 'Chroma up', 'glitch', { duration: 0.6, intensity: 1, amount: 0.02, angle: 90, curve: 'pulse' }),
    E('vhs', '📼', 'VHS', 'glitch', { duration: 1.5, intensity: 1, curve: 'hold' }),
    E('vslice', '▥', 'Slices', 'glitch', { duration: 0.5, intensity: 1, count: 6 }),
    E('hslice', '▤', 'Row slices', 'glitch', { duration: 0.5, intensity: 1, count: 8 }),
    E('pixelate', '▦', 'Pixelate', 'glitch', { duration: 0.4, intensity: 1, size: 32, curve: 'pulse' }),
    V('mosaic', 'pixelate', '▩', 'Mosaic', 'glitch', { duration: 0.6, intensity: 1, size: 80, curve: 'pulse' }),
    E('wave', '≈', 'Wave', 'glitch', { duration: 1, intensity: 1, amount: 0.03, curve: 'bell' }),
    E('flicker', '☇', 'Flicker', 'glitch', { duration: 1, intensity: 1, curve: 'flat' }),
    E('strobe', '✺', 'Strobe', 'glitch', { duration: 1, intensity: 1, rate: 3, curve: 'flat' }),
    // ---- colour
    E('tint', '◐', 'Colour tint', 'color', { duration: 1, intensity: 0.6, color: '#ff3366', blend: 'overlay', curve: 'hold' }),
    V('tint-warm', 'tint', '☀', 'Warm', 'color', { duration: 1.5, intensity: 0.7, color: '#ff8a3d', blend: 'soft-light', curve: 'hold' }),
    V('tint-cool', 'tint', '❄', 'Cool', 'color', { duration: 1.5, intensity: 0.7, color: '#3d8bff', blend: 'soft-light', curve: 'hold' }),
    V('tint-green', 'tint', '☘', 'Matrix', 'color', { duration: 1.5, intensity: 0.6, color: '#00ff66', blend: 'overlay', curve: 'hold' }),
    V('bw', 'filter', '◑', 'Black & white', 'color', { duration: 1.5, intensity: 1, mode: 'grayscale', curve: 'hold' }),
    V('sepia', 'filter', '☕', 'Sepia', 'color', { duration: 1.5, intensity: 1, mode: 'sepia', curve: 'hold' }),
    V('invert', 'filter', '◒', 'Invert', 'color', { duration: 0.6, intensity: 1, mode: 'invert', curve: 'hold' }),
    V('rainbow', 'filter', '🌈', 'Rainbow', 'color', { duration: 2, intensity: 0.9, mode: 'hue', curve: 'hold' }),
    V('vivid', 'filter', '✿', 'Vivid', 'color', { duration: 1.5, intensity: 1, mode: 'vivid', curve: 'hold' }),
    V('duotone', 'filter', '◭', 'Duotone', 'color', { duration: 1.5, intensity: 1, mode: 'duotone', curve: 'hold' }),
    V('night', 'filter', '☾', 'Night', 'color', { duration: 1.5, intensity: 1, mode: 'dark', color: '#0a1a5a', curve: 'hold' }),
    // ---- light
    E('flash', '⚡', 'Flash', 'light', { duration: 0.18, color: '#ffffff', intensity: 0.9 }),
    V('flash-red', 'flash', '⚠', 'Red flash', 'light', { duration: 0.25, color: '#ff2a2a', intensity: 0.8 }),
    E('spotlight', '◎', 'Spotlight', 'light', { duration: 1.5, intensity: 0.8 }),
    E('glow', '✧', 'Glow', 'light', { duration: 1.5, intensity: 1, amount: 0.03, curve: 'hold' }),
    V('dream', 'glow', '☁', 'Dream', 'light', { duration: 2, intensity: 1, amount: 0.07, alpha: 0.9, curve: 'hold' }),
    E('leak', '☄', 'Light leak', 'light', { duration: 1.5, intensity: 1, curve: 'hold' }),
    E('vignette', '◉', 'Vignette', 'light', { duration: 2, intensity: 1, curve: 'hold' }),
    E('fade', '◑', 'Fade out', 'light', { duration: 0.8, hold: true }),
    V('fade-in', 'fade', '◐', 'Fade in', 'light', { duration: 0.8, mode: 'in' }),
    V('fade-white', 'fade', '○', 'Fade white', 'light', { duration: 0.8, color: '#ffffff', hold: true }),
    // ---- blur
    E('blur', '◌', 'Blur', 'blur', { duration: 0.5, intensity: 1, amount: 16, curve: 'pulse' }),
    V('blur-heavy', 'blur', '●', 'Heavy blur', 'blur', { duration: 1, intensity: 1, amount: 40, curve: 'pulse' }),
    E('zoomblur', '✷', 'Zoom blur', 'blur', { duration: 0.5, intensity: 1, amount: 0.2, curve: 'pulse' }),
    E('motionblur', '⇶', 'Motion blur', 'blur', { duration: 0.5, intensity: 1, amount: 0.06, angle: 0, curve: 'pulse' }),
    V('motionblur-v', 'motionblur', '⇵', 'Motion blur up', 'blur', { duration: 0.5, intensity: 1, amount: 0.06, angle: 90, curve: 'pulse' }),
    // ---- fun
    E('sparkle', '✦', 'Sparkle', 'fun', { duration: 1.5, intensity: 1, count: 28 }),
    V('sparkle-gold', 'sparkle', '★', 'Gold sparkle', 'fun', { duration: 2, intensity: 1, count: 40, color: '#ffd76a', size: 0.035, seed: 7 }),
    E('confetti', '🎉', 'Confetti', 'fun', { duration: 2.2, intensity: 1, count: 80 }),
    // ---- film
    E('scanlines', '☰', 'Scanlines', 'film', { duration: 1.5, intensity: 1, curve: 'hold' }),
    E('letterbox', '▬', 'Cinema bars', 'film', { duration: 2, intensity: 1, bar: 0.12, curve: 'hold' }),
    E('filmgrain', '▨', 'Film grain', 'film', { duration: 2, intensity: 1, curve: 'hold' }),
    E('iris', '◍', 'Iris out', 'film', { duration: 0.9, hold: true }),
    V('iris-in', 'iris', '◌', 'Iris in', 'film', { duration: 0.9, mode: 'in' }),
    E('curtain', '▮', 'Curtain', 'film', { duration: 1, intensity: 1, curve: 'bell' }),
    E('mirror', '◧', 'Mirror', 'film', { duration: 1.5, intensity: 1, mode: 'h', curve: 'hold' }),
    V('mirror-v', 'mirror', '⬓', 'Mirror down', 'film', { duration: 1.5, intensity: 1, mode: 'v', curve: 'hold' }),
    V('kaleido', 'mirror', '❖', 'Kaleidoscope', 'film', { duration: 1.5, intensity: 1, mode: 'quad', curve: 'hold' }),
];

// touch screens: a draggable button swallows the swipe, so the list would not scroll
const canDrag = () => typeof window === 'undefined' || !window.matchMedia?.('(pointer: coarse)').matches;

function Card({ type, id, icon, name, title, on, onClick, thumb }) {
    return <button className={'ed-fx' + (on ? ' on' : '')} draggable={canDrag()} title={title} onClick={onClick}
        onDragStart={e => { e.dataTransfer.setData(FX_MIME, JSON.stringify({ type, id })); e.dataTransfer.effectAllowed = 'copy'; }}>
        {thumb ?? <i aria-hidden="true">{icon}</i>}<span>{name}</span></button>;
}

const WHERE = [['playhead', 'At the playhead'], ['starts', 'Start of clip'], ['ends', 'End of clip']];

/** mode 'effects' = the Effects tab on its own; otherwise the Transitions tab (Transitions + Filters). hasClip: a clip is selected, so "start / end of clip" make sense. */
export default function FxPanel({ trialBar,cancel,mode, hasClip, cut, dur, setDur, onTransition, onAll, onRemove, onEffect, onGrade, photo, nextPhoto, layer, onLook }) {
    const effectsOnly = mode === 'effects';
    const [all, setAll] = useState(false), [view, setView] = useState('tx'), [cat, setCat] = useState('all');
    const [where, setWhere] = useState('playhead');
    const place = hasClip ? where : 'playhead';
    const [search,setSearch]=useState('');
    const shown=EFFECTS.filter(x=>(cat==='all'||x.cat===cat)&&[x.name,x.cat,x.fx.type].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
    return (<>
        {!effectsOnly && <div className="ed-subtabs">{[['tx', 'Transitions'], ['grade', 'Filters']].map(([id, n]) => <button key={id} className={view === id ? 'on' : ''} onClick={() => setView(id)}>{n}</button>)}</div>}
        {!effectsOnly && view === 'tx' && <>
        <p className="ed-hint">{cut ? 'Cut selected. Pick a transition for it.' : 'Drag one onto a ◇ between two photos, or select a photo and click one.'}</p>
        <div className="ed-fxgrid">{TRANSITIONS.map(t => <Card key={t.id} type="tx" id={t.id} icon={t.icon} name={t.name} title={t.desc} on={cut?.id === t.id} thumb={<TransitionThumb id={t.id} from={photo} to={nextPhoto} />} onClick={() => onTransition(t.id, all)} />)}</div>
        <label className="ed-field">Length {dur.toFixed(1)}s<input type="range" min={0.2} max={1.5} step={0.1} value={dur} onChange={e => setDur(+e.target.value)} /></label>
        <label className="ed-hint"><input type="checkbox" checked={all} onChange={e => { setAll(e.target.checked); if (e.target.checked && cut?.id) onTransition(cut.id, true); }} /> Clicking applies to every cut</label>
        <div className="ed-kbar">
            <button className="ed-ib" disabled={!cut?.id} onClick={onRemove}>Remove transition</button>
            <button className="ed-ib" onClick={() => onAll(null)}>Remove all</button>
        </div>
        </>}
        {effectsOnly && <>
        {trialBar}
        <p className="ed-hint">Try a look, then Apply to keep it. Drag to place directly.</p>
        <div className="ed-chips">{(hasClip ? WHERE : WHERE.slice(0, 1)).map(([v, n]) => <button key={v} className={place === v ? 'on' : ''} onClick={() => {cancel();setWhere(v)}}>{n}</button>)}</div>
        <input className="in" type="search" aria-label="Search effects" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search effects"/>
        {!shown.length&&<p role="status">No matches in this category.</p>}
        <div className="ed-chips" role="tablist">{FX_CATS.map(([id, n]) => <button key={id} role="tab" aria-selected={cat === id} className={cat === id ? 'on' : ''} onClick={() => setCat(id)}>{n}</button>)}</div>
        <div className="ed-fxgrid">{shown.map(x => <Card key={x.id} type="fx" id={x.id} icon={x.icon} name={x.name} thumb={photo ? <FxThumb photo={photo} fx={x.fx} icon={x.icon} /> : undefined} onClick={() => onEffect(x,place)}  />)}</div>
        </>}
        {!effectsOnly && view === 'grade' && <>
        <p className="ed-hint">Applies to the selected photos, or all photos if none are selected.</p>
        {onLook ? <LookPicker photo={photo} layer={layer} onPick={onLook} />
            : <div className="ed-fxgrid">{GRADES.map(([name], n) => <Card key={name} type="grade" id={n} icon="◍" name={name} onClick={() => onGrade(n)} />)}</div>}
        </>}
    </>);
}
