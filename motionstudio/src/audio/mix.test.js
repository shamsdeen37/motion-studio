import { expect, it } from 'vitest';
import { duckAt, kfAt, reverseClip } from './mix';

it('interpolates volume points and holds the ends', () => {
    const kf = [{ t: 1, v: 0 }, { t: 3, v: 1 }];
    expect([0, 2, 9].map(t => kfAt(kf, t))).toEqual([0, 0.5, 1]);
});
it('eases the music down and back around speech', () => {
    const spans = [{ s: 2, e: 4, level: 0.2 }];
    expect(duckAt(spans, 1)).toBe(1);
    expect(duckAt(spans, 3)).toBeCloseTo(0.2);
    expect(duckAt(spans, 4.2)).toBeCloseTo(0.6);
});
it('reversing twice restores the clip', () => {
    const c = { start: 0, end: 3, offset: 1, fileDuration: 10 };
    reverseClip(c); expect(c.offset).toBe(6);
    reverseClip(c); expect(c).toEqual({ start: 0, end: 3, offset: 1, fileDuration: 10 });
});
