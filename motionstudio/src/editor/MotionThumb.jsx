import { useEffect, useMemo, useRef } from 'react';
import { reducedMotion, subscribe } from './fxPreview';
import { MP_W, MP_H, buildMotionPreview, drawMotionAt } from './motionPreview';

/** Live, looping preview of one animation (a motion preset, or a text reveal) on a small sample, drawn by the real renderer. Only animates while on screen. */
export default function MotionThumb({ kind = 'text', motion, reveal, text, look, photo }) {
    const ref = useRef(null);
    const lookSig = JSON.stringify(look ?? null);
    const built = useMemo(() => { try { return buildMotionPreview({ kind, motion, reveal, text, look, photo }); } catch { return null; } }, [kind, motion, reveal, text, lookSig, photo]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        const cv = ref.current; if (!cv || !built) return;
        drawMotionAt(cv, built, built.still); // something to see straight away (and the still picture when motion is switched off)
        if (reducedMotion() || typeof IntersectionObserver === 'undefined') return;
        const phase = Math.random() * built.total; // random start so the grid does not move in sync
        let stop = null, ok = true;
        const start = () => { if (stop) return; stop = subscribe((now) => { if (ok) ok = drawMotionAt(cv, built, (now + phase) % built.total); }); };
        const halt = () => { stop?.(); stop = null; };
        const io = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : halt()), { rootMargin: '80px' });
        io.observe(cv);
        return () => { io.disconnect(); halt(); };
    }, [built]);
    return <canvas ref={ref} width={MP_W} height={MP_H} aria-hidden="true" />;
}

/** One tappable animation: the live thumbnail with its name underneath. */
export function MotionTile({ name, on, onClick, ...thumb }) {
    return <button className={'mt-tile' + (on ? ' on' : '')} onClick={onClick}><MotionThumb {...thumb} /><span>{name}</span></button>;
}
