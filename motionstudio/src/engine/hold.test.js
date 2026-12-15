import { describe, expect, it } from 'vitest';
import { evaluate } from './animation';

const tpl = (effects) => ({ width: 1080, height: 1920, fps: 30, duration: 8, beats: [], textLayers: [], effects,
    imageLayers: [{ slot: 0, start: 0, end: 5.3 }, { slot: 1, start: 5.3, end: 8 }] });

describe('hold: an effect stays at its end state until the photo ends', () => {
    it('fade-out stays fully dark after it finishes, and is gone on the next photo', () => {
        const t = tpl([{ type: 'fade', start: 4, duration: 1, hold: true }]);
        expect(evaluate(t, 4.5).effects[0].progress).toBeCloseTo(0.5);
        expect(evaluate(t, 5.1).effects[0].progress).toBe(1);   // after the effect: still closed
        expect(evaluate(t, 5.4).effects).toHaveLength(0);        // next photo
    });
    it('without hold it ends as before (existing templates are unchanged)', () => {
        expect(evaluate(tpl([{ type: 'fade', start: 4, duration: 1 }]), 5.1).effects).toHaveLength(0);
    });
    it('dolly (zoom, attack) keeps its zoom instead of snapping back', () => {
        const t = tpl([{ type: 'zoom', start: 3, duration: 1.5, amount: 0.3, curve: 'attack', hold: true }]);
        expect(evaluate(t, 4.4).camera.zoom).toBeGreaterThan(1.25);
        expect(evaluate(t, 5.0).camera.zoom).toBeCloseTo(1.3, 2);
    });
});
describe('cover: shake never shows the frame edge', () => {
    it('zooms in by at least the shake distance', () => {
        const t = tpl([{ type: 'shake', start: 1, duration: 0.4, amount: 60, cover: true }]);
        for (let time = 1; time < 1.4; time += 1 / 30) {
            const { camera: c } = evaluate(t, time);
            expect((c.zoom - 1) * 1080 / 2).toBeGreaterThanOrEqual(Math.abs(c.dx) - 1e-6);
            expect((c.zoom - 1) * 1920 / 2).toBeGreaterThanOrEqual(Math.abs(c.dy) - 1e-6);
        }
    });
    it('is off unless asked for, so old templates keep their look', () => {
        expect(evaluate(tpl([{ type: 'shake', start: 1, duration: 0.4, amount: 60 }]), 1.05).camera.zoom).toBe(1);
    });
    it('whip tilt covers the corners by default', () => {
        expect(evaluate(tpl([{ type: 'whip', start: 1, duration: 0.5, angle: 6 }]), 1.0).camera.zoom).toBeGreaterThan(1);
    });
});
