import { describe, expect, it } from 'vitest';
import { evaluate } from '../animation';
import { renderFrame } from '../renderer';
import { computeFrames, pickFrame } from '../../editor/geometry';
import { moveLayer, rotateLayer, scaleLayer } from '../../editor/gestures';
import { addLayer, buildLanes, buildRows, splitLayer } from '../../editor/ops';
import { MINIS, applyMotion, insertBundle, motionsFor, MOTIONS } from '../../editor/presets';
import { KINDS } from '../../editor/schema';

const base = () => ({ width: 1000, height: 2000, duration: 6, fps: 30, requiredImages: 1, imageLayers: [], textLayers: [], effects: [],
    shapeLayers: [{ id: 's1', shape: 'rect', anchor: 'left', start: 1, end: 4, x: 100, y: 500, w: 400, h: 100, fill: '#fff', sx: [{ t: 0, v: 0 }, { t: 1, v: 1 }], mx: [{ t: 0, v: 0 }, { t: 2, v: 200 }] }] });
const fakeCtx = () => { const calls = []; const ctx = new Proxy({ canvas: {}, calls }, { get: (t, k) => k in t ? t[k] : k === 'createLinearGradient' || k === 'createRadialGradient' ? (...a) => { calls.push([k, ...a]); return { addColorStop() { } }; } : (...a) => { calls.push([k, ...a]); }, set: (t, k, v) => { calls.push(['set:' + k, v]); return true; } }); return ctx; };

describe('shape layers: engine', () => {
    it('evaluate() samples keyframes relative to the layer start, and respects start/end/hidden', () => {
        const t = base();
        expect(evaluate(t, 0.5).shapes).toHaveLength(0);                       // before start
        const s = evaluate(t, 1.5).shapes[0];                                    // 0.5 s into the layer
        expect(s.sx).toBeCloseTo(0.5); expect(s.x).toBeCloseTo(50); expect(s.sy).toBe(1); expect(s.scale).toBe(1);
        expect(evaluate(t, 4).shapes).toHaveLength(0);                           // end is exclusive
        t.shapeLayers[0].hidden = true; expect(evaluate(t, 2).shapes).toHaveLength(0);
        delete t.shapeLayers; expect(evaluate(t, 2).shapes).toEqual([]);         // old templates without the list still work
    });
    it('renders every shape type and background type without throwing', () => {
        for (const shape of ['rect', 'circle', 'triangle', 'diamond', 'star']) for (const bg of [undefined, { type: 'solid', color: '#123456' }, { type: 'linear', from: '#000', to: '#fff', angle: 90 }, { inner: '#000', outer: '#fff' }]) {
            const t = base(); t.shapeLayers[0].shape = shape; t.shapeLayers[0].radius = 20; t.shapeLayers[0].fill = ['#f00', '#00f']; t.shapeLayers[0].strokeW = 4; t.background = bg;
            const ctx = fakeCtx(); expect(() => renderFrame(ctx, t, [], 2)).not.toThrow();
        }
    });
    it('background types pick the right fill', () => {
        const t = base(); t.shapeLayers = [];
        t.background = { type: 'solid', color: '#abcdef' }; let c = fakeCtx(); renderFrame(c, t, [], 1);
        expect(c.calls.some(x => x[0] === 'set:fillStyle' && x[1] === '#abcdef')).toBe(true);
        t.background = { type: 'linear', from: '#000', to: '#fff', angle: 180 }; c = fakeCtx(); renderFrame(c, t, [], 1);
        const g = c.calls.find(x => x[0] === 'createLinearGradient' && x[3] !== undefined && x[2] < 1000); // top -> bottom: x stays at the centre, y goes 0 -> 2000
        [500, 0, 500, 2000].forEach((v, i) => expect(g[i + 1]).toBeCloseTo(v, 3));
    });
    it('a shape grows from its anchor edge: sx stretches away from the left edge, not the centre', () => {
        const t = base(); t.shapeLayers[0].sx = [{ t: 0, v: 0.5 }]; t.shapeLayers[0].mx = undefined;
        const f = computeFrames(t, [], 2, () => 0).find(x => x.kind === 'shape');
        const xs = f.corners.map(p => p[0]);
        expect(Math.min(...xs)).toBeCloseTo(100); expect(Math.max(...xs)).toBeCloseTo(300); // 400 wide * 0.5, starting at x = 100
    });
});

