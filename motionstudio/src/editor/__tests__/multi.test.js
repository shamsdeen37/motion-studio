import { describe, expect, it } from 'vitest';
import { ALIGN, alignMany, bounds, deleteMany, duplicateMany, has, hideMany, placeAt, rippleDelete, splitMany, toggle, trimTo } from '../multi';
import { TRANSITIONS, applyTransition, applyTransitions, applyGrade, pairsFor, placeEffect } from '../transitions';

// Same rules the server enforces on save (start < end, inside the video, sorted keyframes, known effects).
const lint = (b) => {
    const errors = [];
    for (const list of ['imageLayers', 'textLayers']) (b[list] ?? []).forEach((l, i) => {
        if (!(l.start >= 0) || !(l.end > l.start)) errors.push(`${list}[${i}] start/end`);
        if (l.end > b.duration + 0.01) errors.push(`${list}[${i}] past the end`);
        for (const k of ['x', 'y', 'scale', 'rotation', 'opacity', 'blur']) if (Array.isArray(l[k])) l[k].forEach((x, n) => { if (!Number.isFinite(x.v) || (n && x.t < l[k][n - 1].t)) errors.push(`${list}[${i}].${k} keyframes`); });
    });
    (b.effects ?? []).forEach((e, i) => { if (!['flash', 'shake', 'rgb-split', 'glitch', 'whip', 'collapse', 'fade', 'textwall'].includes(e.type) || !(e.duration > 0) || !(e.start >= 0)) errors.push(`effects[${i}]`); });
    return { errors };
};

const clone = (o) => JSON.parse(JSON.stringify(o));
const base = () => ({
    width: 1080, height: 1920, duration: 10, fps: 30, requiredImages: 3, effects: [], beats: [1, 4, 7],
    imageLayers: [{ slot: 0, start: 0, end: 3 }, { slot: 1, start: 3, end: 6 }, { slot: 2, start: 6, end: 10 }],
    textLayers: [{ id: 't', text: 'Hi', size: 80, y: 900, start: 0.5, end: 1.5 }, { id: 't2', text: 'Yo', size: 80, y: 900, start: 4, end: 5 }],
    audio: { start: 2, trimStart: 0, trimEnd: 8, fileDuration: 20 },
});

describe('selection helpers', () => {
    it('toggles items and treats music as one item', () => {
        let l = toggle([], { kind: 'text', i: 0 }); l = toggle(l, { kind: 'audio' });
        expect(has(l, { kind: 'audio' })).toBe(true); expect(has(l, { kind: 'text', i: 1 })).toBe(false);
        expect(toggle(l, { kind: 'text', i: 0 })).toHaveLength(1);
    });
    it('bounds covers clips, effects and music', () => {
        expect(bounds(base(), [{ kind: 'text', i: 0 }, { kind: 'audio' }])).toEqual({ s: 0.5, e: 10 });
    });
});

describe('group editing', () => {
    it('placeAt moves clips and music keeping length', () => {
        const d = base(); placeAt(d, { kind: 'text', i: 0 }, 2); placeAt(d, { kind: 'audio' }, 0);
        expect(d.textLayers[0]).toMatchObject({ start: 2, end: 3 }); expect(d.audio.start).toBe(0);
    });
    it('deleteMany removes several indexes without shifting mistakes', () => {
        const d = base(); deleteMany(d, [{ kind: 'image', i: 0 }, { kind: 'image', i: 2 }, { kind: 'audio' }]);
        expect(d.imageLayers).toHaveLength(1); expect(d.imageLayers[0].slot).toBe(1); expect(d.audio).toBeUndefined();
    });
    it('rippleDelete closes the gap', () => {
        const d = base(); rippleDelete(d, [{ kind: 'image', i: 1 }]);
        expect(d.imageLayers.map(l => [l.start, l.end])).toEqual([[0, 3], [3, 7]]);
    });
    it('duplicateMany returns the new copies', () => {
        const d = base(); const n = duplicateMany(d, [{ kind: 'text', i: 0 }, { kind: 'text', i: 1 }]);
        expect(d.textLayers).toHaveLength(4); expect(n.map(x => x.i)).toEqual([2, 3]);
    });
    it('splitMany cuts only clips under the playhead and keeps indexes right', () => {
        const d = base(); const sel = splitMany(d, [{ kind: 'image', i: 0 }, { kind: 'image', i: 1 }, { kind: 'image', i: 2 }], 4.5);
        expect(d.imageLayers).toHaveLength(4); expect(d.imageLayers[1]).toMatchObject({ start: 3, end: 4.5 }); expect(d.imageLayers[2]).toMatchObject({ start: 4.5, end: 6 });
        expect(sel).toHaveLength(3);
    });
    it('hideMany toggles all, trimTo trims the edge', () => {
        const d = base(); const it = [{ kind: 'text', i: 0 }, { kind: 'text', i: 1 }];
        hideMany(d, it); expect(d.textLayers.every(l => l.hidden)).toBe(true); hideMany(d, it); expect(d.textLayers.some(l => l.hidden)).toBe(false);
        trimTo(d, [{ kind: 'image', i: 1 }], 4, 'start'); expect(d.imageLayers[1].start).toBe(4);
    });
});

