import { expect, it } from 'vitest';
import { cutsOf, removeTransition, setTransition } from '../cuts';
import { buildLanes } from '../ops';

const base = () => ({ width: 1080, height: 1920, duration: 9, fps: 30, effects: [], textLayers: [],
    imageLayers: [0, 1, 2].map(n => ({ slot: n, start: n * 3, end: n * 3 + 3, scale: [{ t: 0, v: 1.2 }, { t: 1, v: 1 }] })) });

it('replaces and removes transitions without leaving animation behind', () => {
    const d = base();
    expect(cutsOf(d).map(c => c.t)).toEqual([3, 6]);
    expect(setTransition(d, 0, 1, 'slide-left')).toBe(true);
    expect(cutsOf(d)[0].id).toBe('slide-left');
    expect(buildLanes(d).filter(r => r.kind === 'image')).toHaveLength(1);
    setTransition(d, 0, 1, 'flash-cut');
    expect(d.imageLayers[0].x).toBeUndefined();
    expect(d.effects).toHaveLength(1);
    removeTransition(d, 0, 1);
    expect(d.effects).toHaveLength(0);
    expect(d.imageLayers[1].start).toBe(3);
    expect(d.imageLayers[1].scale).toEqual(base().imageLayers[1].scale);
});
