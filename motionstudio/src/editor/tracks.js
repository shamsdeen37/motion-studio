import { sample } from '../engine/animation';

const round = (n, d = 4) => +(+n).toFixed(d);
const EPS = 1 / 120; // keys closer than this (≈ a frame at 60fps) count as the same key

/** Insert or update the key at time t (keeps keys sorted). */
export function upsertKey(track = [], t, v, ease) {
    const i = track.findIndex(k => Math.abs(k.t - t) < EPS);
    const key = { t: i >= 0 ? track[i].t : round(Math.max(0, t), 3), v: round(v) }; // an existing key keeps its time
    const e = ease ?? (i >= 0 ? track[i].ease : undefined);
    if (e) key.ease = e;
    const out = [...track];
    if (i >= 0) out[i] = key; else out.push(key);
    return out.sort((a, b) => a.t - b.t);
}
export const removeKey = (track = [], i) => track.filter((_, k) => k !== i);
export const keyIndexAt = (track = [], t) => track.findIndex(k => Math.abs(k.t - t) < EPS);
export function patchKey(track = [], i, patch) {
    const out = track.map((k, n) => (n === i ? { ...k, ...patch } : k));
    for (const k of out) { if (k.ease === '' || k.ease === 'linear') delete k.ease; }
    return out.sort((a, b) => a.t - b.t);
}
/** Value of a track at (layer-relative) time lt. */
export const valueAt = (track, lt, def) => sample(track, lt, def);
/** Sampled polyline for the mini graph. */
export function curve(track, duration, def, n = 60) {
    return Array.from({ length: n + 1 }, (_, i) => { const t = (duration * i) / n; return [t, sample(track, t, def)]; });
}

// ---- generic object path helpers ("shadow.color", "path.0.1")
export function getPath(o, path) { return path.split('.').reduce((a, k) => (a == null ? a : a[k]), o); }
export function setPath(o, path, value, nestedDefaults = {}) {
    const keys = path.split('.');
    let cur = o;
    keys.slice(0, -1).forEach((k, i) => {
        if (cur[k] == null) cur[k] = i === 0 && nestedDefaults[k] ? { ...nestedDefaults[k] } : /^\d+$/.test(keys[i + 1]) ? [] : {};
        cur = cur[k];
    });
    cur[keys[keys.length - 1]] = value;
}
