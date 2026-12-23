import { useState } from 'react';
import { Type, CaseSensitive, Palette, Square, SlidersHorizontal, Layers2, Sparkles, Plus, Wand2 } from 'lucide-react';
import { FONTS } from './schema';
import { MOTIONS, applyMotion, clearMotion } from './presets';
import { getLayer } from './ops';
import { MotionTile } from './MotionThumb';
import { lookOf } from './motionPreview';

const SOLID = ['#ffffff', '#000000', '#ef4444', '#f97316', '#facc15', '#22c55e', '#10b981', '#06b6d4', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#f43f5e', '#fde68a', '#a7f3d0', '#bfdbfe', '#fbcfe8', '#9ca3af', '#6b7280', '#92400e'];
const GRAD = [['#f97316', '#ec4899'], ['#facc15', '#ef4444'], ['#22d3ee', '#6366f1'], ['#a3e635', '#10b981'], ['#f472b6', '#8b5cf6'], ['#fde047', '#f97316'], ['#ffffff', '#9ca3af'], ['#38bdf8', '#e0f2fe']];
const GROUPS = [['In', ['pop', 'slide-up', 'slide-left', 'slide-right', 'drop', 'fade-in', 'punch', 'spin-in', 'zoom-in', 'elastic', 'roll-in', 'flicker']], ['Loop', ['zoom-slow', 'wobble', 'float', 'heartbeat', 'shake-loop', 'swing']], ['Out', ['fade-out', 'zoom-out', 'fall-out']]];
const TABS = [['text', 'Text', Type], ['looks', 'Styles', Wand2], ['font', 'Font', CaseSensitive], ['color', 'Color', Palette], ['border', 'Border', Square], ['style', 'Style', SlidersHorizontal], ['fx', 'Shadow', Layers2], ['anim', 'Animate', Sparkles]];
// one-tap looks: each replaces colour, outline, shadow and box together
const LOOKS = [['Clean', '#ffffff'], ['Outline', '#ffffff', { stroke: '#000000', strokeW: 8 }], ['Neon', '#ffffff', { shadow: { color: '#22d3ee', blur: 28, dx: 0, dy: 0 } }], ['Pop', '#facc15', { stroke: '#000000', strokeW: 6, shadow: { color: '#000000', blur: 0, dx: 6, dy: 6 } }], ['Label', '#000000', { box: { color: '#ffffff', pad: 20, radius: 16, alpha: 1 } }], ['Sunset', ['#f97316', '#ec4899']], ['Ice', ['#22d3ee', '#6366f1']], ['Shadow', '#ffffff', { shadow: { color: '#000000', blur: 12, dx: 0, dy: 6 } }], ['Comic', '#ffffff', { stroke: '#ef4444', strokeW: 10, shadow: { color: '#000000', blur: 0, dx: 6, dy: 6 } }], ['Retro', '#fde047', { shadow: { color: '#ec4899', blur: 0, dx: 8, dy: 8 } }], ['Glow pink', '#ffffff', { shadow: { color: '#ec4899', blur: 32, dx: 0, dy: 0 } }], ['Fire', ['#facc15', '#ef4444'], { stroke: '#450a0a', strokeW: 5 }], ['Ocean', ['#22d3ee', '#6366f1'], { stroke: '#ffffff', strokeW: 4 }], ['Gold', ['#fde68a', '#b45309'], { shadow: { color: '#000000', blur: 10, dx: 0, dy: 4 } }], ['Caption', '#ffffff', { box: { color: '#000000', pad: 20, radius: 16, alpha: 0.7 } }], ['Sticker', '#111111', { box: { color: '#ffffff', pad: 24, radius: 40, alpha: 1 } }]];
const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff');

/** Phone text editor: one tab per job, big tap targets. Everything it changes is a normal text-layer field. */
export default function TextSheet({ sel, layer, commit, onDone, onPreview, onAdd }) {
    const [tab, setTab] = useState('text');
    const set = (fn) => commit(d => { const l = getLayer(d, sel); if (l) fn(l, d); });
    const sh = layer.shadow ?? {}, fill = layer.fill ?? '#ffffff', grad = Array.isArray(fill), isOn = (a, b) => grad && fill[0] === a && fill[1] === b;
    const range = (label, value, min, max, step, onChange) => <label className="ts-r"><span>{label}<b>{Math.round(value * 100) / 100}</b></span><input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)}/></label>;
    const swatches = (cur, pick) => <div className="ts-sw">{SOLID.map(c => <button key={c} aria-label={c} className={cur === c ? 'on' : ''} style={{ background: c }} onClick={() => pick(c)}/>)}<label className="ts-pick" title="Any colour"><input type="color" value={hex(cur)} onChange={e => pick(e.target.value)}/>+</label></div>;
    // Tapping an animation applies it (replacing any other) and loops it on the main preview screen.
    const pickMotion = (m) => { set((l, d) => { l.reveal = ''; applyMotion(l, 'text', m, d.width, d.height); }); onPreview?.(m.id === 'fade-out' ? 'ends' : 'starts'); };
    const pickReveal = (v) => { set(l => { clearMotion(l, 'text'); l.reveal = v; }); if (v) onPreview?.('starts'); };
    const noMotion = !layer.motionId && !layer.reveal;
    const chip = (key, label, on, onClick, style) => <button key={key} className={'ts-chip' + (on ? ' on' : '')} style={style} onClick={onClick}>{label}</button>;

    return (<div className="ed-tsheet" role="dialog" aria-label="Edit text">
        <div className="ts-head"><div className="ts-tabs">{onAdd && <button className="ts-ic add" onClick={onAdd}><Plus size={20}/><span>Add text</span></button>}{TABS.map(([id, n, Icon]) => <button key={id} className={'ts-ic' + (tab === id ? ' on' : '')} aria-pressed={tab === id} onClick={() => setTab(id)}><Icon size={20}/><span>{n}</span></button>)}</div><button className="ts-done" onClick={onDone} aria-label="Done">✓</button></div>
        <div className="ts-body">
            {tab === 'text' && <input className="in" type="text" value={layer.text ?? ''} placeholder="Type your text" onChange={e => set(l => { l.text = e.target.value; })}/>}
            {tab === 'looks' && <div className="ts-list">{LOOKS.map(([n, fill, extra = {}]) => <button key={n} className="ts-chip" style={{ fontWeight: 900, fontSize: 18, color: Array.isArray(fill) ? fill[0] : fill, background: extra.box ? extra.box.color : '#3a3a44', textShadow: extra.shadow ? `${extra.shadow.dx}px ${extra.shadow.dy}px ${extra.shadow.blur / 3}px ${extra.shadow.color}` : undefined, WebkitTextStroke: extra.stroke ? `1px ${extra.stroke}` : undefined }} onClick={() => set(l => { delete l.shadow; delete l.box; l.strokeW = 0; Object.assign(l, JSON.parse(JSON.stringify({ fill, ...extra }))); })}>{n}</button>)}</div>}
            {tab === 'font' && <div className="ts-list">{FONTS.map(f => chip(f, f ? f.replace(/"/g, '') : 'Default', (layer.font ?? '') === f, () => set(l => { l.font = f; }), { fontFamily: f || 'Impact' }))}</div>}
            {tab === 'color' && <>
                <p className="ts-h">Solid</p>{swatches(grad ? '' : fill, c => set(l => { l.fill = c; }))}
                <p className="ts-h">Gradient</p><div className="ts-sw">{GRAD.map(([a, b]) => <button key={a + b} className={isOn(a, b) ? 'on' : ''} aria-label={`${a} to ${b}`} style={{ background: `linear-gradient(135deg,${a},${b})` }} onClick={() => set(l => { l.fill = [a, b]; })}/>)}</div>
            </>}
            {tab === 'border' && <>
                {range('Width', layer.strokeW ?? 0, 0, 40, 0.5, v => set(l => { l.strokeW = v; }))}
                <p className="ts-h">Colour</p>{swatches(layer.stroke ?? '#000000', c => set(l => { l.stroke = c; }))}
                <p className="ts-h">3D depth</p>{range('Depth', layer.extrude?.depth ?? 0, 0, 40, 1, v => set(l => { l.extrude = { color: '#000000', ...l.extrude, depth: v }; }))}
                {(layer.extrude?.depth ?? 0) > 0 && swatches(layer.extrude?.color ?? '#000000', c => set(l => { l.extrude = { ...l.extrude, color: c }; }))}
            </>}
            {tab === 'style' && <>
                {range('Size', layer.size ?? 100, 10, 400, 1, v => set(l => { l.size = v; }))}
                {range('Weight', layer.weight ?? 900, 100, 900, 100, v => set(l => { l.weight = v; }))}
                {range('Tilt', layer.rotation ?? 0, -180, 180, 1, v => set(l => { l.rotation = v; }))}
                {range('Slant', layer.skew ?? 0, -1, 1, 0.05, v => set(l => { l.skew = v; }))}
                <div className="ts-list">{chip('shake', 'Shake', !!layer.shake, () => set(l => { l.shake = !l.shake; }))}{chip('behind', 'Behind people', !!layer.behind, () => set(l => { l.behind = !l.behind; }))}</div>
            </>}
            {tab === 'fx' && <>
                <p className="ts-h">Shadow and glow</p>
                <div className="ts-list">{[['None', null], ['Soft', { color: '#000000', blur: 12, dx: 0, dy: 6 }], ['Hard', { color: '#000000', blur: 0, dx: 6, dy: 6 }], ['Glow', { color: sh.color && sh.color !== '#000000' ? sh.color : '#ffffff', blur: 28, dx: 0, dy: 0 }]].map(([n, v]) => chip(n, n, JSON.stringify(v) === JSON.stringify(layer.shadow ?? null), () => set(l => { if (v) l.shadow = { ...v }; else delete l.shadow; })))}</div>
                {layer.shadow && <>{swatches(sh.color ?? '#000000', c => set(l => { l.shadow = { ...l.shadow, color: c }; }))}
                {range('Blur', sh.blur ?? 0, 0, 60, 1, v => set(l => { l.shadow = { ...l.shadow, blur: v }; }))}
                {range('Across', sh.dx ?? 0, -40, 40, 1, v => set(l => { l.shadow = { ...l.shadow, dx: v }; }))}
                {range('Down', sh.dy ?? 0, -40, 40, 1, v => set(l => { l.shadow = { ...l.shadow, dy: v }; }))}</>}
                <p className="ts-h">Background box</p>
                <div className="ts-list">{chip('nobox', 'None', !layer.box, () => set(l => { delete l.box; }))}{chip('box', 'Box', !!layer.box, () => set(l => { l.box = l.box ?? { color: '#000000', pad: 20, radius: 16, alpha: 0.85 }; }))}</div>
                {layer.box && <>{swatches(layer.box.color ?? '#000000', c => set(l => { l.box = { ...l.box, color: c }; }))}
                {range('Padding', layer.box.pad ?? 20, 0, 80, 1, v => set(l => { l.box = { ...l.box, pad: v }; }))}
                {range('Roundness', layer.box.radius ?? 16, 0, 80, 1, v => set(l => { l.box = { ...l.box, radius: v }; }))}
                {range('Opacity', layer.box.alpha ?? 1, 0, 1, 0.05, v => set(l => { l.box = { ...l.box, alpha: v }; }))}</>}
            </>}
            {tab === 'anim' && <>
                <p className="ts-h">Appear</p><div className="mt-grid">{[['', 'None'], ['chars', 'Typewriter'], ['fade', 'Fade']].map(([v, n]) => <MotionTile key={v || 'none'} name={n} reveal={v} text={layer.text} look={lookOf(layer)} on={v ? layer.reveal === v : noMotion} onClick={() => (v ? pickReveal(v) : set(l => { clearMotion(l, 'text'); l.reveal = ''; }))}/>)}</div>
                {GROUPS.map(([g, base]) => [g, [...base, ...MOTIONS.map(m => m.id).filter(id => id.startsWith(`${g.toLowerCase()}-`) && !base.includes(id))]]).map(([g, ids]) => <div key={g}><p className="ts-h">{g}</p><div className="mt-grid">{ids.map(id => MOTIONS.find(m => m.id === id)).filter(Boolean).map(m => <MotionTile key={m.id} name={m.name} motion={m} text={layer.text} look={lookOf(layer)} on={layer.motionId === m.id} onClick={() => pickMotion(m)}/>)}</div></div>)}
            </>}
        </div>
    </div>);
}
