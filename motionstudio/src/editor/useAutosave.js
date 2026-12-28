import { useEffect, useRef, useState } from 'react';
import { deleteAudio, loadAudio, saveAudio } from '../audio/store';
import { snapshot } from './snapshot';
import { fileRefs, journalKey, putProject } from './projects';

/**
 * Saves a studio project or a template edit on this device, on every change, and puts its pictures back after a reload.
 * meta = { id, name, templateId?, rec } (rec = what was stored before, or null). meta = null turns saving off (admin).
 */
export function useAutosave({ meta, project, mediaId, slots, load, cutOf, autoMade, declined, edited }) {
    const [mediaFailure,setMediaFailure]=useState(false);
    const [restored, setRestored] = useState(!meta), [saved, setSaved] = useState('Saved on this device');
    const stored = useRef(new Map()), latest = useRef(null), running = useRef(false), exists = useRef(!!meta?.rec), started = useRef(false), thumb = useRef(meta?.rec?.thumb), last = useRef(null);

    useEffect(() => {
        if (!meta || started.current) return;
        started.current = true;
        navigator.storage?.persist?.().catch(() => { }); // ask the browser not to evict our files
        (async () => {
            for (const img of meta.rec?.files?.images ?? []) {
                const file = await loadAudio(img.key); // the on-device file store
                if (file) { stored.current.set(img.key, file); await load(img.slot, file).catch(() => { }); }
            }
            // remember which cutouts were made automatically, so replacing a photo still redoes its cutout
            for (const k of meta.rec?.auto ?? []) {
                const p = meta.rec.files.images.find(i => i.slot === k), f = p && stored.current.get(p.key);
                if (f) autoMade.current.set(k, f);
            }
            for (const k of meta.rec?.off ?? []) { // cutouts the user removed stay removed
                const p = meta.rec.files.images.find(i => i.slot === k), f = p && stored.current.get(p.key);
                if (f) declined.current.set(k, f);
            }
            setRestored(true);
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const fail = () => setMediaFailure(true);
        window.addEventListener('motionstudio:savefail', fail);
        return () => window.removeEventListener('motionstudio:savefail', fail);
    }, []);

    async function flush() { // one write at a time; changes made meanwhile are written right after
        if (running.current) return;
        running.current = true;
        try { while (latest.current) {
            const { project: p, slots: s, updated, auto, off } = latest.current;
            latest.current = null;
            const files = fileRefs(meta.id, p, s, mediaId), keys = new Set(files.images.map(i => i.key));
            let ok = true;
            for (const img of files.images) {
                const file = s[img.slot].file;
                if (stored.current.get(img.key) === file) continue;
                if (await saveAudio(img.key, file)) stored.current.set(img.key, file); else ok = false;
            }
            try {
                if(!ok) throw Error('Media write failed');
                await putProject({ id: meta.id, name: meta.name, templateId: meta.templateId, updated, project: p, files, auto, off, thumb: thumb.current });
                for (const key of [...stored.current.keys()]) if (!keys.has(key)) { stored.current.delete(key); deleteAudio(key); }
            } catch { ok = false; }
            setSaved(ok ? 'Saved on this device' : 'Not saved: browser storage is full or blocked');
        }
        } catch { setSaved('Save failed. Keep this tab open and back up your project.'); }
        finally { running.current = false; }
    }

    useEffect(() => {
        if (!meta || !restored) return;
        // just opening a template must not create a saved copy
        if (!exists.current && !edited && !slots.some(x => x?.file)) return;
        exists.current = true;
        const updated = Date.now();
        try { localStorage.setItem(journalKey(meta.id), JSON.stringify({ updated, project })); } catch { /* IndexedDB still saves */ }
        latest.current = { project, slots, updated, auto: [...autoMade.current.keys()].filter(k => slots[cutOf(k)]?.file), off: [...declined.current].filter(([k, f]) => slots[k]?.file === f).map(([k]) => k) };
        thumb.current = snapshot() ?? thumb.current; // picture for the project list
        last.current = latest.current;
        setSaved('Saving…');
        flush();
    }, [project, slots, restored]); // eslint-disable-line react-hooks/exhaustive-deps

    // photos fade in and templates play, so take the list picture again once the preview has settled
    useEffect(() => {
        const t = setTimeout(() => {
            const next = last.current && snapshot();
            if (!next || next === thumb.current) return;
            thumb.current = next;
            latest.current = last.current;
            flush();
        }, 2500);
        return () => clearTimeout(t);
    }, [project, slots, restored]); // eslint-disable-line react-hooks/exhaustive-deps

    return { restored, saved: mediaFailure ? 'A media save failed. Keep this tab open and check device storage.' : saved };
}
