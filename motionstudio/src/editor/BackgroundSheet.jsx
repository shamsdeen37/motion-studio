import { getLayer } from './ops';

const SOLID = ['#000000', '#ffffff', '#ef4444', '#f97316', '#facc15', '#22c55e', '#10b981', '#06b6d4', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#f43f5e', '#fde68a', '#a7f3d0', '#bfdbfe', '#fbcfe8', '#6b7280', '#1f2937', '#92400e'];
const GRAD = [['#f97316', '#ec4899'], ['#facc15', '#ef4444'], ['#22d3ee', '#6366f1'], ['#a3e635', '#10b981'], ['#f472b6', '#8b5cf6'], ['#fde047', '#f97316'], ['#0f172a', '#334155'], ['#38bdf8', '#e0f2fe'], ['#7c3aed', '#1e1b4b'], ['#fb7185', '#fef3c7'], ['#065f46', '#a7f3d0'], ['#000000', '#7f1d1d']];
const FITS = [['cover', 'Fill'], ['contain', 'Fit'], ['height', 'Height']];

/** Phone sheet: what shows behind a photo or video that does not fill the frame (blur, colour, gradient). */
export default function BackgroundSheet({ sel, layer, commit, onDone }) {
    const set = (fn) => commit(d => { const l = getLayer(d, sel); if (l) fn(l); });
    const back = layer.back, show = (b) => set(l => { l.back = b; if ((l.fit ?? 'cover') === 'cover') l.fit = 'contain'; }); // a background only shows when the photo leaves room
    const chip = (key, label, on, onClick) => <button key={key} className={'ts-chip' + (on ? ' on' : '')} onClick={onClick}>{label}</button>;
    return (<div className="ed-tsheet" role="dialog" aria-label="Background">
        <div className="ts-head"><div className="ts-tabs"><b style={{ padding: '0 6px', alignSelf: 'center' }}>Background</b></div><button className="ts-done" onClick={onDone} aria-label="Done">✓</button></div>
        <div className="ts-body">
            <p className="ts-h">Photo size</p>
            <div className="ts-list">{FITS.map(([v, n]) => chip(v, n, (layer.fit ?? 'cover') === v, () => set(l => { l.fit = v; })))}</div>
            <p className="ts-h">Behind the photo</p>
            <div className="ts-list">{chip('none', 'None', !back, () => set(l => { delete l.back; }))}{chip('blur', 'Blur', back?.type === 'blur', () => show({ type: 'blur', amount: 40, dim: 0.8 }))}</div>
            {back?.type === 'blur' && <label className="ts-r"><span>Blur<b>{back.amount ?? 40}</b></span><input type="range" min="5" max="100" step="1" value={back.amount ?? 40} onChange={e => set(l => { l.back = { ...l.back, amount: +e.target.value }; })}/></label>}
            <p className="ts-h">Colour</p>
            <div className="ts-sw">{SOLID.map(c => <button key={c} aria-label={c} className={back?.type === 'color' && back.color === c ? 'on' : ''} style={{ background: c }} onClick={() => show({ type: 'color', color: c })}/>)}
                <label className="ts-pick" title="Any colour"><input type="color" value={back?.type === 'color' ? back.color : '#000000'} onChange={e => show({ type: 'color', color: e.target.value })}/>+</label></div>
            <p className="ts-h">Gradient</p>
            <div className="ts-sw">{GRAD.map(([a, b]) => <button key={a + b} aria-label={`${a} to ${b}`} className={back?.type === 'gradient' && back.from === a && back.to === b ? 'on' : ''} style={{ background: `linear-gradient(180deg,${a},${b})` }} onClick={() => show({ type: 'gradient', from: a, to: b })}/>)}</div>
        </div>
    </div>);
}
