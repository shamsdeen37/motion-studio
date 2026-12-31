import { mainOf } from './magnet';
import { cleanLayer, dropTransitions } from './cuts';
import { sourceTime } from '../video/videoClips';
import { KINDS } from './schema';
import { uid } from './useProject';
import { sample, zOf, OVERLAY_Z } from '../engine/animation';
import { fileTimeAt } from '../audio/audio';

export const listOf = (d, kind) => d[KINDS[kind].list] ?? (d[KINDS[kind].list] = []);
export const getLayer = (p, sel) => (!sel ? null : sel.kind === 'audio' ? (p.audio ?? null) : sel.kind === 'scene' ? (p.scene ?? {}) : (p[KINDS[sel.kind].list] ?? [])[sel.i]);
const pop = (a = 0) => [{ t: a, v: 0 }, { t: a + 0.18, v: 1.15, ease: 'easeOut' }, { t: a + 0.32, v: 1, ease: 'easeInOut' }];

export function defaultLayer(kind, t, W, H) {
    switch (kind) {
        case 'text': return { id: uid('text'), text: 'New text', start: t, end: t + 2, x: W / 2, y: H / 2, size: Math.round(H * 0.12), fill: '#ffffff', stroke: '#000000', strokeW: 8, weight: 900, scale: pop() };
        case 'line': return { id: uid('line'), start: t, end: t + 1.5, path: [[0.1, 0.7], [0.5, 0.2], [0.9, 0.6]], width: 5, color: '#ffffff', head: [{ t: 0, v: 0 }, { t: 0.7, v: 1, ease: 'easeOut' }] };
        case 'sticker': return { id: uid('heart'), kind: 'heart', start: t, end: t + 1.7, x: W / 2, y: H / 2, size: Math.round(H * 0.16), angle: 0, arrow: [{ t: 0, v: 0 }, { t: 0.6, v: 1, ease: 'easeOut' }], heart: [{ t: 0, v: 0 }, { t: 0.6, v: 0 }, { t: 0.85, v: 1.15, ease: 'punch' }, { t: 1, v: 1 }] };
        case 'image': return { id: uid('img'), slot: 0, start: t, end: t + 2, fit: 'contain' };
        case 'shape': return { id: uid('shape'), shape: 'rect', start: t, end: t + 2, x: W / 2, y: H / 2, w: Math.round(W * 0.5), h: Math.round(H * 0.08), radius: 16, fill: '#8B5CF6', strokeW: 0, scale: pop() };
        case 'effect': return { type: 'flash', start: t, duration: 0.15, color: '#ffffff', intensity: 0.9 };
        default: return null;
    }
}

// ---------------------------------------------------------------- layer order (z): what is in front of what
export const Z_KINDS = ['image', 'line', 'sticker', 'shape', 'text']; // tie-break order when two layers have the same z (same as the renderer)
/** Every visual layer, back -> front, exactly as the renderer stacks them. */
export function zStack(d) {
    const all = [];
    Z_KINDS.forEach((kind, rank) => (d[KINDS[kind].list] ?? []).forEach((l, i) => all.push({ kind, i, l, rank, z: zOf(l, kind) })));
    return all.sort((a, b) => a.z - b.z || a.rank - b.rank || a.i - b.i);
}
const overlaps = (a, b) => a.start < b.end && b.start < a.end;
/**
 * Moves one layer in the stack: 'front' | 'back' | 'forward' | 'backward'.
 * forward/backward hop over the next layer that is on screen at the same time (so one click always changes something you can see).
 * Afterwards every layer gets an explicit, evenly spaced z, so the order is exact and survives saving. Layers that were above effects
 * (text by default) stay in that band unless they are moved out of it. Returns the target's new z.
 */
