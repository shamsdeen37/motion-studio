import { useEffect, useRef, useState } from 'react';
/** Holds one decoded image per template slot and releases resources on replace/unmount. */
export function useSlots(count, fillLimit = count) {
    const [slots, setSlots] = useState(() => Array(count).fill(null));
    const ref = useRef(slots);
    ref.current = slots;
    const free = (s) => { if (s) {
        s.bitmap.close();
        URL.revokeObjectURL(s.url);
    } };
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
            if (i === from || !ref.current[i])
                await load(i, list[k++]);
        }
    }
    const remove = (i) => setSlots(p => { const n = [...p]; free(n[i]); n[i] = null; return n; });
    return { slots, load, loadMany, remove };
}
