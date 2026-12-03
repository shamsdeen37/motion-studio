import { describe, expect, it } from 'vitest';
import { evaluate } from '../../engine/animation';
import { templates } from '../../templates';
import { clone, initialState, pushState, redoState, undoState } from '../history';
import { aabb, computeFrames, inv, mul, pickFrame, pt, R, T } from '../geometry';
import { movePoint, moveLayer, normDeg, rotateLayer, scaleLayer, snapMove, snapRotation } from '../gestures';
import { buildLanes, canSplit, packLanes, pasteLayer, splitLayer } from '../ops';

const measure = (font, text) => text.length * 20;
const img = { width: 1000, height: 1500 };
const sources = Array(12).fill(img);
const near = (a, b, d = 0.5) => expect(Math.abs(a - b)).toBeLessThan(d);

const mini = () => ({
    width: 1080, height: 1920, duration: 10, fps: 30, beats: [], effects: [],
    imageLayers: [{ id: 'a', slot: 0, start: 0, end: 4, scale: [{ t: 0, v: 1 }, { t: 4, v: 1.2 }] }],
    textLayers: [{ id: 't', text: 'HELLO', start: 1, end: 5, x: 540, y: 900, size: 120 }],
    lineLayers: [{ id: 'l', start: 0, end: 5, path: [[0.1, 0.7], [0.5, 0.2], [0.9, 0.6]], width: 5 }],
    stickerLayers: [{ id: 's', kind: 'heart', start: 0, end: 5, x: 300, y: 300, size: 150, angle: 0 }],
});

describe('history (undo / redo)', () => {
    it('undo and redo walk the stack; a new change clears redo', () => {
        let s = initialState({ n: 0 });
        s = pushState(s, { n: 1 }, false); s = pushState(s, { n: 2 }, false);
        s = undoState(s); expect(s.present.n).toBe(1);
        s = redoState(s); expect(s.present.n).toBe(2);
        s = undoState(undoState(s)); expect(s.present.n).toBe(0);
        s = pushState(s, { n: 9 }, false); expect(s.future).toHaveLength(0);
    });
    it('merged changes (one drag) undo in a single step', () => {
        let s = initialState({ x: 0 });
        s = pushState(s, { x: 1 }, false);
        for (let x = 2; x < 50; x++) s = pushState(s, { x }, true);
        expect(s.past).toHaveLength(1);
        expect(undoState(s).present.x).toBe(0);
    });
    it('undo with nothing to undo is a no-op', () => { const s = initialState({ a: 1 }); expect(undoState(s)).toBe(s); expect(redoState(s)).toBe(s); });
    it('caps history', () => { let s = initialState(0); for (let i = 1; i < 300; i++) s = pushState(s, i, false); expect(s.past.length).toBeLessThanOrEqual(100); });
});

describe('matrices', () => {
    it('inverse round-trips', () => { const m = mul(T(40, 70), R(33)); const p = [12, -9]; const q = pt(inv(m), pt(m, p)); near(q[0], 12, 1e-6); near(q[1], -9, 1e-6); });
    it('singular matrix has no inverse', () => expect(inv([0, 0, 0, 0, 5, 5])).toBeNull());
});

