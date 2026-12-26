import { useEffect, useRef } from 'react';
import { chromaKey, eraseStrokes } from '../engine/chroma';
import { useKeyTool } from './GreenScreenPanel';
import { getLayer } from './ops';
import './ImageFocus.css';

/** Shows only the picture being edited. mode: 'crop' | 'chroma' | 'cutout' */
export default function ImageFocus({ mode, src, sel, layer, commit, onDone }) {
    const canvas = useRef(null), drag = useRef(null);
    const c = { l: 0, t: 0, r: 0, b: 0, ...layer.crop }, turn = layer.turn ?? 0;
    const fx = layer.flipX ? -1 : 1, fy = layer.flipY ? -1 : 1;
    const { tool, size } = useKeyTool(), stroke = useRef(0);
    const set = (fn, key) => commit(d => { const l = getLayer(d, sel); if (l) fn(l); }, key);
    // the part of the source on show: all of it while cropping, else only what is kept
    const region = () => {
        const w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height;
        return mode === 'crop' ? [0, 0, w, h] : [w * c.l, h * c.t, w * (1 - c.l - c.r), h * (1 - c.t - c.b)];
    };
    useEffect(() => {
        if (!src) return;
        let pic = mode !== 'crop' && layer.chroma ? chromaKey(src, layer.chroma, 'focus', !!layer.vid) : src;
        if (mode !== 'crop' && layer.erase) pic = eraseStrokes(pic, src, layer.erase, 'focus', !!layer.vid, JSON.stringify(layer.chroma ?? null));
        const [x, y, w, h] = region(), k = pic === src ? 1 : pic.width / (src.videoWidth || src.width);
        const el = canvas.current, s = Math.min(1, 1280 / Math.max(w, h));
        el.width = w * s; el.height = h * s;
        el.getContext('2d').drawImage(pic, x * k, y * k, w * k, h * k, 0, 0, el.width, el.height);
    });
    // pointer position as a 0..1 point on the picture, undoing flip and turn
    const point = (e) => {
        const el = canvas.current, box = el.parentElement.getBoundingClientRect(), a = (-turn * Math.PI) / 180;
        const x = (e.clientX - box.left - box.width / 2) * fx, y = (e.clientY - box.top - box.height / 2) * fy;
        const u = (x * Math.cos(a) - y * Math.sin(a)) / el.offsetWidth + 0.5, v = (x * Math.sin(a) + y * Math.cos(a)) / el.offsetHeight + 0.5;
        return [Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))];
    };
    const move = (e) => {
        if (!drag.current) return;
        // h is 'm' (move the whole box) or the sides being dragged: 'l', 'rt', ...
        const [u, v] = point(e), { h, u0, v0, from } = drag.current, MIN = 0.1;
        const clamp = (x, hi) => +Math.min(hi, Math.max(0, x)).toFixed(4);
        set(l => {
            const n = { ...from };
            if (h === 'm') {
                const dx = Math.min(from.r, Math.max(-from.l, u - u0)), dy = Math.min(from.b, Math.max(-from.t, v - v0));
                Object.assign(n, { l: clamp(from.l + dx, 1), r: clamp(from.r - dx, 1), t: clamp(from.t + dy, 1), b: clamp(from.b - dy, 1) });
            } else {
                if (h.includes('l')) n.l = clamp(u, 1 - MIN - n.r);
                if (h.includes('r')) n.r = clamp(1 - u, 1 - MIN - n.l);
                if (h.includes('t')) n.t = clamp(v, 1 - MIN - n.b);
                if (h.includes('b')) n.b = clamp(1 - v, 1 - MIN - n.t);
            }
            l.crop = n;
        }, 'crop-drag');
    };
    const grab = (h) => ({
        onPointerDown: (e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); const [u0, v0] = point(e); drag.current = { h, u0, v0, from: c }; },
        onPointerMove: move, onPointerUp: () => { drag.current = null; }, onPointerCancel: () => { drag.current = null; },
    });
    const pick = (e) => {
        if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId); else if (!e.buttons) return;
        const [u, v] = point(e), [x, y, w, h] = region(), t = document.createElement('canvas');
        t.width = t.height = 1;
        const g = t.getContext('2d');
        g.drawImage(src, x + u * (w - 1), y + v * (h - 1), 1, 1, 0, 0, 1, 1);
        const color = '#' + [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)].map(n => n.toString(16).padStart(2, '0')).join('');
        set(l => { l.chroma = { tolerance: 0.3, soft: 0.1, ...l.chroma, color }; }, 'chroma-pick');
    };
    const paint = (e) => {
        const down = e.type === 'pointerdown';
        if (down) { e.currentTarget.setPointerCapture(e.pointerId); stroke.current = Date.now(); } else if (!e.buttons) return;
        const [u, v] = point(e), [, , w] = region(), full = src.videoWidth || src.naturalWidth || src.width;
        const at = [+(c.l + u * (1 - c.l - c.r)).toFixed(4), +(c.t + v * (1 - c.t - c.b)).toFixed(4)];
        set(l => {
            if (down) (l.erase ??= []).push({ restore: tool === 'restore', r: +((size * w) / full / 2).toFixed(4), pts: [at] });
            else l.erase?.at(-1).pts.push(at);
        }, `erase-${stroke.current}`);
    };
    const touch = mode !== 'chroma' ? undefined : tool === 'pick' ? pick : tool ? paint : undefined;
    const pct = (n) => `${n * 100}%`;
    return (<div className="ed-focus">
        <button className="btn sm ed-focus-done" onClick={onDone}>Done</button>
        <div className="ed-focus-box">
            <div className="ed-focus-pic" style={{ transform: `scale(${fx},${fy}) rotate(${turn}deg)` }}>
                <canvas ref={canvas} onPointerDown={touch} onPointerMove={touch}
                    style={turn % 180 ? { maxWidth: '100cqh', maxHeight: '100cqw' } : undefined}/>
                {mode === 'crop' && <div className="ed-focus-crop" aria-label="Move the crop" style={{ left: pct(c.l), top: pct(c.t), right: pct(c.r), bottom: pct(c.b) }} {...grab('m')}>
                    {['l', 'r', 't', 'b', 'lt', 'rt', 'lb', 'rb'].map(h => <span key={h} className={h} aria-label="Drag to crop" {...grab(h)}/>)}
                </div>}
            </div>
        </div>
        {mode === 'chroma' && <p className="ed-hint"><i className="ed-focus-sw" style={{ background: layer.chroma?.color ?? 'transparent' }}/>{{ pick: 'Touch the colour you want to remove', erase: 'Brush over what you want to remove', restore: 'Brush to bring areas back' }[tool] ?? 'Choose a tool to start'}</p>}
    </div>);
}
