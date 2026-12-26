// A browser that runs out of memory kills the tab: no JavaScript error, just a reload.
// So we note that heavy work is running; if the note is still there on the next load, the page crashed.
const KEY = 'editor:busy';
const running = { photo: 0, cutout: 0 };
const store = (fn) => { try { return fn(window.sessionStorage); } catch { return null; } };
const write = () => store(s => {
    const job = running.cutout ? 'cutout' : running.photo ? 'photo' : null;
    if (job) s.setItem(KEY, job); else s.removeItem(KEY);
});

export const crashedDuring = store(s => s.getItem(KEY));
store(s => s.removeItem(KEY));
export const CRASH_MESSAGE = !crashedDuring ? null
    : crashedDuring === 'cutout' ? 'The app crashed while removing a photo background (the device likely ran out of memory). Automatic removal is paused; you can retry it one photo at a time.'
        : 'The app crashed while processing your photos (the device likely ran out of memory). Try adding fewer photos at once.';

if (typeof window !== 'undefined') { // a normal reload or leaving the page is not a crash
    window.addEventListener('pagehide', () => store(s => s.removeItem(KEY)));
    window.addEventListener('pageshow', write);
}

export async function guarded(job, fn) {
    running[job]++; write();
    try { return await fn(); }
    finally { running[job]--; write(); }
}
