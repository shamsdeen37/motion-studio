// Keeps the imported audio file in IndexedDB so a project can be reopened without re-importing it. Everything stays on the device.
const open = () => new Promise((res, rej) => { const r = indexedDB.open('motionstudio', 1); r.onupgradeneeded = () => r.result.createObjectStore('audio'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('audio', mode), q = fn(t.objectStore('audio')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
export const saveAudio = (id, blob) => tx('readwrite', s => s.put(blob, id)).catch(() => { });
export const loadAudio = (id) => tx('readonly', s => s.get(id)).catch(() => null);
export const deleteAudio = (id) => tx('readwrite', s => s.delete(id)).catch(() => { });
