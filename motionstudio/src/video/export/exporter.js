import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, WebMOutputFormat, Output, QUALITY_MEDIUM, QUALITY_VERY_HIGH, QUALITY_HIGH, canEncodeVideo, getFirstEncodableAudioCodec } from 'mediabunny';
import { renderFrame, preloadStickers } from '../../engine/renderer';
import { exportFrames } from './videoFrames';
/** mix = an AudioBuffer already rendered to the video length (see audio.mixdown), or null for a silent video. */
export async function exportMp4(tpl, images, onProgress, signal, mix = null, onWarning = () => { }, videoBlobs = {}, out = {}) {
    const fps = out.fps ?? tpl.fps, rtpl = { ...tpl, fps };
    const k = out.res ? out.res / Math.min(tpl.width, tpl.height) : 1, even = (n) => Math.round(n * k / 2) * 2;
    const width = even(tpl.width), height = even(tpl.height);
    if(width<2||height<2||width>8192||height>8192||width*height>16777216)throw Error('Output size unsupported. Choose a smaller resolution.');
    if (typeof VideoEncoder === 'undefined')
        throw new Error('WebCodecs is not available in this browser. Use a recent Chrome, Edge or Safari 16.4+ on desktop.');
    let codec;
    for (const candidate of ['avc', 'vp9', 'vp8']) {
        if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
        if (await canEncodeVideo(candidate, { width, height }).catch(() => false)) {
            codec = candidate;
            break;
        }
    }
    if (!codec) throw Error('No supported video encoder at ' + width + '×' + height + '. Try a lower resolution or another browser.');
    const webm = codec !== 'avc';
    if (webm) onWarning('MP4 unavailable at this size. Exporting WebM instead.');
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
    const output = new Output({ format: webm ? new WebMOutputFormat() : new Mp4OutputFormat(), target: new BufferTarget() });
    const source = new CanvasSource(target, { codec, bitrate: out.quality==='max'?QUALITY_VERY_HIGH:out.quality==='medium'?QUALITY_MEDIUM:QUALITY_HIGH });
    output.addVideoTrack(source, { frameRate: fps });
    let audioSource = null;
    if (mix) {
        const codec = await getFirstEncodableAudioCodec(output.format.getSupportedAudioCodecs().filter(c => c === 'aac' || c === 'opus'), { numberOfChannels: mix.numberOfChannels, sampleRate: mix.sampleRate });
        if (codec) { audioSource = new AudioBufferSource({ codec, bitrate: QUALITY_HIGH }); output.addAudioTrack(audioSource); }
        else if (!window.confirm('This browser cannot encode the soundtrack. Export a silent video?')) throw new DOMException('Export cancelled','AbortError');
    }
    const video = await exportFrames(rtpl, videoBlobs);
    try {
        const sources = Object.assign([...images], { video: video.frame });
        await preloadStickers(tpl);
        await output.start();
        if (audioSource) { await audioSource.add(mix); audioSource.close(); }
        const total = Math.round(tpl.duration * fps);
        const t0 = performance.now();
        for (let f = 0; f < total; f++) {
            if (signal.aborted) {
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
        await output.cancel().catch(() => { });
        throw e;
    }
    finally {
        canvas.width = canvas.height = target.width = target.height = 0;
        await video.dispose();
    }
    const buf = output.target.buffer;
    if (!buf || buf.byteLength < 1024)
        throw new Error('Export produced an empty file.');
    return new Blob([buf], { type: webm ? 'video/webm' : 'video/mp4' });
}
