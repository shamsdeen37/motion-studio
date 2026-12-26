import { dropTransitions } from './cuts';
// Multi-selection + group editing helpers for the timeline (pure functions: they mutate the draft they are given).
// An "item" is { kind, i } like the editor's selection; { kind: 'audio' } is the music clip.
import { KINDS } from './schema';
import { canSplit, duplicateLayer, listOf, splitLayer } from './ops';
import { clipLen } from '../audio/audio';

const r3 = (n) => +(+n).toFixed(3);
const MIN = 0.05;

export const same = (a, b) => !!a && !!b && a.kind === b.kind && (a.kind === 'audio' || a.i === b.i);
export const has = (list, it) => list.some(x => same(x, it));
export const toggle = (list, it) => (has(list, it) ? list.filter(x => !same(x, it)) : [...list, it]);
export const isTimed = (it) => it.kind !== 'scene';

/** { s, e } in seconds for an item, or null when it has no place on the timeline (camera, beat-triggered effects, missing). */
export function span(p, it) {
    if (it.kind === 'audio') return p.audio ? { s: p.audio.start ?? 0, e: (p.audio.start ?? 0) + clipLen(p.audio) } : null;
    if (it.kind === 'scene') return null;
    const l = (p[KINDS[it.kind]?.list] ?? [])[it.i];
    if (!l) return null;
    if (it.kind === 'effect') return l.trigger === 'beat' ? null : { s: l.start ?? 0, e: (l.start ?? 0) + l.duration };
    return { s: l.start, e: l.end };
}
export const spans = (p, items) => items.map(m => ({ m, ...span(p, m) })).filter(x => x.s != null);
export function bounds(p, items) {
    const sp = spans(p, items);
    return sp.length ? { s: Math.min(...sp.map(x => x.s)), e: Math.max(...sp.map(x => x.e)) } : null;
}

/** Moves one item so it starts at `start`, keeping its length. */
export function placeAt(d, it, start) {
    start = r3(Math.max(0, start));
    if (it.kind === 'audio') { if (d.audio) d.audio.start = start; return; }
    const l = listOf(d, it.kind)[it.i]; if (!l) return;
    if (it.kind === 'effect') l.start = start; else { const len = l.end - l.start; l.start = start; l.end = r3(start + len); }
}
/** Sets an item's length (video clips and effects; music is trimmed instead). */
function setLen(d, it, len) {
    len = Math.max(MIN, len);
    if (it.kind === 'audio') { const a = d.audio; if (a) a.trimEnd = r3(Math.min(a.fileDuration ?? Infinity, (a.trimStart ?? 0) + len)); return; }
    const l = listOf(d, it.kind)[it.i]; if (!l) return;
    if (it.kind === 'effect') l.duration = r3(len); else l.end = r3(l.start + len);
}

// ---------------------------------------------------------------- delete / duplicate / split / hide
const byKind = (items) => { const m = {}; for (const it of items) if (isTimed(it) && it.kind !== 'audio') (m[it.kind] ??= []).push(it.i); return m; };

export function deleteMany(d, items) {
    dropTransitions(d, items.filter(it => it.kind === 'image').map(it => it.i));
    for (const [kind, idx] of Object.entries(byKind(items))) for (const i of [...new Set(idx)].sort((a, b) => b - a)) listOf(d, kind).splice(i, 1);
    if (items.some(it => it.kind === 'audio')) delete d.audio;
}
/** Delete and close the gap they leave on their own track kind (CapCut "ripple delete"). */
export function rippleDelete(d, items) {
    const gone = {};
    dropTransitions(d, items.filter(it => it.kind === 'image').map(it => it.i));
    for (const [kind, idx] of Object.entries(byKind(items))) {
        const list = listOf(d, kind), hit = new Set(idx);
        gone[kind] = [...hit].map(i => { const l = list[i]; return l ? (kind === 'effect' ? { s: l.start ?? 0, e: (l.start ?? 0) + l.duration } : { s: l.start, e: l.end }) : null; }).filter(Boolean);
    }
    deleteMany(d, items.filter(it => it.kind !== 'audio'));
    for (const [kind, spans_] of Object.entries(gone)) for (const l of listOf(d, kind)) {
        const st = l.start ?? 0, shift = spans_.reduce((n, x) => n + (x.e <= st + 1e-3 ? x.e - x.s : 0), 0);
        if (!shift) continue;
        if (kind === 'effect') l.start = r3(st - shift); else { l.start = r3(l.start - shift); l.end = r3(l.end - shift); }
    }
}
/** Returns the selection that points at the new copies. */
export function duplicateMany(d, items) {
    const out = [];
    for (const [kind, idx] of Object.entries(byKind(items))) for (const i of [...new Set(idx)].sort((a, b) => a - b)) out.push({ kind, i: duplicateLayer(d, kind, i) });
    return out;
}
/** Cuts every selected clip that is under time t. Returns the new selection (right halves of the cut clips). */
export function splitMany(d, items, t) {
    const out = [];
    for (const [kind, idx] of Object.entries(byKind(items))) {
        if (kind === 'effect') { idx.forEach(i => out.push({ kind, i })); continue; }
        let added = 0;
        for (const i of [...new Set(idx)].sort((a, b) => a - b)) {
            const real = i + added, l = listOf(d, kind)[real];
            if (l && canSplit(l, t)) { splitLayer(d, kind, real, t); added++; out.push({ kind, i: real + 1 }); } else out.push({ kind, i: real });
        }
    }
    return out;
}
export function hideMany(d, items) {
    const ls = items.filter(it => isTimed(it) && it.kind !== 'audio').map(it => listOf(d, it.kind)[it.i]).filter(Boolean);
    const allHidden = ls.length > 0 && ls.every(l => l.hidden);
    for (const l of ls) { if (allHidden) delete l.hidden; else l.hidden = true; }
}
/** Trim every selected clip's start (side "start") or end (side "end") to time t. */
export function trimTo(d, items, t, side) {
    for (const it of items) {
        if (it.kind === 'audio' || it.kind === 'scene') continue;
        const l = listOf(d, it.kind)[it.i]; if (!l) continue;
        if (it.kind === 'effect') { const s = l.start ?? 0, e = s + l.duration; if (side === 'start' && t > s && t < e - MIN) { l.start = r3(t); l.duration = r3(e - t); } else if (side === 'end' && t > s + MIN && t < e) l.duration = r3(t - s); continue; }
        if (side === 'start' && t > l.start && t < l.end - MIN) { if (it.kind === 'sound' || l.vid) l.offset = r3((l.offset ?? 0) + (t - l.start) * (l.speed ?? 1)); l.start = r3(t); }
        else if (side === 'end' && t > l.start + MIN && t < l.end) l.end = r3(t);
    }
}

