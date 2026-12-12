// Cuts between photo clips, and replacing / removing the transition on a cut.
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

/** Takes the transition off a cut: the clips meet in the middle again and get their own animation back. */
export function removeTransition(d, a, b) {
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

/** Puts transition `id` on a cut, replacing whatever was there. */
export function setTransition(d, a, b, id, dur = 0.6) {
    removeTransition(d, a, b);
    const A = d.imageLayers?.[a], B = d.imageLayers?.[b];
    if (!A || !B) return false;
    const outBak = { tracks: tracksOf(A) }, inBak = { tracks: tracksOf(B) };
    if (!applyTransition(d, a, b, id, dur)) return false;
    A.txOutBak = outBak; B.txInBak = { ...inBak, dur: r3(Math.max(0, A.end - B.start)) };
    return true;
}
