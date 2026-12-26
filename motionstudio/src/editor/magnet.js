// Magnetic main track (like CapCut): photos sit back to back from 0, so there are never gaps.
import { cutsOf, removeTransition } from './cuts';

const r3 = (n) => +(+n).toFixed(3);
const copy = (v) => JSON.parse(JSON.stringify(v));
const mid = (l) => (l.start + l.end) / 2;
const TX = ['txIn', 'txOut', 'txInBak', 'txOutBak'];

/** Gives every photo an id so it can be followed through a delete or reorder. */
export const ensureIds = (d) => (d.imageLayers ?? []).forEach((l, i) => { l.id ??= `img_p${i}`; });

/** True when photos are layered on top of each other on purpose (collages, strips). Those are left alone. */
export function isStacked(d) {
    const L = (d.imageLayers ?? []).filter(l => !l.row).sort((a, b) => a.start - b.start);
    return L.some((l, n) => n && L[n - 1].end - l.start > (l.txInBak?.dur ?? 0) + 0.1);
}

/** The main track: the back-to-back chain of clips. Anything layered over it (cutouts, collage pieces, moved rows) is not part of it. */
export function mainOf(layers = []) {
    let end = -Infinity;
    return layers.filter(l => !l.row).sort((a, b) => a.start - b.start).filter(l => {
        if (l.start < end - (l.txInBak?.dur ?? 0) - 0.1) return false;
        end = l.end; return true;
    });
}

/** Re-packs `d` after an edit; `before` is the project as it was before that edit. */
export function magnet(d, before) {
    // a collage that nobody edited stays exactly as designed
    if (isStacked(before) && JSON.stringify(d.imageLayers) === JSON.stringify(before.imageLayers)) return;
    const old = new Map((before.imageLayers ?? []).map((l, i) => [l.id, { l, i }])), main = new Set(mainOf(before.imageLayers).map(l => l.id));
    const L = (d.imageLayers ?? []).filter(l => !l.row && (main.has(l.id) || !old.has(l.id) || old.get(l.id).l.row)); // includes an overlay sent back to the main track
    // A dragged photo swaps once its leading edge passes the middle of its neighbour (so a long clip can still reach the end).
    const key = (l) => {
        const o = old.get(l.id)?.l;
        if (!o || Math.abs((l.end - l.start) - (o.end - o.start)) > 0.01 || Math.abs(l.start - o.start) < 0.01) return mid(l); // new, trimmed or untouched
        return l.start > o.start ? l.end : l.start;
    };
    const order = [...L].sort((a, b) => key(a) - key(b));
    const find = (id) => order.findIndex(l => l.id === id);

    // transitions whose two photos are no longer neighbours are taken off cleanly
    for (const c of cutsOf(before).filter(x => x.id)) {
        const A = before.imageLayers[c.a], B = before.imageLayers[c.b], x = find(A.id), y = find(B.id);
        if (x >= 0 && y === x + 1) continue;
        const clean = copy(before); removeTransition(clean, c.a, c.b);
        for (const [src, i, at] of [[A, c.a, x], [B, c.b, y]]) {
            const l = order[at], k = clean.imageLayers[i];
            if (!l) continue;
            l.end = r3(l.end + (k.end - k.start) - (src.end - src.start));
            const out = src === A;
            for (const t of ['x', 'y', 'scale', 'rotation', 'opacity', 'blur', 'echo', 'bx', 'by', 'bw', 'bh']) if (k[t]) l[t] = k[t]; else delete l[t];
            delete l[out ? 'txOut' : 'txIn']; delete l[out ? 'txOutBak' : 'txInBak'];
        }
        d.effects = (d.effects ?? []).filter(e => !(e.tx && Math.abs(e.start + e.duration / 2 - c.t) < 0.1));
    }

    let at = 0;
    order.forEach((l, n) => {
        const prev = order[n - 1], overlap = prev?.txOut && l.txIn ? (l.txInBak?.dur ?? 0) : 0;
        if (!prev) for (const k of ['txIn', 'txInBak']) delete l[k];
        const len = l.end - l.start;
        l.start = r3(Math.max(0, at - overlap)); l.end = r3(l.start + len); at = l.end;
    });
    if (order.length) for (const k of ['txOut', 'txOutBak']) delete order[order.length - 1][k];

    // flashes etc. that belong to a surviving transition follow their cut
    for (const c of cutsOf(before).filter(x => x.id)) {
        const a = order[find(before.imageLayers[c.a].id)], b = order[find(before.imageLayers[c.b].id)];
        if (!a?.txOut || !b?.txIn) continue;
        const delta = (a.end + b.start) / 2 - c.t;
        for (const e of d.effects ?? []) if (e.tx && !e.moved && Math.abs(e.start + e.duration / 2 - c.t) < 0.1) { e.start = r3(Math.max(0, e.start + delta)); e.moved = true; }
    }
    for (const e of d.effects ?? []) delete e.moved;

    // the video is as long as the longest thing in it, so nothing gets cut off
    const ends = ['imageLayers', 'textLayers', 'lineLayers', 'stickerLayers', 'shapeLayers'].flatMap(k => (d[k] ?? []).map(l => l.end));
    for (const e of d.effects ?? []) if (e.trigger !== 'beat') ends.push((e.start ?? 0) + e.duration);
    if (ends.length) d.duration = r3(Math.max(1, ...ends));
}
export const stripTransition = (l) => TX.forEach(k => delete l[k]);