describe('shape layers: editor', () => {
    it('preview: selectable by clicking it, and drags / scales / rotates', () => {
        const t = base(); t.shapeLayers[0].sx = undefined; t.shapeLayers[0].mx = undefined;
        const frames = computeFrames(t, [], 2, () => 0);
        const hit = pickFrame(frames, [300, 550]); expect(hit).toMatchObject({ kind: 'shape', i: 0 });
        expect(pickFrame(frames, [900, 1500])).toBeNull();
        const snap = JSON.parse(JSON.stringify(t.shapeLayers[0])), l = JSON.parse(JSON.stringify(snap));
        moveLayer(l, 'shape', snap, 30, -40, 1000, 2000); expect([l.x, l.y]).toEqual([130, 460]);
        scaleLayer(l, 'shape', snap, 1.5); expect([l.w, l.h]).toEqual([600, 150]);
        rotateLayer(l, 'shape', snap, 20); expect(l.rotation).toBe(20);
    });
    it('auto-key: dragging a shape that has motion keys adds a key instead of moving the base position', () => {
        const t = base(), snap = JSON.parse(JSON.stringify(t.shapeLayers[0])), l = JSON.parse(JSON.stringify(snap));
        moveLayer(l, 'shape', snap, 50, 0, 1000, 2000, { autoKey: true, lt: 1 });
        expect(l.x).toBe(100); expect(l.mx.some(k => Math.abs(k.t - 1) < 0.01)).toBe(true);
    });
    it('add / timeline row / lanes / split', () => {
        const t = base(); const i = addLayer(t, 'shape', 2); expect(t.shapeLayers[i]).toMatchObject({ shape: 'rect', start: 2, end: 4 });
        expect(buildRows(t).filter(r => r.kind === 'shape')).toHaveLength(2);
        expect(buildLanes(t).some(r => r.kind === 'shape' && r.label.startsWith('Shapes'))).toBe(true);
        const n = t.shapeLayers.length; splitLayer(t, 'shape', 0, 2.5);
        expect(t.shapeLayers).toHaveLength(n + 1);
        const a = t.shapeLayers[0], b = t.shapeLayers[1];
        expect(a.end).toBe(2.5); expect(b.start).toBe(2.5);
        expect(evaluate({ ...t, shapeLayers: [a] }, 2.49).shapes[0].sx).toBeCloseTo(evaluate({ ...t, shapeLayers: [b] }, 2.5).shapes[0].sx, 2); // seamless cut
    });
    it('schema: every shape track and field is defined; wipe presets only for shapes', () => {
        expect(KINDS.shape.list).toBe('shapeLayers'); expect(KINDS.shape.tracks.map(x => x.k)).toEqual(['mx', 'my', 'scale', 'sx', 'sy', 'rot', 'opacity']);
        expect(motionsFor('shape').map(m => m.id)).toEqual(expect.arrayContaining(['wipe-in', 'wipe-out', 'pop', 'pulse']));
        expect(motionsFor('text').some(m => m.id === 'wipe-in')).toBe(false);
        const l = base().shapeLayers[0]; applyMotion(l, 'shape', MOTIONS.find(m => m.id === 'wipe-in'), 1000, 2000); expect(l.sx[1].v).toBe(1);
        applyMotion(l, 'shape', MOTIONS.find(m => m.id === 'pop'), 1000, 2000); expect(l.scale.length).toBeGreaterThan(1); // generic presets map to shape tracks
    });
    it('mini templates: the motion-graphics bundles insert shapes (and text) at the playhead', () => {
        for (const id of ['lower-third', 'title-card', 'ring-burst', 'star-pop']) {
            const d = base(); d.shapeLayers = []; insertBundle(d, MINIS.find(m => m.id === id).make(2, 1000, 2000), 2);
            expect(d.shapeLayers.length).toBeGreaterThan(0); expect(d.shapeLayers.every(s => s.start >= 2 && s.w > 0)).toBe(true);
        }
    });
});
