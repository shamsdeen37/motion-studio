// Get music out of ANY audio or video file, entirely in the browser (nothing is uploaded).
//   1. Fast path: the browser's own decoder (MP3, WAV, AAC/M4A, OGG, MP4/WebM/MOV sound...).
//   2. Fallback: ffmpeg.wasm (loaded only when needed) strips the sound from anything else:
//      MKV, AVI, FLV, WMV, 3GP, MPEG/TS, FLAC, WMA, AMR, OPUS, AIFF, HEVC .mov and many more.
// Install in the website project:  npm i @ffmpeg/ffmpeg @ffmpeg/util
import { decodeFile } from './audio';

export const AUDIO_EXT = ['mp3', 'wav', 'wave', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'flac', 'wma', 'aif', 'aiff', 'amr', 'mid', 'ac3', 'weba', 'caf', 'm4r', 'mka'];
export const VIDEO_EXT = ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi', 'wmv', 'flv', 'f4v', '3gp', '3g2', 'mpg', 'mpeg', 'ts', 'mts', 'm2ts', 'vob', 'ogv', 'asf', 'mxf', 'rm', 'rmvb', 'divx'];
/** Value for <input accept>: everything above plus the generic audio/* and video/* types. */
export const MEDIA_ACCEPT = ['audio/*', 'video/*', ...AUDIO_EXT.map(e => '.' + e), ...VIDEO_EXT.map(e => '.' + e)].join(',');

const ext = (f) => (String(f?.name ?? '').split('.').pop() || '').toLowerCase();
/** Browsers often leave file.type empty for mkv/avi/flac..., so the extension counts too. */
export const isVideoFile = (f) => !!f && (String(f.type).startsWith('video/') || VIDEO_EXT.includes(ext(f)));
export const isAudioFile = (f) => !!f && (String(f.type).startsWith('audio/') || AUDIO_EXT.includes(ext(f)));
export const isMediaFile = (f) => isVideoFile(f) || isAudioFile(f);

const MAX_BYTES = 1.5 * 1024 ** 3; // ffmpeg.wasm holds the file in memory

// ---------------------------------------------------------------- ffmpeg (lazy, one shared instance)
let ffmpegP = null;
async function getFfmpeg(onProgress) {
    if (!ffmpegP) ffmpegP = (async () => {
        const [{ FFmpeg }, { toBlobURL }] = await Promise.all([import('@ffmpeg/ffmpeg'), import('@ffmpeg/util')]);
        const ff = new FFmpeg();
        // Single-thread core: works without SharedArrayBuffer / special headers. Served from a CDN so your bundle stays small.
        const base = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';
        await ff.load({ coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript'), wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm') });
        return ff;
    })().catch((e) => { ffmpegP = null; throw e; });
    const ff = await ffmpegP;
    ff.off?.('progress'); // one listener at a time
    if (onProgress) ff.on('progress', ({ progress }) => onProgress(Math.min(1, Math.max(0, progress))));
    return ff;
}

let queue = Promise.resolve(); // ffmpeg handles one job at a time
const serial = (fn) => (queue = queue.then(fn, fn));

const FORMATS = {
    wav: { args: ['-c:a', 'pcm_s16le'], mime: 'audio/wav' },
    mp3: { args: ['-c:a', 'libmp3lame', '-b:a', '192k'], mime: 'audio/mpeg' },
    m4a: { args: ['-c:a', 'aac', '-b:a', '192k'], mime: 'audio/mp4' },
};

/**
 * Pulls the audio track out of any media file with ffmpeg.
 * @returns {Promise<Blob>} an audio-only file (WAV by default), or throws "no sound" / "unsupported".
 */
export function extractWithFfmpeg(file, { format = 'wav', start, end, onProgress, bitrate } = {}) {
    const fmt = FORMATS[format] ?? FORMATS.wav;
    if (file.size > MAX_BYTES) return Promise.reject(new Error('That file is over 1.5 GB. Trim it on your phone or computer first, then try again.'));
    return serial(async () => {
        const ff = await getFfmpeg(onProgress);
        const inName = `in_${Date.now()}.${ext(file) || 'bin'}`, outName = `out_${Date.now()}.${format in FORMATS ? format : 'wav'}`;
        const { fetchFile } = await import('@ffmpeg/util');
        try {
            await ff.writeFile(inName, await fetchFile(file));
            const args = ['-i', inName, '-vn', '-sn', '-dn'];
            if (start > 0) args.unshift('-ss', String(start));
            if (end > 0) args.push('-t', String(Math.max(0.05, end - (start || 0))));
            args.push('-map', '0:a:0', '-ac', '2', '-ar', '44100', ...fmt.args, ...(bitrate ? ['-b:a', bitrate] : []), outName); // a later -b:a wins
            const code = await ff.exec(args);
            if (code !== 0) throw new Error('NO_AUDIO');
            const data = await ff.readFile(outName);
            if (!data?.length || data.length < 100) throw new Error('NO_AUDIO');
            return new Blob([data.buffer ?? data], { type: fmt.mime });
        } catch (e) {
            if (e.message === 'NO_AUDIO' || /Stream map|matches no streams|does not contain any stream/i.test(e.message)) throw new Error('This file has no sound track to extract.');
            throw new Error('Could not read this file. It may be damaged or use a format that cannot be decoded here.');
        } finally { await ff.deleteFile(inName).catch(() => { }); await ff.deleteFile(outName).catch(() => { }); }
    });
}

