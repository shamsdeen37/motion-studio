import { useRef } from 'react';

const num = (v, d) => (typeof v === 'number' ? v : d);

/** Round handle on the preview: drag it to move the selected clip's mask. */
export default function MaskHandle({ layer, index, width, height, commit }) {
    const from = useRef(null), m = layer.mask;
    const bw = num(layer.bw, 1) * width, bh = num(layer.bh, 1) * height;
    const left = num(layer.bx, 0) * width + bw * (0.5 + (m.x ?? 0)), top = num(layer.by, 0) * height + bh * (0.5 + (m.y ?? 0));
    const down = (e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); from.current = { px: e.clientX, py: e.clientY, x: m.x ?? 0, y: m.y ?? 0 }; };
    const move = (e) => {
        e.stopPropagation();
        const f = from.current; if (!f) return;
        const lim = (v) => +Math.min(0.5, Math.max(-0.5, v)).toFixed(3);
        commit(d => { const k = d.imageLayers[index].mask; k.x = lim(f.x + (e.clientX - f.px) / bw); k.y = lim(f.y + (e.clientY - f.py) / bh); }, `mask-drag-${index}`);
    };
    const up = (e) => { e.stopPropagation(); from.current = null; };
    return <span className="ed-maskh" style={{ left, top }} aria-label="Drag to move the mask" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={e => e.stopPropagation()}>✥</span>;
}
