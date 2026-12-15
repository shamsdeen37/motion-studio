import { renderFrame } from '../engine/renderer';

// Effect thumbnails are drawn by the real renderer (same code as preview and export), so a thumbnail always matches the effect.
// Effect sizes are in pixels of a 1080-wide video, so the preview scales them down to the thumbnail's size.
export const PREVIEW_W = 204, PREVIEW_H = 272;
const SC = PREVIEW_W / 1080;
const PX = { shake: ['amount'], 'rgb-split': ['amount'], glitch: ['shift', 'maxHeight'], blur: ['amount'], pixelate: ['size'], whip: ['dy'], textwall: ['size', 'blur'] };

export function scaleFx(fx) {
    const out = { ...fx };
    for (const k of PX[fx.type] ?? []) if (typeof out[k] === 'number') out[k] = out[k] * SC;
    if (fx.type === 'pixelate') out.size = Math.max(3, out.size ?? 28 * SC);
    if (fx.type === 'scanlines') out.gap = Math.max(2, Math.round((out.gap ?? 4) * SC * 2));
    if (fx.type === 'textwall') { out.size = out.size ?? 560 * SC; }
    return out;
}

/** Where in its life an effect looks most like itself. */
export function peak(fx) {
    if (fx.type === 'fade') return 0.6;
    if (fx.type === 'collapse' || fx.type === 'spotlight' || fx.type === 'textwall') return 0.5;
    return { pulse: 0.5, bell: 0.5, hold: 0.5, flat: 0.5, attack: 0.8 }[fx.curve] ?? 0.25;
}

/** Draws `fx` at its peak on `photo` into `canvas`. Returns false if anything went wrong (the thumbnail then stays blank). */
export function drawEffectThumb(canvas, photo, fx) {
    try {
        canvas.width = PREVIEW_W; canvas.height = PREVIEW_H;
        const f = scaleFx(fx), start = 0.1, dur = Math.max(0.1, f.duration ?? 0.5), end = start + dur + 0.1;
        const tpl = { width: PREVIEW_W, height: PREVIEW_H, fps: 30, duration: end, vignette: 0, grain: 0, beats: [], textLayers: [], lineLayers: [], stickerLayers: [], shapeLayers: [],
            imageLayers: [{ slot: 0, start: 0, end }], effects: [{ ...f, start, duration: dur }] };
        renderFrame(canvas.getContext('2d'), tpl, [photo], start + dur * peak(f));
        return true;
    } catch { return false; }
}