/** For videos the browser cannot play (MKV, AVI, WMV, FLV...): re-encode to H.264 MP4, long side max 1280. */
export function transcodeToMp4(file, { onProgress } = {}) {
    if (file.size > MAX_BYTES) return Promise.reject(new Error('That video is over 1.5 GB. Trim it first, then try again.'));
    return serial(async () => {
        const ff = await getFfmpeg(onProgress);
        const inName = `v_${Date.now()}.${ext(file) || 'bin'}`, outName = `v_${Date.now()}_out.mp4`;
        const { fetchFile } = await import('@ffmpeg/util');
        try {
            await ff.writeFile(inName, await fetchFile(file));
            const code = await ff.exec(['-i', inName, '-map', '0:v:0', '-map', '0:a:0?',
                '-vf', "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
                '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', outName]);
            if (code !== 0) throw new Error('Could not convert this video.');
            const data = await ff.readFile(outName);
            return new File([data], `${baseName(file.name)}.mp4`, { type: 'video/mp4' });
        } finally { await ff.deleteFile(inName).catch(() => { }); await ff.deleteFile(outName).catch(() => { }); }
    });
}

// ---------------------------------------------------------------- public API
/**
 * Any audio or video file -> { buffer: AudioBuffer, blob: Blob }.
 * `blob` is what should be stored on the device: the original for small normal audio,
 * or the extracted audio-only WAV for videos and unusual formats (so a 500 MB video is not kept just for its music).
 */
export async function extractAudio(file, { onProgress, keepBlob = true } = {}) {
    if (!isMediaFile(file) && file.type) throw new Error('Choose an audio or video file.');
    if (file.size === 0) throw Error('Download the file to this device before importing it.');
    const video = isVideoFile(file);
    // Small plain-audio files decode natively (instant). Videos use the native path only when small, to keep memory sane.
    if (!video || file.size < 80 * 1024 * 1024) {
        try { const buffer = await decodeFile(file); return { buffer, blob: video && keepBlob ? bufferToWav(buffer) : file, viaFfmpeg: false }; } catch { /* fall through to ffmpeg */ }
    }
    let blob;
    try { blob = await extractWithFfmpeg(file, { onProgress }); }
    catch (e) {
        if (/no sound/i.test(e.message)) throw e;
        throw new Error(/ffmpeg|fetch|network|import/i.test(e.message) ? 'Could not load the converter. Check your internet connection and try again.' : e.message);
    }
    return { buffer: await decodeFile(blob), blob, viaFfmpeg: true };
}

/** For a "Save audio" button: convert any media (or an already-decoded buffer) to a downloadable audio file. */
export async function exportAudioFile(source, { format = 'mp3', start, end, onProgress } = {}) {
    const wav = source instanceof Blob ? source : bufferToWav(source);
    if (format === 'wav' && !(source instanceof Blob) && !(start > 0 || end > 0)) return wav;
    return extractWithFfmpeg(wav instanceof Blob && source instanceof Blob ? source : wav, { format, start, end, onProgress });
}

export function downloadBlob(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
export const baseName = (name) => String(name ?? 'audio').replace(/\.[^.]+$/, '') || 'audio';

// ---------------------------------------------------------------- AudioBuffer -> 16-bit WAV (no library needed)
/** Used to reuse sound that is already decoded (e.g. a video clip's audio) without reading the video again. */
export function bufferToWav(buffer) {
    const ch = Math.min(2, buffer.numberOfChannels), n = buffer.length, sr = buffer.sampleRate, bytes = n * ch * 2;
    const out = new DataView(new ArrayBuffer(44 + bytes));
    const str = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); out.setUint32(4, 36 + bytes, true); str(8, 'WAVE'); str(12, 'fmt ');
    out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true); out.setUint32(24, sr, true);
    out.setUint32(28, sr * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, bytes, true);
    const data = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
    let o = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, data[c][i])); out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
    return new Blob([out], { type: 'audio/wav' });
}
