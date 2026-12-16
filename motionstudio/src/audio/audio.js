// Audio helpers: decode, waveform peaks, beat detection, live preview and the export mixdown.
// cfg (stored in the project): { name, start, trimStart, trimEnd, fileDuration, volume, fadeIn, fadeOut }
// start = where the clip begins on the video timeline; trimStart/trimEnd = the part of the file that is used.

export const clipLen = (cfg) => Math.max(0, (cfg.trimEnd ?? cfg.fileDuration ?? 0) - (cfg.trimStart ?? 0));
const AC = () => (typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null);

export async function decodeFile(fileOrBlob) {
    const Ctor = AC();
    if (!Ctor) throw new Error('Web Audio is not available in this browser.');
    const ctx = new Ctor();
    try { return await ctx.decodeAudioData(await fileOrBlob.arrayBuffer()); }
    catch { throw new Error('This browser cannot decode that audio file. Try MP3, WAV or AAC/M4A.'); }
    finally { ctx.close?.(); }
}

/** Time in the audio file that is heard `p` seconds into a clip. A looping clip plays trimStart..end of file once, then repeats loopStart..end of file. */
export function fileTimeAt(cfg, p) {
    const from = cfg.trimStart ?? 0;
    if (!cfg.loop || !(cfg.fileDuration > 0)) return from + p;
    const first = Math.max(0, cfg.fileDuration - from), ls = Math.min(cfg.loopStart ?? from, cfg.fileDuration - 0.05), seg = Math.max(0.05, cfg.fileDuration - ls);
    return p < first ? from + p : ls + ((p - first) % seg);
}

/** Max |sample| per bucket (all channels), for drawing the waveform. */
export function peaks(buffer, perSecond = 100) {
    const n = Math.min(40000, Math.max(50, Math.ceil(buffer.duration * perSecond))), out = new Float32Array(n);
    const per = buffer.length / n;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
        const data = buffer.getChannelData(c);
        for (let i = 0; i < n; i++) {
            let m = out[i];
            const a = Math.floor(i * per), b = Math.min(buffer.length, Math.floor((i + 1) * per)), step = Math.max(1, Math.floor((b - a) / 64));
            for (let j = a; j < b; j += step) { const v = Math.abs(data[j]); if (v > m) m = v; }
            out[i] = m;
        }
    }
    return out;
}

/**
 * Onset detection on a mono signal. Loudness jumps (spectral-flux style) above a moving average count as beats.
 * Returns times in seconds within the signal. sensitivity: lower = more beats.
 */
export function detectBeats(samples, sampleRate, { sensitivity = 1.5, minGap = 0.28 } = {}) {
    const hop = 512, win = 1024, frames = Math.max(0, Math.floor((samples.length - win) / hop));
    if (frames < 8) return [];
    const rms = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
        let s = 0; const o = f * hop;
        for (let i = 0; i < win; i++) { const d = samples[o + i] - (i ? samples[o + i - 1] : 0); s += d * d; } // first difference keeps transients, drops bass rumble
        rms[f] = Math.sqrt(s / win);
    }
    const flux = new Float32Array(frames);
    for (let f = 1; f < frames; f++) flux[f] = Math.max(0, rms[f] - rms[f - 1]);
    const half = Math.round((0.5 * sampleRate) / hop), floor = Math.max(...flux) * 0.1;
    const beats = []; let lastT = -1e9;
    for (let f = 1; f < frames - 1; f++) {
        if (flux[f] < floor || flux[f] < flux[f - 1] || flux[f] < flux[f + 1]) continue;
        let sum = 0, n = 0;
        for (let k = Math.max(0, f - half); k <= Math.min(frames - 1, f + half); k++) { sum += flux[k]; n++; }
        if (flux[f] <= (sum / n) * sensitivity) continue;
        const t = (f * hop + win / 2) / sampleRate;
        if (t - lastT >= minGap) { beats.push(+t.toFixed(3)); lastT = t; }
    }
    return beats;
}
export function estimateBpm(beats) {
    if (beats.length < 4) return null;
    const gaps = beats.slice(1).map((b, i) => b - beats[i]).sort((a, b) => a - b), med = gaps[Math.floor(gaps.length / 2)];
    let bpm = 60 / med; while (bpm < 70) bpm *= 2; while (bpm > 180) bpm /= 2;
    return Math.round(bpm);
}
export const detectFromBuffer = (buffer, opts) => {
    const mono = new Float32Array(buffer.length);
    for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < d.length; i++) mono[i] += d[i] / buffer.numberOfChannels; }
    return detectBeats(mono, buffer.sampleRate, opts);
};
/** File-time beats -> project-time beats, keeping only those inside the used part of the clip. */
export const beatsToProject = (fileBeats, cfg, duration) =>
    fileBeats.map(b => +(b - cfg.trimStart + cfg.start).toFixed(3)).filter(t => t >= cfg.start && t < cfg.start + clipLen(cfg) && t < duration);

