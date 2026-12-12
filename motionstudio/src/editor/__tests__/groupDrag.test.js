import { describe, expect, it } from 'vitest';
import { groupDelta, moveGroup } from '../groupDrag';

const base = () => ({
    width: 1080, height: 1920, duration: 10, fps: 30, effects: [{ type: 'flash', start: 2, duration: 0.5 }],
    imageLayers: [{ slot: 0, start: 1, end: 3 }], textLayers: [{ text: 'a', start: 4, end: 5 }],
    audio: { start: 2, trimStart: 0, trimEnd: 12, fileDuration: 20 },
});
const all = [{ kind: 'image', i: 0 }, { kind: 'text', i: 0 }, { kind: 'effect', i: 0 }, { kind: 'audio' }];

describe('group drag', () => {
    it('moves clips and music together, keeping their spacing', () => {
        const p = base(), d = base();
        moveGroup(p, d, all, groupDelta(p, all, 2).dt);
        expect([d.imageLayers[0].start, d.textLayers[0].start, d.effects[0].start, d.audio.start]).toEqual([3, 6, 4, 4]);
        expect(d.textLayers[0].end).toBe(7);
    });
    it('stops at the start and end of the video (music may overhang)', () => {
        expect(groupDelta(base(), all, -9).dt).toBe(-1);
        expect(groupDelta(base(), all, 99).dt).toBe(5);
    });
    it('snaps the closest edge to a beat', () => {
        const r = groupDelta(base(), [{ kind: 'text', i: 0 }], 1.93, { points: [6], threshold: 0.1 });
        expect(r).toEqual({ dt: 2, snapAt: 6 });
    });
});
