import { expect, it } from 'vitest';
import { stretch } from './stretch';

const sr = 44100, tone = Float32Array.from({ length: sr * 2 }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / sr));
const hz = (d) => { let n = 0; for (let i = 1; i < d.length; i++) if (d[i - 1] < 0 && d[i] >= 0) n++; return (n * sr) / d.length; };

it.each([0.5, 1.5, 2])('changes length but not pitch at %sx', (speed) => {
    const [out] = stretch([tone], sr, speed);
    expect(out.length).toBe(Math.round(tone.length / speed));
    expect(Math.abs(hz(out.subarray(sr / 10, out.length - sr / 10)) - 440)).toBeLessThan(6);
});