/** Volume envelope (fade in / out) as Web Audio automation. pos = seconds already played into the clip, t0 = context time of that moment. */
export function schedule(param, cfg, d, pos, t0) {
    const vol = cfg.volume ?? 1, fi = Math.min(cfg.fadeIn ?? 0, d), fo = Math.min(cfg.fadeOut ?? 0, d);
    const at = (p) => (fi > 0 && p < fi ? vol * (p / fi) : fo > 0 && p > d - fo ? vol * Math.max(0, (d - p) / fo) : vol);
    param.cancelScheduledValues(0);
    param.setValueAtTime(at(pos), t0);
    if (fi > 0 && pos < fi) param.linearRampToValueAtTime(vol, t0 + (fi - pos));
    if (fo > 0) { const s = d - fo; if (pos < s) param.setValueAtTime(vol, t0 + (s - pos)); param.linearRampToValueAtTime(0, t0 + Math.max(0, d - pos)); }
}

/** Renders the clip (trim, position, volume, fades) into a stereo buffer exactly `duration` long, for the exporter. */
export async function mixdown(buffer, cfg, duration, sampleRate = 44100) {
    const off = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
    const src = off.createBufferSource(); src.buffer = buffer;
    const g = off.createGain(); src.connect(g); g.connect(off.destination);
    const d = Math.min(clipLen(cfg), Math.max(0, duration - cfg.start));
    schedule(g.gain, cfg, clipLen(cfg), 0, cfg.start);
    if (d > 0) src.start(cfg.start, cfg.trimStart, d);
    return off.startRendering();
}

/** Live playback that follows the editor playhead. */
export class AudioPreview {
    constructor() { this.ctx = null; this.src = null; this.t0 = 0; this.p0 = 0; }
    get active() { return !!this.src; }
    play(buffer, cfg, projectTime, muted) {
        this.stop();
        if (!buffer || !cfg || muted) return;
        const Ctor = AC(); if (!Ctor) return;
        this.ctx = this.ctx ?? new Ctor(); this.ctx.resume?.();
        const d = clipLen(cfg), pos = projectTime - cfg.start;
        if (pos >= d) return;
        const src = this.ctx.createBufferSource(); src.buffer = buffer;
        const g = this.ctx.createGain(); src.connect(g); g.connect(this.ctx.destination);
        const now = this.ctx.currentTime + 0.02;
        if (pos < 0) { schedule(g.gain, cfg, d, 0, now - pos); src.start(now - pos, cfg.trimStart, d); }
        else { schedule(g.gain, cfg, d, pos, now); src.start(now, cfg.trimStart + pos, d - pos); }
        this.src = src; this.t0 = now; this.p0 = projectTime;
    }
    stop() { try { this.src?.stop(); } catch { /* already stopped */ } this.src = null; }
    projectTime() { return this.ctx ? this.p0 + (this.ctx.currentTime - this.t0) : 0; }
}
