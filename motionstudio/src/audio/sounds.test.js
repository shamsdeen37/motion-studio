import { expect, it } from 'vitest';
import { toCfg, tracksFor } from './sounds';
import { fileTimeAt } from './audio';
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

// ---- loop
const loopClip = { id: 'l', src: 'a', start: 0, end: 10, offset: 1, fileDuration: 4, volume: 1, fadeIn: 0, fadeOut: 0, loop: true };
it('a looping clip can be longer than its file', () => {
    expect(toCfg(loopClip)).toMatchObject({ start: 0, trimStart: 1, trimEnd: 11, loop: true, fileDuration: 4, loopStart: 1 });
    expect(toCfg({ ...loopClip, loop: false })).toMatchObject({ trimEnd: 4 }); // without loop it is capped at the file again
});
it('plays the rest of the file once, then repeats from the loop start', () => {
    const cfg = toCfg(loopClip); // heard: 1..4 (3 s), then 1..4 again
    expect(fileTimeAt(cfg, 0)).toBe(1);
    expect(fileTimeAt(cfg, 2)).toBe(3);
    expect(fileTimeAt(cfg, 3)).toBe(1);
    expect(fileTimeAt(cfg, 7)).toBe(2);
    expect(fileTimeAt(toCfg({ ...loopClip, loop: false }), 2)).toBe(3); // unchanged for normal clips
});
it('splitting a looped clip keeps the loop going where it left off', () => {
    const d = { audioClips: [{ ...loopClip }] };
    splitLayer(d, 'sound', 0, 7); // 7 s in -> 1 s into the third pass of 1..4
    const [a, b] = d.audioClips;
    expect(a.end).toBe(7); expect(b.start).toBe(7);
    expect(b.offset).toBe(2); expect(b.loopFrom).toBe(1); expect(b.loop).toBe(true);
    expect(fileTimeAt(toCfg(b), 0)).toBe(2);   // continues at 2 s of the file
    expect(fileTimeAt(toCfg(b), 2)).toBe(1);   // then wraps to the loop start, not to 2
});
