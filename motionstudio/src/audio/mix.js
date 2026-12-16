// Volume keyframes, lowering music under a voice, and reversed buffers.
import { clipLen, fileTimeAt } from './audio';

// vkf: [{ t, v }] where t is a position in the played file, so points stay on the same sound after split, trim or speed change.
export function kfAt(kf, t) {
    if (!kf?.length) return 1;
    const i = kf.findIndex(k => k.t >= t);
    if (i === 0) return kf[0].v;
    if (i < 0) return kf[kf.length - 1].v;
    const a = kf[i - 1], b = kf[i];
    return a.v + (b.v - a.v) * ((t - a.t) / (b.t - a.t || 1));
}

const ATTACK = 0.2, RELEASE = 0.4;
export function duckAt(spans, T) {
    let g = 1;
    for (const { s, e, level } of spans) {
        const k = T < s ? 1 - (s - T) / ATTACK : T > e ? 1 - (T - e) / RELEASE : 1;
        if (k > 0) g = Math.min(g, 1 - (1 - level) * k);
    }
    return g;
}

const loudCache = new WeakMap(), STEP = 0.05;
function loudness(buffer) {
    let out = loudCache.get(buffer);
    if (out) return out;
    const d = buffer.getChannelData(0), n = Math.max(1, Math.floor(STEP * buffer.sampleRate));
    out = [];
    for (let a = 0; a < d.length; a += n) {
        let sum = 0; const b = Math.min(d.length, a + n);
        for (let i = a; i < b; i++) sum += d[i] * d[i];
        out.push(Math.sqrt(sum / (b - a)) > 0.02); // about -34 dBFS: speech, not room noise
    }
    loudCache.set(buffer, out);
    return out;
}

/** Timeline stretches where voice clips are actually speaking. Pauses under 0.6 s stay lowered. */
export function voiceSpans(tracks) {
    const spans = [];
    for (const { buffer, cfg } of tracks) {
        if (cfg.duck == null) continue;
        const loud = loudness(buffer), sp = cfg.speed ?? 1, len = clipLen(cfg) / sp;
        let cur = null;
        for (let p = 0; p < len; p += STEP) {
            const i = Math.floor(fileTimeAt(cfg, p * sp) / STEP);
            if (!loud[cfg.reverse ? loud.length - 1 - i : i]) continue;
            const T = cfg.start + p;
            if (cur && T - cur.e < 0.6) cur.e = T + STEP;
            else spans.push(cur = { s: T, e: T + STEP, level: cfg.duck });
        }
    }
    return spans;
}

/** Automates a gain node from timeline time `from` (context time t0). Voice clips are never lowered themselves. */
export function automate(param, cfg, spans, from, t0) {
    const sp = cfg.speed ?? 1, kf = cfg.vkf ?? [], duck = cfg.duck == null ? spans : [];
    if (!kf.length && !duck.length) return;
    const value = (T) => kfAt(kf, (cfg.trimStart ?? 0) + Math.max(0, T - cfg.start) * sp) * duckAt(duck, T);
    const points = [
        ...kf.map(k => cfg.start + (k.t - (cfg.trimStart ?? 0)) / sp),
        ...duck.flatMap(({ s, e }) => [s - ATTACK, s, e, e + RELEASE]),
    ].filter(T => T > from).sort((a, b) => a - b);
    param.setValueAtTime(value(from), t0);
    for (const T of points) param.linearRampToValueAtTime(value(T), t0 + (T - from));
}

const revCache = new WeakMap();
export function reversed(ctx, buffer) {
    let out = revCache.get(buffer);
    if (!out) {
        out = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
        for (let c = 0; c < buffer.numberOfChannels; c++) out.getChannelData(c).set(buffer.getChannelData(c).slice().reverse());
        revCache.set(buffer, out);
    }
    return out;
}

/** Turns a clip around while keeping the same part of the file. Mutates the clip. */
export function reverseClip(c) {
    const span = (c.end - c.start) * (c.speed ?? 1);
    c.offset = c.loop ? 0 : +Math.max(0, c.fileDuration - (c.offset ?? 0) - span).toFixed(3);
    delete c.loopFrom;
    if (c.vkf) c.vkf = c.vkf.map(k => ({ t: +(c.fileDuration - k.t).toFixed(3), v: k.v })).reverse();
    if (c.reverse) delete c.reverse; else c.reverse = true;
}
