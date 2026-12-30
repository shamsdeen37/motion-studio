import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import { sourceTime } from '../videoClips';

/** Decodes video clips in order during export. step(f) must run for each frame before it is drawn. */
export async function exportFrames(tpl, blobs) {
    const clips = [], inputs = [];
    async function dispose() {
        await Promise.allSettled(clips.map(c => c.frames.return?.()));
        for (const input of inputs) input.dispose();
    }
    try {
        for (const l of tpl.imageLayers ?? []) {
            if (!l.vid || l.hidden) continue;
            if (!blobs[l.vid]) throw new Error(`The video “${l.name ?? l.vid}” is not loaded. Add it again or delete the clip.`);
            const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blobs[l.vid]) });
            inputs.push(input);
            const track = await input.getPrimaryVideoTrack();
            if (!track || !(await track.canDecode())) throw new Error(`This browser cannot decode “${l.name ?? l.vid}”. Try an MP4 (H.264) file.`);
            const first = await track.getFirstTimestamp(), from = Math.ceil(l.start * tpl.fps - 1e-6), to = Math.ceil(l.end * tpl.fps - 1e-6);
            const times = Array.from({ length: Math.max(0, to - from) }, (_, n) => first + sourceTime(l, (from + n) / tpl.fps));
            clips.push({ l, from, to, canvas: null, frames: new CanvasSink(track, { poolSize: 2 }).canvasesAtTimestamps(times) });
        }
    } catch (error) { await dispose(); throw error; }
    return {
        dispose,
        async step(f) { for (const c of clips) if (f >= c.from && f < c.to) { const { value } = await c.frames.next(); if (value) c.canvas = value.canvas; } },
        frame: (layer) => clips.find(c => c.l === layer || (c.l.id === layer.id && c.l.vid === layer.vid))?.canvas ?? null,
    };
}
