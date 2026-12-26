import { useEffect, useMemo, useRef } from 'react';
import { renderFrame } from '../engine/renderer';
import { PREVIEW_H, PREVIEW_W, reducedMotion, scaleFx, subscribe } from './fxPreview';
import { setTransition } from './cuts';

const SC = PREVIEW_W / 1080, CUT = 0.9, TOTAL = CUT * 2;

/** Two plain pictures for when there is no photo (or no next photo) yet. */
const samples = {};
function sample(name, from, to) {
    if (samples[name]) return samples[name];
    const c = document.createElement('canvas'); c.width = PREVIEW_W; c.height = PREVIEW_H;
    const g = c.getContext('2d'), fill = g.createLinearGradient(0, 0, PREVIEW_W, PREVIEW_H);
    fill?.addColorStop(0, from); fill?.addColorStop(1, to);
    g.fillStyle = fill; g.fillRect(0, 0, PREVIEW_W, PREVIEW_H);
    g.fillStyle = '#fff'; g.font = '900 120px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, PREVIEW_W / 2, PREVIEW_H / 2);
    return (samples[name] = c);
}

/** A tiny two-clip video with the transition on the cut, built by the same code as the real one. */
export function transitionDemo(id) {
    const d = { width: PREVIEW_W, height: PREVIEW_H, fps: 30, duration: TOTAL, vignette: 0, grain: 0, beats: [], effects: [], textLayers: [], lineLayers: [], stickerLayers: [], shapeLayers: [],
        imageLayers: [{ slot: 0, start: 0, end: CUT }, { slot: 1, start: CUT, end: TOTAL }] };
    setTransition(d, 0, 1, id, 0.6);
    for (const l of d.imageLayers) if (Array.isArray(l.blur)) l.blur = l.blur.map(k => ({ ...k, v: k.v * SC }));
    d.effects = d.effects.map(scaleFx);
    return d;
}

/** Looping preview of one transition, from this photo to the next one. */
export default function TransitionThumb({ id, from, to }) {
    const ref = useRef(null), demo = useMemo(() => transitionDemo(id), [id]);
    useEffect(() => {
        const cv = ref.current; if (!cv) return;
        cv.width = PREVIEW_W; cv.height = PREVIEW_H;
        const images = [from ?? sample('A', '#7c3aed', '#db2777'), to ?? sample('B', '#0891b2', '#16a34a')];
        const draw = (t) => { try { renderFrame(cv.getContext('2d'), demo, images, t); return true; } catch { return false; } };
        draw(CUT - 0.1); // something to see straight away
        if (reducedMotion() || typeof IntersectionObserver === 'undefined') return;
        let stop = null, ok = true;
        const halt = () => { stop?.(); stop = null; };
        const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) halt(); else stop ??= subscribe((now) => { if (ok) ok = draw(Math.min(TOTAL - 0.001, now % TOTAL)); }); }, { rootMargin: '80px' });
        io.observe(cv);
        return () => { io.disconnect(); halt(); };
    }, [demo, from, to]);
    return <canvas ref={ref} aria-hidden="true" />;
}
