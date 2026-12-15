import { useEffect, useRef } from 'react';
import { drawEffectAt, drawEffectThumb, loopLength, reducedMotion, subscribe } from './fxPreview';

/** Live, looping preview of one effect on `photo`, drawn by the real renderer. Only animates while it is on screen. Falls back to the icon if there is no photo. */
export default function FxThumb({ photo, fx, icon }) {
    const ref = useRef(null);
    useEffect(() => {
        const cv = ref.current; if (!photo || !cv) return;
        if (reducedMotion() || typeof IntersectionObserver === 'undefined') { drawEffectThumb(cv, photo, fx); return; }
        const len = loopLength(fx), phase = Math.random() * len; // random start so the grid does not pulse in sync
        let stop = null, ok = true;
        const start = () => { if (stop) return; stop = subscribe((now) => { if (ok) ok = drawEffectAt(cv, photo, fx, (now + phase) % len); }); };
        const halt = () => { stop?.(); stop = null; };
        drawEffectThumb(cv, photo, fx); // something to see straight away
        const io = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : halt()), { rootMargin: '80px' });
        io.observe(cv);
        return () => { io.disconnect(); halt(); };
    }, [photo, fx]);
    return photo ? <canvas ref={ref} aria-hidden="true" /> : <i aria-hidden="true">{icon}</i>;
}