describe('frames follow what is drawn', () => {
    const p = mini();
    it('text frame is centred on the text and hit-tests', () => {
        const fr = computeFrames(p, sources, 2, measure), t = fr.find(f => f.kind === 'text');
        near(t.center[0], 540); near(t.center[1], 900);
        expect(t.hit([540, 900])).toBe(true); expect(t.hit([540, 1500])).toBe(false);
    });
    it('rotated text frame hit-tests in rotated space', () => {
        const q = clone(p); q.textLayers[0].rotation = 90; q.textLayers[0].text = 'WIDE WIDE WIDE';
        const t = computeFrames(q, sources, 2, measure).find(f => f.kind === 'text');
        expect(t.hit([540, 900 + 100])).toBe(true);  // along the (now vertical) text
        expect(t.hit([540 + 150, 900])).toBe(false);
        near(t.rotation, 90, 0.01);
    });
    it('text only exists while visible; hidden layers have no frame', () => {
        expect(computeFrames(p, sources, 0.5, measure).some(f => f.kind === 'text')).toBe(false);
        const q = clone(p); q.textLayers[0].hidden = true;
        expect(computeFrames(q, sources, 2, measure).some(f => f.kind === 'text')).toBe(false);
        expect(evaluate(q, 2).texts).toHaveLength(0);
    });
    it('un-rotated photo outline is clamped to the canvas so its handles are reachable', () => {
        const f = computeFrames(p, sources, 1, measure).find(x => x.kind === 'image'), bb = aabb(f.outline);
        expect(bb.x0).toBeGreaterThanOrEqual(0); expect(bb.x1).toBeLessThanOrEqual(1080); expect(bb.y1).toBeLessThanOrEqual(1920);
        expect(f.hit([540, 960])).toBe(true);
    });
    it('photos are clipped to their box for hit testing', () => {
        const q = clone(p); q.imageLayers[0].bx = [{ t: 0, v: 0 }]; q.imageLayers[0].bw = [{ t: 0, v: 0.5 }];
        const f = computeFrames(q, sources, 1, measure).find(x => x.kind === 'image');
        expect(f.hit([200, 960])).toBe(true); expect(f.hit([900, 960])).toBe(false);
    });
    it('a photo without a loaded image has no frame', () => expect(computeFrames(p, [], 1, measure).some(f => f.kind === 'image')).toBe(false));
    it('line hit-test follows the curve, not its bounding box', () => {
        const l = computeFrames(p, sources, 1, measure).find(f => f.kind === 'line');
        const mid = [0.25 * 0.1 + 0.5 * 0.5 + 0.25 * 0.9, 0.25 * 0.7 + 0.5 * 0.2 + 0.25 * 0.6]; // quadratic bezier at t = .5
        expect(l.hit([mid[0] * 1080, mid[1] * 1920], 12)).toBe(true);
        expect(l.hit([0.1 * 1080, 0.2 * 1920], 12)).toBe(false); // inside the bounding box, far from the curve
        expect(l.hit([540, 1800], 12)).toBe(false);
    });
    it('every real template produces frames without throwing', () => {
        for (const tpl of templates) for (let t = 0; t < tpl.duration; t += 1.3) computeFrames(tpl, sources, t, measure);
    });
});

describe('picking', () => {
    const p = mini();
    it('front-most wins, selected layer keeps the grab', () => {
        const fr = computeFrames(p, sources, 2, measure);
        expect(pickFrame(fr, [540, 900], 8, null).kind).toBe('text');
        expect(pickFrame(fr, [540, 900], 8, { kind: 'image', i: 0 }).kind).toBe('image');
        expect(pickFrame(fr, [540, 1900], 8, null)).toBeTruthy();   // photo underneath
        expect(pickFrame([], [1, 1])).toBeNull();
    });
});

