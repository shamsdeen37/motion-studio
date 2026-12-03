import { KINDS, SCENE_TRACKS } from './schema';
import { keyIndexAt, removeKey, upsertKey, valueAt } from './tracks';

// Pure helpers for selecting / deleting / stepping through keyframes. A selected key is
//   { kind, i, track, idx }   (kind 'scene' = the camera; i is the layer index)
export const tracksOf = (kind) => (kind === 'scene' ? SCENE_TRACKS : KINDS[kind]?.tracks ?? []);
const holder = (d, kind, i) => (kind === 'scene' ? (d.scene = d.scene ?? {}) : d[KINDS[kind].list]?.[i]);
export const offsetOf = (layer, kind) => (kind === 'scene' ? 0 : layer?.start ?? 0);
const EPS = 0.012;

/** The key itself, or undefined if the selection no longer points at one (after undo, delete, ...). */
export const keyAt = (project, k) => {
    if (!k) return undefined;
    const l = k.kind === 'scene' ? project.scene : project[KINDS[k.kind]?.list]?.[k.i];
    return l?.[k.track]?.[k.idx];
};

/** Every key of a layer on one absolute-time line, sorted. */
export function allKeys(layer, kind) {
    const off = offsetOf(layer, kind), out = [];
    for (const tr of tracksOf(kind)) (layer?.[tr.k] ?? []).forEach((k, idx) => out.push({ track: tr.k, idx, t: off + k.t, v: k.v }));
    return out.sort((a, b) => a.t - b.t);
}

/** Next (dir > 0) or previous (dir < 0) key relative to `time`, across all tracks of the layer. */
export function neighborKey(layer, kind, time, dir) {
    const ks = allKeys(layer, kind);
    return dir > 0 ? ks.find(k => k.t > time + EPS) : [...ks].reverse().find(k => k.t < time - EPS);
}

/** Deletes the selected key. An emptied track is removed so the property falls back to its constant value. */
export function deleteKey(d, sel) {
    const h = holder(d, sel.kind, sel.i);
    if (!h?.[sel.track]?.[sel.idx]) return false;
    const keys = removeKey(h[sel.track], sel.idx);
    if (keys.length) h[sel.track] = keys; else delete h[sel.track];
    return true;
}

/** Diamond button: remove the key at the playhead, or add one holding the current value. Returns 'added' | 'removed'. */
export function toggleKeyAt(d, kind, i, track, time) {
    const h = holder(d, kind, i), keys = h[track] ?? [], lt = Math.max(0, time - offsetOf(h, kind));
    const idx = keyIndexAt(keys, lt);
    if (idx >= 0) { deleteKey(d, { kind, i, track, idx }); return 'removed'; }
    const def = tracksOf(kind).find(t => t.k === track)?.d ?? 0;
    h[track] = upsertKey(keys, lt, valueAt(keys, lt, def));
    return 'added';
}

/** Index of the key at the playhead on a track (or -1). */
export const keyAtTime = (layer, kind, track, time) => keyIndexAt(layer?.[track] ?? [], time - offsetOf(layer, kind));
