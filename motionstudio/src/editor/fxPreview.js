import { renderFrame } from '../engine/renderer';

// Effect thumbnails are drawn by the real renderer (same code as preview and export), so a thumbnail always matches the effect.
// They LOOP: pause, effect plays, short rest, repeat. All thumbnails share ONE timer, and only the ones on screen draw.
// Old effects (shake, blur, glitch...) are sized in pixels of a 1080-wide video, so scaleFx shrinks them to the thumbnail. New ones use fractions and need no scaling.
export const PREVIEW_W = 204, PREVIEW_H = 272;
const SC = PREVIEW_W / 1080;
const PX = { shake: ['amount'], 'rgb-split': ['amount'], glitch: ['shift', 'maxHeight'], blur: ['amount'], pixelate: ['size'], whip: ['dy'], textwall: ['size', 'blur'] };
const PRE = 0.2, POST = 0.35; // seconds of rest before / after the effect inside the loop

export function scaleFx(fx) {
    const out = { ...fx };
    for (const k of PX[fx.type] ?? []) if (typeof out[k] === 'number') out[k] = out[k] * SC;
    if (fx.type === 'rgb-split' && out.amount == null) out.amount = 18 * SC;
    if (fx.type === 'pixelate') out.size = Math.max(3, out.size ?? 28 * SC);
    if (fx.type === 'scanlines') out.gap = Math.max(2, Math.round((out.gap ?? 4) * SC * 2));
    if (fx.type === 'textwall') { out.size = out.size ?? 560 * SC; }
    return out;
}

/** Where in its life an effect looks most like itself (used for the still frame when motion is switched off). */
export function peak(fx) {
    if (fx.type === 'fade') return 0.6;
    if (fx.type === 'collapse' || fx.type === 'spotlight' || fx.type === 'textwall' || fx.type === 'iris' || fx.type === 'flip' || fx.type === 'spin') return 0.5;
    return { pulse: 0.5, bell: 0.5, hold: 0.5, flat: 0.5, attack: 0.8 }[fx.curve] ?? 0.25;
}

/** How long one loop lasts (seconds). Long effects are shown at their real speed, up to 2.4s of effect. */
export const loopLength = (fx) => PRE + Math.min(2.4, Math.max(0.1, fx.duration ?? 0.5)) + POST;

/** Draws the thumbnail at `t` seconds into its loop. Returns false if anything went wrong (the thumbnail then stays blank). */
export function drawEffectAt(canvas, photo, fx, t) {
    try {
        if (canvas.width !== PREVIEW_W) { canvas.width = PREVIEW_W; canvas.height = PREVIEW_H; }
        const f = scaleFx(fx), dur = Math.min(2.4, Math.max(0.1, f.duration ?? 0.5)), total = PRE + dur + POST;
        const tpl = { width: PREVIEW_W, height: PREVIEW_H, fps: 30, duration: total, vignette: 0, grain: 0, beats: [], textLayers: [], lineLayers: [], stickerLayers: [], shapeLayers: [],
            imageLayers: [{ slot: 0, start: 0, end: total }], effects: [{ ...f, start: PRE, duration: dur, trigger: undefined, hold: false }] };
        renderFrame(canvas.getContext('2d'), tpl, [photo], Math.min(total - 0.001, Math.max(0, t)));
        return true;
    } catch { return false; }
}

/** One still frame at the effect's most telling moment. */
export function drawEffectThumb(canvas, photo, fx) {
    const dur = Math.min(2.4, Math.max(0.1, fx.duration ?? 0.5));
    return drawEffectAt(canvas, photo, fx, PRE + dur * peak(fx));
}

// ---------------------------------------------------------------- one shared clock for every thumbnail
const subs = new Set();
let raf = 0, last = 0;
function loop(now) {
    raf = requestAnimationFrame(loop);
    if (now - last < 40) return; // ~25 fps is plenty for a thumbnail and keeps phones cool
    last = now;
    for (const fn of subs) fn(now / 1000);
}
export function subscribe(fn) {
    subs.add(fn);
    if (!raf && typeof requestAnimationFrame !== 'undefined') raf = requestAnimationFrame(loop);
    return () => { subs.delete(fn); if (!subs.size && raf) { cancelAnimationFrame(raf); raf = 0; } };
}
export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
