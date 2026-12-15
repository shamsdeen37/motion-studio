import { useEffect, useRef } from 'react';
import { drawEffectThumb } from './fxPreview';

/** Live preview of one effect on `photo`, drawn by the real renderer. Falls back to the icon if there is no photo. */
export default function FxThumb({ photo, fx, icon }) {
    const ref = useRef(null);
    useEffect(() => { if (photo && ref.current) drawEffectThumb(ref.current, photo, fx); }, [photo, fx]);
    return photo ? <canvas ref={ref} aria-hidden="true" /> : <i aria-hidden="true">{icon}</i>;
}
