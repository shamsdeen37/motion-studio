// One preview at a time, anywhere in the app: listen to a sound before adding it.
import { useEffect, useSyncExternalStore } from 'react';

let audio = null, playing = null, ownUrl = null;
const listeners = new Set();
const emit = () => listeners.forEach(f => f());

export function stopPreview() {
    audio?.pause(); audio = null;
    if (ownUrl) URL.revokeObjectURL(ownUrl);
    ownUrl = null;
    if (playing != null) { playing = null; emit(); }
}

/** source: a URL string, or a function returning a Blob. Must be called from a tap (iPhone rule). */
export function togglePreview(key, source, onError) {
    const again = playing === key;
    stopPreview();
    if (again) return;
    let url = source;
    if (typeof source === 'function') { const blob = source(); if (!blob) return onError?.(); url = ownUrl = URL.createObjectURL(blob); }
    window.dispatchEvent(new Event('preview-start')); // the editor pauses the video
    const a = audio = new Audio(url);
    playing = key; emit();
    a.onended = () => { if (audio === a) stopPreview(); };
    a.play()?.catch(() => { if (audio === a) { stopPreview(); onError?.(); } });
}

export function usePlaying() {
    useEffect(() => stopPreview, []); // closing the panel stops the sound
    return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => playing);
}
