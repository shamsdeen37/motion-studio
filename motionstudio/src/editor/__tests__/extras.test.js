import { describe, expect, it } from 'vitest';
import { slotMap, EXTRA_MAX } from '../../hooks/slotMap';
import { cutoutLayer, neededPhotos, switchCutout } from '../cutouts';
import { fileRefs } from '../projects';

const R = 3, sm = slotMap(R), X = sm.extraBase; // extra 1 = slot 6, its cutout = slot 6 + EXTRA_MAX
const doc = (...layers) => ({ cutouts: 0, imageLayers: layers });

describe('cutouts of extra photos', () => {
    it('finds the photos (template and extra) that some layer shows as a cutout', () => {
        const layers = [{ slot: 0 }, { slot: R + 1 }, { slot: sm.cutOf(X + 1) }, { slot: 2, vid: 'v' }, { slot: R + 1 }];
        expect(neededPhotos(layers, sm)).toEqual([1, X + 1]);
    });
    it('switches an extra on and off, keeping the plain photo as fallback', () => {
        const d = doc({ slot: X }, { slot: 1 });
        switchCutout(d, sm, true, 0);
        expect(d.imageLayers[0]).toMatchObject({ slot: X + EXTRA_MAX, fallback: X });
        expect(d.imageLayers[1].slot).toBe(1);
        expect(d.cutouts).toBe(0); // extras do not count as template cutouts
        switchCutout(d, sm, false, 0);
        expect(d.imageLayers[0]).toMatchObject({ slot: X, fallback: X });
    });
    it('"all" handles photos and extras together, skips videos, and never double-switches', () => {
        const d = doc({ slot: 2 }, { slot: X + 2 }, { slot: 0, vid: 'v' }, { slot: R });
        switchCutout(d, sm, true, null);
        expect(d.imageLayers.map(l => l.slot)).toEqual([2 + R, X + 2 + EXTRA_MAX, 0, R]);
        expect(d.cutouts).toBe(3); // template cutout slot R + 2 is in use
        switchCutout(d, sm, false, null);
        expect(d.imageLayers.map(l => l.slot)).toEqual([2, X + 2, 0, 0]);
        expect(d.cutouts).toBe(0);
    });
    it('builds the "add cutout on top" layer for an extra', () => {
        expect(cutoutLayer(sm, X + 1, 1, 3)).toEqual({ slot: X + 1 + EXTRA_MAX, fallback: X + 1, start: 1, end: 3 });
        expect(sm.label(X + 1 + EXTRA_MAX)).toBe('Extra 2');
    });
});

describe('saving extras', () => {
    it('writes extras (and their cutouts) into the project files', () => {
        const slots = []; slots[0] = { file: { name: 'a.png', type: 'image/png' } }; slots[X + 1] = { file: { name: 'b.jpg', type: 'image/jpeg' } };
        const f = fileRefs('p', { requiredImages: R, imageLayers: [] }, slots);
        expect(f.images).toEqual([{ slot: 0, key: 'p:img:0', name: 'a.png', type: 'image/png' }, { slot: X + 1, key: `p:img:${X + 1}`, name: 'b.jpg', type: 'image/jpeg' }]);
    });
});