// ---------------------------------------------------------------- alignment
const overlap = (a, b) => Math.max(0, Math.min(a.e, b.e) - Math.max(a.s, b.s));
const distance = (a, b) => (overlap(a, b) > 0 ? 0 : Math.min(Math.abs(a.s - b.e), Math.abs(b.s - a.e)));

export const ALIGN = [
    ['start', 'Align start', 'Line every selected clip up with the earliest start'],
    ['end', 'Align end', 'Line every selected clip up with the latest end'],
    ['length', 'Same length', 'Give every clip the length of the one you clicked last'],
    ['fit', 'Fit to photo', 'Stretch captions, stickers, effects and music to the photo clip they overlap'],
    ['join', 'Join', 'Put the selected clips one after another with no gaps'],
    ['beat', 'To beat', 'Move each clip so it starts on the nearest beat marker'],
];

/**
 * alignMany(draft, items, mode, primary). Returns false when nothing could be done (so the UI can say so).
 *  start / end   -> all clips share the earliest start / latest end
 *  length        -> all clips get the length of `primary` (music gets trimmed)
 *  fit           -> non-photo clips take the time range of the photo clip they overlap most (selected photos win, else any photo)
 *  join          -> clips in time order, back to back from the first one's start
 *  beat          -> each clip starts on the nearest beat marker
 */
export function alignMany(d, items, mode, primary) {
    const sp = spans(d, items);
    if (!sp.length) return false;
    if (mode === 'start') { const s = Math.min(...sp.map(x => x.s)); sp.forEach(x => placeAt(d, x.m, s)); return sp.length > 1; }
    if (mode === 'end') { const e = Math.max(...sp.map(x => x.e)); sp.forEach(x => placeAt(d, x.m, e - (x.e - x.s))); return sp.length > 1; }
    if (mode === 'length') {
        const ref = (primary && sp.find(x => same(x.m, primary))) ?? sp[sp.length - 1], len = ref.e - ref.s;
        sp.forEach(x => { if (x !== ref) setLen(d, x.m, len); }); return sp.length > 1;
    }
    if (mode === 'join') {
        const order = [...sp].sort((a, b) => a.s - b.s || a.e - b.e); let at = order[0].s;
        for (const x of order) { placeAt(d, x.m, at); at += x.e - x.s; } return order.length > 1;
    }
    if (mode === 'beat') {
        const beats = d.beats ?? []; if (!beats.length) return false;
        sp.forEach(x => { const b = beats.reduce((n, v) => (Math.abs(v - x.s) < Math.abs(n - x.s) ? v : n), beats[0]); placeAt(d, x.m, b); }); return true;
    }
    if (mode === 'fit') {
        const photo = (m) => m.kind === 'image', selPhotos = sp.filter(x => photo(x.m)).map(x => ({ s: x.s, e: x.e }));
        const refs = selPhotos.length ? selPhotos : (d.imageLayers ?? []).map(l => ({ s: l.start, e: l.end }));
        if (!refs.length) return false;
        let n = 0;
        for (const x of sp) {
            if (photo(x.m)) continue;
            const best = refs.reduce((b, r) => { const o = overlap(x, r), db = b ? overlap(x, b) : -1; return o > db || (o === db && o === 0 && distance(x, r) < distance(x, b)) ? r : b; }, null);
            placeAt(d, x.m, best.s); setLen(d, x.m, best.e - best.s); n++;
        }
        return n > 0;
    }
    return false;
}