describe('alignment', () => {
    const sel = [{ kind: 'text', i: 0 }, { kind: 'text', i: 1 }];
    it('start / end / length / join', () => {
        let d = base(); alignMany(d, sel, 'start'); expect(d.textLayers.map(l => l.start)).toEqual([0.5, 0.5]);
        d = base(); alignMany(d, sel, 'end'); expect(d.textLayers.map(l => l.end)).toEqual([5, 5]);
        d = base(); d.textLayers[1].end = 6; alignMany(d, sel, 'length', sel[0]); expect(d.textLayers[1].end - d.textLayers[1].start).toBeCloseTo(1);
        d = base(); alignMany(d, sel, 'join'); expect(d.textLayers[1].start).toBe(1.5);
    });
    it('fit puts a caption and the music on the photo clip they overlap', () => {
        const d = base(); alignMany(d, [{ kind: 'text', i: 1 }, { kind: 'audio' }, { kind: 'image', i: 1 }], 'fit');
        expect(d.textLayers[1]).toMatchObject({ start: 3, end: 6 }); expect(d.audio.start).toBe(3); expect(d.audio.trimEnd).toBe(3);
    });
    it('beat snaps starts to the nearest marker; no beats -> false', () => {
        const d = base(); alignMany(d, [{ kind: 'text', i: 1 }], 'beat'); expect(d.textLayers[1].start).toBe(4);
        d.beats = []; expect(alignMany(d, sel, 'beat')).toBe(false);
    });
    it('lists every mode the UI will offer', () => expect(ALIGN.map(a => a[0])).toEqual(['start', 'end', 'length', 'fit', 'join', 'beat']));
});

describe('transitions', () => {
    it('every transition produces a template the server accepts', () => {
        for (const t of TRANSITIONS) {
            const d = base(); expect(applyTransition(d, 0, 1, t.id, 0.6), t.id).toBe(true);
            const r = lint(d); expect(r.errors, t.id).toEqual([]);
        }
    });
    it('dissolve overlaps the clips and fades both', () => {
        const d = base(); applyTransition(d, 0, 1, 'dissolve', 0.6);
        expect(d.imageLayers[0].end).toBeCloseTo(3.3); expect(d.imageLayers[1].start).toBeCloseTo(2.7);
        expect(d.imageLayers[0].opacity.at(-1).v).toBe(0); expect(d.imageLayers[1].opacity[0].v).toBe(0);
    });
    it('keeps the incoming clip\'s own animation timing', () => {
        const d = base(); d.imageLayers[1].scale = [{ t: 1, v: 1 }, { t: 2, v: 1.4 }]; // absolute 4s -> 5s
        applyTransition(d, 0, 1, 'dissolve', 0.6); const B = d.imageLayers[1];
        expect(B.start + B.scale[0].t).toBeCloseTo(4); expect(B.start + B.scale.at(-1).t).toBeCloseTo(5);
    });
    it('cut styles add effects and re-applying replaces them', () => {
        const d = base(); applyTransition(d, 0, 1, 'glitch-cut'); applyTransition(d, 0, 1, 'flash-cut');
        expect(d.effects.map(e => e.type)).toEqual(['flash']); expect(d.imageLayers[0].end).toBe(3);
    });
    it('pairsFor: one clip = the cut after it, several = between them, all = every cut', () => {
        const d = base();
        expect(pairsFor(d, [{ kind: 'image', i: 0 }])).toEqual([[0, 1]]); expect(pairsFor(d, [{ kind: 'image', i: 2 }])).toEqual([[1, 2]]);
        expect(pairsFor(d, [{ kind: 'image', i: 0 }, { kind: 'image', i: 2 }])).toEqual([[0, 2]]); expect(pairsFor(d, [], true)).toEqual([[0, 1], [1, 2]]);
        expect(applyTransitions(d, pairsFor(d, [], true), 'zoom-in', 0.5)).toBe(2);
    });
    it('effects can be placed on clip starts, ends and every cut; grades apply to chosen photos', () => {
        const d = base(); const fx = { type: 'flash', duration: 0.2 };
        expect(placeEffect(d, fx, 'starts', 0, [{ kind: 'image', i: 1 }, { kind: 'image', i: 2 }])).toBe(2);
        expect(placeEffect(d, fx, 'cuts', 0, [])).toBe(2); expect(placeEffect(d, fx, 'playhead', 5, [])).toBe(1);
        expect(applyGrade(d, [{ kind: 'image', i: 0 }], 'grayscale(1)')).toBe(1); expect(d.imageLayers[0].filter).toBe('grayscale(1)'); expect(d.imageLayers[1].filter).toBeUndefined();
        expect(lint(d).errors).toEqual([]);
    });
});
