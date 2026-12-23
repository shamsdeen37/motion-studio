import { useEffect, useSyncExternalStore } from 'react';
import { Brush, Eraser, Pipette } from 'lucide-react';
import './GreenScreenPanel.css';

// the panel and the picture share the active tool and brush size
let state = { tool: null, size: 0.08 };
const subs = new Set();
export const setKeyTool = (p) => { state = { ...state, ...p }; subs.forEach(f => f()); };
export const useKeyTool = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => state);

export default function GreenScreenPanel({ layer, edit }) {
    const { tool, size } = useKeyTool(), ck = layer.chroma, strokes = layer.erase ?? [];
    useEffect(() => () => setKeyTool({ tool: null }), []);
    const patch = (p) => edit(l => { l.chroma = { color: '#00ff00', tolerance: 0.3, soft: 0.1, ...l.chroma, ...p }; }, `chroma-${Object.keys(p)}`);
    const slider = (label, value, min, max, onChange) => <label className="gs-row"><span>{label}</span><input type="range" min={min} max={max} step="0.01" value={value} onChange={e => onChange(+e.target.value)}/><b>{Math.round((value / max) * 100)}</b></label>;
    return (<div className="gs">
        <div className="gs-tools">{[['pick', 'Pick colour', Pipette], ['erase', 'Erase', Eraser], ['restore', 'Restore', Brush]].map(([id, name, Icon]) =>
            <button key={id} aria-pressed={tool === id} onClick={() => setKeyTool({ tool: tool === id ? null : id })}><Icon size={20}/>{name}</button>)}</div>
        {tool === 'erase' || tool === 'restore' ? slider('Brush size', size, 0.01, 0.25, v => setKeyTool({ size: v })) : <>
            <div className="gs-colors">{[['#00ff00', 'Green'], ['#0000ff', 'Blue']].map(([c, n]) => <button key={c} aria-label={n} aria-pressed={ck?.color === c} style={{ background: c }} onClick={() => patch({ color: c })}/>)}
                <input type="color" aria-label="Any colour" value={ck?.color ?? '#00ff00'} onChange={e => patch({ color: e.target.value })}/></div>
            {ck && slider('Strength', ck.tolerance, 0.05, 0.8, v => patch({ tolerance: v }))}
            {ck && slider('Soft edge', ck.soft, 0, 0.4, v => patch({ soft: v }))}
        </>}
        <div className="gs-foot">
            <button disabled={!strokes.length} onClick={() => edit(l => { l.erase.pop(); if (!l.erase.length) delete l.erase; })}>Undo brush</button>
            <button disabled={!ck && !strokes.length} onClick={() => { setKeyTool({ tool: null }); edit(l => { delete l.chroma; delete l.erase; }); }}>Reset</button>
        </div>
    </div>);
}
