// Prebuilt transitions between two photo clips, built only from tracks and effects the engine already renders.
// A transition overlaps the end of clip A with the start of clip B (a "cut" is placed in the middle) and animates both,
// or, for "cut" styles, places a hard cut with an effect (flash / glitch / whip…) on top of it.
import { sample } from '../engine/animation';
import { listOf } from './ops';

const DEF = { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, blur: 0 };
const r3 = (n) => +(+n).toFixed(3);
const near = (a, b, e = 0.001) => Math.abs(a - b) < e;

/** out/in: (W,H) -> { track: { to|from, ease? } }. fx: effects dropped on the cut (centred on it). */
export const TRANSITIONS = [
    { id: 'dissolve', icon: '◐', name: 'Dissolve', desc: 'Cross-fade', out: () => ({ opacity: { to: 0 } }), in: () => ({ opacity: { from: 0 } }) },
    { id: 'slide-left', icon: '←', name: 'Slide left', desc: 'Next photo pushes in from the right', out: (W) => ({ x: { to: -W, ease: 'easeInOut' }, blur: { to: 10 } }), in: (W) => ({ x: { from: W, ease: 'easeInOut' }, blur: { from: 10 } }) },
    { id: 'slide-right', icon: '→', name: 'Slide right', desc: 'Next photo pushes in from the left', out: (W) => ({ x: { to: W, ease: 'easeInOut' }, blur: { to: 10 } }), in: (W) => ({ x: { from: -W, ease: 'easeInOut' }, blur: { from: 10 } }) },
    { id: 'slide-up', icon: '↑', name: 'Slide up', desc: 'Next photo pushes up from the bottom', out: (W, H) => ({ y: { to: -H, ease: 'easeInOut' }, blur: { to: 10 } }), in: (W, H) => ({ y: { from: H, ease: 'easeInOut' }, blur: { from: 10 } }) },
    { id: 'slide-down', icon: '↓', name: 'Slide down', desc: 'Next photo pushes down from the top', out: (W, H) => ({ y: { to: H, ease: 'easeInOut' }, blur: { to: 10 } }), in: (W, H) => ({ y: { from: -H, ease: 'easeInOut' }, blur: { from: 10 } }) },
    { id: 'zoom-in', icon: '⊕', name: 'Zoom in', desc: 'Fly into the next photo', out: () => ({ scale: { to: 1.6, ease: 'easeIn' }, opacity: { to: 0 } }), in: () => ({ scale: { from: 0.6, ease: 'easeOut' }, opacity: { from: 0 } }) },
    { id: 'zoom-out', icon: '⊖', name: 'Zoom out', desc: 'Pull back into the next photo', out: () => ({ scale: { to: 0.6, ease: 'easeIn' }, opacity: { to: 0 } }), in: () => ({ scale: { from: 1.6, ease: 'easeOut' }, opacity: { from: 0 } }) },
    { id: 'spin', icon: '↻', name: 'Spin', desc: 'Twist away, twist in', out: () => ({ rotation: { to: 120, ease: 'easeIn' }, scale: { to: 0.5 }, opacity: { to: 0 } }), in: () => ({ rotation: { from: -120, ease: 'easeOut' }, scale: { from: 0.5 }, opacity: { from: 0 } }) },
    { id: 'blur', icon: '◌', name: 'Blur', desc: 'Defocus into the next photo', out: () => ({ blur: { to: 40 }, opacity: { to: 0 } }), in: () => ({ blur: { from: 40 }, opacity: { from: 0 } }) },
    { id: 'punch', icon: '✸', name: 'Punch in', desc: 'Quick fade with a punchy zoom and flash', out: () => ({ opacity: { to: 0 } }), in: () => ({ scale: { from: 1.35, ease: 'punch' }, opacity: { from: 0 } }), fx: [{ type: 'flash', duration: 0.14, color: '#ffffff', intensity: 0.7 }] },
    ...[
        ['drift','Soft drift',.14,0,0,1.14,5],
        ['rise','Rise',0,.32,0,1.08,10],
        ['sweep','Diagonal sweep',.52,-.38,0,1.25,14],
        ['orbit','Orbit',-.22,.14,32,1.55,6],
        ['roll','Reverse roll',.1,0,-72,1.8,8],
        ['focus','Focus pull',0,0,0,1.26,28],
        ['drop','Drop in',0,-.7,-8,.84,4],
        ['rush','Tunnel rush',0,0,16,2.35,18],
    ].map(([id,name,x,y,angle,scale,blur])=>{
        function tracks(w,h,incoming){
            const sign=incoming?1:-1;
            const key=value=>incoming?{from:value,ease:'easeOut'}:{to:value,ease:'easeIn'};
            return {opacity:key(0),scale:key(scale),blur:key(blur),
                ...(x?{x:key(sign*w*x)}:{}),...(y?{y:key(sign*h*y)}:{}),
                ...(angle?{rotation:key(sign*angle)}:{})};
        }
        return {id,name,desc:name+' with a soft blend',icon:'◇',out:(w,h)=>tracks(w,h,false),in:(w,h)=>tracks(w,h,true)};
    }),
    // hard cuts + an effect on the cut
    { id: 'flash-cut', icon: '⚡', name: 'Flash cut', desc: 'Hard cut hidden by a white flash', cut: true, fx: [{ type: 'flash', duration: 0.18, color: '#ffffff', intensity: 0.95 }] },
    { id: 'glitch-cut', icon: '▒', name: 'Glitch cut', desc: 'Hard cut with RGB split + glitch', cut: true, fx: [{ type: 'rgb-split', duration: 0.3, intensity: 1 }, { type: 'glitch', duration: 0.3, intensity: 1 }] },
    { id: 'whip-cut', icon: '⤺', name: 'Whip cut', desc: 'Hard cut with a whip tilt', cut: true, fx: [{ type: 'whip', duration: 0.5, angle: 6 }] },
    { id: 'shake-cut', icon: '≋', name: 'Shake cut', desc: 'Hard cut with a camera shake and flash', cut: true, fx: [{ type: 'shake', duration: 0.3, intensity: 1.2 }, { type: 'flash', duration: 0.1, color: '#ffffff', intensity: 0.6 }] },
];
export const transitionById = (id) => TRANSITIONS.find(t => t.id === id);

