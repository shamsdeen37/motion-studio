import { useState } from 'react';
import { PaintBucket, Blend, CircleDot, Settings2 } from 'lucide-react';
import { GRADES } from './schema';

const BGS = [['#000000'], ['#ffffff'], ['#1f2937'], ['#ef4444'], ['#facc15'], ['#22c55e'], ['#3b82f6'], ['#a855f7'], ['#f97316', '#ec4899'], ['#22d3ee', '#6366f1'], ['#a3e635', '#10b981'], ['#111827', '#4b5563']];
const TABS = [['bg', 'Background', PaintBucket], ['grade', 'Color', Blend], ['look', 'Finish', CircleDot]];

export default function CanvasSheet({ project: p, commit, onMore, onDone }) {
    const [tab, setTab] = useState('bg');
    return (<div className="ed-tsheet" role="dialog" aria-label="Canvas">
        <div className="ts-head"><div className="ts-tabs">
            {TABS.map(([id, n, Icon]) => <button key={id} className={'ts-ic' + (tab === id ? ' on' : '')} onClick={() => setTab(id)}><Icon size={20}/><span>{n}</span></button>)}
            <button className="ts-ic" onClick={onMore}><Settings2 size={20}/><span>Camera</span></button>
        </div><button className="ts-done" onClick={onDone} aria-label="Done">✓</button></div>
        <div className="ts-body">
            {tab === 'bg' && <div className="ts-sw">{BGS.map(([a, b = a]) => <button key={a + b} aria-label={`Background ${a}`} className={p.background?.from === a && p.background?.to === b ? 'on' : ''} style={{ background: `linear-gradient(135deg,${a},${b})` }} onClick={() => commit(d => { d.background = { type: 'linear', from: a, to: b, angle: 180 }; })}/>)}</div>}
            {tab === 'grade' && <div className="ts-list">{GRADES.map(([n, v]) => <button key={n} className={'ts-chip' + ((p.grade ?? '') === v ? ' on' : '')} onClick={() => commit(d => { d.grade = v; })}>{n}</button>)}</div>}
            {tab === 'look' && <>
                <label className="ts-r"><span>Vignette<b>{p.vignette ?? 0.55}</b></span><input type="range" min={0} max={1} step={0.05} value={p.vignette ?? 0.55} onChange={e => commit(d => { d.vignette = +e.target.value; }, 'vignette')}/></label>
                <button className={'ts-chip' + (p.grain !== 0 ? ' on' : '')} onClick={() => commit(d => { d.grain = d.grain === 0 ? 1 : 0; })}>Film grain</button>
            </>}
        </div>
    </div>);
}
