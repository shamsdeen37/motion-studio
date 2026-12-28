import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, canEncodeVideo, getFirstEncodableAudioCodec } from 'mediabunny';
import { renderFrame, preloadStickers } from '../../engine/renderer';
import { exportFrames } from './videoFrames';
/** mix = an AudioBuffer already rendered to the video length (see audio.mixdown), or null for a silent video. */
export async function exportMp4(tpl, images, onProgress, signal, mix = null, onWarning = () => { }, videoBlobs = {}, out = {}) {
    const fps = out.fps ?? tpl.fps, rtpl = { ...tpl, fps };
    const k = out.res ? out.res / Math.min(tpl.width, tpl.height) : 1, even = (n) => Math.round(n * k / 2) * 2;
    const width = even(tpl.width), height = even(tpl.height);
    if (typeof VideoEncoder === 'undefined')
        throw new Error('WebCodecs is not available in this browser. Use a recent Chrome, Edge or Safari 16.4+ on desktop.');
    if (!(await canEncodeVideo('avc', { width, height })))
        throw new Error('This browser cannot encode H.264 at ' + width + 'x' + height + '. Choose a lower resolution.');
    if (tpl.fonts)
        await Promise.all(tpl.fonts.map(f => document.fonts.load(f)));
    const canvas = document.createElement('canvas');
    canvas.width = tpl.width;
    canvas.height = tpl.height;
    const ctx = canvas.getContext('2d');
    // frames are drawn at project size, then scaled into the output canvas
    const scaled = width !== tpl.width || height !== tpl.height, target = scaled ? document.createElement('canvas') : canvas;
    if (scaled) { target.width = width; target.height = height; }
    const tg = scaled ? target.getContext('2d') : null;
    if (tg) tg.imageSmoothingQuality = 'high';
    const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
    const source = new CanvasSource(target, { codec: 'avc', bitrate: QUALITY_HIGH });
    output.addVideoTrack(source, { frameRate: fps });
    let audioSource = null;
    if (mix) {
        const codec = await getFirstEncodableAudioCodec(output.format.getSupportedAudioCodecs().filter(c => c === 'aac' || c === 'opus'), { numberOfChannels: mix.numberOfChannels, sampleRate: mix.sampleRate });
        if (codec) { audioSource = new AudioBufferSource({ codec, bitrate: QUALITY_HIGH }); output.addAudioTrack(audioSource); }
        else if (!window.confirm('This browser cannot encode the soundtrack. Export a silent video?')) throw new DOMException('Export cancelled','AbortError');
    }
    const video = await exportFrames(rtpl, videoBlobs);
    const sources = Object.assign([...images], { video: video.frame });
    await preloadStickers(tpl);
    await output.start();
    if (audioSource) { await audioSource.add(mix); audioSource.close(); }
    const total = Math.round(tpl.duration * fps);
    const t0 = performance.now();
    try {
        for (let f = 0; f < total; f++) {
            if (signal.aborted) {
                await output.cancel();
                throw new DOMException('Export cancelled', 'AbortError');
            }
            await video.step(f);
            renderFrame(ctx, rtpl, sources, f / fps);
            tg?.drawImage(canvas, 0, 0, width, height);
            await source.add(f / fps, 1 / fps);
            const el = (performance.now() - t0) / 1000;
            onProgress({ frame: f + 1, total, etaSec: f > 5 ? (el / (f + 1)) * (total - f - 1) : null });
        }
        await output.finalize();
    }
    catch (e) {
        if (!signal.aborted)
            await output.cancel().catch(() => { });
        throw e;
    }
    const buf = output.target.buffer;
    if (!buf || buf.byteLength < 1024)
        throw new Error('Export produced an empty file.');
    return new Blob([buf], { type: 'video/mp4' });
}
