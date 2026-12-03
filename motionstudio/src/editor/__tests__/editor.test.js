import { describe, expect, it } from 'vitest';
import { evaluate } from '../../engine/animation';
import { renderFrame } from '../../engine/renderer';
import { templates } from '../../templates';
import { EFFECT_PRESETS, MINIS, MOTIONS, applyMotion, insertBundle, makeUserPreset, insertUserPreset } from '../presets';
import { upsertKey, removeKey, patchKey, setPath, getPath, keyIndexAt } from '../tracks';
import { addLayer, buildRows, duplicateLayer, removeLayer, validateTemplate } from '../ops';
import { KINDS } from '../schema';

const clone = (o) => JSON.parse(JSON.stringify(o));
// canvas stand-in that accepts every call, so renderFrame can run under node
const fakeCtx = () => new Proxy({ canvas: {} }, { get: (t, k) => k in t ? t[k] : k === 'measureText' ? () => ({ width: 10 }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() { } }) : () => { }, set: () => true });
const img = { width: 100, height: 150 };
const renderAll = (p) => { for (let t = 0; t < p.duration; t += 0.37) renderFrame(fakeCtx(), p, [img, img, img, img, img, img, img], t); };

describe('keyframe helpers', () => {
    it('upsert keeps keys sorted and updates keys at the same time', () => {
        let tr = upsertKey([], 1, 5); tr = upsertKey(tr, 0, 1); tr = upsertKey(tr, 1.001, 9);
        expect(tr.map(k => k.t)).toEqual([0, 1]); expect(tr[1].v).toBe(9);
        expect(keyIndexAt(tr, 0)).toBe(0); expect(removeKey(tr, 0)).toHaveLength(1);
    });
    it('patchKey drops linear ease and re-sorts', () => {
        const tr = patchKey([{ t: 0, v: 0, ease: 'punch' }, { t: 1, v: 1 }], 0, { ease: 'linear' });
        expect(tr[0].ease).toBeUndefined();
    });
    it('setPath creates nested objects/arrays', () => {
        const o = {}; setPath(o, 'shadow.blur', 4, { shadow: { color: '#000', blur: 0 } }); setPath(o, 'path.1.0', 2);
        expect(o.shadow).toEqual({ color: '#000', blur: 4 }); expect(getPath(o, 'path.1.0')).toBe(2);
    });
});

describe('every user template still renders, and survives editing', () => {
    for (const base of templates) it(base.name, () => {
        expect(validateTemplate(base)).toBeNull();
        const p = clone(base);
        for (const kind of ['text', 'image', 'line', 'sticker', 'effect']) { const i = addLayer(p, kind, 1); duplicateLayer(p, kind, i); }
        expect(buildRows(p).length).toBeGreaterThan(5);
        renderAll(p);
        for (const kind of ['text', 'image', 'line', 'sticker', 'effect']) removeLayer(p, kind, KINDS_LEN(p, kind) - 1);
        renderAll(p);
    });
});
const KINDS_LEN = (p, k) => p[KINDS[k].list].length;

describe('presets', () => {
    const base = clone(templates[0]);
    it('all mini templates, effects and motions produce renderable projects', () => {
        const p = clone(base);
        for (const m of MINIS) insertBundle(p, m.make(2, p.width, p.height), 2);
        for (const f of EFFECT_PRESETS) p.effects.push({ ...f.fx, start: 3 });
        for (const kind of ['text', 'image', 'sticker', 'line']) {
            const list = p[KINDS[kind].list];
            const layer = list[0] ?? (addLayer(p, kind, 0), p[KINDS[kind].list][0]);
            for (const m of MOTIONS.filter(m => (m.kinds ? m.kinds.includes(kind) : kind !== 'line'))) applyMotion(layer, kind, m, p.width, p.height);
        }
        expect(() => renderAll(p)).not.toThrow();
        expect(() => evaluate(p, 2.1)).not.toThrow();
    });
    it('camera punch adds scene keys around the playhead', () => {
        const p = clone(base); insertBundle(p, MINIS.find(m => m.id === 'camera-punch').make(2), 2);
        const z = evaluate(p, 2.15).scene.z; expect(z).toBeGreaterThan(1.2);
        expect(evaluate(p, 4).scene.z).toBeCloseTo(1, 1);
    });
    it('user presets round-trip', () => {
        const p = clone(base); const l = p.textLayers[0]; const pr = makeUserPreset('x', 'text', l);
        expect(pr.layer.start).toBe(0); const n = p.textLayers.length; insertUserPreset(p, pr, 5, 'textLayers');
        expect(p.textLayers).toHaveLength(n + 1); expect(p.textLayers[n].start).toBe(5);
    });
});
