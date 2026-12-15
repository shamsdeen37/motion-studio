import { expect, it } from 'vitest';
import { parseFilter, applyColorMatrix } from './effects';
import { renderFrame } from './renderer';
const run = (css, px) => { const d = new Uint8ClampedArray([...px, 255]); const g = { getImageData: () => ({ data: d }), putImageData() {} }; applyColorMatrix(g, 1, 1, parseFilter(css).m); return [...d]; };
it('grayscale(1) turns red into its luminance', () => { const [r, g, b] = run('grayscale(1)', [255, 0, 0]); expect([r, g, b]).toEqual([54, 54, 54]); });
it('contrast / brightness / invert / identity', () => {
  expect(run('invert(1)', [10, 20, 30]).slice(0, 3)).toEqual([245, 235, 225]);
  expect(run('brightness(2)', [100, 50, 10]).slice(0, 3)).toEqual([200, 100, 20]);
  expect(run('contrast(1)', [100, 50, 10]).slice(0, 3)).toEqual([100, 50, 10]);
  expect(run('saturate(1) hue-rotate(0deg)', [100, 50, 10]).slice(0, 3)).toEqual([100, 50, 10]);
});
it('blur is read, unknown functions ignored', () => { const f = parseFilter('blur(4px) drop-shadow(1px 1px red)'); expect(f.blur).toBe(4); expect(f.m).toBeNull(); });
it('renders a graded photo without throwing when ctx.filter is missing', () => {
  const ctx = new Proxy({ canvas: {}, getTransform: () => ({}) }, { get: (t, k) => k in t ? t[k] : () => ({ addColorStop() {} }), set: () => true });
  renderFrame(ctx, { width: 100, height: 200, fps: 30, duration: 2, vignette: 0, grain: 0, beats: [], textLayers: [], grade: 'contrast(1.1) saturate(1.4)', imageLayers: [{ slot: 0, start: 0, end: 2, filter: 'sepia(0.3) blur(2px)' }], effects: [] }, [{ width: 10, height: 10 }], 0.5);
});
