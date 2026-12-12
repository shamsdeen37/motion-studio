import { expect, it } from 'vitest';
import { addVideoLayer, sourceTime } from './videoClips';
import { splitLayer } from '../editor/ops';
import { trimTo } from '../editor/multi';
import { tracksFor } from '../audio/sounds';

const make = () => { const d = { duration: 5, imageLayers: [] }; addVideoLayer(d, { src: 'v', duration: 8, name: 'a.mp4' }, 1, 'c'); return d; };
it('adds a video and makes the project long enough', () => { expect(make().duration).toBe(9); });
it('split and trim keep the picture and sound in step', () => {
    const d = make(); splitLayer(d, 'image', 0, 4);
    expect(d.imageLayers[1].offset).toBe(3);
    trimTo(d, [{ kind: 'image', i: 1 }], 5, 'start');
    expect(sourceTime(d.imageLayers[1], 6)).toBe(5);
    expect(tracksFor(d, null, { v: { duration: 8 } }).map(t => [t.cfg.start, t.cfg.trimStart])).toEqual([[1, 0], [5, 4]]);
});
it('holds the first and last frame outside the file', () => {
    const l = make().imageLayers[0];
    expect(sourceTime(l, 0)).toBe(0); expect(sourceTime(l, 99)).toBeCloseTo(7.95);
});