/** Shifts a layer's keyframes by `delta` seconds (its start moved by -delta so the animation keeps its absolute timing). */
function shiftKeys(l, delta) {
    if (!delta) return;
    for (const k of ['x', 'y', 'scale', 'rotation', 'opacity', 'blur', 'echo', 'bx', 'by', 'bw', 'bh']) {
        const t = l[k]; if (!Array.isArray(t) || !t.length) continue;
        const moved = t.map(x => ({ ...x, t: r3(x.t + delta) }));
        l[k] = delta > 0 ? moved : [{ t: 0, v: r3(sample(t, -delta, DEF[k] ?? 0)) }, ...moved.filter(x => x.t > 0.001)];
    }
}
const writeIn = (B, track, from, D, ease) => {
    const cur = B[track] ?? [], end = sample(cur, D, DEF[track]);
    B[track] = [{ t: 0, v: from }, { t: r3(D), v: r3(end), ...(ease ? { ease } : {}) }, ...cur.filter(x => x.t > D + 0.001)];
};
const writeOut = (A, track, to, startRel, endRel, ease) => {
    const cur = A[track] ?? [], v0 = sample(cur, startRel, DEF[track]);
    A[track] = [...cur.filter(x => x.t < startRel - 0.001), { t: r3(startRel), v: r3(v0) }, { t: r3(endRel), v: to, ...(ease ? { ease } : {}) }];
};

/**
 * Applies transition `id` between photo layers a (outgoing) and b (incoming) — indices into imageLayers.
 * dur = length of the overlap in seconds. Returns true when something was applied.
 */
export function applyTransition(d, a, b, id, dur = 0.6) {
    const tr = transitionById(id), A = d.imageLayers?.[a], B = d.imageLayers?.[b];
    if (!tr || !A || !B || a === b) return false;
    const cut = (A.end + B.start) / 2, W = d.width, H = d.height;
    let D = tr.cut ? 0 : Math.min(dur, (A.end - A.start) * 0.9, (B.end - B.start) * 0.9);
    const aEnd = tr.cut ? cut : Math.min(d.duration, cut + D / 2), bStart = tr.cut ? cut : Math.max(0, cut - D / 2);
    D = tr.cut ? 0 : Math.max(0.05, aEnd - bStart);
    if (!(aEnd > A.start + 0.05) || !(B.end > bStart + 0.05)) return false;

    shiftKeys(B, B.start - bStart); B.start = r3(bStart);
    A.end = r3(aEnd);
    if (!tr.cut) {
        const lenA = A.end - A.start;
        for (const [track, o] of Object.entries(tr.out?.(W, H) ?? {})) writeOut(A, track, o.to, lenA - D, lenA, o.ease);
        for (const [track, o] of Object.entries(tr.in?.(W, H) ?? {})) writeIn(B, track, o.from, D, o.ease);
    }
    A.txOut = id; B.txIn = id;

    // effects on the cut: replace any earlier transition effects at this cut, then drop the new ones centred on it
    d.effects = (d.effects ?? []).filter(e => !(e.tx && near(((e.start ?? 0) + e.duration / 2), cut, 0.6)));
    for (const f of tr.fx ?? []) d.effects.push({ ...f, start: r3(Math.max(0, cut - f.duration / 2)), tx: true });
    return true;
}

