// Pixel-level checks of the effects, using a real canvas. Needs the dev dependency @napi-rs/canvas
// (npm i -D @napi-rs/canvas). Without it these tests are skipped, so they never block a build.
import { describe, expect, it } from 'vitest';
import { renderFrame } from './renderer';

let createCanvas = null;
try { ({ createCanvas } = await import('@napi-rs/canvas')); globalThis.OffscreenCanvas = function (w, h) { return createCanvas(w, h); }; } catch { /* skipped */ }
const run = createCanvas ? describe : describe.skip;

const W = 120, H = 160;
const photo = (color) => { const c = createCanvas(60, 80), g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 60, 80); return c; };
function frame(fx, color = '#ffffff', t = 0.5, extra = {}) {
    const cv = createCanvas(W, H), tpl = { width: W, height: H, fps: 30, duration: 1, vignette: 0, grain: 0, beats: [], textLayers: [], imageLayers: [{ slot: 0, start: 0, end: 1 }], effects: [{ start: 0, duration: 1, ...fx }], ...extra };
    renderFrame(cv.getContext('2d'), tpl, [photo(color)], t);
    return (x, y) => [...cv.getContext('2d').getImageData(x, y, 1, 1).data.slice(0, 3)];
}
const near = (a, b, d = 6) => a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThanOrEqual(d));

run('effects, real pixels', () => {
    it('no effect leaves the photo untouched', () => near(frame({ type: 'zoom', amount: 0 })(60, 80), [255, 255, 255]));
    it('rgb-split keeps all three channels (white stays white in the middle)', () => near(frame({ type: 'rgb-split', amount: 4, curve: 'flat' })(60, 80), [255, 255, 255]));
    it('chroma keeps all three channels', () => near(frame({ type: 'chroma', amount: 0.03, curve: 'flat' })(60, 80), [255, 255, 255]));
    it('curtain paints bars at the sides and leaves the middle', () => { const p = frame({ type: 'curtain', curve: 'flat' }); near(p(3, 80), [0, 0, 0]); near(p(60, 80), [255, 255, 255]); });
    it('black & white gives equal channels', () => { const [r, g, b] = frame({ type: 'filter', mode: 'grayscale', curve: 'flat' }, '#e63946')(60, 80); expect(Math.abs(r - g)).toBeLessThan(8); expect(Math.abs(g - b)).toBeLessThan(8); });
    it('invert flips white to black', () => near(frame({ type: 'filter', mode: 'invert', curve: 'flat' })(60, 80), [0, 0, 0]));
    it('a colour grade works even without ctx.filter (Safari path)', () => { const [r, g, b] = frame({ type: 'zoom', amount: 0 }, '#e63946', 0.5, { grade: 'grayscale(1)' })(60, 80); expect(Math.abs(r - g)).toBeLessThan(8); expect(Math.abs(g - b)).toBeLessThan(8); });
    it('mirror copies the left half onto the right', () => { const p = frame({ type: 'mirror', mode: 'h', curve: 'flat' }); near(p(10, 80), p(W - 11, 80)); });
    it('blur does not darken or tint a flat photo', () => near(frame({ type: 'blur', amount: 8, curve: 'flat' })(60, 80), [255, 255, 255]));
    it('iris closes to the edges but keeps the centre', () => { const p = frame({ type: 'iris' }, '#ffffff', 0.5); near(p(60, 80), [255, 255, 255]); near(p(1, 1), [0, 0, 0]); });
    it('every effect type returns a frame (centre pixel is a colour)', () => {
        for (const type of ['shake', 'zoom', 'whip', 'collapse', 'spin', 'swing', 'bounce', 'heartbeat', 'drift', 'flip', 'mirror', 'wave', 'zoomblur', 'motionblur', 'vhs', 'chroma', 'filter', 'glow', 'leak', 'strobe', 'flicker', 'hslice', 'iris', 'curtain', 'sparkle', 'confetti', 'filmgrain', 'vignette', 'blur', 'pixelate', 'glitch', 'vslice', 'scanlines', 'letterbox', 'tint', 'flash', 'spotlight'])
            expect(frame({ type }, '#336699')(60, 80).length, type).toBe(3);
    });
});
