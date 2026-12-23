import { applyFx, PITCH } from './voiceFx';
import { stretched } from './stretch';
// Extra music / sound-effect clips (project.audioClips) and the player + exporter mix for all tracks.
// clip: { id, src, name, start, end, offset, fileDuration, volume, fadeIn, fadeOut, hidden, speed }
// speed (0.1-10, default 1): the clip plays the file faster or slower. start/end are timeline seconds, offset is a position in the file,
// so the part of the file that is used is (end - start) * speed long.
import { clipLen, fileTimeAt, schedule } from './audio';
import { automate, reversed, voiceSpans } from './mix';

// loop: the clip may be longer than the file; it repeats from loopFrom (default: where it starts in the file) to the end of the file.
export const toCfg = (c) => {
    const sp = c.speed ?? 1, off = c.offset ?? 0, span = (c.end - c.start) * sp; // span = seconds of the file that are used
    return {
        start: c.start, trimStart: off, trimEnd: c.loop ? off + span : Math.min(c.fileDuration, off + span),
        volume: c.volume ?? 1, fadeIn: c.fadeIn ?? 0, fadeOut: c.fadeOut ?? 0, speed: sp, ...(c.fx ? { fx: c.fx } : {}),
        ...(c.vkf?.length ? { vkf: c.vkf } : {}), ...(c.duck != null ? { duck: c.duck } : {}), ...(c.reverse ? { reverse: true } : {}), ...(c.keepPitch ? { keepPitch: true } : {}),
        ...(c.loop ? { loop: true, fileDuration: c.fileDuration, loopStart: c.loopFrom ?? off } : {}),
    };
};

/** Every audible track as [{ buffer, cfg }]. Hidden (muted) clips and missing files are skipped. */
export const tracksFor = (p, main, buffers) => [
    ...(p.audio && main ? [{ buffer: main, cfg: p.audio }] : []),
    ...(p.imageLayers ?? []).filter(l => l.vid && !l.hidden && l.volume !== 0 && buffers[l.vid]).map(l => ({ buffer: buffers[l.vid], cfg: toCfg({ ...l, fileDuration: buffers[l.vid].duration }) })),
    ...(p.audioClips ?? []).filter(c => !c.hidden && !c.muted && buffers[c.src]).map(c => ({ buffer: buffers[c.src], cfg: toCfg(c) })),
];

function connect(ctx, { buffer, cfg }, from, t0, spans) {
    const sp = cfg.speed ?? 1, len = clipLen(cfg) / sp, pos = from - cfg.start; // len = length on the timeline
    if (pos >= len) return null;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    const pitch = PITCH[cfg.fx] ?? 1, rate = cfg.keepPitch ? pitch : sp * pitch, k = sp / rate; // k = how much the file is time-stretched first
    src.buffer = stretched(ctx, cfg.reverse ? reversed(ctx, buffer) : buffer, k); src.playbackRate.value = rate;
    const level = ctx.createGain(); src.connect(level); level.connect(g); automate(level.gain, cfg, spans, from, t0); src.out = applyFx(ctx, g, cfg.fx);
    const when = t0 + Math.max(0, -pos), skip = Math.max(0, pos);
    schedule(g.gain, cfg, len, skip, when); // fades are in timeline seconds
    if (cfg.loop) { src.loop = true; src.loopStart = Math.min(cfg.loopStart ?? cfg.trimStart, cfg.fileDuration - 0.05) / k; src.loopEnd = cfg.fileDuration / k; }
    src.start(when, fileTimeAt(cfg, skip * sp) / k, (len - skip) * rate); // offset and duration are in (stretched) buffer seconds
    return src;
}

export class Mixer {
    constructor() { this.ctx = null; this.sources = []; this.t0 = 0; this.p0 = 0; }
    get active() { return this.sources.length > 0; }
    play(tracks, projectTime, muted) {
        this.stop();
        const Ctor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (muted || !tracks.length || !Ctor) return;
        this.ctx ??= new Ctor(); this.ctx.resume?.();
        this.t0 = this.ctx.currentTime + 0.02; this.p0 = projectTime;
        const spans = voiceSpans(tracks);
        this.sources = tracks.map(t => connect(this.ctx, t, projectTime, this.t0, spans)).filter(Boolean);
    }
    stop() { for (const s of this.sources) try { s.stop(); s.out.oscs?.forEach(o => o.stop()); s.out.disconnect(); } catch { /* already stopped */ } this.sources = []; }
    projectTime() { return this.ctx ? this.p0 + (this.ctx.currentTime - this.t0) : 0; }
}

export async function mixTracks(tracks, duration, sampleRate = 44100) {
    const off = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
    const spans = voiceSpans(tracks);
    for (const t of tracks) if (t.cfg.start < duration) connect(off, t, 0, 0, spans);
    return off.startRendering();
}

// ---------------------------------------------------------------- built-in sound effects (generated, so no files or licences)
export const SFX = [
    { id: 'whoosh', name: 'Whoosh', len: 0.6, f: (t, k, n) => n * Math.sin(Math.PI * k) ** 2 * 0.5 },
    { id: 'hit', name: 'Hit', len: 0.8, f: (t, k, n) => (Math.sin(2 * Math.PI * (90 * t - 30 * t * t)) + n * Math.exp(-t * 40)) * Math.exp(-t * 6) * 0.8 },
    { id: 'pop', name: 'Pop', len: 0.15, f: (t, k) => Math.sin(2 * Math.PI * (500 * t + 2000 * t * t)) * (1 - k) * 0.7 },
    { id: 'click', name: 'Click', len: 0.06, f: (t, k, n) => n * (1 - k) ** 4 * 0.8 },
    { id: 'riser', name: 'Riser', len: 1.6, f: (t, k) => Math.sin(2 * Math.PI * (200 * t + 250 * t * t)) * k * k * 0.5 },
];
export function makeSfx(id) {
    const s = SFX.find(x => x.id === id), Ctor = typeof window !== 'undefined' && window.OfflineAudioContext;
    if (!s || !Ctor) return null;
    const sr = 44100, n = Math.ceil(s.len * sr), buf = new Ctor(1, n, sr).createBuffer(1, n, sr), data = buf.getChannelData(0);
    for (let i = 0, low = 0; i < n; i++) { low += 0.3 * (Math.random() * 2 - 1 - low); data[i] = s.f(i / sr, i / n, low * 2); }
    return buf;
}