/** Which photo pairs a click should affect: all cuts, the cuts between the selected photos, or the cut after one selected photo. */
export function pairsFor(d, items, all = false) {
    const imgs = (d.imageLayers ?? []).map((l, i) => ({ i, s: l.start, row: l.row })).filter(x => !x.row).sort((x, y) => x.s - y.s || x.i - y.i);
    const chain = (list) => list.slice(1).map((x, n) => [list[n].i, x.i]);
    if (all) return chain(imgs);
    const sel = items.filter(it => it.kind === 'image').map(it => it.i), pick = imgs.filter(x => sel.includes(x.i));
    if (pick.length >= 2) return chain(pick);
    if (pick.length === 1) { const at = imgs.findIndex(x => x.i === pick[0].i); return at < imgs.length - 1 ? [[imgs[at].i, imgs[at + 1].i]] : at > 0 ? [[imgs[at - 1].i, imgs[at].i]] : []; }
    return [];
}
export function applyTransitions(d, pairs, id, dur) { let n = 0; for (const [a, b] of pairs) if (applyTransition(d, a, b, id, dur)) n++; return n; }

// ---------------------------------------------------------------- effects on clips
export const PLACEMENTS = [['playhead', 'At the playhead'], ['starts', 'Start of selected clips'], ['ends', 'End of selected clips'], ['cuts', 'Every cut between photos']];

/** Drops effect `fx` at the chosen places. Returns how many were added. */
export function placeEffect(d, fx, where, time, items) {
    const times = [];
    if (where === 'playhead') times.push(time);
    else if (where === 'cuts') { const im = [...(d.imageLayers ?? [])].sort((x, y) => x.start - y.start); for (let n = 1; n < im.length; n++) times.push((im[n - 1].end + im[n].start) / 2 - fx.duration / 2); }
    else for (const it of items) { const l = listOf(d, it.kind)[it.i]; if (!l || it.kind === 'effect' || it.kind === 'scene' || it.kind === 'audio') continue; times.push(where === 'starts' ? l.start : l.end - fx.duration); }
    const eff = (d.effects = d.effects ?? []);
    for (const t of times) eff.push({ ...fx, start: r3(Math.max(0, Math.min(d.duration - 0.05, t))) });
    return times.length;
}
/**
 * "Try an effect": like placeEffect, but first removes what the previous try added (unless `stack`), so auditioning ten effects leaves ONE on the timeline,
 * not ten piled up on the same spot. `prev` = keys returned by the previous call ([] to start). Returns the new keys.
 * An effect the user has since moved or retimed no longer matches its key, so it is never removed by accident.
 */
export function tryEffect(d, fx, where, time, items, prev = [], stack = false) {
    const eff = (d.effects = d.effects ?? []), key = (e) => `${e.type}@${e.start}`;
    if (!stack) for (const k of prev) { let i = eff.length; while (--i >= 0 && key(eff[i]) !== k); if (i >= 0) eff.splice(i, 1); }
    const n = eff.length;
    placeEffect(d, { ...fx }, where, time, items);
    return (stack ? prev : []).concat(eff.slice(n).map(key));
}
/** Sets (or clears) the CSS colour grade on photo clips: the selected ones, or every photo if none are selected. */
export function applyGrade(d, items, filter) {
    const sel = items.filter(it => it.kind === 'image').map(it => it.i), idx = sel.length ? sel : (d.imageLayers ?? []).map((_, i) => i);
    for (const i of idx) { const l = d.imageLayers[i]; if (!l) continue; if (filter) l.filter = filter; else delete l.filter; }
    return idx.length;
}
