import { expect, it } from 'vitest';
import { magnet } from '../magnet';
import { defaultLayer } from '../ops';

const copy = (v) => JSON.parse(JSON.stringify(v));
const base = () => ({ width: 1080, height: 1920, duration: 16, effects: [], textLayers: [],
    imageLayers: [3, 5, 2, 6].map((len, n, all) => { const start = all.slice(0, n).reduce((a, b) => a + b, 0); return { id: `p${n}`, slot: n, start, end: start + len }; }) });
const backToBack = (d) => d.imageLayers.filter(l => !l.row).sort((a, b) => a.start - b.start).forEach((l, n, all) => expect(l.start).toBeCloseTo(n ? all[n - 1].end : 0, 2));

it('a new picture has no animation', () => expect(defaultLayer('image', 0, 1080, 1920).scale).toBeUndefined());
it('a clip dragged anywhere lands in the main track without overlapping', () => {
    for (let i = 0; i < 4; i++) for (let at = 0; at <= 16; at += 0.25) {
        const d = base(), before = copy(d), l = d.imageLayers[i], len = l.end - l.start;
        l.start = Math.min(at, 16 - len); l.end = l.start + len;
        magnet(d, before); backToBack(d);
    }
});
it('a clip moves to overlay and back', () => {
    const d = base(); let before = copy(d);
    d.imageLayers[1].row = -1; magnet(d, before); backToBack(d);
    before = copy(d); delete d.imageLayers[1].row; magnet(d, before); backToBack(d);
});
