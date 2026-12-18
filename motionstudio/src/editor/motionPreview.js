import { renderFrame } from '../engine/renderer';
import { applyMotion } from './presets';

// Animation thumbnails are drawn by the real renderer on a tiny sample layer, so a thumbnail always matches what the animation does.
// Each loops: short rest, the animation plays, rest again. They share the clock in fxPreview.js (see MotionThumb).
export const MP_W = 192, MP_H = 128;
const PRE = 0.25, POST = 0.5, DUR = 1.2; // seconds: rest before, rest after, how much of the animation is shown
const BG = { type: 'linear', from: '#2b2b3a', to: '#14141c', angle: 180 };
const BOOST = { float: 6 }; // very gentle motions are exaggerated so the thumbnail shows them at all

/** The parts of a text layer that decide how it looks, so the thumbnail shows the user's own font and colours. */
export const lookOf = (l) => ({ font: l?.font, fill: l?.fill, stroke: l?.stroke, strokeW: l?.strokeW, weight: l?.weight, size: l?.size });

function sampleLayer(kind, W, H, text, look, photo) {
    if (kind === 'text') {
        const label = (text ?? '').trim().slice(0, 14) || 'Text';
        const size = Math.max(18, Math.min(46, Math.floor(170 / Math.max(3, label.length * 0.62))));
        const sw = look?.strokeW != null && look?.size ? Math.min(look.strokeW * (size / look.size), size / 6) : undefined;
        return ['textLayers', { text: label, x: W / 2, y: H / 2, size, fill: look?.fill ?? '#ffffff', stroke: look?.stroke ?? '#000000', strokeW: sw, weight: look?.weight ?? 900, font: look?.font }];
    }
    if (kind === 'image' && photo) return ['imageLayers', { slot: 0 }];
    if (kind === 'line') return ['lineLayers', { path: [[0.15, 0.7], [0.5, 0.3], [0.85, 0.7]], width: 5, color: '#ffffff' }];
    if (kind === 'sticker') return ['stickerLayers', { kind: 'heart', x: W / 2, y: H / 2, size: 60, angle: 0 }];
    return ['shapeLayers', { shape: 'star', x: W / 2, y: H / 2, w: 58, h: 58, fill: ['#fde68a', '#f59e0b'] }];
}

/** Builds the tiny project that one thumbnail plays. `motion` is a preset from presets.js; `reveal` is a text reveal ('chars' | 'fade' | ''). */
export function buildMotionPreview({ kind = 'text', motion, reveal, text, look, photo }) {
    const W = MP_W, H = MP_H, revealOnly = !motion && !!reveal;
    const total = PRE + (revealOnly ? 2 : DUR) + POST;
    const [list, base] = sampleLayer(kind, W, H, text, look, photo);
    const layer = { id: 'pv', start: 0, end: total, ...base };
    if (kind === 'text' && revealOnly) { layer.start = PRE; layer.reveal = reveal; }
    if (motion) {
        const tmp = { start: 0, end: DUR }, sk = list === 'imageLayers' ? 'image' : list === 'lineLayers' ? 'line' : list === 'stickerLayers' ? 'sticker' : list === 'textLayers' ? 'text' : 'shape';
        applyMotion(tmp, sk, motion, W, H);
        for (const [key, keys] of Object.entries(tmp)) if (Array.isArray(keys)) layer[key] = keys.map(kf => ({ ...kf, t: kf.t + PRE, v: kf.v * (BOOST[motion.id] ?? 1) }));
    }
    const tpl = { width: W, height: H, fps: 30, duration: total, background: BG, vignette: 0, grain: 0, beats: [], textLayers: [], lineLayers: [], stickerLayers: [], shapeLayers: [], imageLayers: [], effects: [], [list]: [layer] };
    return { tpl, images: list === 'imageLayers' ? [photo] : [], total, still: PRE + (revealOnly ? 1.4 : 0.3) };
}

/** Draws the thumbnail `t` seconds into its loop. Returns false if anything went wrong (the thumbnail then stays as it was). */
export function drawMotionAt(canvas, built, t) {
    try {
        if (canvas.width !== MP_W) { canvas.width = MP_W; canvas.height = MP_H; }
        renderFrame(canvas.getContext('2d'), built.tpl, built.images, Math.min(built.total - 0.001, Math.max(0, t)));
        return true;
    } catch { return false; }
}
