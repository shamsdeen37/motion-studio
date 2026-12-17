import { useEffect, useRef, useState } from 'react';
import { demoSlot } from '../demo/demoImages';
/**
 * Holds one image per template slot and releases resources on replace/unmount.
 * With `demo` on, empty slots start filled with built-in demo images (slot.demo === true) so the template plays straight away.
 * A demo slot counts as EMPTY for dropping/filling, and is replaced by the first real photo. It is never closed or revoked (shared cache).
 */
export function useSlots(count, fillLimit = count, { demo = false } = {}) {
    const [slots, setSlots] = useState(() => Array.from({ length: count }, (_, i) => (demo ? demoSlot(i, i >= fillLimit) : null)));
    // the count grows when a photo is marked "background removed" while editing
    useEffect(() => { setSlots(p => (p.length >= count ? p : [...p, ...Array.from({ length: count - p.length }, (_, j) => (demo ? demoSlot(p.length + j, true) : null))])); }, [count]);
    const ref = useRef(slots);
    ref.current = slots;
    const free = (s) => { if (s && !s.demo) {
        s.bitmap.close();
        URL.revokeObjectURL(s.url);
    } };
    const empty = (s) => !s || s.demo;
    useEffect(() => () => ref.current.forEach(free), []);
    async function load(i, f) {
        if (!/^image\/(jpeg|png|webp)$/.test(f.type))
            return;
        const bitmap = await createImageBitmap(f, { imageOrientation: 'from-image' });
        setSlots(p => { const n = [...p]; free(n[i]); n[i] = { bitmap, url: URL.createObjectURL(f), file: f }; return n; });
    }
    async function loadMany(files, from = 0) {
        const list = files.filter(f => /^image\/(jpeg|png|webp)$/.test(f.type));
        let k = 0;
        for (let i = from; i < fillLimit && k < list.length; i++) {
            if (i === from || empty(ref.current[i]))
                await load(i, list[k++]);
        }
    }
    // removing a real photo brings its demo image back; a demo slot has nothing to remove
    const remove = (i) => setSlots(p => { if (p[i]?.demo) return p; const n = [...p]; free(n[i]); n[i] = demo ? demoSlot(i, i >= fillLimit) : null; return n; });
    return { slots, load, loadMany, remove };
}
