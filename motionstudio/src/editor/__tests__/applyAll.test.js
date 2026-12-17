import { describe, it, expect } from 'vitest';
import { applyToAll } from '../applyAll';

const mk = () => ({
    textLayers: [{ id: 'a', text: 'A', start: 0, end: 1, fill: '#f00', font: 'X', scale: [{ t: 0, v: 1 }] }, { id: 'b', text: 'B', start: 1, end: 2, fill: '#fff' }],
    imageLayers: [{ id: 'i1', slot: 0, start: 0, end: 1, filter: 'sepia(1)', crop: { l: 0.1, r: 0.1, t: 0, b: 0 } }, { id: 'i2', slot: 1, start: 1, end: 2 }],
    audio: { volume: 0.5, fadeIn: 1, fadeOut: 2 }, audioClips: [{ id: 's1', start: 0, end: 1 }, { id: 's2', start: 1, end: 2, volume: 1 }],
});
describe('applyToAll', () => {
    it('text: style copied, content and timing kept', () => {
        const d = mk(); expect(applyToAll(d, { kind: 'text', i: 0 })).toBe(1);
        expect(d.textLayers[1]).toMatchObject({ id: 'b', text: 'B', start: 1, end: 2, fill: '#f00', font: 'X' });
    });
    it('clips: look and crop copied, slot kept', () => {
        const d = mk(); applyToAll(d, { kind: 'image', i: 0 });
        expect(d.imageLayers[1]).toMatchObject({ slot: 1, filter: 'sepia(1)', crop: { l: 0.1 } });
    });
    it('music: volume and fades go to sound clips', () => {
        const d = mk(); applyToAll(d, { kind: 'audio' });
        expect(d.audioClips[1]).toMatchObject({ volume: 0.5, fadeIn: 1, fadeOut: 2 });
    });
});
