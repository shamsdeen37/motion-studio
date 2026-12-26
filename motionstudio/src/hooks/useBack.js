import { useEffect, useRef } from 'react';

// Phone / browser Back closes the newest open panel before it leaves the page.
const stack = [];
let depth = 0, going = false, queued = false;
function sync() {
    queued = false;
    if (going) return;
    if (depth && window.history.state?.ui !== depth) depth = 0; // the route changed underneath us
    while (depth < stack.length) window.history.pushState({ ...window.history.state, ui: ++depth }, '');
    if (depth > stack.length) { const n = depth - stack.length; depth = stack.length; going = true; window.history.go(-n); }
}
const later = () => { if (!queued) { queued = true; setTimeout(sync); } };
if (typeof window !== 'undefined') window.addEventListener('popstate', () => {
    if (going) { going = false; later(); return; }
    if (!depth) return;
    depth--;
    stack.pop()?.close();
});

export default function useBack(open, close) {
    const ref = useRef(close);
    ref.current = close;
    useEffect(() => {
        if (!open) return;
        const item = { close: () => ref.current() };
        stack.push(item); later();
        return () => { const i = stack.indexOf(item); if (i >= 0) { stack.splice(i, 1); later(); } };
    }, [open]);
}