export function moveZ(d, kind, i, dir) {
    const st = zStack(d).map(x => ({ ...x, over: x.z >= OVERLAY_Z }));
    const at = st.findIndex(x => x.kind === kind && x.i === i);
    if (at < 0) return null;
    const [me] = st.splice(at, 1);
    let to;
    if (dir === 'front') to = st.length;
    else if (dir === 'back') to = 0;
    else if (dir === 'forward') { const k = st.findIndex((x, n) => n >= at && overlaps(x.l, me.l)); to = k < 0 ? st.length : k + 1; }
    else { let k = -1; for (let n = Math.min(at, st.length) - 1; n >= 0; n--) if (overlaps(st[n].l, me.l)) { k = n; break; } to = k < 0 ? 0 : k; }
    st.splice(to, 0, me);
    me.over = st[to + 1]?.over ?? st[to - 1]?.over ?? false; // join the band of the layer it now sits next to
    const w = st.filter(x => !x.over).length;
    st.forEach((x, n) => { x.l.z = x.over ? OVERLAY_Z + (n - w) * 10 + 10 : (n - w) * 10; delete x.l.behind; });
    return me.l.z;
}
export function setZ(d, kind, i, z) { const l = d[KINDS[kind].list]?.[i]; if (l && Number.isFinite(z)) { l.z = z; delete l.behind; } }
export function addLayer(d, kind, t) { const l = defaultLayer(kind, t, d.width, d.height); listOf(d, kind).push(l); return listOf(d, kind).length - 1; }
export const removeLayer = (d, kind, i) => { if (kind === 'image') dropTransitions(d, [i]); listOf(d, kind).splice(i, 1); };
export function duplicateLayer(d, kind, i) {
    const c = JSON.parse(JSON.stringify(cleanLayer(d, kind, i)));
    c.id = uid(kind); delete c.key; // a duplicate must not stay linked to the original's text
    delete c.txIn; delete c.txOut; delete c.txInBak; delete c.txOutBak;
    if (kind === 'effect') c.start = (c.start ?? 0) + 0.2; else { c.start += 0.2; c.end += 0.2; }
    listOf(d, kind).push(c);
    return listOf(d, kind).length - 1;
}
export function writeTrack(d, sel, k, keys) {
    const tgt = sel.kind === 'scene' ? (d.scene = d.scene ?? {}) : d[KINDS[sel.kind].list][sel.i];
    if (keys.length) tgt[k] = keys; else delete tgt[k];
}

/** Rows for the timeline, one per layer. */
export function buildRows(p) {
    const rows = [{ kind: 'scene', i: 0, label: 'Camera', start: 0, end: p.duration }];
    for (const kind of ['image', 'text', 'line', 'sticker', 'shape'])
        (p[KINDS[kind].list] ?? []).forEach((l, i) => rows.push({ kind, i, label: kind === 'text' ? `“${l.text}”` : kind === 'image' ? (l.vid ? `Video · ${l.name}` : `Photo ${l.slot + 1}${l.id ? ' · ' + l.id : ''}`) : (kind === 'sticker' && l.stickerName || l.id || KINDS[kind].label), start: l.start, end: l.end }));
    (p.effects ?? []).forEach((e, i) => rows.push({ kind: 'effect', i, label: `FX · ${e.type}`, start: e.start ?? 0, end: (e.start ?? 0) + e.duration, beat: e.trigger === 'beat' }));
    return rows;
}

export function validateTemplate(o) {
    if (!o || typeof o !== 'object') return 'Not a JSON object.';
    for (const k of ['width', 'height', 'duration', 'fps']) if (!(o[k] > 0)) return `Missing or invalid "${k}".`;
    for (const k of ['imageLayers', 'textLayers', 'effects']) if (!Array.isArray(o[k])) return `"${k}" must be an array.`;
    return null;
}

// ---------------------------------------------------------------- split / paste
const clone = (o) => JSON.parse(JSON.stringify(o));
const r4 = (n) => +(+n).toFixed(4);
const MIN_CLIP = 0.05;

/** True when the playhead is inside the clip with room on both sides. */
export const canSplit = (l, t) => !!l && l.start != null && l.end != null && t > l.start + MIN_CLIP && t < l.end - MIN_CLIP;

