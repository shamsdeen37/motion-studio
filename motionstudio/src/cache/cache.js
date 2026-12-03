// Tiny IndexedDB key-value cache (async, far larger than localStorage's ~5 MB). Every call fails soft:
// in private mode / blocked storage it resolves undefined and the app simply fetches from the network.
const NAME = 'motionstudio-cache';
let dbP = null;
const open = () => (dbP ??= new Promise((res) => {
    try {
        const r = indexedDB.open(NAME, 1);
        r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('bodies'); };
        r.onsuccess = () => res(r.result);
        r.onerror = r.onblocked = () => res(null);
    } catch { res(null); }
}));

async function run(store, mode, fn) {
    const db = await open();
    if (!db) return undefined;
    return new Promise((res) => {
        try {
            const tx = db.transaction(store, mode), req = fn(tx.objectStore(store));
            tx.oncomplete = () => res(req?.result);
            tx.onerror = tx.onabort = () => res(undefined);
        } catch { res(undefined); }
    });
}
export const idbGet = (store, key) => run(store, 'readonly', s => s.get(key));
export const idbSet = (store, key, val) => run(store, 'readwrite', s => s.put(val, key));
export const idbDel = (store, key) => run(store, 'readwrite', s => s.delete(key));
export const idbKeys = (store) => run(store, 'readonly', s => s.getAllKeys());
