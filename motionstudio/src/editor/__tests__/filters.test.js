import { describe, expect, it } from 'vitest';
import { LOOKS, LOOK_CATEGORIES, ORIGINAL, applyLook, currentLook, lookById, lookCss, lookWash } from '../filters';
import { drawEffectThumb, scaleFx } from '../fxPreview';

const BLENDS = ['soft-light', 'overlay', 'multiply', 'screen', 'lighten'];
const doc = () => ({ imageLayers: [{ slot: 0 }, { slot: 1 }, { slot: 2 }] });

describe('look library', () => {
    it('has unique ids, valid categories and a distinct look each', () => {
        expect(new Set(LOOKS.map(l => l.id)).size).toBe(LOOKS.length);
        expect(LOOKS.length).toBeGreaterThanOrEqual(130);
        for (const l of LOOKS) expect(LOOK_CATEGORIES.some(([c]) => c === l.cat)).toBe(true);
        expect(new Set(LOOKS.map(l => lookCss(l, 1) + JSON.stringify(lookWash(l, 1)))).size).toBe(LOOKS.length);
    });
    it('only emits filter functions ctx.filter understands, in a fixed order', () => {
        const order = ['grayscale', 'sepia', 'hue-rotate', 'saturate', 'contrast', 'brightness'];
        for (const l of LOOKS) {
            const fns = [...lookCss(l, 1).matchAll(/([a-z-]+)\((-?[\d.]+)(deg)?\)/g)].map(m => m[1]);
            expect(fns.join(' ')).toBe(fns.slice().sort((a, b) => order.indexOf(a) - order.indexOf(b)).join(' '));
            for (const f of fns) expect(order).toContain(f);
            expect(lookCss(l, 1)).not.toMatch(/NaN|undefined/);
            for (const w of lookWash(l, 1) ?? []) { expect(BLENDS).toContain(w.m); expect(w.c).toMatch(/^#[0-9a-f]{6}$/i); expect(w.a).toBeGreaterThan(0); expect(w.a).toBeLessThanOrEqual(1); }
        }
    });
    it('hue-rotate only appears where it cannot turn skin tones (small shifts, or fully one-colour looks)', () => {
        for (const l of LOOKS) { const h = l.p.hue ?? 0; if (Math.abs(h) > 25) expect(l.p.g === 1 || l.id === 'inverse').toBe(true); }
    });
    it('matches the old built-in filter strings at full strength', () => {
        expect(lookCss(lookById('bw'), 1)).toBe('grayscale(1) contrast(1.15)');
        expect(lookCss(lookById('noir'), 1)).toBe('grayscale(1) contrast(1.5) brightness(0.9)');
    });
    it('strength 0 is no change and strength blends toward the look', () => {
        const v = lookById('vivid');
        expect(lookCss(v, 0)).toBe('');
        expect(lookWash(lookById('tealcast'), 0)).toBeNull();
        expect(lookCss(v, 0.5)).toBe('saturate(1.2) contrast(1.05)');
        expect(lookWash(lookById('tealcast'), 0.5)[0].a).toBeCloseTo(0.225, 3);
    });
});

describe('applyLook', () => {
    it('puts the look on the selected photos only, or on every photo when none selected', () => {
        const d = doc(); applyLook(d, [{ kind: 'image', i: 1 }], lookById('tealcast'), 80);
        expect(d.imageLayers[0].filter).toBeUndefined(); expect(d.imageLayers[1].look).toEqual({ id: 'tealcast', k: 80 }); expect(d.imageLayers[1].wash).toHaveLength(1);
        const all = doc(); expect(applyLook(all, [], lookById('vivid'), 100)).toBe(3); expect(all.imageLayers.every(l => l.filter === 'saturate(1.4) contrast(1.1)')).toBe(true);
    });
    it('Original (null) clears filter, look and wash', () => {
        const d = doc(); applyLook(d, [], lookById('tealcast'), 100); applyLook(d, [], null);
        expect(d.imageLayers.every(l => !('filter' in l) && !('look' in l) && !('wash' in l))).toBe(true);
        applyLook(d, [], ORIGINAL); expect(d.imageLayers[0].filter).toBeUndefined();
    });
    it('currentLook finds the look, and drops it once the filter is edited by hand', () => {
        const d = doc(); applyLook(d, [], lookById('sunset'), 60);
        expect(currentLook(d.imageLayers[0])).toMatchObject({ look: { id: 'sunset' }, k: 60 });
        d.imageLayers[0].filter = 'blur(2px)'; expect(currentLook(d.imageLayers[0])).toBeNull();
        expect(currentLook(undefined)).toBeNull(); expect(currentLook({ filter: 'sepia(1)' })).toBeNull();
    });
    it('a look made only of washes still counts as applied', () => {
        const d = doc(); const l = { id: 'x', cat: 'tint', name: 'x', p: {}, w: [['#ff0000', 'soft-light', 0.3]] };
        applyLook(d, [], l, 100); expect(d.imageLayers[0].filter).toBeUndefined(); expect(d.imageLayers[0].wash).toHaveLength(1); expect(d.imageLayers[0].look.id).toBe('x');
    });
});

describe('rendering', () => {
    const rec = () => { const calls = [], ctx = new Proxy({ canvas: { width: 0, height: 0 } }, { get: (t, k) => k in t ? t[k] : (...a) => { calls.push([k, a]); return k === 'getTransform' ? { m: 1 } : { addColorStop() { } }; }, set: (t, k, v) => { calls.push(['set:' + k, v]); return true; } }); return { calls, ctx }; };
    it('draws washes on the photo itself (not the whole box) with their blend mode, and not when there are none', async () => {
        const { renderFrame } = await import('../../engine/renderer');
        const tpl = (wash) => ({ width: 100, height: 200, fps: 30, duration: 1, vignette: 0, grain: 0, beats: [], textLayers: [], effects: [], imageLayers: [{ slot: 0, start: 0, end: 1, ...(wash ? { wash } : {}) }] });
        const img = { width: 50, height: 50 };
        const a = rec(); renderFrame(a.ctx, tpl([{ c: '#12808c', m: 'soft-light', a: 0.4 }, { c: '#ff8a2a', m: 'overlay', a: 0.2 }]), [img], 0.5);
        expect(a.calls.filter(c => c[0] === 'set:globalCompositeOperation').map(c => c[1])).toEqual(expect.arrayContaining(['soft-light', 'overlay']));
        // 50x50 photo covering a 100x200 box is drawn 200x200: the wash is that rectangle around the photo's centre, so it can never tint a neighbouring clip
        expect(a.calls.filter(c => c[0] === 'fillRect' && c[1][0] === -100 && c[1][1] === -100 && c[1][2] === 200 && c[1][3] === 200).length).toBeGreaterThanOrEqual(2);
        const b = rec(); renderFrame(b.ctx, tpl(null), [img], 0.5);
        expect(b.calls.some(c => c[0] === 'getTransform' || c[0] === 'setTransform')).toBe(false);
    });
    it('effect thumbnails render every effect type without throwing, scaled to the thumbnail', async () => {
        const { EFFECTS } = await import('../FxPanel'), { EFFECT_PRESETS } = await import('../presets');
        const photo = { width: 540, height: 720 };
        for (const fx of [...EFFECTS.map(e => e.fx), ...EFFECT_PRESETS.map(p => p.fx)]) {
            const { ctx } = rec(), canvas = { width: 0, height: 0, getContext: () => ctx };
            expect(drawEffectThumb(canvas, photo, fx), fx.type).toBe(true); expect(canvas.width).toBe(204);
        }
        expect(scaleFx({ type: 'shake', amount: 30 }).amount).toBeCloseTo(5.67, 1);
        expect(scaleFx({ type: 'zoom', amount: 0.25 }).amount).toBe(0.25);
        expect(scaleFx({ type: 'scanlines', gap: 4 }).gap).toBeGreaterThanOrEqual(2);
    });
});