describe('drag gestures', () => {
    const W = 1080, H = 1920;
    it('moving text changes its base position from the drag start (no drift)', () => {
        const l = mini().textLayers[0], snap = clone(l);
        moveLayer(l, 'text', snap, 30, -10, W, H); moveLayer(l, 'text', snap, 60, 20, W, H);
        expect([l.x, l.y]).toEqual([600, 920]);
    });
    it('moving a keyframed photo shifts the whole animation; unkeyed photo gets a constant', () => {
        const l = { x: [{ t: 0, v: 50 }, { t: 4, v: -50 }] }, snap = clone(l);
        moveLayer(l, 'image', snap, 10, 5, W, H);
        expect(l.x.map(k => k.v)).toEqual([60, -40]); expect(l.y).toEqual([{ t: 0, v: 5 }]);
    });
    it('scaling photo multiplies keys; text size is clamped', () => {
        const l = { scale: [{ t: 0, v: 1 }, { t: 4, v: 1.2 }] }; scaleLayer(l, 'image', clone(l), 2);
        expect(l.scale.map(k => k.v)).toEqual([2, 2.4]);
        const t = { size: 100 }; scaleLayer(t, 'text', { size: 100 }, 100); expect(t.size).toBe(700); scaleLayer(t, 'text', { size: 100 }, 0.001); expect(t.size).toBe(10);
    });
    it('rotation wraps to ±180', () => { const t = { rotation: 170 }; rotateLayer(t, 'text', { rotation: 170 }, 30); expect(t.rotation).toBe(-160); expect(normDeg(540)).toBe(-180); });
    it('line moves in normalised units and a point can be dragged', () => {
        const l = mini().lineLayers[0], snap = clone(l); moveLayer(l, 'line', snap, 108, 192, W, H);
        near(l.path[0][0], 0.2, 1e-6); near(l.path[0][1], 0.8, 1e-6);
        movePoint(l, 1, 540, 960, W, H); expect(l.path[1]).toEqual([0.5, 0.5]);
    });
    it('snaps to the centre and edges, only when close', () => {
        const bb = { x0: 440, y0: 800, x1: 640, y1: 1000 };
        const s = snapMove(bb, 3, 0, 1080, 1920, 8); expect(s.dx).toBe(0); expect(s.guideX).toBe(540); expect(s.guideY).toBeNull();
        expect(snapMove(bb, 40, 0, 1080, 1920, 8).guideX).toBeNull();
        expect(snapMove({ x0: 5, y0: 100, x1: 105, y1: 200 }, -4, 0, 1080, 1920, 8).dx).toBe(-5);
    });
    it('rotation snaps to 45° near, freely otherwise, 15° with shift', () => {
        near(snapRotation(0, 44, false), 45, 1e-9); expect(snapRotation(0, 20, false)).toBe(20); near(snapRotation(0, 22, true), 15, 1e-9);
    });
});

describe('split', () => {
    it('cuts a clip in two and keeps the animation continuous', () => {
        const d = mini(), before = evaluate(d, 2);
        const ni = splitLayer(d, 'image', 0, 2);
        expect(ni).toBe(1); expect(d.imageLayers).toHaveLength(2);
        expect([d.imageLayers[0].start, d.imageLayers[0].end, d.imageLayers[1].start, d.imageLayers[1].end]).toEqual([0, 2, 2, 4]);
        const after = evaluate(d, 3.9), orig = mini(); // value at 3.9 identical before/after the cut
        near(after.images[0].scale, evaluate(orig, 3.9).images[0].scale, 1e-3);
        near(evaluate(d, 1.99).images[0].scale, evaluate(orig, 1.99).images[0].scale, 1e-3);
        near(evaluate(d, 2.0).images[0].scale, before.images[0].scale, 1e-3);
        expect(d.imageLayers[0].id).not.toBe(d.imageLayers[1].id);
    });
    it('canSplit needs room on both sides', () => {
        const l = { start: 1, end: 3 };
        expect(canSplit(l, 2)).toBe(true); expect(canSplit(l, 1.02)).toBe(false); expect(canSplit(l, 0.5)).toBe(false); expect(canSplit(l, 3)).toBe(false); expect(canSplit(null, 1)).toBe(false);
    });
    it('splitting text without keyframes just divides it', () => {
        const d = mini(); splitLayer(d, 'text', 0, 3);
        expect(d.textLayers.map(t => [t.start, t.end])).toEqual([[1, 3], [3, 5]]);
    });
    it('pasted layer starts at the playhead, same length, unlinked', () => {
        const d = mini(), src = { ...d.textLayers[0], key: 'k' }, i = pasteLayer(d, 'text', src, 7);
        expect([d.textLayers[i].start, d.textLayers[i].end]).toEqual([7, 11]); expect(d.textLayers[i].key).toBeUndefined();
    });
});

