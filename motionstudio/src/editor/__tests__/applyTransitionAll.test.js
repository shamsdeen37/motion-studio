import { expect, it } from 'vitest';
import { cutsOf, setTransition } from '../cuts';
import { TRANSITIONS } from '../transitions';

const project = () => ({ width: 1080, height: 1920, duration: 12, effects: [],
    imageLayers: [0, 1, 2, 3].map(n => ({ id: `p${n}`, slot: n, start: n * 3, end: n * 3 + 3 }))
        .concat({ id: 'over', slot: 4, row: -1, start: 2, end: 7 }) });

it('an overlay hides no cut, and every transition reaches all of them', () => {
    for (const t of TRANSITIONS) {
        const d = project();
        expect(cutsOf(d)).toHaveLength(3);
        for (const c of cutsOf(d)) expect(setTransition(d, c.a, c.b, t.id, 0.6)).toBe(true);
        expect(cutsOf(d).map(c => c.id)).toEqual([t.id, t.id, t.id]);
        // choosing another one replaces them all
        for (const c of cutsOf(d)) setTransition(d, c.a, c.b, 'dissolve', 0.6);
        expect(cutsOf(d).map(c => c.id)).toEqual(['dissolve', 'dissolve', 'dissolve']);
    }
});
