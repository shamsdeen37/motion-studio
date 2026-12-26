import { describe, it, expect } from 'vitest';
import { freezeAt, sourceTime } from '../../video/videoClips';
import { duplicateLayer, removeLayer } from '../ops';
import { cutsOf, setTransition } from '../cuts';
import { ensureIds, magnet } from '../magnet';

const clip = (o) => ({ vid: 'v', vidDur: 20, offset: 0, slot: 0, volume: 1, ...o });
const doc = () => ({ width: 1080, height: 1920, duration: 10, effects: [], imageLayers: [clip({ id: 'a', start: 0, end: 6 }), clip({ id: 'b', start: 6, end: 10 })] });
const rows = (d) => [...d.imageLayers].sort((x, y) => x.start - y.start).map(l => [l.start, l.end, !!l.freeze]);

describe('freeze', () => {
    it('in the middle: part, still, rest, next clip', () => {
        const d = doc(); ensureIds(d); const before = structuredClone(d);
        freezeAt(d, 0, 3); magnet(d, before);
        expect(rows(d)).toEqual([[0, 3, false], [3, 5, true], [5, 8, false], [8, 12, false]]);
        expect(d.imageLayers.filter(l => l.id !== 'b').map(l => l.offset)).toEqual([0, 3, 3]);
    });
    it('a speed curve keeps showing the same footage', () => {
        const d = doc(); d.imageLayers[0].curve = 'montage'; const at = sourceTime(d.imageLayers[0], 2);
        freezeAt(d, 0, 2);
        expect(sourceTime(d.imageLayers[1], 3)).toBeCloseTo(at, 2);
        expect(sourceTime(d.imageLayers[2], 4)).toBeCloseTo(at, 2);
    });
    it('freezing an overlay leaves the main video alone', () => {
        const d = doc(); d.imageLayers.push(clip({ id: 'o', row: -1, start: 1, end: 5 }));
        freezeAt(d, 2, 3);
        expect(d.imageLayers.find(l => l.id === 'b').start).toBe(6);
    });
});
describe('transitions with delete and duplicate', () => {
    it('leave no fade behind', () => {
        const d = doc(); setTransition(d, 0, 1, 'dissolve', 0.6);
        expect(d.imageLayers[duplicateLayer(d, 'image', 0)].opacity).toBeUndefined();
        d.imageLayers.pop(); removeLayer(d, 'image', 1);
        expect(d.imageLayers[0].opacity).toBeUndefined(); expect(d.imageLayers[0].txOut).toBeUndefined();
    });
});