describe('timeline tracks', () => {
    it('sequential clips share one track, overlapping ones get another', () => {
        const clips = [{ kind: 'image', i: 0, start: 0, end: 2 }, { kind: 'image', i: 1, start: 2, end: 4 }, { kind: 'image', i: 2, start: 1, end: 3 }];
        expect(packLanes(clips)).toBe(2);
        expect(clips.map(c => c.lane)).toEqual([0, 0, 1]); // 0-2 and 2-4 follow each other; 1-3 overlaps both
    });
    it('frozen lanes keep clips where they were during a drag', () => {
        const clips = [{ kind: 'text', i: 0, start: 0, end: 2 }, { kind: 'text', i: 1, start: 5, end: 7 }];
        packLanes(clips); expect([clips[0].lane, clips[1].lane]).toEqual([0, 0]);
        const frozen = new Map([['text:0', 0], ['text:1', 0]]); clips[1].start = 1; clips[1].end = 3;
        packLanes(clips, frozen); expect(clips[1].lane).toBe(0);
    });
    it('every template builds rows, with the camera row last and nothing lost', () => {
        for (const tpl of templates) {
            const rows = buildLanes(tpl), n = rows.reduce((a, r) => a + r.clips.length, 0);
            const total = ['imageLayers', 'textLayers', 'lineLayers', 'stickerLayers', 'effects'].reduce((a, k) => a + (tpl[k]?.length ?? 0), 0);
            expect(rows.at(-1).kind).toBe('scene'); expect(n).toBe(total + 1);
            for (const r of rows) for (const c of r.clips) for (const o of r.clips) if (c !== o && !c.beat && !o.beat && r.kind !== 'scene') expect(c.end <= o.start + 1e-6 || o.end <= c.start + 1e-6).toBe(true);
        }
    });
});

import { allKeys, deleteKey, keyAt, neighborKey, toggleKeyAt } from '../keyframes';

describe('keyframe selection / delete / step', () => {
    const proj = () => ({ ...mini(), scene: { z: [{ t: 0, v: 1 }, { t: 2, v: 1.5 }] } });
    const withKeys = () => { const p = proj(); p.textLayers[0].scale = [{ t: 0, v: 0 }, { t: 0.5, v: 1 }, { t: 1, v: 1.2 }]; p.textLayers[0].opacity = [{ t: 0.25, v: 0.5 }]; return p; };
    it('keys of all tracks sit on one absolute timeline, sorted', () => {
        const ks = allKeys(withKeys().textLayers[0], 'text'); // layer starts at 1s
        expect(ks.map(k => +k.t.toFixed(2))).toEqual([1, 1.25, 1.5, 2]); expect(ks[1].track).toBe('opacity');
    });
    it('next / previous key skips the one under the playhead', () => {
        const l = withKeys().textLayers[0];
        expect(neighborKey(l, 'text', 1.25, 1).t).toBeCloseTo(1.5); expect(neighborKey(l, 'text', 1.25, -1).t).toBeCloseTo(1);
        expect(neighborKey(l, 'text', 2, 1)).toBeUndefined(); expect(neighborKey(l, 'text', 1, -1)).toBeUndefined();
    });
    it('deletes exactly the selected key; deleting the last one removes the track', () => {
        const p = withKeys(); expect(deleteKey(p, { kind: 'text', i: 0, track: 'scale', idx: 1 })).toBe(true);
        expect(p.textLayers[0].scale.map(k => k.v)).toEqual([0, 1.2]);
        expect(deleteKey(p, { kind: 'text', i: 0, track: 'opacity', idx: 0 })).toBe(true); expect(p.textLayers[0].opacity).toBeUndefined();
        expect(deleteKey(p, { kind: 'text', i: 0, track: 'opacity', idx: 0 })).toBe(false);
    });
    it('works on the camera too, and a stale selection resolves to nothing', () => {
        const p = proj(); const sel = { kind: 'scene', i: 0, track: 'z', idx: 1 };
        expect(keyAt(p, sel).v).toBe(1.5); deleteKey(p, sel); expect(keyAt(p, sel)).toBeUndefined();
    });
    it('diamond toggle adds a key holding the current value, then removes it', () => {
        const p = withKeys();
        expect(toggleKeyAt(p, 'text', 0, 'scale', 1.25)).toBe('added');   // 0.25s into the layer: between 0 and 1 -> value 0.5
        const k = p.textLayers[0].scale.find(x => Math.abs(x.t - 0.25) < 0.01); expect(k.v).toBeCloseTo(0.5, 2);
        expect(toggleKeyAt(p, 'text', 0, 'scale', 1.25)).toBe('removed'); expect(p.textLayers[0].scale).toHaveLength(3);
    });
});

