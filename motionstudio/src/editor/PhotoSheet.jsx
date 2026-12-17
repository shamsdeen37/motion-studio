import { getLayer } from './ops';
import { applyToAll } from './applyAll';

const RATIOS = [['1:1', 1], ['4:5', 4 / 5], ['3:4', 3 / 4], ['9:16', 9 / 16], ['16:9', 16 / 9]];

/** Phone sheet: crop, turn and flip the selected photo or video. Nothing is changed in the original file. */
export default function PhotoSheet({ sel, layer, commit, onDone, size }) {
    const set = (fn) => commit(d => { const l = getLayer(d, sel); if (l) fn(l); });
    const c = layer.crop ?? {}, turn = layer.turn ?? 0;
    const chip = (key, label, on, onClick) => <button key={key} className={'ts-chip' + (on ? ' on' : '')} onClick={onClick}>{label}</button>;
    const fitTo = (r) => set(l => { // centred crop with the wanted shape, measured on the photo as it is before turning
        const s = size.w / size.h, m = r > s ? (1 - s / r) / 2 : 0, n = r < s ? (1 - r / s) / 2 : 0;
        l.crop = { l: +n.toFixed(4), r: +n.toFixed(4), t: +m.toFixed(4), b: +m.toFixed(4) };
    });
    const side = (k, other, label) => <label key={k} className="ts-r"><span>{label}<b>{Math.round((c[k] ?? 0) * 100)}%</b></span>
        <input type="range" min="0" max="0.9" step="0.01" value={c[k] ?? 0} onChange={e => set(l => { l.crop = { l: 0, r: 0, t: 0, b: 0, ...l.crop }; l.crop[k] = Math.min(+e.target.value, 0.9 - l.crop[other]); })}/></label>;
    return (<div className="ed-tsheet" role="dialog" aria-label="Crop and turn">
        <div className="ts-head"><div className="ts-tabs"><b style={{ padding: '0 6px', alignSelf: 'center' }}>Crop and turn</b></div><button className="ts-chip" title="Copy crop, turn and look to every other clip" onClick={() => commit(d => { applyToAll(d, sel); })}>Apply to all</button><button className="ts-done" onClick={onDone} aria-label="Done">✓</button></div>
        <div className="ts-body">
            <div className="ts-list">
                {chip('l', '⟲ Turn left', false, () => set(l => { l.turn = (((l.turn ?? 0) - 90) % 360 + 360) % 360; }))}
                {chip('r', '⟳ Turn right', false, () => set(l => { l.turn = ((l.turn ?? 0) + 90) % 360; }))}
                {chip('fx', '⇆ Flip', !!layer.flipX, () => set(l => { l.flipX = !l.flipX; }))}
                {chip('fy', '⇅ Flip', !!layer.flipY, () => set(l => { l.flipY = !l.flipY; }))}
            </div>
            <p className="ts-h">Crop shape{turn ? ' (measured before turning)' : ''}</p>
            <div className="ts-list">{chip('free', 'Original', !layer.crop, () => set(l => { delete l.crop; }))}{size && RATIOS.map(([n, r]) => chip(n, n, false, () => fitTo(r)))}</div>
            {side('l', 'r', 'Left')}{side('r', 'l', 'Right')}{side('t', 'b', 'Top')}{side('b', 't', 'Bottom')}
            <div className="ts-list">{chip('reset', 'Reset all', false, () => set(l => { delete l.crop; delete l.turn; delete l.flipX; delete l.flipY; }))}</div>
        </div>
    </div>);
}
