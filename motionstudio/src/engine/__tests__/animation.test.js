import { describe, expect, it } from 'vitest';
import { evaluate, sample } from '../animation';
import tpl from '../../../public/templates/data/mass_punch_001.json';
const t = tpl;
describe('animation', () => {
    it('interpolates keyframes', () => { expect(sample([{ t: 0, v: 0 }, { t: 2, v: 10 }], 1, 0)).toBe(5); });
    it('is deterministic', () => { expect(evaluate(t, 1.53)).toEqual(evaluate(t, 1.53)); });
    it('fires beat effects', () => { expect(evaluate(t, 1.55).effects.length).toBeGreaterThan(0); });
});
