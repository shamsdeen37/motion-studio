import { expect, it } from 'vitest';
import { renderFrame } from './renderer';

it('draws slices and spotlight', () => {
    const calls = [], ctx = new Proxy({ canvas: {} }, { get: (t, k) => k in t ? t[k] : (...a) => { calls.push(k); return { addColorStop() { } }; }, set: () => true });
    const tpl = { width: 100, height: 200, fps: 30, duration: 2, vignette: 0, grain: 0, beats: [], imageLayers: [], textLayers: [],
        effects: [{ type: 'vslice', start: 0, duration: 1, count: 4 }, { type: 'spotlight', start: 0, duration: 1 }] };
    renderFrame(ctx, tpl, [], 0.5);
    expect(calls.filter(c => c === 'drawImage')).toHaveLength(8); // 4 strips, each drawn once shifted and once wrapped round (no black gaps)
    expect(calls).toContain('createRadialGradient');
});
