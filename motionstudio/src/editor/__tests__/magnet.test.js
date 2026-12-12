import { expect, it } from 'vitest';
import { magnet, isStacked } from '../magnet';
import { setTransition } from '../cuts';

const copy = (v) => JSON.parse(JSON.stringify(v));
const base = () => ({ width: 1080, height: 1920, duration: 9, effects: [], textLayers: [],
    imageLayers: [0, 1, 2].map(n => ({ id: `p${n}`, slot: n, start: n * 3, end: n * 3 + 3 })) });
const order = (d) => [...d.imageLayers].sort((a, b) => a.start - b.start).map(l => [l.id, l.start, l.end]);

it('closes the gap after a delete and shortens the video', () => {
    const d = base(), before = copy(d);
    d.imageLayers.splice(1, 1); magnet(d, before);
    expect(order(d)).toEqual([['p0', 0, 3], ['p2', 3, 6]]);
    expect(d.duration).toBe(6);
});
it('reorders a dragged clip and drops the transition it left behind', () => {
    const d = base(); setTransition(d, 0, 1, 'slide-left');
    const before = copy(d), a = d.imageLayers[0], len = a.end - a.start;
    a.start = 9 - len; a.end = 9; magnet(d, before);
    expect(order(d).map(x => x[0])).toEqual(['p1', 'p2', 'p0']);
    expect(order(d)[0]).toEqual(['p1', 0, 3]);
    expect(d.imageLayers.some(l => l.txIn || l.txOut || l.x)).toBe(false);
});
it('leaves layered collages alone', () => {
    const d = base(); d.imageLayers[1].start = 0;
    expect(isStacked(d)).toBe(true);
    const before = copy(d); magnet(d, before); expect(d).toEqual(before);
});