describe('auto-key (CapCut behaviour) when dragging things that already have keyframes', () => {
    const W = 1080, H = 1920;
    const img = () => ({ x: [{ t: 0, v: 50 }, { t: 4, v: -50 }], scale: [{ t: 0, v: 1 }, { t: 4, v: 1.2 }] });
    it('ON: the move becomes ONE key at the playhead; the other keys do not change', () => {
        const l = img(), snap = clone(l);
        moveLayer(l, 'image', snap, 30, 0, W, H, { lt: 2, autoKey: true });
        expect(l.x).toHaveLength(3); expect(l.x[0].v).toBe(50); expect(l.x.at(-1).v).toBe(-50);
        expect(l.x.find(k => k.t === 2).v).toBeCloseTo(30, 3);   // value of the animation at 2s was 0, plus the 30px drag
    });
    it('dragging again from the same snapshot updates that key instead of piling up more', () => {
        const l = img(), snap = clone(l);
        for (const dx of [10, 20, 30]) moveLayer(l, 'image', snap, dx, 0, W, H, { lt: 2, autoKey: true });
        expect(l.x).toHaveLength(3);
    });
    it('OFF: the whole animation shifts and no key is added', () => {
        const l = img(), snap = clone(l);
        moveLayer(l, 'image', snap, 30, 0, W, H, { lt: 2, autoKey: false });
        expect(l.x.map(k => k.v)).toEqual([80, -20]);
    });
    it('a layer with no animation is never keyed, even with auto-key on', () => {
        const l = {}, snap = clone(l);
        moveLayer(l, 'image', snap, 30, 0, W, H, { lt: 2, autoKey: true });
        expect(l.x).toEqual([{ t: 0, v: 30 }]);
    });
    it('scaling a Ken-Burns photo keys the scale at the playhead; rotating likewise', () => {
        const l = img(), snap = clone(l);
        scaleLayer(l, 'image', snap, 2, { lt: 2, autoKey: true });
        expect(l.scale).toHaveLength(3); expect(l.scale.find(k => k.t === 2).v).toBeCloseTo(2.2, 3);
        const r = { rotation: [{ t: 0, v: 0 }, { t: 2, v: 10 }] }; rotateLayer(r, 'image', clone(r), 5, { lt: 1, autoKey: true });
        expect(r.rotation.find(k => k.t === 1).v).toBeCloseTo(10, 3); // 5 (animation at 1s) + 5
    });
    it('text with slide-in motion keys follows them when auto-key is on, but plain text just moves', () => {
        const slide = { x: 100, y: 500, my: [{ t: 0, v: 80 }, { t: 0.4, v: 0 }] }, a = clone(slide);
        moveLayer(slide, 'text', a, 0, 40, W, H, { lt: 1, autoKey: true });
        expect(slide.y).toBe(500); expect(slide.my.find(k => k.t === 1).v).toBeCloseTo(40, 3);
        const plain = { x: 100, y: 500 }; moveLayer(plain, 'text', clone(plain), 0, 40, W, H, { lt: 1, autoKey: true });
        expect(plain.y).toBe(540);
    });
});
