import { expect, it } from 'vitest';
import { toCfg, tracksFor } from './sounds';
import { splitLayer } from '../editor/ops';
import { cutToBeats } from '../editor/beatCut';

const clip = { id: 's', src: 'a', start: 1, end: 5, offset: 0, fileDuration: 4, volume: 1, fadeIn: 1, fadeOut: 1 };
it('a split sound carries on where the left half stopped', () => {
    const d = { audioClips: [{ ...clip }] };
    splitLayer(d, 'sound', 0, 3);
    expect(toCfg(d.audioClips[1])).toMatchObject({ start: 3, trimStart: 2, trimEnd: 4, fadeIn: 0, fadeOut: 1 });
});
it('skips muted clips and missing files', () => {
    expect(tracksFor({ audioClips: [clip, { ...clip, hidden: true }, { ...clip, src: 'gone' }] }, null, { a: {} })).toHaveLength(1);
});
it('cuts photos on the beats', () => {
    const d = { duration: 8, beats: [1.5, 3, 4.5, 6], imageLayers: [{ start: 0, end: 4 }, { start: 4, end: 8 }], textLayers: [] };
    expect(cutToBeats(d, 2)).toBeNull();
    expect(d.imageLayers.map(l => l.end)).toEqual([3, 6]);
    expect(cutToBeats(d, 4)).toMatch(/Not enough/);
});
