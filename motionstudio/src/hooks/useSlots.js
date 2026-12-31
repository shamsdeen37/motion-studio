import { classifyMedia, identifyPhoto } from '../media/phonePhotos';
import { useEffect, useRef, useState } from 'react';
import { demoSlot } from '../demo/demoImages';
import { photoLimit, isImageFile, toUsableImage } from '../media/formats';
import { guarded } from '../cache/crashGuard';


/**
 * Holds one image per slot and releases resources on replace/unmount.
 * With `demo` on, empty slots start filled with built-in demo images (slot.demo === true) so the template plays straight away.
 * A demo slot counts as EMPTY for dropping/filling, and is replaced by the first real photo. It is never closed or revoked (shared cache).
 *
 * PART 2 (extra photos): pass `extra: { base, max }` (from slotMap: extraBase and EXTRA_MAX).
 *  - slots at index >= base never get demo images (an extra photo the user did not add simply does not exist)
 *  - load(i, file) grows the array when i is past its end, so an extra can be loaded without the caller sizing anything
 *  - addExtras(files) puts each picture into the next free extra slot and returns the slot numbers it used
 */
export function useSlots(count, fillLimit = count, { demo = false, extra = null, cutOf = null } = {}) {
    const noDemoFrom = extra ? extra.base : Infinity;
    const demoFor = (i) => (demo && i < noDemoFrom ? demoSlot(i >= fillLimit ? i - fillLimit : i, i >= fillLimit) : null);
    const [slots, setSlots] = useState(() => Array.from({ length: count }, (_, i) => demoFor(i)));
    // the count grows when a photo is marked "background removed" while editing
    useEffect(() => { setSlots(p => (p.length >= count ? p : [...p, ...Array.from({ length: count - p.length }, (_, j) => demoFor(p.length + j))])); }, [count]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        if (!demo || !fillLimit || count <= fillLimit) return;
        let live=true;
        const people = [0,1,2].map(i => {
            const img=new Image();
            img.src=import.meta.env.BASE_URL+'brand/subject'+i+'.png';
            return Promise.resolve().then(()=>img.decode()).then(()=>img);
        });
        Promise.all(people).then(images=>{
            if(!live)return;
            const paired=images.map((img,i)=>{
                const c=document.createElement('canvas');c.width=360;c.height=576;
                const g=c.getContext('2d'),bg=g.createLinearGradient(0,0,360,576);
                bg.addColorStop(0,['#ffd4a5','#6483f4','#fa6b94'][i]);bg.addColorStop(1,['#8c2847','#26134c','#6d217c'][i]);
                g.fillStyle=bg;g.fillRect(0,0,360,576);g.drawImage(img,0,0);
                return {bitmap:c,demo:true,url:c.toDataURL('image/jpeg',.85)};
            });
            setSlots(old=>old.map((s,i)=>!s?.demo||i>=count?s:i<fillLimit?paired[i%3]:{bitmap:images[(i-fillLimit)%3],demo:true,url:images[(i-fillLimit)%3].src}));
        }).catch(()=>{});
        return ()=>{live=false};
    },[demo,fillLimit,count]);
    const ref = useRef(slots);
    ref.current = slots;
    const free = (s) => { if (s && !s.demo) {
        s.bitmap.close();
        URL.revokeObjectURL(s.url);
    } };
    const empty = (s) => !s || s.demo;
    useEffect(() => () => ref.current.forEach(free), []);
    // progress of a bulk add: { done, total } while pictures are being decoded, otherwise null
    const [adding, setAdding] = useState(null);
    const tally = useRef({ done: 0, total: 0 });
    const progress = (done, total) => {
        const t = tally.current;
        t.done += done; t.total += total;
        if (t.done >= t.total) { t.done = 0; t.total = 0; setAdding(null); }
        else setAdding({ done: t.done, total: t.total });
    };
    const alive = useRef(true);
    useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
    const queue = useRef(Promise.resolve());
    function load(i,f,source) {
        const task = queue.current.then(() => alive.current && openSlot(i,f,source));
        queue.current = task.catch(() => false);
        return task;
    }
    async function openSlot(i, f, source) {
        f = await identifyPhoto(f);
        if (!isImageFile(f))
            return false;
        const bitmap = await guarded('photo', async () => {
            f = await toUsableImage(f, photoLimit(Math.max(count, ref.current.filter(s => s && !s.demo).length + 1, tally.current.total)));
            return createImageBitmap(f, { imageOrientation: 'from-image' });
        });
        if (!alive.current) { bitmap.close(); return false; }
        setSlots(p => {
            // A newer replacement may have decoded while this cutout was queued.
            if (source && p[source.index]?.file !== source.file) { bitmap.close(); return p; }
            const n = [...p];
            const cut = cutOf?.(i);
            if (cut != null && n[cut] && (n[i]?.file || n[i]?.demo)) {
                free(n[cut]); n[cut] = null;
            }
            while (n.length <= i) n.push(demoFor(n.length)); // a slot past the end (extras): pad, never with demo images for extras
            free(n[i]); n[i] = { bitmap, url: URL.createObjectURL(f), file: f }; return n;
        });
        return true;
    }
    /** Loads [slot, file] pairs one after another, reporting progress. Returns how many could not be opened. */
    async function loadInto(pairs) {
        if (!pairs.length) return 0;
        let failed = 0;
        progress(0, pairs.length);
        for (const [i, f] of pairs) {
            if (!(await load(i, f).catch(() => false))) failed++;
            progress(1, 0);
        }
        return failed;
    }
    async function loadMany(files, from = 0) {
        const list = (await classifyMedia(files)).filter(isImageFile), pairs = [];
        for (let i = from; i < fillLimit && pairs.length < list.length; i++) {
            if (i === from || empty(ref.current[i])) pairs.push([i, list[pairs.length]]);
        }
        return loadInto(pairs);
    }
    /** Extra photos beyond the template. Returns the slot numbers used, in the order of the files (skips non-images). */
    async function addExtras(files) {
        if (!extra) return [];
        const list = (await classifyMedia(files)).filter(isImageFile), used = [];
        let j = 0, seen = 0;
        if (list.length) progress(0, list.length);
        for (const f of list) {
            while (j < extra.max && !empty(ref.current[extra.base + j]) && !used.includes(extra.base + j)) j++;
            if (j >= extra.max) break; // all extra slots are full
            const i = extra.base + j++;
            let ok = false;
            try { ok = await load(i, f); } catch { /* a broken image: skip it */ }
            seen++; progress(1, 0);
            if (ok) used.push(i); else j--; // the slot stays free for the next file
        }
        if (seen < list.length) progress(list.length - seen, 0);
        return used;
    }
    // removing a real photo brings its demo image back; a demo slot has nothing to remove
    const remove = (i) => setSlots(p => { if (p[i]?.demo) return p; const n = [...p]; free(n[i]); n[i] = demoFor(i); return n; });
    return { slots, adding, load, loadInto, loadMany, addExtras, remove };
}
