// "My projects": the free editor's saved work. Everything stays in this browser's IndexedDB.
// Record: { id, name, updated, project: <timeline JSON>, files: { images:[{slot,key,name,type}], music, videos:[{key,name}], sounds:[{key,name}] } }
// A browser never reveals where a file sits on disk, so each file is copied into IndexedDB and the JSON stores its key and name.
import { deleteAudio as deleteFile } from '../audio/store';
import { slotMap } from '../hooks/slotMap';

const open = () => new Promise((res, rej) => {
    const r = indexedDB.open('motionstudio-projects', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('projects', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
        const t = db.transaction('projects', mode), q = fn(t.objectStore('projects'));
        t.oncomplete = () => { db.close(); res(q?.result); }; t.onerror = t.onabort = () => { db.close(); rej(t.error); };
    });
};
export const listProjects = async () => (await tx('readonly', s => s.getAll())).sort((a, b) => b.updated - a.updated);
export const getProject = (id) => tx('readonly', s => s.get(id));
export const putProject = (rec) => tx('readwrite', s => s.put(rec));
export async function removeProject(rec) {
    await tx('readwrite', s => s.delete(rec.id));
    try { localStorage.removeItem(journalKey(rec.id)); if (rec.id === templateRecordId(rec.templateId)) localStorage.removeItem(`motionstudio:project:${rec.templateId}`); } catch { /* ignore */ }
    // projects made from one template share music and video keys, so keep any file another project still uses
    const keys = (r) => { const f = r.files ?? {}; return [f.music, ...[...(f.images ?? []), ...(f.videos ?? []), ...(f.sounds ?? [])].map(x => x.key)].filter(Boolean); };
    const used = new Set((await listProjects()).flatMap(keys));
    for (const key of keys(rec)) if (!used.has(key)) deleteFile(key);
}

// The journal is a synchronous copy of the timeline JSON, so a refresh in the middle of an IndexedDB write loses nothing.
export const journalKey = (id) => `motionstudio:journal:${id}`;
export const templateRecordId = (tid) => `tpl:${tid}`;

/** The newest saved copy of a project or template edit: { rec, project }. Both null when nothing was saved. */
export async function loadSaved(id, templateId) {
    const rec = (await getProject(id).catch(() => null)) ?? null;
    let project = rec?.project ?? null;
    try {
        const j = JSON.parse(localStorage.getItem(journalKey(id)));
        if (j && j.updated > (rec?.updated ?? 0)) project = j.project;
        if (!project && templateId) project = JSON.parse(localStorage.getItem(`motionstudio:project:${templateId}`)); // saves made before this change
    } catch { /* ignore */ }
    return { rec, project };
}

export const FORMATS = [['Vertical 9:16', 1080, 1920], ['Horizontal 16:9', 1920, 1080], ['Square 1:1', 1080, 1080]];
export function newProject(width, height) {
    const id = `proj_${Date.now().toString(36)}`, name = 'My video';
    const project = { id, name, category: 'My projects', width, height, fps: 30, duration: 10, requiredImages: 60, keepCase: true, beats: [], imageLayers: [], textLayers: [], effects: [] };
    return { id, name, updated: Date.now(), project, files: { images: [], music: null, videos: [], sounds: [] } };
}

/** The file references that belong in a saved record. */
export function fileRefs(pid, project, slots, mid = pid) { // mid = prefix of music / video / sound keys
    const uniq = (list) => [...new Map(list.map(x => [x.key, x])).values()];
    return {
        // every slot that holds a real file: template photos, cutouts AND extra photos (hooks/slotMap.js), so an extra survives a reload
        images: slots.flatMap((s, slot) => (s?.file ? [{ slot, key: `${pid}:img:${slot}`, name: s.file.name ?? (slotMap(project?.requiredImages ?? 0).isExtra(slot) ? `extra-${slot}` : `photo-${slot + 1}`), type: s.file.type }] : [])),
        music: project.audio ? mid : null,
        videos: uniq((project.imageLayers ?? []).filter(l => l.vid).map(l => ({ key: `${mid}:${l.vid}`, name: l.name }))),
        sounds: uniq((project.audioClips ?? []).filter(c => !/^(sfx|lib):/.test(c.src)).map(c => ({ key: `${mid}:${c.src}`, name: c.name }))),
    };
}
