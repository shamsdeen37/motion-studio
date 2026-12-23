import { useRef, useState } from 'react';
import { GripVertical, Type, Shapes, Sticker, Minus, Image, Eye, EyeOff, Trash2 } from 'lucide-react';
import { KINDS } from './schema';
import { buildRows, getLayer, removeLayer } from './ops';
import { zOf } from '../engine/animation';

const RANK = { image: 0, line: 1, sticker: 2, shape: 3, text: 4 };
const ICON = { image: Image, text: Type, shape: Shapes, sticker: Sticker, line: Minus };

/** Layers, front-most first. Drag the grip (mouse or finger) to restack. */
export default function LayerStack({ project, sel, setSel, commit, thumbs = [] }) {
    const id = (r) => r.kind + r.i;
    const rows = buildRows(project).filter(r => r.kind in RANK).map(r => ({ ...r, l: getLayer(project, r) }))
        .sort((a, b) => zOf(b.l, b.kind) - zOf(a.l, a.kind) || RANK[b.kind] - RANK[a.kind] || b.i - a.i);
    const [order, setOrder] = useState(null), live = useRef(null);
    const shown = order ? order.map(k => rows.find(r => id(r) === k)).filter(Boolean) : rows;

    const start = (k) => (e) => { e.currentTarget.setPointerCapture(e.pointerId); live.current = { k, list: rows.map(id) }; setOrder(live.current.list); };
    const move = (e) => {
        const d = live.current; if (!d) return;
        const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-layer]')?.dataset.layer;
        if (!over || over === d.k) return;
        const list = d.list.filter(x => x !== d.k);
        list.splice(d.list.indexOf(over), 0, d.k);
        d.list = list; setOrder(list);
    };
    const end = () => {
        const d = live.current; live.current = null; setOrder(null);
        if (!d || d.list.join() === rows.map(id).join()) return;
        const next = d.list.map(k => rows.find(r => id(r) === k)), slots = rows.map(r => zOf(r.l, r.kind));
        commit(t => {
            let below = -Infinity;
            for (let n = next.length - 1; n >= 0; n--) {
                below = Math.max(slots[n], below + 0.01);
                getLayer(t, next[n]).z = +below.toFixed(2);
            }
        });
    };

    return (<div className="ly">{shown.map(r => {
        const Icon = ICON[r.kind], src = r.kind === 'image' && thumbs[r.l.vid ?? r.l.slot];
        return (<div key={id(r)} data-layer={id(r)} className={'ly-row' + (sel?.kind === r.kind && sel.i === r.i ? ' on' : '')}>
            <span className="ly-grip" aria-label="Drag to reorder" onPointerDown={start(id(r))} onPointerMove={move} onPointerUp={end} onPointerCancel={end}><GripVertical size={18}/></span>
            <button className="ly-main" onClick={() => setSel({ kind: r.kind, i: r.i })}>{src ? <img src={src} alt=""/> : <i style={{ color: KINDS[r.kind].color }}><Icon size={18}/></i>}<span>{r.label}</span></button>
            <button className="ly-ic" aria-label={r.l.hidden ? 'Show' : 'Hide'} onClick={() => commit(t => { const l = getLayer(t, r); if (l.hidden) delete l.hidden; else l.hidden = true; })}>{r.l.hidden ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
            <button className="ly-ic" aria-label="Delete layer" onClick={() => { setSel(null); commit(t => removeLayer(t, r.kind, r.i)); }}><Trash2 size={17}/></button>
        </div>);
    })}</div>);
}
