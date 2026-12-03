import { describe, expect, it } from 'vitest';
import { beatsToProject, clipLen, detectBeats, estimateBpm, schedule } from './audio';

// a click track: short decaying 3 kHz bursts at known times, over a quiet noisy bed
function clicks(times, seconds, sr = 22050) {
    const x = new Float32Array(Math.floor(seconds * sr));
    for (let i = 0; i < x.length; i++) x[i] = Math.sin(i * 0.013) * 0.02 + (((i * 9301 + 49297) % 233280) / 233280 - 0.5) * 0.01;
    for (const t of times) for (let i = 0; i < 1500; i++) { const n = Math.floor(t * sr) + i; if (n < x.length) x[n] += Math.sin(i * 0.85) * Math.exp(-i / 400) * 0.9; }
    return x;
}
describe('beat detection', () => {
    const truth = Array.from({ length: 12 }, (_, i) => 0.5 + i * 0.5); // 120 BPM
    const found = detectBeats(clicks(truth, 7), 22050);
    it('finds every click, on time', () => {
        expect(found.length).toBeGreaterThanOrEqual(11); expect(found.length).toBeLessThanOrEqual(13);
        for (const t of truth) expect(Math.min(...found.map(f => Math.abs(f - t)))).toBeLessThan(0.06);
    });
    it('estimates the tempo', () => expect(estimateBpm(found)).toBeGreaterThan(115) && expect(estimateBpm(found)).toBeLessThan(125));
    it('returns nothing for silence', () => expect(detectBeats(new Float32Array(44100 * 3), 44100)).toEqual([]));
    it('lower sensitivity never finds fewer beats', () => expect(detectBeats(clicks(truth, 7), 22050, { sensitivity: 1.1 }).length).toBeGreaterThanOrEqual(detectBeats(clicks(truth, 7), 22050, { sensitivity: 2.5 }).length));
});
describe('timeline mapping', () => {
    const cfg = { start: 2, trimStart: 10, trimEnd: 16, fileDuration: 60 };
    it('clip length', () => expect(clipLen(cfg)).toBe(6));
    it('maps file beats to project time and drops those outside the trimmed part', () =>
        expect(beatsToProject([9, 10.5, 12, 15.9, 16.5], cfg, 100)).toEqual([2.5, 4, 7.9]));
    it('drops beats after the video ends', () => expect(beatsToProject([10.5, 15], cfg, 5)).toEqual([2.5]));
});
describe('fade envelope', () => {
    const rec = () => { const calls = []; return { calls, cancelScheduledValues() { }, setValueAtTime: (v, t) => calls.push(['set', +v.toFixed(3), +t.toFixed(3)]), linearRampToValueAtTime: (v, t) => calls.push(['ramp', +v.toFixed(3), +t.toFixed(3)]) }; };
    it('fades in and out over the clip', () => {
        const p = rec(); schedule(p, { volume: 0.8, fadeIn: 1, fadeOut: 2 }, 10, 0, 5);
        expect(p.calls).toEqual([['set', 0, 5], ['ramp', 0.8, 6], ['set', 0.8, 13], ['ramp', 0, 15]]);
    });
    it('starts mid-fade when playback begins inside it', () => {
        const p = rec(); schedule(p, { volume: 1, fadeIn: 2, fadeOut: 0 }, 10, 1, 0);
        expect(p.calls).toEqual([['set', 0.5, 0], ['ramp', 1, 1]]);
    });
});
