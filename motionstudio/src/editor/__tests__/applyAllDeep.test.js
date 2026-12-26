import { describe, it, expect } from 'vitest';
import { applyToAll, changedKeys, viewOf } from '../applyAll';
import { cutsOf, removeTransition, setTransition } from '../cuts';
import { MOTIONS, applyMotion } from '../presets';

const doc = () => ({ width: 1080, height: 1920, duration: 12, effects: [], textLayers: [],
    imageLayers: [0, 1, 2, 3].map(n => ({ id: `p${n}`, slot: n, start: n * 3, end: n * 3 + 3 })) });
const sel = { kind: 'image', i: 0 };
const all = (d, id) => cutsOf(d).forEach(c => setTransition(d, c.a, c.b, id, 0.6));

describe('apply all', () => {
    it('photo background, blend and green screen are copied', () => {
        const d = doc(); Object.assign(d.imageLayers[0], { back: 'blur', blend: 'screen', chroma: { color: '#0f0' } });
        applyToAll(d, sel);
        expect(d.imageLayers[3]).toMatchObject({ back: 'blur', blend: 'screen', chroma: { color: '#0f0' } });
    });
    it('a slide animation reaches every photo, timed to its own length', () => {
        const d = doc(); d.imageLayers[1].end = 8; const before = viewOf(d, sel);
        applyMotion(d.imageLayers[0], 'image', MOTIONS.find(m => m.id === 'fall-out'), 1080, 1920);
        const keys = changedKeys(sel, before, viewOf(d, sel)); expect(keys).toContain('motion');
        applyToAll(d, sel, keys);
        expect(d.imageLayers[1].motionId).toBe('fall-out');
        expect(d.imageLayers[1].y.at(-1).t).toBe(5);
    });
    it('replacing or removing transitions on all cuts leaves nothing behind', () => {
        for (const [a, b] of [['dissolve', 'slide-left'], ['zoom-in', 'spin'], ['blur', 'flash-cut']]) {
            const d = doc(); all(d, a); all(d, b); cutsOf(d).forEach(c => removeTransition(d, c.a, c.b));
            expect(d.imageLayers).toEqual(doc().imageLayers);
        }
    });
    it('a transition does not leak into "apply to all"', () => {
        const d = doc(), before = viewOf(d, sel); all(d, 'dissolve');
        expect(changedKeys(sel, before, viewOf(d, sel))).toEqual([]);
        d.imageLayers[0].filter = 'sepia(1)'; applyToAll(d, sel);
        expect(cutsOf(d).map(c => c.id)).toEqual(['dissolve', 'dissolve', 'dissolve']);
        cutsOf(d).forEach(c => removeTransition(d, c.a, c.b));
        expect(d.imageLayers[2].opacity).toBeUndefined();
    });
});