/**
 * Cuts one layer in two at absolute time t (CapCut "Split"). Both halves keep animating exactly as the
 * original did: keyframes are re-timed for the right half and each side gets a key at the cut with the
 * value the original had there. Returns the index of the right half.
 */
export function splitLayer(d, kind, i, t) {
    const list = listOf(d, kind), a = list[i], b = clone(a), off = t - a.start;
    // a speed curve cannot be cut in two: each half gets the steady speed that shows the same footage
    let curved = null;
    if (a.vid && a.curve) {
        const at = sourceTime(a, t), from = a.offset ?? 0, to = sourceTime(a, a.end);
        curved = { at, a: (at - from) / off, b: (to - at) / (a.end - t) };
    }
    b.id = uid(kind); // `key` (linked text) is kept on purpose: both halves are the same text
    for (const { k } of KINDS[kind].tracks) {
        const keys = a[k];
        if (!keys?.length) continue;
        const v = r4(sample(keys, off, 0));
        const left = keys.filter(x => x.t < off - 1e-6);
        if (keys.some(x => x.t >= off - 1e-6)) left.push({ t: +off.toFixed(3), v });
        a[k] = left;
        b[k] = [{ t: 0, v }, ...keys.filter(x => x.t > off + 1e-6).map(x => ({ ...x, t: +(x.t - off).toFixed(3) }))];
    }
    a.end = +t.toFixed(3); b.start = +t.toFixed(3);
    if (kind === 'sound' || a.vid) { const fo = off * (a.speed ?? 1); b.offset = r4(a.loop ? fileTimeAt({ trimStart: a.offset ?? 0, loop: true, fileDuration: a.fileDuration, loopStart: a.loopFrom ?? a.offset ?? 0 }, fo) : (a.offset ?? 0) + fo); if (a.loop) b.loopFrom = r4(a.loopFrom ?? a.offset ?? 0); a.fadeOut = 0; b.fadeIn = 0; } // carry on where the left half stopped
    delete a.txOut; delete a.txOutBak; delete b.txIn; delete b.txInBak; // the new cut has no transition
    if (curved) {
        b.offset = r4(curved.at); a.speed = r4(curved.a); b.speed = r4(curved.b);
        for (const l of [a, b]) { l.volume = l.volumeBefore ?? 1; delete l.volumeBefore; delete l.curve; }
    }
    list.splice(i + 1, 0, b);
    return i + 1;
}

/** Changes a sound clip's speed (0.1-10). The clip keeps its start; its end moves so the same part of the file is still used. */
export function setClipSpeed(d, i, speed) {
    const c = d.audioClips[i], s = Math.min(10, Math.max(0.1, +speed || 1)), span = (c.end - c.start) * (c.speed ?? 1);
    const room = c.loop ? Infinity : (c.fileDuration - (c.offset ?? 0)) / s;
    c.end = +(c.start + Math.min(span / s, room)).toFixed(3);
    if (s === 1) delete c.speed; else c.speed = +s.toFixed(2);
}

/** Pastes a copied layer so that it starts at time t. Returns its index. */
export function pasteLayer(d, kind, layer, t) {
    const c = clone(layer); c.id = uid(kind); delete c.key;
    if (kind === 'effect') c.start = t; else { const len = c.end - c.start; c.start = +t.toFixed(3); c.end = +(t + len).toFixed(3); }
    listOf(d, kind).push(c);
    return listOf(d, kind).length - 1;
}

// ---------------------------------------------------------------- timeline tracks (CapCut style)
export const TRACK_ORDER = ['effect', 'text', 'sticker', 'shape', 'line', 'image']; // top -> bottom (front -> back)
const TRACK_LABEL = { image: 'Photos', text: 'Text', line: 'Lines', sticker: 'Stickers', shape: 'Shapes', effect: 'Effects' };

