// Cuts between photo clips, and replacing / removing the transition on a cut.
import { KINDS } from './schema';
import { applyTransition, pairsFor, transitionById } from './transitions';

const TRACKS = ['x', 'y', 'scale', 'rotation', 'opacity', 'blur', 'echo', 'bx', 'by', 'bw', 'bh'];
const r3 = (n) => +(+n).toFixed(3);
const copy = (v) => JSON.parse(JSON.stringify(v));
const tracksOf = (l) => Object.fromEntries(TRACKS.filter(k => Array.isArray(l[k])).map(k => [k, copy(l[k])]));

/** Every place where one photo hands over to the next: [{ a, b, t, id }] (id = transition on it, or undefined). */
export function cutsOf(d) {
    const L = d.imageLayers ?? [];
    return pairsFor(d, [], true).flatMap(([a, b]) => {
        const A = L[a], B = L[b], overlap = A.end - B.start, has = !!(A.txOut && B.txIn);
        const touching = overlap >= -0.1 && overlap <= (has ? (B.txInBak?.dur ?? 0) + 0.1 : 0.1);
        return touching && B.start > A.start + 0.1 && B.end > A.end + 0.05 ? [{ a, b, t: r3((A.end + B.start) / 2), id: has ? B.txIn : undefined }] : [];
    });
}

function detach(d, a, b) {
    const A = d.imageLayers?.[a], B = d.imageLayers?.[b];
    if (!A?.txOut || !B?.txIn) return false;
    const cut = r3((A.end + B.start) / 2), tr = transitionById(B.txIn), W = d.width, H = d.height;
    const restore = (l, bak, keys) => keys.forEach(k => { if (bak?.tracks[k]) l[k] = bak.tracks[k]; else delete l[k]; });
    const shift = r3(cut - B.start);
    for (const k of TRACKS) if (Array.isArray(B[k])) B[k] = B[k].map(x => ({ ...x, t: r3(Math.max(0, x.t - shift)) })).filter((x, n, all) => all[n + 1]?.t !== x.t);
    restore(A, A.txOutBak, Object.keys(tr?.out?.(W, H) ?? {}));
    restore(B, B.txInBak, Object.keys(tr?.in?.(W, H) ?? {}));
    A.end = cut; B.start = cut;
    d.effects = (d.effects ?? []).filter(e => !(e.tx && Math.abs((e.start ?? 0) + e.duration / 2 - cut) < 0.1));
    delete A.txOut; delete A.txOutBak; delete B.txIn; delete B.txInBak;
    return true;
}

/** Takes every transition off and returns them, so they can be put back with restoreTransitions. */
export function stripTransitions(d) {
    const list = cutsOf(d).filter(c => c.id).map(c => ({ a: c.a, b: c.b, id: c.id, dur: d.imageLayers[c.b].txInBak?.dur || 0.6 }));
    for (let n = list.length - 1; n >= 0; n--) detach(d, list[n].a, list[n].b); // newest first, so no keyframes are left behind
    return list;
}

function attach(d, a, b, id, dur) {
    const A = d.imageLayers?.[a], B = d.imageLayers?.[b];
    if (!A || !B) return false;
    const outBak = { tracks: tracksOf(A) }, inBak = { tracks: tracksOf(B) };
    if (!applyTransition(d, a, b, id, dur)) return false;
    A.txOutBak = outBak; B.txInBak = { ...inBak, dur: r3(Math.max(0, A.end - B.start)) };
    return true;
}
export const restoreTransitions = (d, list) => list.forEach(c => attach(d, c.a, c.b, c.id, c.dur));

/** Takes the transition off a cut: the clips meet in the middle again and get their own animation back. */
export function removeTransition(d, a, b) {
    if (!d.imageLayers?.[a]?.txOut || !d.imageLayers?.[b]?.txIn) return false;
    const list = stripTransitions(d);
    restoreTransitions(d, list.filter(c => c.a !== a || c.b !== b));
    return true;
}

/** Before clips are deleted: give their neighbours back the animation a transition changed. */
export function dropTransitions(d, indices) {
    for (const c of cutsOf(d)) if (c.id && (indices.includes(c.a) || indices.includes(c.b))) removeTransition(d, c.a, c.b);
}
/** A layer as it would be without any transition: what copy and duplicate should take. */
export function cleanLayer(d, kind, i) {
    const c = copy(d);
    if (kind === 'image') stripTransitions(c);
    return c[KINDS[kind].list][i];
}

/** Puts transition `id` on a cut, replacing whatever was there. */
export function setTransition(d, a, b, id, dur = 0.6) {
    const list = stripTransitions(d), at = list.findIndex(c => c.a === a && c.b === b), next = { a, b, id, dur };
    if (at < 0) list.push(next); else list[at] = next;
    list.sort((x, y) => d.imageLayers[x.a].start - d.imageLayers[y.a].start);
    let ok = false;
    for (const c of list) { const done = attach(d, c.a, c.b, c.id, c.dur); if (c === next) ok = done; }
    return ok;
}
