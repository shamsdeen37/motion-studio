import { expect, it } from 'vitest';
import { transitionDemo } from '../TransitionThumb';
import { TRANSITIONS } from '../transitions';
import { evaluate } from '../../engine/animation';

it('every transition has a preview that renders through its cut', () => {
    for (const t of TRANSITIONS) {
        const d = transitionDemo(t.id);
        expect(d.imageLayers[0].txOut).toBe(t.id);
        for (let at = 0; at < d.duration; at += 0.05) expect(() => evaluate(d, at)).not.toThrow();
    }
});