const clipsOf = (p, kind) => (p[KINDS[kind].list] ?? []).map((l, i) => {
    if (kind === 'effect') { const s = l.start ?? 0; return { kind, i, start: s, end: s + l.duration, label: l.type, beat: l.trigger === 'beat', hidden: !!l.hidden }; }
    const label = kind === 'text' ? `“${l.text}”` : kind === 'image' ? (l.vid ? `Video · ${l.name}` : `Photo ${(l.slot ?? 0) + 1}`) : (kind === 'sticker' && l.stickerName || l.id || KINDS[kind].label);
    return { kind, i, start: l.start, end: l.end, slack: l.txInBak?.dur, label, slot: kind === 'image' ? (l.vid ?? l.slot) : undefined, hidden: !!l.hidden };
});

/**
 * Greedy lane packing: clips that do not overlap share one track, like CapCut's main track.
 * `frozen` (Map "kind:i" -> lane) keeps clips on their track while a drag is in progress so rows do not jump.
 */
export function packLanes(clips, frozen) {
    const ends = [];
    const order = clips.map((_, k) => k).filter(k => !clips[k].beat).sort((a, b) => clips[a].start - clips[b].start || a - b);
    for (const k of order) {
        const c = clips[k]; let lane = frozen?.get(`${c.kind}:${c.i}`);
        if (lane == null) { lane = ends.findIndex(e => e != null && e <= c.start + (c.slack ?? 0) + 1e-3); if (lane < 0) lane = ends.length; }
        ends[lane] = Math.max(ends[lane] ?? 0, c.end); c.lane = lane;
    }
    let next = ends.length;
    for (const c of clips) if (c.beat) { c.lane = frozen?.get(`${c.kind}:${c.i}`) ?? next++; }
    return Math.max(0, ...clips.map(c => c.lane + 1));
}

/** Rows for the CapCut-style timeline: tracks of clips (+ the camera track at the bottom). */
export function buildLanes(p, frozen) {
    const rows = [];
    for (const kind of TRACK_ORDER) {
        const all = clipsOf(p, kind); if (!all.length) continue;
        // photos / videos dragged off the main track keep their own row: negative = above it, positive = below
        const rowOf = (c) => (kind === 'image' ? p.imageLayers[c.i]?.row ?? 0 : 0);
        // the whole main track stays on one row, even where a transition makes two clips overlap
        const main = new Set(kind === 'image' ? mainOf(p.imageLayers) : []);
        const onMain = all.filter(c => main.has(p.imageLayers?.[c.i]));
        if (onMain.length) rows.push(...[...new Set(all.map(rowOf))].filter(n => n < 0).sort((a, b) => a - b).map(n => ({ key: `image:o${n}`, kind, label: 'Overlay', clips: all.filter(c => rowOf(c) === n) })), { key: 'image:0', kind, label: TRACK_LABEL[kind], clips: onMain });
        const clips = all.filter(c => !rowOf(c) && !onMain.includes(c)), first = onMain.length ? 1 : 0;
        const extra = (n) => ({ key: `image:o${n}`, kind, label: 'Overlay', clips: all.filter(c => rowOf(c) === n) });
        const nums = [...new Set(all.map(rowOf))].filter(Boolean).sort((a, b) => a - b);
        if (!onMain.length) rows.push(...nums.filter(n => n < 0).map(extra));
        const n = packLanes(clips, frozen);
        for (let lane = 0; lane < n; lane++) {
            const mine = clips.filter(c => c.lane === lane);
            if (mine.length) rows.push({ key: `${kind}:${lane + first}`, kind, label: TRACK_LABEL[kind] + (n + first > 1 ? ` ${lane + 1 + first}` : ''), clips: mine });
        }
        rows.push(...nums.filter(n => n > 0).map(extra));
    }
    rows.push({ key: 'scene', kind: 'scene', label: 'Camera', clips: [{ kind: 'scene', i: 0, start: 0, end: p.duration, label: 'Zoom / pan' }] });
    return rows;
}
