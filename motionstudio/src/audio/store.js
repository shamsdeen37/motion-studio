// Keeps the imported audio file in IndexedDB so a project can be reopened without re-importing it. Everything stays on the device.
const open = () => new Promise((res, rej) => { const r = indexedDB.open('motionstudio', 1); r.onupgradeneeded = () => r.result.createObjectStore('audio'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = async (mode, fn) => {
    const db = await open();
    try {
        return await new Promise((resolve, reject) => {
            const t = db.transaction('audio', mode);
            const q = fn(t.objectStore('audio'));
            t.oncomplete = () => resolve(q?.result);
            t.onerror = t.onabort = () => reject(t.error || q?.error);
        });
    } finally {
        db.close();
    }
};
/** Resolves true when stored, false when the browser refused (full or blocked). */
// Some WebKit stores accept raw bytes but reject File or Blob values.
// Keep the extra in-memory copy bounded, and never retry a full disk.
export async function saveAudio(id, blob) {
    try {
        try { await tx('readwrite', store => store.put(blob, id)); }
        catch (e) {
            if (!(blob instanceof Blob) || blob.size > 16 * 1024 * 1024 ||
                ['QuotaExceededError','SecurityError'].includes(e?.name)) throw e;
            const record = { bytes: await blob.arrayBuffer(), mime: blob.type, name: blob.name, modified: blob.lastModified };
            await tx('readwrite', store => store.put(record, id));
        }
        return true;
    } catch {
        window.dispatchEvent(new Event('motionstudio:savefail'));
        return false;
    }
}
export async function loadAudio(id) {
    try {
        const value = await tx('readonly', store => store.get(id));
        if (!(value?.bytes instanceof ArrayBuffer)) return value;
        const options = { type: value.mime, lastModified: value.modified };
        return value.name == null ? new Blob([value.bytes], options) : new File([value.bytes], value.name, options);
    } catch { return null; }
}
export const deleteAudio = (id) => tx('readwrite', s => s.delete(id)).catch(() => { });
